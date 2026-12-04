-- =========================================================
-- Abanô — Contagem dos Achadinhos (visitas, cliques e favoritos)
-- Conta números por dia, SEM guardar quem é a pessoa: nada de nome,
-- e-mail, IP ou conta. Só a administração vê os números.
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo.
-- =========================================================

create table if not exists public.achadinhos_contagem (
  dia     date    not null,
  tipo    text    not null check (tipo in ('visita', 'clique', 'favorito')),
  oferta  text    not null default '',     -- id da oferta (vazio para visita)
  total   integer not null default 0 check (total >= 0),
  primary key (dia, tipo, oferta)
);
alter table public.achadinhos_contagem enable row level security;
-- Ninguém lê nem grava direto na tabela: só pelas funções abaixo
revoke all on public.achadinhos_contagem from anon, authenticated;

-- Registra um acontecimento (chamado pela página dos Achadinhos)
create or replace function public.achadinhos_registrar(p_tipo text, p_oferta uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_tipo not in ('visita', 'clique', 'favorito') then return; end if;
  if p_tipo = 'visita' then p_oferta := null;
  elsif p_oferta is null or not exists (select 1 from public.ofertas where id = p_oferta) then return;
  end if;
  insert into public.achadinhos_contagem as c (dia, tipo, oferta, total)
  values (v_dia, p_tipo, coalesce(p_oferta::text, ''), 1)
  on conflict (dia, tipo, oferta) do update set total = c.total + 1;
end $$;
revoke all on function public.achadinhos_registrar(text, uuid) from public;
grant execute on function public.achadinhos_registrar(text, uuid) to anon, authenticated;

-- Resumo para o painel (só administradores)
create or replace function public.achadinhos_resumo(p_dias integer default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_desde date;
begin
  if not public.eh_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  p_dias := greatest(1, least(coalesce(p_dias, 30), 365));
  v_desde := (now() at time zone 'America/Sao_Paulo')::date - (p_dias - 1);
  return jsonb_build_object(
    'dias', p_dias,
    'visitas',   (select coalesce(sum(total), 0) from public.achadinhos_contagem where dia >= v_desde and tipo = 'visita'),
    'cliques',   (select coalesce(sum(total), 0) from public.achadinhos_contagem where dia >= v_desde and tipo = 'clique'),
    'favoritos', (select coalesce(sum(total), 0) from public.achadinhos_contagem where dia >= v_desde and tipo = 'favorito'),
    'hoje',      (select coalesce(sum(total), 0) from public.achadinhos_contagem where dia = (now() at time zone 'America/Sao_Paulo')::date and tipo = 'visita'),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d.dia,
               'visitas',   coalesce((select sum(total) from public.achadinhos_contagem where dia = d.dia and tipo = 'visita'), 0),
               'cliques',   coalesce((select sum(total) from public.achadinhos_contagem where dia = d.dia and tipo = 'clique'), 0),
               'favoritos', coalesce((select sum(total) from public.achadinhos_contagem where dia = d.dia and tipo = 'favorito'), 0))
             order by d.dia desc)
        from (select generate_series(v_desde, (now() at time zone 'America/Sao_Paulo')::date, interval '1 day')::date as dia) d), '[]'::jsonb),
    'top_cliques', coalesce((
      select jsonb_agg(x order by x.n desc) from (
        select c.oferta, o.titulo, o.loja, o.ativo, sum(c.total) as n
          from public.achadinhos_contagem c left join public.ofertas o on o.id::text = c.oferta
         where c.dia >= v_desde and c.tipo = 'clique'
         group by c.oferta, o.titulo, o.loja, o.ativo order by n desc limit 20) x), '[]'::jsonb),
    'top_favoritos', coalesce((
      select jsonb_agg(x order by x.n desc) from (
        select c.oferta, o.titulo, o.loja, o.ativo, sum(c.total) as n
          from public.achadinhos_contagem c left join public.ofertas o on o.id::text = c.oferta
         where c.dia >= v_desde and c.tipo = 'favorito'
         group by c.oferta, o.titulo, o.loja, o.ativo order by n desc limit 20) x), '[]'::jsonb)
  );
end $$;
revoke all on function public.achadinhos_resumo(integer) from public;
grant execute on function public.achadinhos_resumo(integer) to authenticated;

-- Conferência
select 'tabela de contagem' as item, case when to_regclass('public.achadinhos_contagem') is not null then 'ok' else 'FALTA' end as status
union all select 'função de registro', case when exists (select 1 from pg_proc where proname = 'achadinhos_registrar') then 'ok' else 'FALTA' end
union all select 'função do painel', case when exists (select 1 from pg_proc where proname = 'achadinhos_resumo') then 'ok' else 'FALTA' end;
