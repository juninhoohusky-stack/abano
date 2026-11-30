-- =========================================================
-- Abanô — Avisos no celular (aplicativo instalável).
-- Guarda os aparelhos que pediram avisos, monta a fila e chama a
-- função "enviar-avisos" (supabase/functions/enviar-avisos/index.ts).
-- Nenhuma chave precisa ser colada: a senha entre o banco e a função e
-- as chaves de envio são criadas sozinhas e ficam no Vault.
-- Como usar: cole no SQL Editor e clique em "Run". Pode rodar de novo.
-- Precisa ter rodado antes: marcacoes.sql (e os anteriores) e emails.sql.
-- Passo a passo: supabase/aplicativo.md
-- =========================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- ---------- 1. Tabelas (ninguém acessa direto: só pelas funções abaixo) ----------
create table if not exists public.push_config (
  id       int primary key default 1 check (id = 1),
  url      text not null,
  publica  text
);
insert into public.push_config (id, url) values (1, 'https://igpwzidpiypzukmnskdb.supabase.co/functions/v1/enviar-avisos')
on conflict (id) do nothing;

create table if not exists public.push_inscricoes (
  id         bigint generated always as identity primary key,
  usuario    uuid not null references public.perfis (id) on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  criado_em  timestamptz not null default now(),
  visto_em   timestamptz not null default now()
);
create index if not exists push_inscricoes_usuario on public.push_inscricoes (usuario);

create table if not exists public.push_prefs (
  usuario    uuid primary key references public.perfis (id) on delete cascade,
  interacoes boolean not null default true,   -- comentários, respostas, marcações, convites, adoção
  mensagens  boolean not null default true,
  curtidas   boolean not null default true,   -- curtidas e novos seguidores
  clubes     boolean not null default true    -- resumo diário
);

create table if not exists public.push_fila (
  id           bigint generated always as identity primary key,
  para         uuid not null references public.perfis (id) on delete cascade,
  chave        text not null,
  tipo         text not null,
  notificacao  bigint references public.notificacoes (id) on delete cascade,
  mensagem     bigint references public.mensagens (id) on delete cascade,
  dados        jsonb,
  enviar_em    timestamptz not null default now(),
  desde        timestamptz not null default now(),
  tentativas   int not null default 0,
  reservado_em timestamptz,
  unique (para, chave)
);
create index if not exists push_fila_hora on public.push_fila (enviar_em);

alter table public.push_config     enable row level security;
alter table public.push_inscricoes enable row level security;
alter table public.push_prefs      enable row level security;
alter table public.push_fila       enable row level security;
revoke all on public.push_config, public.push_inscricoes, public.push_prefs, public.push_fila from public, anon, authenticated;

-- Senha que só o banco e a função conhecem
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'push_segredo') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'push_segredo', 'Abanô: senha entre o banco e a função enviar-avisos');
  end if;
end $$;

-- ---------- 2. Regras de horário ----------
-- Curtidas, seguidores e resumo não tocam entre 22h e 8h (horário de Brasília)
create or replace function public._push_fora_da_noite(p timestamptz) returns timestamptz
language sql immutable as $$
  select case
    when extract(hour from l) >= 22 then (date_trunc('day', l) + interval '1 day 8 hours') at time zone 'America/Sao_Paulo'
    when extract(hour from l) < 8   then (date_trunc('day', l) + interval '8 hours') at time zone 'America/Sao_Paulo'
    else p end
  from (select p at time zone 'America/Sao_Paulo' as l) x;
$$;

create or replace function public._push_quer(p_usuario uuid, p_tipo text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.push_inscricoes where usuario = p_usuario)
     and coalesce((select case
           when p_tipo = 'mensagem' then mensagens
           when p_tipo in ('curtida', 'curtida_comentario', 'seguidor') then curtidas
           when p_tipo = 'clubes' then clubes
           else interacoes end
         from public.push_prefs where usuario = p_usuario), true);
$$;
revoke all on function public._push_quer(uuid, text) from public, anon, authenticated;

-- ---------- 3. Entrar na fila (nunca impede a curtida, o comentário ou a mensagem) ----------
create or replace function public._push_notificacao() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_curtida boolean := new.tipo in ('curtida', 'curtida_comentario');
begin
  if not public._push_quer(new.para, new.tipo) then return null; end if;
  insert into public.push_fila (para, chave, tipo, notificacao, dados, enviar_em, desde)
  values (new.para,
          case when v_curtida then new.tipo || ':' || coalesce(new.comentario, new.post)::text
               when new.tipo = 'seguidor' then 'seguidor' else 'n:' || new.id end,
          new.tipo,
          case when v_curtida or new.tipo = 'seguidor' then null else new.id end,
          jsonb_build_object('post', new.post, 'comentario', new.comentario),
          case when v_curtida or new.tipo = 'seguidor' then public._push_fora_da_noite(now() + interval '10 minutes') else now() end,
          new.criado_em)
  on conflict (para, chave) do nothing;
  return null;
exception when others then
  raise warning 'Abanô: aviso no celular não criado: %', sqlerrm;
  return null;
end $$;
drop trigger if exists notificacoes_push on public.notificacoes;
create trigger notificacoes_push after insert on public.notificacoes for each row execute function public._push_notificacao();

create or replace function public._push_mensagem() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_para uuid;
begin
  select case when pessoa_a = new.autor then pessoa_b else pessoa_a end into v_para from public.conversas where id = new.conversa;
  if v_para is null or not public._push_quer(v_para, 'mensagem') then return null; end if;
  insert into public.push_fila (para, chave, tipo, mensagem) values (v_para, 'msg:' || new.conversa, 'mensagem', new.id)
  on conflict (para, chave) do nothing;
  return null;
exception when others then
  raise warning 'Abanô: aviso de mensagem no celular não criado: %', sqlerrm;
  return null;
end $$;
drop trigger if exists mensagens_push on public.mensagens;
create trigger mensagens_push after insert on public.mensagens for each row execute function public._push_mensagem();

-- Resumo diário: no máximo um por pessoa, só se houver novidade nos clubes dela
create or replace function public.push_resumo_clubes() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.push_fila (para, chave, tipo, dados)
  select x.usuario, 'clubes', 'clubes', jsonb_build_object('total', sum(x.n), 'clubes', count(*), 'clube', min(x.clube), 'nome', min(c.nome))
    from (select m.usuario, p.clube, count(*) as n
            from public.clube_membros m
            join public.posts p on p.clube = m.clube and not p.removido and p.autor <> m.usuario and p.criado_em > now() - interval '1 day'
           where public._push_quer(m.usuario, 'clubes') and public.perfil_ativo(p.autor)
             and not exists (select 1 from public.bloqueios b where (b.bloqueador = m.usuario and b.bloqueado = p.autor) or (b.bloqueador = p.autor and b.bloqueado = m.usuario))
           group by m.usuario, p.clube) x
    join public.clubes c on c.id = x.clube
   group by x.usuario
  on conflict (para, chave) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.push_resumo_clubes() from public, anon, authenticated;

-- ---------- 4. O texto do aviso, montado só na hora de enviar ----------
-- Assim, o que foi apagado, lido, bloqueado ou moderado nesse meio-tempo não é enviado.
-- O texto das mensagens privadas nunca vai no aviso.
create or replace function public._push_texto(f public.push_fila) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n record; v_nome text; v_total int; v_corpo text; v_url text; v_trecho text; v_titulo text := 'Abanô';
        v_post uuid := (f.dados ->> 'post')::uuid; v_coment uuid := (f.dados ->> 'comentario')::uuid;
begin
  if not public.perfil_ativo(f.para) then return null; end if;

  if f.tipo = 'teste' then
    return jsonb_build_object('titulo', 'Avisos ligados! 🐾', 'corpo', 'É assim que o Abanô vai avisar você.', 'url', '/comunidade/?v=notificacoes', 'tag', 'teste');
  end if;

  if not public._push_quer(f.para, f.tipo) then return null; end if;

  if f.tipo = 'clubes' then
    v_total := (f.dados ->> 'total')::int;
    if (f.dados ->> 'clubes')::int = 1 then
      return jsonb_build_object('titulo', 'Novidades no clube ' || (f.dados ->> 'nome'),
        'corpo', case when v_total = 1 then '1 publicação nova hoje.' else v_total || ' publicações novas hoje.' end || ' Vem ver! 🐾',
        'url', '/comunidade/?c=' || (f.dados ->> 'clube'), 'tag', 'clubes');
    end if;
    return jsonb_build_object('titulo', 'Novidades nos seus clubes', 'corpo', v_total || ' publicações novas hoje. Vem ver! 🐾', 'url', '/comunidade/', 'tag', 'clubes');
  end if;

  if f.tipo = 'mensagem' then
    select m.conversa, m.autor, p.nome into n from public.mensagens m join public.perfis p on p.id = m.autor
     where m.id = f.mensagem
       and exists (select 1 from public.mensagens x where x.conversa = m.conversa and x.autor = m.autor and not x.lida)
       and public.perfil_ativo(m.autor)
       and not exists (select 1 from public.conversas_silenciadas s where s.conversa = m.conversa and s.usuario = f.para)
       and not exists (select 1 from public.bloqueios b where (b.bloqueador = f.para and b.bloqueado = m.autor) or (b.bloqueador = m.autor and b.bloqueado = f.para));
    if not found then return null; end if;
    return jsonb_build_object('titulo', n.nome, 'corpo', 'Mandou uma mensagem para você.', 'url', '/comunidade/?v=mensagens&conversa=' || n.conversa, 'tag', 'msg-' || n.conversa);
  end if;

  if v_post is not null and not exists (select 1 from public.posts where id = v_post and not removido) then return null; end if;
  if v_coment is not null and not exists (select 1 from public.comentarios where id = v_coment and not removido) then return null; end if;

  -- Curtidas e seguidores juntos em um aviso só
  if f.tipo in ('curtida', 'curtida_comentario', 'seguidor') then
    select count(distinct x.de)::int, (array_agg(p.nome order by x.criado_em desc))[1], (array_agg(p.usuario order by x.criado_em desc))[1]
      into v_total, v_nome, v_trecho
      from public.notificacoes x join public.perfis p on p.id = x.de
     where x.para = f.para and x.tipo = f.tipo and not x.lida and x.criado_em >= f.desde and public.perfil_ativo(x.de)
       and (f.tipo = 'seguidor' or (x.post is not distinct from v_post and x.comentario is not distinct from v_coment))
       and not exists (select 1 from public.bloqueios b where (b.bloqueador = f.para and b.bloqueado = x.de) or (b.bloqueador = x.de and b.bloqueado = f.para));
    if v_total = 0 then return null; end if;
    if v_total = 1 then
      v_corpo := v_nome || case f.tipo when 'curtida' then ' curtiu sua publicação.' when 'curtida_comentario' then ' curtiu seu comentário.' else ' começou a seguir você.' end;
    else
      v_corpo := v_nome || ' e mais ' || case when v_total = 2 then '1 pessoa' else (v_total - 1) || ' pessoas' end
              || case f.tipo when 'curtida' then ' curtiram sua publicação.' when 'curtida_comentario' then ' curtiram seu comentário.' else ' começaram a seguir você.' end;
    end if;
    v_url := case when f.tipo <> 'seguidor' then '/comunidade/?p=' || v_post || case when v_coment is not null then '#comentarios' else '' end
                  when v_total = 1 then '/comunidade/?u=' || v_trecho else '/comunidade/?v=notificacoes' end;
    return jsonb_build_object('titulo', v_titulo, 'corpo', v_corpo, 'url', v_url, 'tag', f.chave);
  end if;

  select x.*, p.nome as de_nome, left(c.texto, 110) as trecho, cl.nome as clube_nome, o.nome as org_nome
    into n
    from public.notificacoes x
    join public.perfis p on p.id = x.de
    left join public.comentarios c on c.id = x.comentario
    left join public.clubes cl on cl.id = x.clube
    left join public.organizacoes o on o.dono = x.de
   where x.id = f.notificacao and not x.lida and public.perfil_ativo(x.de)
     and not exists (select 1 from public.bloqueios b where (b.bloqueador = f.para and b.bloqueado = x.de) or (b.bloqueador = x.de and b.bloqueado = f.para))
   limit 1;
  if not found then return null; end if;

  v_nome := n.de_nome; v_trecho := case when n.trecho is not null then ': “' || n.trecho || '”' else '.' end;
  v_url := '/comunidade/?p=' || n.post || case when n.tipo = 'mencao' then '&marcado=1' else '' end || case when n.comentario is not null then '#comentarios' else '' end;
  v_corpo := case n.tipo
    when 'comentario'       then v_nome || ' comentou na sua publicação' || v_trecho
    when 'resposta'         then v_nome || ' respondeu seu comentário' || v_trecho
    when 'mencao'           then v_nome || case when n.comentario is not null then ' marcou você em um comentário' || v_trecho else ' marcou você em uma publicação.' end
    when 'convite_clube'    then v_nome || ' convidou você para o clube ' || coalesce(n.clube_nome, 'da Comunidade') || '.'
    when 'boas_vindas'      then v_nome || ' deu as boas-vindas a você na Comunidade 🐾'
    when 'pedido_adocao'    then 'Chegou um pedido de adoção para ' || coalesce(n.pet_nome, 'um dos seus pets') || '.'
    when 'pedido_aceito'    then coalesce(n.org_nome, v_nome) || ' aceitou seu pedido para adotar ' || coalesce(n.pet_nome, 'o pet') || '!'
    when 'adocao_concluida' then coalesce(n.org_nome, v_nome) || ' concluiu a adoção de ' || coalesce(n.pet_nome, 'seu novo pet') || ' 🎉'
    else 'Você tem um aviso novo na Comunidade.' end;
  v_url := case n.tipo
    when 'convite_clube'    then '/comunidade/?c=' || n.clube
    when 'pedido_adocao'    then '/ong.html#pedidos'
    when 'pedido_aceito'    then '/adocao.html?v=pedidos'
    when 'adocao_concluida' then '/adocao.html?v=pedidos&compartilhar=' || n.pedido
    else v_url end;
  return jsonb_build_object('titulo', v_titulo, 'corpo', v_corpo, 'url', coalesce(v_url, '/comunidade/?v=notificacoes'), 'tag', f.chave);
end $$;
revoke all on function public._push_texto(public.push_fila) from public, anon, authenticated;

-- ---------- 5. Funções usadas só pelo servidor (service_role) ----------
create or replace function public.push_chaves() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object(
    'segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'push_segredo'),
    'privada', (select decrypted_secret from vault.decrypted_secrets where name = 'push_privada'),
    'publica', (select publica from public.push_config where id = 1));
$$;

-- Guarda as chaves na primeira vez; depois disso elas não mudam
create or replace function public.push_guardar_chaves(p_publica text, p_privada text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('push_chaves', 0));
  if exists (select 1 from vault.secrets where name = 'push_privada') then return; end if;
  perform vault.create_secret(p_privada, 'push_privada', 'Abanô: chave de envio dos avisos no celular');
  update public.push_config set publica = p_publica where id = 1;
end $$;

create or replace function public.push_pegar(p_limite int default 100) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f public.push_fila; t jsonb; i jsonb; r jsonb := '[]';
begin
  for f in select * from public.push_fila
            where enviar_em <= now() and (reservado_em is null or reservado_em < now() - interval '5 minutes')
            order by enviar_em limit least(p_limite, 200) for update skip locked
  loop
    t := case when f.tentativas >= 4 or f.enviar_em < now() - interval '1 day' then null else public._push_texto(f) end;
    select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) into i
      from public.push_inscricoes s
     where s.usuario = f.para and (f.tipo <> 'teste' or s.endpoint = f.dados ->> 'endpoint');
    if t is null or i is null then
      delete from public.push_fila where id = f.id;
    else
      update public.push_fila set reservado_em = now(), tentativas = tentativas + 1 where id = f.id;
      r := r || jsonb_build_array(jsonb_build_object('fila', f.id, 'aviso', t, 'aparelhos', i));
    end if;
  end loop;
  return r;
end $$;

create or replace function public.push_concluir(p_ok bigint[], p_falha bigint[], p_mortos bigint[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.push_inscricoes where id = any (coalesce(p_mortos, '{}'));
  delete from public.push_fila where id = any (coalesce(p_ok, '{}'));
  update public.push_fila set reservado_em = null, enviar_em = now() + interval '3 minutes' * tentativas where id = any (coalesce(p_falha, '{}'));
end $$;

revoke all on function public.push_chaves() from public, anon, authenticated;
revoke all on function public.push_guardar_chaves(text, text) from public, anon, authenticated;
revoke all on function public.push_pegar(int) from public, anon, authenticated;
revoke all on function public.push_concluir(bigint[], bigint[], bigint[]) from public, anon, authenticated;
grant execute on function public.push_chaves() to service_role;
grant execute on function public.push_guardar_chaves(text, text) to service_role;
grant execute on function public.push_pegar(int) to service_role;
grant execute on function public.push_concluir(bigint[], bigint[], bigint[]) to service_role;

-- ---------- 6. Funções usadas pelo site (só para quem está logado) ----------
create or replace function public.push_estado(p_endpoint text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'publica', (select publica from public.push_config where id = 1),
    'ligado', exists (select 1 from public.push_inscricoes where endpoint = p_endpoint and usuario = auth.uid()),
    'interacoes', coalesce(p.interacoes, true), 'mensagens', coalesce(p.mensagens, true),
    'curtidas', coalesce(p.curtidas, true), 'clubes', coalesce(p.clubes, true))
  from (select 1) u left join public.push_prefs p on p.usuario = auth.uid();
$$;

create or replace function public.push_inscrever(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid();
begin
  if v_eu is null or not public.perfil_ativo(v_eu) then raise exception 'Entre na sua conta para ligar os avisos.' using errcode = '42501'; end if;
  -- Só os servidores oficiais de aviso do Google, Mozilla, Apple e Microsoft
  if char_length(coalesce(p_endpoint, '')) > 1000
     or coalesce(p_endpoint, '') !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]+$'
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{87}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Este navegador não é compatível com os avisos.' using errcode = 'P0001';
  end if;
  insert into public.push_inscricoes (usuario, endpoint, p256dh, auth) values (v_eu, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set usuario = v_eu, p256dh = excluded.p256dh, auth = excluded.auth, visto_em = now();
  -- Até 8 aparelhos por pessoa: os mais antigos saem
  delete from public.push_inscricoes where id in (
    select id from public.push_inscricoes where usuario = v_eu order by visto_em desc, id desc offset 8);
end $$;

create or replace function public.push_sair(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_inscricoes where endpoint = p_endpoint and usuario = auth.uid();
$$;

create or replace function public.push_preferencias(p_interacoes boolean, p_mensagens boolean, p_curtidas boolean, p_clubes boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  insert into public.push_prefs values (auth.uid(), p_interacoes, p_mensagens, p_curtidas, p_clubes)
  on conflict (usuario) do update set interacoes = excluded.interacoes, mensagens = excluded.mensagens, curtidas = excluded.curtidas, clubes = excluded.clubes;
end $$;

-- Aviso de teste, só para o aparelho da própria pessoa
create or replace function public.push_testar(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.push_inscricoes where endpoint = p_endpoint and usuario = auth.uid()) then
    raise exception 'Ligue os avisos neste aparelho primeiro.' using errcode = 'P0001';
  end if;
  insert into public.push_fila (para, chave, tipo, dados) values (auth.uid(), 'teste', 'teste', jsonb_build_object('endpoint', p_endpoint))
  on conflict (para, chave) do nothing;
end $$;

revoke all on function public.push_estado(text) from public, anon;
revoke all on function public.push_inscrever(text, text, text) from public, anon;
revoke all on function public.push_sair(text) from public, anon;
revoke all on function public.push_preferencias(boolean, boolean, boolean, boolean) from public, anon;
revoke all on function public.push_testar(text) from public, anon;
grant execute on function public.push_estado(text) to authenticated;
grant execute on function public.push_inscrever(text, text, text) to authenticated;
grant execute on function public.push_sair(text) to authenticated;
grant execute on function public.push_preferencias(boolean, boolean, boolean, boolean) to authenticated;
grant execute on function public.push_testar(text) to authenticated;

-- ---------- 7. Relógio: a cada minuto, só chama a função se houver o que enviar ----------
create or replace function public.push_disparar() returns text
language plpgsql security definer set search_path = public as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.publica is not null and not exists (
       select 1 from public.push_fila where enviar_em <= now() and (reservado_em is null or reservado_em < now() - interval '5 minutes')) then
    return 'nada para enviar';
  end if;
  perform net.http_post(url := c.url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-abano-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'push_segredo')));
  return 'chamado';
end $$;
revoke all on function public.push_disparar() from public, anon, authenticated;

-- Aparelhos sem uso há 180 dias saem
create or replace function public.push_limpar() returns void
language sql security definer set search_path = public as $$
  delete from public.push_inscricoes where visto_em < now() - interval '180 days';
$$;
revoke all on function public.push_limpar() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('abano-push', 'abano-push-resumo', 'abano-push-limpar');
select cron.schedule('abano-push', '* * * * *', 'select public.push_disparar()');
select cron.schedule('abano-push-resumo', '0 21 * * *', 'select public.push_resumo_clubes()');   -- 18h de Brasília
select cron.schedule('abano-push-limpar', '50 7 * * *', 'select public.push_limpar()');

notify pgrst, 'reload schema';

-- ---------- Conferência: tudo deve mostrar "ok" ----------
-- "chaves de envio" só fica ok cerca de 1 minuto depois de publicar a função enviar-avisos.
select 'fila dos avisos' as item, case when exists (select 1 from pg_trigger where tgname = 'notificacoes_push') then 'ok' else 'FALTA' end as situacao
union all select 'mensagens', case when exists (select 1 from pg_trigger where tgname = 'mensagens_push') then 'ok' else 'FALTA' end
union all select 'relógio', case when (select count(*) from cron.job where jobname like 'abano-push%') = 3 then 'ok' else 'FALTA' end
union all select 'chaves de envio', case when (select publica from public.push_config where id = 1) is not null then 'ok' else 'AGUARDANDO A FUNÇÃO' end;
