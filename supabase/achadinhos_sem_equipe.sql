-- =========================================================
-- Abanô — Achadinhos: não contar visitas, cliques e favoritos da equipe
-- Quem está conectado com um dos e-mails abaixo não entra na contagem.
-- A lista fica só aqui no banco (o site não vê os e-mails).
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo.
-- Precisa ter rodado antes: achadinhos_contagem.sql
-- =========================================================

-- Diz se quem está conectado agora é da equipe (só responde sobre a própria pessoa)
create or replace function public.eh_equipe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(lower(auth.jwt() ->> 'email'), '') in (
    'juninhoohusky@gmail.com',
    'somosabano@gmail.com',
    'iarynb@gmail.com',
    'renatogarcia.gestorp@gmail.com'
  );
$$;
revoke all on function public.eh_equipe() from public;
grant execute on function public.eh_equipe() to anon, authenticated;

-- Registro dos Achadinhos: igual ao de antes, mas ignora a equipe
create or replace function public.achadinhos_registrar(p_tipo text, p_oferta uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if public.eh_equipe() then return; end if;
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

-- Conferência
select 'função eh_equipe' as item, case when exists (select 1 from pg_proc where proname = 'eh_equipe') then 'ok' else 'FALTA' end as status
union all select 'registro ignora a equipe', case when pg_get_functiondef('public.achadinhos_registrar(text, uuid)'::regprocedure) like '%eh_equipe()%' then 'ok' else 'FALTA' end;
