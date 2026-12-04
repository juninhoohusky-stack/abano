-- =========================================================
-- Abanô — Parcerias entre empresas e Pet Influencers
-- Empresas verificadas pela administração pedem contato; o criador
-- aceita ou recusa; só depois do aceite os contatos são liberados
-- (protegidos aqui no banco) e a conversa abre nas Mensagens.
-- Sem pagamento, sem comissão: a negociação é direta entre as partes.
--
-- Como usar: rode DEPOIS de pet_influencers.sql. Copie em texto puro,
-- cole no SQL Editor do Supabase e clique em "Run". Pode rodar de novo.
-- Não apaga nenhum dado. Única mudança de regra: o contato comercial
-- dos Pet Influencers deixa de poder aparecer em público.
-- =========================================================

-- ---------- 1. Empresas (verificadas pela administração) ----------
create table if not exists public.empresas (
  id                   uuid primary key default gen_random_uuid(),
  dono                 uuid not null unique references public.perfis (id) on delete cascade,
  nome                 text not null check (char_length(btrim(nome)) between 2 and 80),          -- nome da empresa ou marca
  razao_social         text check (char_length(razao_social) <= 120),
  nome_fantasia        text check (char_length(nome_fantasia) <= 80),
  cnpj                 text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  responsavel          text not null check (char_length(btrim(responsavel)) between 2 and 80),
  mostrar_responsavel  boolean not null default false,  -- o criador vê o nome do responsável só se a empresa autorizar
  email                text not null check (char_length(email) <= 120 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp             text not null check (whatsapp ~ '^[0-9]{10,13}$'),
  site                 text check (site is null or (char_length(site) <= 200 and site ~* '^https://[^\s]+$')),
  instagram            text check (instagram is null or char_length(instagram) between 1 and 60),
  cidade               text not null check (char_length(btrim(cidade)) between 2 and 80),
  estado               text not null check (estado in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  segmento             text not null check (segmento in ('alimentacao','acessorios','higiene','saude','moda','hospedagem','passeios','servicos','varejo','outros')),
  logo                 text,
  apresentacao         text not null check (char_length(btrim(apresentacao)) between 20 and 600),
  status               text not null default 'pendente' check (status in ('pendente', 'verificada', 'recusada', 'suspensa')),
  motivo               text check (char_length(motivo) <= 300),
  criado_em            timestamptz not null default now(),
  atualizado_em        timestamptz not null default now(),
  verificada_em        timestamptz,
  constraint empresas_logo check (logo is null or logo like 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || dono::text || '/%')
);
create index if not exists empresas_status on public.empresas (status, criado_em desc);
alter table public.empresas enable row level security;

-- CNPJ, e-mail e WhatsApp da empresa: só o dono e a administração leem a tabela.
-- O criador vê nome, logo, segmento e apresentação pela função minhas_parcerias().
drop policy if exists "empresa do dono" on public.empresas;
create policy "empresa do dono" on public.empresas for select to authenticated using (dono = auth.uid() or public.eh_admin());
drop policy if exists "cadastrar empresa" on public.empresas;
create policy "cadastrar empresa" on public.empresas for insert to authenticated with check (dono = auth.uid() and public.perfil_ativo(auth.uid()));
drop policy if exists "editar empresa" on public.empresas;
create policy "editar empresa" on public.empresas for update to authenticated using (dono = auth.uid() or public.eh_admin()) with check (dono = auth.uid() or public.eh_admin());
revoke all on public.empresas from anon, authenticated;
grant select, insert, update on public.empresas to authenticated;

create or replace function public._validar_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_admin boolean := public.eh_admin();
begin
  new.nome := btrim(new.nome); new.responsavel := btrim(new.responsavel); new.cidade := btrim(new.cidade); new.apresentacao := btrim(new.apresentacao);
  new.cnpj := nullif(regexp_replace(coalesce(new.cnpj, ''), '\D', '', 'g'), '');
  new.instagram := nullif(btrim(regexp_replace(coalesce(new.instagram, ''), '^@', '')), '');
  new.atualizado_em := now();
  if tg_op = 'INSERT' then
    new.criado_em := now();
    if not v_admin then new.status := 'pendente'; new.motivo := null; new.verificada_em := null; end if;
  else
    new.dono := old.dono; new.criado_em := old.criado_em;
    if not v_admin then
      new.status := old.status; new.motivo := old.motivo; new.verificada_em := old.verificada_em;
      -- Recusada que corrige o cadastro volta para a fila; verificada que troca nome ou CNPJ é verificada de novo
      if old.status = 'recusada' or (old.status = 'verificada' and (new.nome is distinct from old.nome or new.cnpj is distinct from old.cnpj or new.razao_social is distinct from old.razao_social)) then
        new.status := 'pendente'; new.motivo := null; new.verificada_em := null;
      end if;
    end if;
  end if;
  if new.status = 'verificada' and new.verificada_em is null then new.verificada_em := now(); end if;
  if new.status <> 'verificada' then new.verificada_em := null; end if;
  if public.parece_venda_de_animal(new.apresentacao) then
    raise exception 'Venda de animais não é permitida no Abanô.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists empresas_validar on public.empresas;
create trigger empresas_validar before insert or update on public.empresas for each row execute function public._validar_empresa();

-- ---------- 2. Contato comercial dos criadores: nunca público ----------
alter table public.influenciador_contatos add column if not exists autoriza_empresas boolean not null default false;
update public.influenciador_contatos set publico = false where publico;
drop policy if exists "contato visivel" on public.influenciador_contatos;
create policy "contato visivel" on public.influenciador_contatos for select to authenticated
  using (perfil = auth.uid() or public.eh_admin());
revoke all on public.influenciador_contatos from anon;
grant insert (autoriza_empresas), update (autoriza_empresas) on public.influenciador_contatos to authenticated;

-- ---------- 3. Solicitações de parceria ----------
create sequence if not exists public.parcerias_numero;
create table if not exists public.parcerias (
  id                    uuid primary key default gen_random_uuid(),
  codigo                text not null unique,
  empresa               uuid not null references public.empresas (id) on delete cascade,
  influenciador         uuid not null references public.influenciadores (perfil) on delete cascade,
  mensagem              text check (char_length(mensagem) <= 1000),
  status                text not null default 'enviada'
                        check (status in ('enviada', 'aceita', 'recusada', 'cancelada', 'negociando', 'fechada', 'nao_concretizada')),
  contato_autorizado    boolean not null default false,
  conversa              uuid references public.conversas (id) on delete set null,
  resposta_empresa      text check (resposta_empresa in ('fechada', 'nao', 'conversando')),
  resposta_criador      text check (resposta_criador in ('fechada', 'nao', 'conversando')),
  criado_em             timestamptz not null default now(),
  respondido_em         timestamptz,
  contato_liberado_em   timestamptz,
  contato_revogado_em   timestamptz,
  lembrete_em           timestamptz,
  encerrado_em          timestamptz,
  atualizado_em         timestamptz not null default now()
);
create index if not exists parcerias_empresa on public.parcerias (empresa, criado_em desc);
create index if not exists parcerias_influenciador on public.parcerias (influenciador, criado_em desc);
create index if not exists parcerias_conversa on public.parcerias (conversa);
create unique index if not exists parcerias_uma_aberta on public.parcerias (empresa, influenciador)
  where status in ('enviada', 'aceita', 'negociando');
alter table public.parcerias enable row level security;
drop policy if exists "parceria dos dois lados" on public.parcerias;
create policy "parceria dos dois lados" on public.parcerias for select to authenticated
  using (influenciador = auth.uid() or public.eh_admin()
         or exists (select 1 from public.empresas e where e.id = empresa and e.dono = auth.uid()));
-- Ninguém grava direto: tudo passa pelas funções abaixo
revoke all on public.parcerias from anon, authenticated;
grant select on public.parcerias to authenticated;

-- Código único: ABN-2026-000001
create or replace function public._codigo_parceria() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.codigo := 'ABN-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-' || lpad(nextval('public.parcerias_numero')::text, 6, '0');
  end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists parcerias_codigo on public.parcerias;
create trigger parcerias_codigo before insert or update on public.parcerias for each row execute function public._codigo_parceria();

-- Histórico de cada mudança
create table if not exists public.parcerias_historico (
  id         bigint generated always as identity primary key,
  parceria   uuid not null references public.parcerias (id) on delete cascade,
  status_de  text,
  status_para text not null,
  detalhe    text,
  por        uuid references public.perfis (id) on delete set null,
  em         timestamptz not null default now()
);
create index if not exists parcerias_historico_parceria on public.parcerias_historico (parceria, em);
alter table public.parcerias_historico enable row level security;
drop policy if exists "historico dos dois lados" on public.parcerias_historico;
create policy "historico dos dois lados" on public.parcerias_historico for select to authenticated
  using (exists (select 1 from public.parcerias p where p.id = parceria));   -- herda a regra de parcerias
revoke all on public.parcerias_historico from anon, authenticated;
grant select on public.parcerias_historico to authenticated;

create or replace function public._historico_parceria() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.parcerias_historico (parceria, status_de, status_para, por) values (new.id, null, new.status, auth.uid());
  else
    if new.status is distinct from old.status then
      insert into public.parcerias_historico (parceria, status_de, status_para, por) values (new.id, old.status, new.status, auth.uid());
    end if;
    if new.contato_autorizado is distinct from old.contato_autorizado then
      insert into public.parcerias_historico (parceria, status_de, status_para, detalhe, por)
      values (new.id, old.status, new.status, case when new.contato_autorizado then 'contato liberado' else 'contato revogado' end, auth.uid());
    end if;
    if new.resposta_empresa is distinct from old.resposta_empresa or new.resposta_criador is distinct from old.resposta_criador then
      insert into public.parcerias_historico (parceria, status_de, status_para, detalhe, por)
      values (new.id, old.status, new.status, 'confirmação: empresa=' || coalesce(new.resposta_empresa, '-') || ', criador=' || coalesce(new.resposta_criador, '-'), auth.uid());
    end if;
  end if;
  return null;
end $$;
drop trigger if exists parcerias_historico_t on public.parcerias;
create trigger parcerias_historico_t after insert or update on public.parcerias for each row execute function public._historico_parceria();

-- Registro de cada vez que a empresa abre os contatos liberados
create table if not exists public.parcerias_acessos (
  id        bigint generated always as identity primary key,
  parceria  uuid not null references public.parcerias (id) on delete cascade,
  quem      uuid references public.perfis (id) on delete set null,
  em        timestamptz not null default now()
);
create index if not exists parcerias_acessos_parceria on public.parcerias_acessos (parceria, em desc);
alter table public.parcerias_acessos enable row level security;
drop policy if exists "acessos para admin e criador" on public.parcerias_acessos;
create policy "acessos para admin e criador" on public.parcerias_acessos for select to authenticated
  using (public.eh_admin() or exists (select 1 from public.parcerias p where p.id = parceria and p.influenciador = auth.uid()));
revoke all on public.parcerias_acessos from anon, authenticated;
grant select on public.parcerias_acessos to authenticated;

-- Registro de quando a administração lê uma conversa denunciada
create table if not exists public.acessos_admin_conversas (
  id            bigint generated always as identity primary key,
  conversa      uuid not null references public.conversas (id) on delete cascade,
  admin         uuid references public.perfis (id) on delete set null,
  justificativa text not null check (char_length(btrim(justificativa)) between 10 and 500),
  em            timestamptz not null default now()
);
alter table public.acessos_admin_conversas enable row level security;
drop policy if exists "acessos admin" on public.acessos_admin_conversas;
create policy "acessos admin" on public.acessos_admin_conversas for select to authenticated using (public.eh_admin());
revoke all on public.acessos_admin_conversas from anon, authenticated;
grant select on public.acessos_admin_conversas to authenticated;

-- ---------- 4. Avisos no sininho ----------
alter table public.notificacoes add column if not exists parceria uuid references public.parcerias (id) on delete cascade;
alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('curtida', 'comentario', 'resposta', 'curtida_comentario', 'seguidor', 'pedido_adocao', 'pedido_aceito', 'adocao_concluida', 'convite_clube', 'boas_vindas', 'mencao',
                  'parceria_pedido', 'parceria_aceita', 'parceria_recusada', 'parceria_confirmar')) not valid;

-- pet_nome guarda o nome a mostrar no aviso (o nome da empresa ou do criador)
create or replace function public._aviso_parceria(p_para uuid, p_de uuid, p_tipo text, p_parceria uuid, p_nome text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_para is null or p_de is null or p_para = p_de then return; end if;
  insert into public.notificacoes (para, de, tipo, parceria, pet_nome) values (p_para, p_de, p_tipo, p_parceria, left(p_nome, 80));
exception when others then
  raise warning 'Abanô: aviso de parceria não criado: %', sqlerrm;
end $$;
revoke all on function public._aviso_parceria(uuid, uuid, text, uuid, text) from public, anon, authenticated;

-- ---------- 5. Funções (as únicas portas de escrita) ----------
-- Empresa verificada pede contato
create or replace function public.parceria_solicitar(p_influenciador uuid, p_mensagem text default null) returns public.parcerias
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); e public.empresas; p public.parcerias; v_msg text := nullif(btrim(coalesce(p_mensagem, '')), '');
begin
  if v_eu is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  select * into e from public.empresas where dono = v_eu;
  if e.id is null then raise exception 'Cadastre sua empresa para pedir contato.' using errcode = 'P0001'; end if;
  if e.status <> 'verificada' then raise exception 'Sua empresa ainda não foi verificada pela equipe Abanô.' using errcode = 'P0001'; end if;
  if p_influenciador = v_eu then raise exception 'Você não pode pedir parceria ao seu próprio perfil.' using errcode = 'P0001'; end if;
  if not public.influenciador_publico(p_influenciador) then raise exception 'Este Pet Influencer não está recebendo contatos agora.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.bloqueios where (bloqueador = v_eu and bloqueado = p_influenciador) or (bloqueador = p_influenciador and bloqueado = v_eu)) then
    raise exception 'Não é possível enviar a solicitação a este perfil.' using errcode = 'P0001';
  end if;
  if char_length(v_msg) > 1000 then raise exception 'A mensagem pode ter até 1.000 letras.' using errcode = 'P0001'; end if;
  if v_msg is not null and public.parece_venda_de_animal(v_msg) then raise exception 'Venda de animais não é permitida no Abanô.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('parcerias:' || e.id::text, 0));
  if exists (select 1 from public.parcerias where empresa = e.id and influenciador = p_influenciador and status in ('enviada', 'aceita', 'negociando')) then
    raise exception 'Vocês já têm uma solicitação aberta. Acompanhe em Minhas parcerias.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.parcerias where empresa = e.id and influenciador = p_influenciador and status = 'recusada' and respondido_em > now() - interval '30 days') then
    raise exception 'Este criador recusou um contato recente. Você poderá tentar de novo depois de 30 dias.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.parcerias where empresa = e.id and criado_em > now() - interval '1 day') >= 20 then
    raise exception 'Limite de 20 solicitações por dia atingido. Tente amanhã.' using errcode = 'P0001';
  end if;
  insert into public.parcerias (empresa, influenciador, mensagem) values (e.id, p_influenciador, v_msg) returning * into p;
  perform public._aviso_parceria(p_influenciador, v_eu, 'parceria_pedido', p.id, e.nome);
  return p;
end $$;

-- Empresa desiste antes da resposta
create or replace function public.parceria_cancelar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.parcerias p set status = 'cancelada', encerrado_em = now()
   where p.id = p_id and p.status = 'enviada'
     and exists (select 1 from public.empresas e where e.id = p.empresa and e.dono = auth.uid());
  if not found then raise exception 'Solicitação não encontrada ou já respondida.' using errcode = 'P0001'; end if;
end $$;

-- Criador aceita ou recusa. Ao aceitar, abre a conversa e (se autorizar) libera o contato.
create or replace function public.parceria_responder(p_id uuid, p_aceitar boolean, p_liberar_contato boolean default false) returns public.parcerias
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); p public.parcerias; e public.empresas; v_conversa uuid; v_tem_contato boolean;
begin
  select * into p from public.parcerias where id = p_id and influenciador = v_eu for update;
  if p.id is null then raise exception 'Solicitação não encontrada.' using errcode = 'P0001'; end if;
  if p.status <> 'enviada' then raise exception 'Esta solicitação já foi respondida.' using errcode = 'P0001'; end if;
  select * into e from public.empresas where id = p.empresa;
  if not p_aceitar then
    update public.parcerias set status = 'recusada', respondido_em = now(), encerrado_em = now() where id = p.id returning * into p;
    perform public._aviso_parceria(e.dono, v_eu, 'parceria_recusada', p.id, (select nome_criador from public.influenciadores where perfil = v_eu));
    return p;
  end if;
  if e.status <> 'verificada' then raise exception 'Esta empresa não está verificada no momento.' using errcode = 'P0001'; end if;
  select exists (select 1 from public.influenciador_contatos c where c.perfil = v_eu and (c.email is not null or c.whatsapp is not null or c.instagram is not null))
    into v_tem_contato;
  -- Conversa privada nas Mensagens (reaproveita a conversa se já existir)
  insert into public.conversas (pessoa_a, pessoa_b, criada_por)
  values (least(v_eu, e.dono), greatest(v_eu, e.dono), v_eu)
  on conflict (pessoa_a, pessoa_b) do update set ultima_em = now()
  returning id into v_conversa;
  update public.parcerias
     set status = 'aceita', respondido_em = now(), conversa = v_conversa,
         contato_autorizado = coalesce(p_liberar_contato, false) and v_tem_contato,
         contato_liberado_em = case when coalesce(p_liberar_contato, false) and v_tem_contato then now() end
   where id = p.id returning * into p;
  perform public._aviso_parceria(e.dono, v_eu, 'parceria_aceita', p.id, (select nome_criador from public.influenciadores where perfil = v_eu));
  return p;
end $$;

-- Criador libera ou revoga o contato para uma parceria já aceita
create or replace function public.parceria_liberar_contato(p_id uuid, p_liberar boolean) returns public.parcerias
language plpgsql security definer set search_path = public as $$
declare p public.parcerias;
begin
  if p_liberar and not exists (select 1 from public.influenciador_contatos c where c.perfil = auth.uid() and (c.email is not null or c.whatsapp is not null or c.instagram is not null)) then
    raise exception 'Cadastre seu contato comercial no seu perfil de Pet Influencer primeiro.' using errcode = 'P0001';
  end if;
  update public.parcerias
     set contato_autorizado = p_liberar,
         contato_liberado_em = case when p_liberar then coalesce(contato_liberado_em, now()) else contato_liberado_em end,
         contato_revogado_em = case when p_liberar then null else now() end
   where id = p_id and influenciador = auth.uid() and status in ('aceita', 'negociando', 'fechada', 'nao_concretizada')
  returning * into p;
  if p.id is null then raise exception 'Solicitação não encontrada.' using errcode = 'P0001'; end if;
  return p;
end $$;

-- Empresa lê o contato liberado (fica registrado). Só para ESTA parceria.
create or replace function public.parceria_contato(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.parcerias; c public.influenciador_contatos;
begin
  select pa.* into p from public.parcerias pa join public.empresas e on e.id = pa.empresa
   where pa.id = p_id and e.dono = auth.uid() and e.status = 'verificada';
  if p.id is null then raise exception 'Solicitação não encontrada.' using errcode = 'P0001'; end if;
  if p.status not in ('aceita', 'negociando', 'fechada') or not p.contato_autorizado then
    raise exception 'O criador não liberou o contato para esta solicitação.' using errcode = 'P0001';
  end if;
  select * into c from public.influenciador_contatos where perfil = p.influenciador;
  insert into public.parcerias_acessos (parceria, quem) values (p.id, auth.uid());
  return jsonb_build_object('email', c.email, 'whatsapp', c.whatsapp, 'instagram', c.instagram);
end $$;

-- "Vocês fecharam uma parceria através da Abanô?" (sem valores, sem contrato)
create or replace function public.parceria_confirmar(p_id uuid, p_resposta text) returns public.parcerias
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); p public.parcerias; v_empresa boolean; v_e text; v_c text; v_status text;
begin
  if p_resposta not in ('fechada', 'nao', 'conversando') then raise exception 'Resposta inválida.' using errcode = 'P0001'; end if;
  select pa.* into p from public.parcerias pa join public.empresas e on e.id = pa.empresa
   where pa.id = p_id and (pa.influenciador = v_eu or e.dono = v_eu) for update of pa;
  if p.id is null then raise exception 'Solicitação não encontrada.' using errcode = 'P0001'; end if;
  if p.status not in ('aceita', 'negociando', 'fechada', 'nao_concretizada') then raise exception 'Esta solicitação não foi aceita.' using errcode = 'P0001'; end if;
  select exists (select 1 from public.empresas e where e.id = p.empresa and e.dono = v_eu) into v_empresa;
  v_e := case when v_empresa then p_resposta else p.resposta_empresa end;
  v_c := case when v_empresa then p.resposta_criador else p_resposta end;
  v_status := case
    when v_e = 'fechada' and v_c = 'fechada' then 'fechada'
    when v_e = 'nao' or v_c = 'nao' then 'nao_concretizada'
    else 'negociando' end;
  update public.parcerias
     set resposta_empresa = v_e, resposta_criador = v_c, status = v_status,
         encerrado_em = case when v_status in ('fechada', 'nao_concretizada') then coalesce(encerrado_em, now()) else null end
   where id = p.id returning * into p;
  return p;
end $$;

-- Lembrete de confirmação: 7 dias depois do aceite, um aviso para os dois lados.
-- Chamado pela página quando alguém entra (o site não tem agendador).
create or replace function public.parcerias_lembrar() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select pa.id, pa.influenciador, e.dono, e.nome as empresa_nome, i.nome_criador
             from public.parcerias pa join public.empresas e on e.id = pa.empresa join public.influenciadores i on i.perfil = pa.influenciador
            where pa.status in ('aceita', 'negociando') and pa.lembrete_em is null and pa.respondido_em < now() - interval '7 days'
              and (pa.influenciador = auth.uid() or e.dono = auth.uid())
            for update of pa skip locked
  loop
    update public.parcerias set lembrete_em = now() where id = r.id;
    perform public._aviso_parceria(r.influenciador, r.dono, 'parceria_confirmar', r.id, r.empresa_nome);
    perform public._aviso_parceria(r.dono, r.influenciador, 'parceria_confirmar', r.id, r.nome_criador);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Lista das minhas parcerias (dos dois lados), com o cartão da empresa e do criador
create or replace function public.minhas_parcerias()
returns table (id uuid, codigo text, papel text, status text, mensagem text, criado_em timestamptz, respondido_em timestamptz,
               contato_autorizado boolean, contato_liberado_em timestamptz, conversa uuid,
               resposta_empresa text, resposta_criador text,
               empresa_id uuid, empresa_nome text, empresa_logo text, empresa_segmento text, empresa_apresentacao text,
               empresa_cidade text, empresa_estado text, empresa_site text, empresa_instagram text, empresa_responsavel text,
               criador uuid, criador_nome text, criador_usuario text, criador_pet text, criador_foto text)
language sql stable security definer set search_path = public as $$
  select pa.id, pa.codigo, case when pa.influenciador = auth.uid() then 'criador' else 'empresa' end, pa.status, pa.mensagem,
         pa.criado_em, pa.respondido_em, pa.contato_autorizado, pa.contato_liberado_em, pa.conversa,
         pa.resposta_empresa, pa.resposta_criador,
         e.id, e.nome, e.logo, e.segmento, e.apresentacao, e.cidade, e.estado, e.site, e.instagram,
         case when e.mostrar_responsavel or e.dono = auth.uid() then e.responsavel end,
         i.perfil, i.nome_criador, pf.usuario, i.nome_pet, coalesce(i.foto_destaque, pf.foto_url)
    from public.parcerias pa
    join public.empresas e on e.id = pa.empresa
    join public.influenciadores i on i.perfil = pa.influenciador
    join public.perfis pf on pf.id = i.perfil
   where pa.influenciador = auth.uid() or e.dono = auth.uid()
   order by pa.criado_em desc
   limit 300;
$$;

-- Painel da administração: todas as solicitações (sem contatos)
create or replace function public.parcerias_admin()
returns table (id uuid, codigo text, status text, criado_em timestamptz, respondido_em timestamptz, contato_liberado_em timestamptz,
               encerrado_em timestamptz, resposta_empresa text, resposta_criador text, contato_autorizado boolean, conversa uuid, acessos int,
               empresa_id uuid, empresa_nome text, empresa_cidade text, empresa_estado text,
               criador uuid, criador_nome text, criador_usuario text, criador_cidade text, criador_estado text, denuncias int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return query
  select pa.id, pa.codigo, pa.status, pa.criado_em, pa.respondido_em, pa.contato_liberado_em, pa.encerrado_em,
         pa.resposta_empresa, pa.resposta_criador, pa.contato_autorizado, pa.conversa,
         (select count(*)::int from public.parcerias_acessos a where a.parceria = pa.id),
         e.id, e.nome, e.cidade, e.estado, i.perfil, i.nome_criador, pf.usuario, i.cidade, i.estado,
         (select count(*)::int from public.denuncias d where d.alvo_tipo = 'perfil'
            and ((d.denunciante = e.dono and d.perfil = i.perfil) or (d.denunciante = i.perfil and d.perfil = e.dono)))
    from public.parcerias pa
    join public.empresas e on e.id = pa.empresa
    join public.influenciadores i on i.perfil = pa.influenciador
    join public.perfis pf on pf.id = i.perfil
   order by pa.criado_em desc
   limit 2000;
end $$;

-- Administração lê uma conversa SÓ se houver denúncia entre as duas pessoas. Fica registrado.
create or replace function public.admin_ver_conversa(p_conversa uuid, p_justificativa text)
returns table (id bigint, autor uuid, autor_nome text, texto text, criado_em timestamptz)
language plpgsql security definer set search_path = public as $$
declare c public.conversas;
begin
  if not public.eh_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_justificativa, ''))) < 10 then raise exception 'Escreva a justificativa (pelo menos 10 letras).' using errcode = 'P0001'; end if;
  select * into c from public.conversas where conversas.id = p_conversa;
  if c.id is null then raise exception 'Conversa não encontrada.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.denuncias d where d.alvo_tipo = 'perfil'
                  and ((d.denunciante = c.pessoa_a and d.perfil = c.pessoa_b) or (d.denunciante = c.pessoa_b and d.perfil = c.pessoa_a))) then
    raise exception 'Só é possível ler uma conversa quando há denúncia entre as duas pessoas.' using errcode = 'P0001';
  end if;
  insert into public.acessos_admin_conversas (conversa, admin, justificativa) values (c.id, auth.uid(), btrim(p_justificativa));
  return query select m.id, m.autor, p.nome, m.texto, m.criado_em
    from public.mensagens m join public.perfis p on p.id = m.autor
   where m.conversa = c.id order by m.id limit 500;
end $$;

revoke all on function public.parceria_solicitar(uuid, text) from public, anon;
revoke all on function public.parceria_cancelar(uuid) from public, anon;
revoke all on function public.parceria_responder(uuid, boolean, boolean) from public, anon;
revoke all on function public.parceria_liberar_contato(uuid, boolean) from public, anon;
revoke all on function public.parceria_contato(uuid) from public, anon;
revoke all on function public.parceria_confirmar(uuid, text) from public, anon;
revoke all on function public.parcerias_lembrar() from public, anon;
revoke all on function public.minhas_parcerias() from public, anon;
revoke all on function public.parcerias_admin() from public, anon;
revoke all on function public.admin_ver_conversa(uuid, text) from public, anon;
grant execute on function public.parceria_solicitar(uuid, text) to authenticated;
grant execute on function public.parceria_cancelar(uuid) to authenticated;
grant execute on function public.parceria_responder(uuid, boolean, boolean) to authenticated;
grant execute on function public.parceria_liberar_contato(uuid, boolean) to authenticated;
grant execute on function public.parceria_contato(uuid) to authenticated;
grant execute on function public.parceria_confirmar(uuid, text) to authenticated;
grant execute on function public.parcerias_lembrar() to authenticated;
grant execute on function public.minhas_parcerias() to authenticated;
grant execute on function public.parcerias_admin() to authenticated;
grant execute on function public.admin_ver_conversa(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- ---------- Conferência: tudo deve mostrar "ok" ----------
select 'empresas' as item, case when to_regclass('public.empresas') is not null then 'ok' else 'FALTA' end as situacao
union all select 'parcerias', case when to_regclass('public.parcerias') is not null then 'ok' else 'FALTA' end
union all select 'histórico', case when to_regclass('public.parcerias_historico') is not null then 'ok' else 'FALTA' end
union all select 'acessos', case when to_regclass('public.parcerias_acessos') is not null then 'ok' else 'FALTA' end
union all select 'funções', case when exists (select 1 from pg_proc where proname = 'parceria_solicitar') and exists (select 1 from pg_proc where proname = 'minhas_parcerias') then 'ok' else 'FALTA' end
union all select 'contato nunca público', case when not exists (select 1 from public.influenciador_contatos where publico) then 'ok' else 'FALTA' end;
