-- Abanô — Burburinhos: curtir e colocar link
-- 1. Quem vê o burburinho de outra pessoa pode curtir (coração). Quem postou vê quantas curtidas
--    recebeu e, em "Quem viu", um coraçãozinho ao lado de quem curtiu. Cada pessoa só vê as próprias curtidas.
-- 2. Quem posta pode colocar um link (https) no burburinho; ele aparece como um botão em cima da foto.
-- Precisa do stories.sql antes. Pode rodar de novo sem problema.

-- ---------- 1. Colunas novas ----------
alter table public.stories add column if not exists total_curtidas int not null default 0;
alter table public.stories add column if not exists link_url text;
alter table public.stories drop constraint if exists stories_link_check;
alter table public.stories add constraint stories_link_check
  check (link_url is null or (link_url ~* '^https?://[a-z0-9.-]+\.[a-z]{2,}([/?#][^[:space:]]*)?$' and char_length(link_url) <= 500)) not valid;
-- Onde o link ficou na tela (o link pode ser arrastado, aumentado e girado no editor):
-- {"x","y"} = centro, {"w","h"} = tamanho, em frações da tela (0 a 1), e {"r"} = giro
alter table public.stories add column if not exists link_area jsonb;
alter table public.stories drop constraint if exists stories_link_area_check;
alter table public.stories add constraint stories_link_area_check
  check (link_area is null or (jsonb_typeof(link_area) = 'object' and length(link_area::text) <= 200)) not valid;
-- A tabela libera gravação coluna por coluna: o link precisa entrar na lista
grant insert (link_url, link_area) on public.stories to authenticated;

-- ---------- 2. Curtidas ----------
create table if not exists public.story_curtidas (
  story      uuid not null references public.stories (id) on delete cascade,
  usuario    uuid not null references public.perfis (id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (story, usuario)
);
create index if not exists story_curtidas_usuario on public.story_curtidas (usuario);
alter table public.story_curtidas enable row level security;

-- Cada um vê o que curtiu; quem postou vê quem curtiu o burburinho dele
drop policy if exists "curtidas do story visiveis" on public.story_curtidas;
create policy "curtidas do story visiveis" on public.story_curtidas for select to authenticated
  using (usuario = auth.uid() or exists (select 1 from public.stories s where s.id = story and s.autor = auth.uid()));
-- Só curte burburinho no ar, de outra pessoa, que não esteja bloqueada
drop policy if exists "curtir story" on public.story_curtidas;
create policy "curtir story" on public.story_curtidas for insert to authenticated
  with check (usuario = auth.uid() and public.perfil_ativo(auth.uid()) and exists (
    select 1 from public.stories s
     where s.id = story and s.expira_em > now() and s.autor <> auth.uid() and not public.bloqueei(s.autor)));
drop policy if exists "descurtir story" on public.story_curtidas;
create policy "descurtir story" on public.story_curtidas for delete to authenticated
  using (usuario = auth.uid());

revoke all on public.story_curtidas from anon, authenticated;
grant select, delete on public.story_curtidas to authenticated;
grant insert (story, usuario) on public.story_curtidas to authenticated;

-- Contador de curtidas no próprio burburinho
create or replace function public._story_curtida() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.stories set total_curtidas = total_curtidas + 1 where id = new.story;
    return new;
  end if;
  update public.stories set total_curtidas = greatest(total_curtidas - 1, 0) where id = old.story;
  return old;
end $$;
revoke all on function public._story_curtida() from public, anon, authenticated;
drop trigger if exists story_curtida on public.story_curtidas;
create trigger story_curtida after insert or delete on public.story_curtidas
  for each row execute function public._story_curtida();

-- ---------- Conferência ----------
select 'coluna das curtidas' as item,
       case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'stories' and column_name = 'total_curtidas') then 'ok' else 'FALTA' end as status
union all select 'coluna do link',
       case when has_column_privilege('authenticated', 'public.stories', 'link_url', 'INSERT') then 'ok' else 'FALTA' end
union all select 'lugar do link',
       case when has_column_privilege('authenticated', 'public.stories', 'link_area', 'INSERT') then 'ok' else 'FALTA' end
union all select 'tabela de curtidas',
       case when has_table_privilege('authenticated', 'public.story_curtidas', 'DELETE') then 'ok' else 'FALTA' end
union all select 'contador de curtidas',
       case when exists (select 1 from pg_trigger where tgname = 'story_curtida') then 'ok' else 'FALTA' end;
