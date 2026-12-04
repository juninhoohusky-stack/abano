-- Abanô — Oportunidades para Pet Influencers e UGC Creators
-- Empresas verificadas publicam oportunidades de parceria (campanhas, permutas, ações).
-- Só quem tem cadastro de Pet Influencer vê a lista; visitantes veem o convite para se cadastrar.
-- O criador toca em "Tenho interesse"; a empresa vê os interessados e, se quiser, pede contato
-- pelo fluxo de parcerias que já existe (parceria_solicitar). A Abanô não intermedeia pagamentos.
-- Também cria o tipo de criador: Pet Influencer, UGC Creator ou os dois.
-- Pode rodar de novo sem problema.

-- ---------- 0. Tipo de criador (Pet Influencer, UGC Creator ou os dois) ----------
-- Influencer publica nas próprias redes; UGC Creator produz fotos e vídeos para a marca usar nos canais dela.
alter table public.influenciadores add column if not exists tipo_criador text not null default 'influencer';
alter table public.influenciadores drop constraint if exists influenciadores_tipo_criador_check;
alter table public.influenciadores add constraint influenciadores_tipo_criador_check check (tipo_criador in ('influencer', 'ugc', 'ambos'));
alter table public.influenciadores add column if not exists portfolio text;
alter table public.influenciadores drop constraint if exists influenciadores_portfolio_check;
alter table public.influenciadores add constraint influenciadores_portfolio_check
  check (portfolio is null or (char_length(portfolio) <= 300 and portfolio ~ '^https://[^[:space:]]+[.][^[:space:]]+$'));

-- ---------- 1. Tabelas ----------
create table if not exists public.oportunidades (
  id            uuid primary key default gen_random_uuid(),
  empresa       uuid not null references public.empresas (id) on delete cascade,
  titulo        text not null check (char_length(btrim(titulo)) between 5 and 90),
  descricao     text not null check (char_length(btrim(descricao)) between 20 and 2000),
  tipo          text not null default 'a_combinar' check (tipo in ('paga', 'permuta', 'ambas', 'a_combinar')),
  publico       text not null default 'todos' check (publico in ('influencer', 'ugc', 'todos')),  -- para quem é
  especies      text[] not null default '{}',   -- vazio = qualquer pet
  estados       text[] not null default '{}',   -- vazio = Brasil todo
  redes         text[] not null default '{}',   -- vazio = qualquer rede
  prazo         date,                           -- inscrições até (opcional)
  status        text not null default 'aberta' check (status in ('aberta', 'encerrada', 'removida')),
  motivo        text,                           -- quando a equipe remove
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists oportunidades_empresa on public.oportunidades (empresa, criado_em desc);
create index if not exists oportunidades_abertas on public.oportunidades (status, criado_em desc);
alter table public.oportunidades enable row level security;

create table if not exists public.oportunidade_interesses (
  oportunidade  uuid not null references public.oportunidades (id) on delete cascade,
  influenciador uuid not null references public.perfis (id) on delete cascade,
  mensagem      text check (mensagem is null or char_length(mensagem) <= 500),
  criado_em     timestamptz not null default now(),
  primary key (oportunidade, influenciador)
);
create index if not exists oportunidade_interesses_criador on public.oportunidade_interesses (influenciador, criado_em desc);
alter table public.oportunidade_interesses enable row level security;

-- Leitura direta só para o dono da empresa e a equipe. Criadores leem pelas funções abaixo.
drop policy if exists "oportunidade da empresa" on public.oportunidades;
create policy "oportunidade da empresa" on public.oportunidades for select to authenticated
  using (public.eh_admin() or exists (select 1 from public.empresas e where e.id = empresa and e.dono = auth.uid()));
drop policy if exists "interesse proprio" on public.oportunidade_interesses;
create policy "interesse proprio" on public.oportunidade_interesses for select to authenticated
  using (influenciador = auth.uid() or public.eh_admin());
revoke all on public.oportunidades, public.oportunidade_interesses from anon, authenticated;
grant select on public.oportunidades, public.oportunidade_interesses to authenticated;

-- ---------- 2. Aviso no sininho para a empresa ----------
alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('curtida', 'comentario', 'resposta', 'curtida_comentario', 'seguidor', 'pedido_adocao', 'pedido_aceito', 'adocao_concluida', 'convite_clube', 'boas_vindas', 'mencao',
                  'parceria_pedido', 'parceria_aceita', 'parceria_recusada', 'parceria_confirmar', 'oportunidade_interesse')) not valid;

-- ---------- 3. Funções (as únicas portas de escrita) ----------
alter table public.oportunidades add column if not exists publico text not null default 'todos';
drop function if exists public.oportunidade_salvar(uuid, text, text, text, text[], text[], text[], date);
drop function if exists public.oportunidades_abertas();
drop function if exists public.minhas_oportunidades();
drop function if exists public.oportunidade_interessados(uuid);
-- Empresa verificada cria ou edita uma oportunidade
create or replace function public.oportunidade_salvar(
  p_id uuid, p_titulo text, p_descricao text, p_tipo text,
  p_especies text[] default '{}', p_estados text[] default '{}', p_redes text[] default '{}', p_prazo date default null,
  p_publico text default 'todos'
) returns public.oportunidades
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); e public.empresas; o public.oportunidades;
        v_tit text := btrim(coalesce(p_titulo, '')); v_desc text := btrim(coalesce(p_descricao, ''));
begin
  if v_eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  select * into e from public.empresas where dono = v_eu;
  if e.id is null then raise exception 'Cadastre sua empresa para publicar oportunidades.' using errcode = 'P0001'; end if;
  if e.status <> 'verificada' then raise exception 'Sua empresa ainda não foi verificada pela equipe Abanô.' using errcode = 'P0001'; end if;
  if char_length(v_tit) < 5 or char_length(v_tit) > 90 then raise exception 'O título precisa ter de 5 a 90 letras.' using errcode = 'P0001'; end if;
  if char_length(v_desc) < 20 or char_length(v_desc) > 2000 then raise exception 'A descrição precisa ter de 20 a 2.000 letras.' using errcode = 'P0001'; end if;
  if p_tipo not in ('paga', 'permuta', 'ambas', 'a_combinar') then raise exception 'Escolha o tipo de parceria.' using errcode = 'P0001'; end if;
  if p_publico not in ('influencer', 'ugc', 'todos') then raise exception 'Escolha para quem é a oportunidade.' using errcode = 'P0001'; end if;
  if p_prazo is not null and p_prazo < current_date then raise exception 'O prazo não pode estar no passado.' using errcode = 'P0001'; end if;
  if public.parece_venda_de_animal(v_tit || ' ' || v_desc) then raise exception 'Venda de animais não é permitida no Abanô.' using errcode = 'P0001'; end if;
  if p_id is null then
    if (select count(*) from public.oportunidades where empresa = e.id and criado_em > now() - interval '1 day') >= 5 then
      raise exception 'Limite de 5 oportunidades por dia atingido. Tente amanhã.' using errcode = 'P0001';
    end if;
    insert into public.oportunidades (empresa, titulo, descricao, tipo, publico, especies, estados, redes, prazo)
    values (e.id, v_tit, v_desc, p_tipo, p_publico, coalesce(p_especies, '{}'), coalesce(p_estados, '{}'), coalesce(p_redes, '{}'), p_prazo)
    returning * into o;
  else
    update public.oportunidades set titulo = v_tit, descricao = v_desc, tipo = p_tipo, publico = p_publico, especies = coalesce(p_especies, '{}'),
           estados = coalesce(p_estados, '{}'), redes = coalesce(p_redes, '{}'), prazo = p_prazo, atualizado_em = now()
     where id = p_id and empresa = e.id and status <> 'removida'
    returning * into o;
    if o.id is null then raise exception 'Oportunidade não encontrada.' using errcode = 'P0001'; end if;
  end if;
  return o;
end $$;

-- Empresa encerra ou reabre; a equipe remove (com motivo) ou devolve
create or replace function public.oportunidade_status(p_id uuid, p_status text, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin boolean := public.eh_admin(); o public.oportunidades;
begin
  select * into o from public.oportunidades where id = p_id;
  if o.id is null then raise exception 'Oportunidade não encontrada.' using errcode = 'P0001'; end if;
  if v_admin then
    if p_status not in ('aberta', 'encerrada', 'removida') then raise exception 'Status inválido.' using errcode = 'P0001'; end if;
    update public.oportunidades set status = p_status, motivo = case when p_status = 'removida' then nullif(btrim(coalesce(p_motivo, '')), '') end, atualizado_em = now() where id = p_id;
    return;
  end if;
  if not exists (select 1 from public.empresas e where e.id = o.empresa and e.dono = auth.uid()) then
    raise exception 'Acesso restrito.' using errcode = '42501';
  end if;
  if o.status = 'removida' then raise exception 'Esta oportunidade foi removida pela equipe Abanô.' using errcode = 'P0001'; end if;
  if p_status not in ('aberta', 'encerrada') then raise exception 'Status inválido.' using errcode = 'P0001'; end if;
  update public.oportunidades set status = p_status, atualizado_em = now() where id = p_id;
end $$;

-- Lista para o Pet Influencer cadastrado (empresas verificadas, oportunidades abertas e no prazo)
create or replace function public.oportunidades_abertas()
returns table (id uuid, titulo text, descricao text, tipo text, publico text, especies text[], estados text[], redes text[], prazo date, criado_em timestamptz,
               empresa_nome text, empresa_logo text, empresa_segmento text, empresa_cidade text, empresa_estado text,
               empresa_site text, empresa_instagram text, interessados int, meu_interesse boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.influenciadores i where i.perfil = auth.uid() and not i.retirado) then
    raise exception 'As oportunidades são exclusivas para quem tem cadastro de Pet Influencer.' using errcode = 'P0001';
  end if;
  return query
  select o.id, o.titulo, o.descricao, o.tipo, o.publico, o.especies, o.estados, o.redes, o.prazo, o.criado_em,
         e.nome, e.logo, e.segmento, e.cidade, e.estado, e.site, e.instagram,
         (select count(*)::int from public.oportunidade_interesses x where x.oportunidade = o.id),
         exists (select 1 from public.oportunidade_interesses x where x.oportunidade = o.id and x.influenciador = auth.uid())
    from public.oportunidades o join public.empresas e on e.id = o.empresa
   where o.status = 'aberta' and e.status = 'verificada' and (o.prazo is null or o.prazo >= current_date)
     and e.dono <> auth.uid()
     and not exists (select 1 from public.bloqueios b where (b.bloqueador = auth.uid() and b.bloqueado = e.dono) or (b.bloqueador = e.dono and b.bloqueado = auth.uid()))
   order by o.criado_em desc
   limit 300;
end $$;

-- Criador marca (ou desmarca) interesse
create or replace function public.oportunidade_interesse(p_id uuid, p_quero boolean, p_mensagem text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); o public.oportunidades; e public.empresas; v_msg text := nullif(btrim(coalesce(p_mensagem, '')), '');
begin
  if v_eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  if not p_quero then
    delete from public.oportunidade_interesses where oportunidade = p_id and influenciador = v_eu;
    return;
  end if;
  if not public.influenciador_publico(v_eu) then
    raise exception 'Seu perfil precisa estar na vitrine para demonstrar interesse. Publique em Editar meu cadastro.' using errcode = 'P0001';
  end if;
  select * into o from public.oportunidades where id = p_id;
  select * into e from public.empresas where id = o.empresa;
  if o.id is null or o.status <> 'aberta' or e.status <> 'verificada' or (o.prazo is not null and o.prazo < current_date) then
    raise exception 'Esta oportunidade não está mais aberta.' using errcode = 'P0001';
  end if;
  if char_length(v_msg) > 500 then raise exception 'A mensagem pode ter até 500 letras.' using errcode = 'P0001'; end if;
  if v_msg is not null and public.parece_venda_de_animal(v_msg) then raise exception 'Venda de animais não é permitida no Abanô.' using errcode = 'P0001'; end if;
  if (select count(*) from public.oportunidade_interesses where influenciador = v_eu and criado_em > now() - interval '1 day') >= 30 then
    raise exception 'Limite de 30 interesses por dia atingido. Tente amanhã.' using errcode = 'P0001';
  end if;
  insert into public.oportunidade_interesses (oportunidade, influenciador, mensagem) values (p_id, v_eu, v_msg)
  on conflict (oportunidade, influenciador) do update set mensagem = excluded.mensagem;
  begin
    insert into public.notificacoes (para, de, tipo, pet_nome)
    values (e.dono, v_eu, 'oportunidade_interesse', left((select nome_criador from public.influenciadores where perfil = v_eu), 80));
  exception when others then
    raise warning 'Abanô: aviso de oportunidade não criado: %', sqlerrm;
  end;
end $$;

-- Painel da empresa: suas oportunidades com o número de interessados
create or replace function public.minhas_oportunidades()
returns table (id uuid, titulo text, descricao text, tipo text, publico text, especies text[], estados text[], redes text[], prazo date,
               status text, motivo text, criado_em timestamptz, interessados int)
language sql stable security definer set search_path = public as $$
  select o.id, o.titulo, o.descricao, o.tipo, o.publico, o.especies, o.estados, o.redes, o.prazo, o.status, o.motivo, o.criado_em,
         (select count(*)::int from public.oportunidade_interesses x where x.oportunidade = o.id)
    from public.oportunidades o join public.empresas e on e.id = o.empresa
   where e.dono = auth.uid()
   order by (o.status = 'aberta') desc, o.criado_em desc;
$$;

-- Interessados de uma oportunidade (só a empresa dona e a equipe)
create or replace function public.oportunidade_interessados(p_id uuid)
returns table (perfil uuid, usuario text, nome_criador text, nome_pet text, foto text, cidade text, estado text, mensagem text, criado_em timestamptz, na_vitrine boolean, tipo_criador text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.eh_admin() or exists (select 1 from public.oportunidades o join public.empresas e on e.id = o.empresa where o.id = p_id and e.dono = auth.uid())) then
    raise exception 'Acesso restrito.' using errcode = '42501';
  end if;
  return query
  select i.perfil, p.usuario, i.nome_criador, i.nome_pet, coalesce(i.foto_destaque, p.foto_url), i.cidade, i.estado, x.mensagem, x.criado_em,
         public.influenciador_publico(i.perfil), i.tipo_criador
    from public.oportunidade_interesses x
    join public.influenciadores i on i.perfil = x.influenciador
    join public.perfis p on p.id = i.perfil
   where x.oportunidade = p_id
   order by x.criado_em desc;
end $$;

revoke all on function public.oportunidade_salvar(uuid, text, text, text, text[], text[], text[], date, text) from public, anon;
revoke all on function public.oportunidade_status(uuid, text, text) from public, anon;
revoke all on function public.oportunidades_abertas() from public, anon;
revoke all on function public.oportunidade_interesse(uuid, boolean, text) from public, anon;
revoke all on function public.minhas_oportunidades() from public, anon;
revoke all on function public.oportunidade_interessados(uuid) from public, anon;
grant execute on function public.oportunidade_salvar(uuid, text, text, text, text[], text[], text[], date, text) to authenticated;
grant execute on function public.oportunidade_status(uuid, text, text) to authenticated;
grant execute on function public.oportunidades_abertas() to authenticated;
grant execute on function public.oportunidade_interesse(uuid, boolean, text) to authenticated;
grant execute on function public.minhas_oportunidades() to authenticated;
grant execute on function public.oportunidade_interessados(uuid) to authenticated;

notify pgrst, 'reload schema';
