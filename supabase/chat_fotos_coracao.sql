-- =========================================================
-- Abanô — Chat: enviar foto na conversa e curtir mensagem (coração)
-- Como usar: copie em texto puro, cole no SQL Editor e clique em "Run".
-- Pode rodar de novo. Precisa ter rodado antes: clubes_chat_adocao.sql
-- e destaques_adocao_pessoas.sql. Não cria nenhum dado de exemplo.
-- =========================================================

-- ---------- 1. Foto na mensagem ----------
-- A foto fica na pasta do próprio autor no armazenamento "fotos"
-- (nome sorteado, começando com "conversa-"). Mensagem só com foto
-- guarda o texto "📷 Foto", para a prévia da caixa de entrada e os avisos.
alter table public.mensagens add column if not exists foto_url text;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.mensagens'::regclass and conname = 'mensagens_foto_url_check') then
    alter table public.mensagens add constraint mensagens_foto_url_check check (foto_url is null or char_length(foto_url) <= 300);
  end if;
end $$;

drop function if exists public.enviar_mensagem(uuid, text);
drop function if exists public.enviar_mensagem(uuid, text, text);
create function public.enviar_mensagem(p_conversa uuid, p_texto text, p_foto text default null) returns public.mensagens
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); c public.conversas; v_outro uuid; m public.mensagens;
        v_texto text := btrim(coalesce(p_texto, '')); v_foto text := nullif(btrim(coalesce(p_foto, '')), '');
        v_prefixo text;
begin
  select * into c from public.conversas where id = p_conversa and v_eu in (pessoa_a, pessoa_b);
  if c.id is null then raise exception 'Conversa não encontrada.' using errcode = 'P0001'; end if;
  v_outro := case when c.pessoa_a = v_eu then c.pessoa_b else c.pessoa_a end;
  if not public.perfil_ativo(v_eu) or not public.perfil_ativo(v_outro) then raise exception 'Não é possível enviar mensagens para este perfil.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.bloqueios where (bloqueador = v_eu and bloqueado = v_outro) or (bloqueador = v_outro and bloqueado = v_eu)) then
    raise exception 'Não é possível conversar com este perfil.' using errcode = 'P0001';
  end if;
  if v_foto is not null then
    v_prefixo := 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || v_eu::text || '/conversa-';
    if left(v_foto, char_length(v_prefixo)) <> v_prefixo or char_length(v_foto) > 300 then raise exception 'Foto inválida.' using errcode = 'P0001'; end if;
    if v_texto = '' then v_texto := '📷 Foto'; end if;
  end if;
  if char_length(v_texto) not between 1 and 2000 then raise exception 'Escreva uma mensagem de até 2.000 letras.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mensagens:' || v_eu::text, 0));
  if (select count(*) from public.mensagens where autor = v_eu and criado_em > now() - interval '1 minute') >= 20 then
    raise exception 'Muitas mensagens seguidas. Espere um minutinho.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.mensagens where autor = v_eu and criado_em > now() - interval '1 day') >= 500 then
    raise exception 'Você atingiu o limite de mensagens de hoje.' using errcode = 'P0001';
  end if;
  if v_foto is not null and (select count(*) from public.mensagens where autor = v_eu and foto_url is not null and criado_em > now() - interval '1 day') >= 60 then
    raise exception 'Você atingiu o limite de fotos de hoje nas conversas.' using errcode = 'P0001';
  end if;
  insert into public.mensagens (conversa, autor, texto, foto_url) values (c.id, v_eu, v_texto, v_foto) returning * into m;
  update public.conversas set ultima_em = now() where id = c.id;
  return m;
end $$;
revoke all on function public.enviar_mensagem(uuid, text, text) from public, anon;
grant execute on function public.enviar_mensagem(uuid, text, text) to authenticated;

-- ---------- 2. Coração nas mensagens ----------
create table if not exists public.mensagens_curtidas (
  mensagem   bigint not null references public.mensagens (id) on delete cascade,
  usuario    uuid not null references public.perfis (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (mensagem, usuario)
);
alter table public.mensagens_curtidas enable row level security;
drop policy if exists "curtidas das minhas conversas" on public.mensagens_curtidas;
create policy "curtidas das minhas conversas" on public.mensagens_curtidas for select to authenticated
  using (exists (select 1 from public.mensagens m join public.conversas c on c.id = m.conversa
                  where m.id = mensagem and auth.uid() in (c.pessoa_a, c.pessoa_b)));
revoke all on public.mensagens_curtidas from anon, authenticated;
grant select on public.mensagens_curtidas to authenticated;

create or replace function public.curtir_mensagem(p_mensagem bigint, p_curtir boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); v_outro uuid;
begin
  select case when c.pessoa_a = v_eu then c.pessoa_b else c.pessoa_a end into v_outro
    from public.mensagens m join public.conversas c on c.id = m.conversa
   where m.id = p_mensagem and v_eu in (c.pessoa_a, c.pessoa_b);
  if v_outro is null then raise exception 'Mensagem não encontrada.' using errcode = 'P0001'; end if;
  if p_curtir then
    if exists (select 1 from public.bloqueios where (bloqueador = v_eu and bloqueado = v_outro) or (bloqueador = v_outro and bloqueado = v_eu)) then
      raise exception 'Não é possível conversar com este perfil.' using errcode = 'P0001';
    end if;
    insert into public.mensagens_curtidas (mensagem, usuario) values (p_mensagem, v_eu) on conflict do nothing;
  else
    delete from public.mensagens_curtidas where mensagem = p_mensagem and usuario = v_eu;
  end if;
end $$;
revoke all on function public.curtir_mensagem(bigint, boolean) from public, anon;
grant execute on function public.curtir_mensagem(bigint, boolean) to authenticated;

-- Conferência: as três linhas devem dizer "ok"
select 'foto nas mensagens' as item, case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mensagens' and column_name = 'foto_url') then 'ok' else 'FALTA' end as situacao
union all
select 'enviar com foto', case when to_regprocedure('public.enviar_mensagem(uuid, text, text)') is not null then 'ok' else 'FALTA' end
union all
select 'coração nas mensagens', case when to_regprocedure('public.curtir_mensagem(bigint, boolean)') is not null then 'ok' else 'FALTA' end;
