-- Abanô — música nas publicações do feed (prévias de 30 s da Apple Music, como no Burburinho)
-- Pode rodar de novo sem problema.

alter table public.posts add column if not exists musica_titulo  text;
alter table public.posts add column if not exists musica_artista text;
alter table public.posts add column if not exists musica_capa    text;
alter table public.posts add column if not exists musica_previa  text;
alter table public.posts add column if not exists musica_link    text;

-- Só endereços da Apple Music, e textos curtos
alter table public.posts drop constraint if exists posts_musica_check;
alter table public.posts add constraint posts_musica_check check (
  (musica_titulo is null or char_length(musica_titulo) <= 150)
  and (musica_artista is null or char_length(musica_artista) <= 150)
  and (musica_capa is null or musica_capa ~ '^https://is[0-9]+-ssl\.mzstatic\.com/')
  and (musica_previa is null or musica_previa ~ '^https://audio-ssl\.itunes\.apple\.com/')
  and (musica_link is null or musica_link ~ '^https://music\.apple\.com/')
);

-- Quem publica pode mandar a música junto
grant insert (musica_titulo, musica_artista, musica_capa, musica_previa, musica_link) on public.posts to authenticated;

-- Conferência final
select 'colunas da música' as item,
       case when (select count(*) from information_schema.columns
                  where table_schema = 'public' and table_name = 'posts'
                    and column_name in ('musica_titulo','musica_artista','musica_capa','musica_previa','musica_link')) = 5
            then 'ok' else 'FALTA' end as situacao
union all
select 'regra dos endereços',
       case when exists (select 1 from pg_constraint where conname = 'posts_musica_check') then 'ok' else 'FALTA' end
union all
select 'permissão para publicar com música',
       case when has_column_privilege('authenticated', 'public.posts', 'musica_previa', 'INSERT') then 'ok' else 'FALTA' end;
