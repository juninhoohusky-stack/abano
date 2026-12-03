-- =========================================================
-- Abanô — Responder comentário com foto
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo. Não apaga nenhum comentário.
-- =========================================================

-- 1. Coluna da foto (só aceita foto enviada pela própria pessoa ao Abanô)
alter table public.comentarios add column if not exists foto text;
alter table public.comentarios drop constraint if exists comentarios_foto;
alter table public.comentarios add constraint comentarios_foto check (
  foto is null
  or foto like 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || autor::text || '/%'
);

-- 2. Com foto, o texto pode ficar vazio; sem foto, continua obrigatório
alter table public.comentarios drop constraint if exists comentarios_texto_check;
alter table public.comentarios drop constraint if exists comentarios_texto;
alter table public.comentarios add constraint comentarios_texto check (
  char_length(texto) <= 2000
  and (char_length(btrim(texto)) >= 1 or foto is not null)
);

-- 3. Quem está na conta pode enviar a foto junto com o comentário
grant insert (foto) on public.comentarios to authenticated;

-- 4. Conferência
select 'comentário com foto' as item,
  case when exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'comentarios' and column_name = 'foto')
       then 'ok' else 'FALTA' end as situacao;
