-- =========================================================
-- Abanô — Candidaturas ao Programa de Embaixadores
-- Só quem já tem cadastro de Pet Influencer pode se candidatar.
-- Uma candidatura por pessoa. A administração aprova, recusa ou
-- mantém em análise; aprovar liga o selo de Embaixador Abanô.
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo. Não apaga nenhum dado.
-- =========================================================

-- ---------- 1. Tabela ----------
create table if not exists public.embaixador_candidaturas (
  id                  uuid primary key default gen_random_uuid(),
  perfil              uuid not null unique references public.influenciadores (perfil) on delete cascade,
  pet                 uuid references public.pets (id) on delete set null,
  pet_nome            text check (char_length(pet_nome) <= 80),          -- guardado para o caso de o pet ser apagado
  comunidades         text[] not null default '{}' check (
                        cardinality(comunidades) <= 9
                        and comunidades <@ array['huskies','golden','spitz','srd','border_collie','bulldog_frances','outras_racas','gatos','outros_animais']),
  outras_comunidades  text check (char_length(outras_comunidades) <= 150),
  canais              text[] not null check (
                        cardinality(canais) between 1 and 5
                        and canais <@ array['instagram','tiktok','youtube','grupos','eventos']),
  motivo              text not null check (char_length(btrim(motivo)) between 15 and 500),
  como_ajudar         text not null check (char_length(btrim(como_ajudar)) between 15 and 500),
  status              text not null default 'analise' check (status in ('analise', 'aprovado', 'recusado')),
  decidido_em         timestamptz,
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  constraint embaixador_candidaturas_comunidade check (cardinality(comunidades) >= 1 or char_length(btrim(coalesce(outras_comunidades, ''))) >= 2)
);
create index if not exists embaixador_candidaturas_status on public.embaixador_candidaturas (status, criado_em desc);

alter table public.embaixador_candidaturas enable row level security;
drop policy if exists "ver a propria candidatura" on public.embaixador_candidaturas;
create policy "ver a propria candidatura" on public.embaixador_candidaturas for select to authenticated
  using (perfil = auth.uid() or public.eh_admin());
-- Gravação só pelas funções abaixo
revoke all on public.embaixador_candidaturas from anon, authenticated;
grant select on public.embaixador_candidaturas to authenticated;

-- ---------- 2. Aviso no sininho quando a administração responde ----------
alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('curtida', 'comentario', 'resposta', 'curtida_comentario', 'seguidor', 'pedido_adocao', 'pedido_aceito', 'adocao_concluida', 'convite_clube', 'boas_vindas', 'mencao',
                  'parceria_pedido', 'parceria_aceita', 'parceria_recusada', 'parceria_confirmar', 'oportunidade_interesse', 'advertencia', 'embaixador')) not valid;

-- ---------- 3. Enviar candidatura (o próprio Pet Influencer) ----------
create or replace function public.embaixador_candidatar(
  p_pet uuid, p_comunidades text[], p_outras text, p_canais text[], p_motivo text, p_como text
) returns public.embaixador_candidaturas
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); i public.influenciadores; v_pet public.pets; c public.embaixador_candidaturas;
begin
  if v_eu is null then raise exception 'Entre na sua conta para se candidatar.' using errcode = 'P0001'; end if;
  select * into i from public.influenciadores where perfil = v_eu;
  if i.perfil is null then raise exception 'Primeiro faça o seu cadastro de Pet Influencer.' using errcode = 'P0001'; end if;
  if i.tipo_criador = 'ugc' then raise exception 'O programa é para Pet Influencers. Atualize o seu cadastro para Pet Influencer ou "Os dois".' using errcode = 'P0001'; end if;
  if i.retirado then raise exception 'Seu perfil está fora da vitrine pela equipe da Abanô.' using errcode = 'P0001'; end if;
  if i.embaixador then raise exception 'Você já é Embaixador Abanô.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.embaixador_candidaturas where perfil = v_eu) then
    raise exception 'Você já enviou a sua candidatura.' using errcode = 'P0001';
  end if;
  select * into v_pet from public.pets where id = p_pet and dono = v_eu;
  if v_pet.id is null then raise exception 'Escolha um dos seus pets.' using errcode = 'P0001'; end if;
  if public.parece_venda_de_animal(coalesce(p_motivo, '') || ' ' || coalesce(p_como, '')) then
    raise exception 'Venda de animais não é permitida no Abanô.' using errcode = 'P0001';
  end if;
  insert into public.embaixador_candidaturas (perfil, pet, pet_nome, comunidades, outras_comunidades, canais, motivo, como_ajudar)
  values (v_eu, v_pet.id, v_pet.nome, coalesce(p_comunidades, '{}'), nullif(btrim(coalesce(p_outras, '')), ''), coalesce(p_canais, '{}'),
          btrim(coalesce(p_motivo, '')), btrim(coalesce(p_como, '')))
  returning * into c;
  return c;
end $$;
revoke all on function public.embaixador_candidatar(uuid, text[], text, text[], text, text) from public;
grant execute on function public.embaixador_candidatar(uuid, text[], text, text[], text, text) to authenticated;

-- ---------- 4. Lista para a administração ----------
create or replace function public.embaixador_candidaturas_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'perfil', c.perfil, 'status', c.status, 'criado_em', c.criado_em, 'decidido_em', c.decidido_em,
      'comunidades', c.comunidades, 'outras_comunidades', c.outras_comunidades, 'canais', c.canais,
      'motivo', c.motivo, 'como_ajudar', c.como_ajudar,
      'usuario', p.usuario, 'nome', p.nome, 'foto_url', p.foto_url,
      'nome_criador', i.nome_criador, 'cidade', i.cidade, 'estado', i.estado, 'embaixador', i.embaixador, 'tipo_criador', i.tipo_criador,
      'pet_nome', coalesce(pt.nome, c.pet_nome), 'pet_especie', pt.especie, 'pet_raca', pt.raca, 'pet_foto', pt.foto_url,
      'email', ct.email, 'whatsapp', ct.whatsapp,
      'redes', coalesce((select jsonb_agg(jsonb_build_object('rede', r.rede, 'nome_rede', r.nome_rede, 'usuario', r.usuario, 'link', r.link, 'seguidores', r.seguidores) order by r.ordem)
                           from public.influenciador_redes r where r.perfil = c.perfil), '[]'::jsonb)
    ) order by (c.status = 'analise') desc, c.criado_em desc)
      from public.embaixador_candidaturas c
      join public.perfis p on p.id = c.perfil
      join public.influenciadores i on i.perfil = c.perfil
      left join public.pets pt on pt.id = c.pet
      left join public.influenciador_contatos ct on ct.perfil = c.perfil
  ), '[]'::jsonb);
end $$;
revoke all on function public.embaixador_candidaturas_lista() from public;
grant execute on function public.embaixador_candidaturas_lista() to authenticated;

-- ---------- 5. Decisão da administração ----------
create or replace function public.embaixador_decidir(p_id uuid, p_status text) returns public.embaixador_candidaturas
language plpgsql security definer set search_path = public as $$
declare c public.embaixador_candidaturas; v_de uuid;
begin
  if not public.eh_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if p_status not in ('analise', 'aprovado', 'recusado') then raise exception 'Situação inválida.' using errcode = 'P0001'; end if;
  update public.embaixador_candidaturas
     set status = p_status, atualizado_em = now(),
         decidido_em = case when p_status = 'analise' then null else now() end
   where id = p_id returning * into c;
  if c.id is null then raise exception 'Candidatura não encontrada.' using errcode = 'P0001'; end if;
  -- O selo acompanha a decisão (o perfil oficial da Abanô continua neutro pelo gatilho do cadastro)
  update public.influenciadores set embaixador = (p_status = 'aprovado') where perfil = c.perfil and embaixador <> (p_status = 'aprovado');
  if p_status <> 'analise' then
    v_de := coalesce((select id from public.perfis where usuario = 'abano'), auth.uid());
    if v_de is not null and v_de <> c.perfil then
      insert into public.notificacoes (para, de, tipo) values (c.perfil, v_de, 'embaixador');
    end if;
  end if;
  return c;
end $$;
revoke all on function public.embaixador_decidir(uuid, text) from public;
grant execute on function public.embaixador_decidir(uuid, text) to authenticated;

-- ---------- Conferência ----------
select 'tabela de candidaturas' as item, case when to_regclass('public.embaixador_candidaturas') is not null then 'ok' else 'FALTA' end as status
union all select 'enviar candidatura', case when exists (select 1 from pg_proc where proname = 'embaixador_candidatar') then 'ok' else 'FALTA' end
union all select 'painel da administração', case when exists (select 1 from pg_proc where proname = 'embaixador_candidaturas_lista') then 'ok' else 'FALTA' end
union all select 'aviso no sininho', case when exists (select 1 from pg_constraint where conname = 'notificacoes_tipo_check' and pg_get_constraintdef(oid) like '%embaixador%') then 'ok' else 'FALTA' end;
