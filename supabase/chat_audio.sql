-- =========================================================
-- Abanô — Chat: mensagem de áudio
-- Como usar: copie em texto puro, cole no SQL Editor e clique em "Run".
-- Pode rodar de novo. Precisa ter rodado antes: chat_fotos_coracao.sql.
-- Não cria nenhum dado de exemplo.
-- =========================================================

-- ---------- 1. Pasta "audios" ----------
-- Pasta pública separada das fotos. Cada pessoa só envia e apaga na própria
-- pasta (audios/<id da conta>/...). Até 2 MB por áudio (o site grava no
-- máximo 2 minutos, em qualidade de voz: uns 240 KB por minuto).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audios', 'audios', true, 2097152, array['audio/mp4', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "audios: dono ve a propria pasta" on storage.objects;
create policy "audios: dono ve a propria pasta" on storage.objects for select to authenticated
  using (bucket_id = 'audios' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "audios: dono envia" on storage.objects;
create policy "audios: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'audios' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "audios: dono apaga" on storage.objects;
create policy "audios: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'audios' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- 2. Áudio na mensagem ----------
-- Mensagem só com áudio guarda o texto "🎤 Áudio", para a prévia da
-- caixa de entrada e os avisos.
alter table public.mensagens add column if not exists audio_url text;
alter table public.mensagens add column if not exists audio_seg int;
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.mensagens'::regclass and conname = 'mensagens_audio_check') then
    alter table public.mensagens add constraint mensagens_audio_check
      check ((audio_url is null or char_length(audio_url) <= 300) and (audio_seg is null or audio_seg between 1 and 130));
  end if;
end $$;

drop function if exists public.enviar_mensagem(uuid, text);
drop function if exists public.enviar_mensagem(uuid, text, text);
drop function if exists public.enviar_mensagem(uuid, text, text, text, int);
create function public.enviar_mensagem(p_conversa uuid, p_texto text, p_foto text default null, p_audio text default null, p_audio_seg int default null)
returns public.mensagens
language plpgsql security definer set search_path = public as $$
declare v_eu uuid := auth.uid(); c public.conversas; v_outro uuid; m public.mensagens;
        v_texto text := btrim(coalesce(p_texto, '')); v_foto text := nullif(btrim(coalesce(p_foto, '')), '');
        v_audio text := nullif(btrim(coalesce(p_audio, '')), ''); v_seg int;
        v_prefixo text;
begin
  select * into c from public.conversas where id = p_conversa and v_eu in (pessoa_a, pessoa_b);
  if c.id is null then raise exception 'Conversa não encontrada.' using errcode = 'P0001'; end if;
  v_outro := case when c.pessoa_a = v_eu then c.pessoa_b else c.pessoa_a end;
  if not public.perfil_ativo(v_eu) or not public.perfil_ativo(v_outro) then raise exception 'Não é possível enviar mensagens para este perfil.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.bloqueios where (bloqueador = v_eu and bloqueado = v_outro) or (bloqueador = v_outro and bloqueado = v_eu)) then
    raise exception 'Não é possível conversar com este perfil.' using errcode = 'P0001';
  end if;
  if v_foto is not null and v_audio is not null then raise exception 'Envie a foto e o áudio em mensagens separadas.' using errcode = 'P0001'; end if;
  if v_foto is not null then
    v_prefixo := 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || v_eu::text || '/conversa-';
    if left(v_foto, char_length(v_prefixo)) <> v_prefixo or char_length(v_foto) > 300 then raise exception 'Foto inválida.' using errcode = 'P0001'; end if;
    if v_texto = '' then v_texto := '📷 Foto'; end if;
  end if;
  if v_audio is not null then
    v_prefixo := 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/audios/' || v_eu::text || '/conversa-';
    if left(v_audio, char_length(v_prefixo)) <> v_prefixo or char_length(v_audio) > 300 then raise exception 'Áudio inválido.' using errcode = 'P0001'; end if;
    v_seg := greatest(1, least(coalesce(p_audio_seg, 1), 130));
    if v_texto = '' then v_texto := '🎤 Áudio'; end if;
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
  if v_audio is not null and (select count(*) from public.mensagens where autor = v_eu and audio_url is not null and criado_em > now() - interval '1 day') >= 80 then
    raise exception 'Você atingiu o limite de áudios de hoje nas conversas.' using errcode = 'P0001';
  end if;
  insert into public.mensagens (conversa, autor, texto, foto_url, audio_url, audio_seg)
  values (c.id, v_eu, v_texto, v_foto, v_audio, v_seg) returning * into m;
  update public.conversas set ultima_em = now() where id = c.id;
  return m;
end $$;
revoke all on function public.enviar_mensagem(uuid, text, text, text, int) from public, anon;
grant execute on function public.enviar_mensagem(uuid, text, text, text, int) to authenticated;

-- Conferência: as três linhas devem dizer "ok"
select 'pasta de áudios' as item, case when exists (select 1 from storage.buckets where id = 'audios') then 'ok' else 'FALTA' end as situacao
union all
select 'áudio nas mensagens', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mensagens' and column_name = 'audio_url') then 'ok' else 'FALTA' end
union all
select 'enviar com áudio', case when to_regprocedure('public.enviar_mensagem(uuid, text, text, text, int)') is not null then 'ok' else 'FALTA' end;
