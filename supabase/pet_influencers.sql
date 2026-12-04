-- =========================================================
-- Abanô — Pet Influencers
-- Vitrine de criadores de conteúdo pet, Embaixadores Abanô
-- (escolhidos só pela administração) e favoritos.
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo. Não altera nenhum dado
-- que já existe: só cria tabelas novas.
-- =========================================================

-- ---------- 1. Cadastro do criador (um por perfil) ----------
create table if not exists public.influenciadores (
  perfil              uuid primary key references public.perfis (id) on delete cascade,
  nome_criador        text not null check (char_length(btrim(nome_criador)) between 2 and 60),
  pet                 uuid references public.pets (id) on delete set null,
  nome_pet            text not null check (char_length(btrim(nome_pet)) between 1 and 80),
  especie             text not null check (especie in ('cachorro', 'gato', 'cachorro_gato', 'outro')),
  cidade              text not null check (char_length(btrim(cidade)) between 2 and 80),
  estado              text not null check (estado in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  apresentacao        text not null check (char_length(btrim(apresentacao)) between 20 and 600),
  foto_destaque       text,
  foto_capa           text,
  categorias          text[] not null check (
                        cardinality(categorias) between 1 and 10
                        and categorias <@ array['rotina','dicas','humor','adestramento','viagens','alimentacao','saude','moda','resenhas','outros']),
  frequencia          text not null check (frequencia in ('diario', '3a5', '1a2', 'ocasional')),
  parcerias_feitas    text not null check (parcerias_feitas in ('pagas', 'permutas', 'ambas', 'nao')),
  interesse_parcerias text not null check (interesse_parcerias in ('pagas', 'permutas', 'ambas', 'nao')),
  segmentos           text[] not null default '{}' check (
                        segmentos <@ array['alimentacao','acessorios','higiene','saude','moda','hospedagem','passeios','outros']),
  vitrine             boolean not null default false,   -- autorização para aparecer na vitrine pública
  pausado             boolean not null default false,   -- a própria pessoa tira da vitrine por um tempo
  -- Só a administração muda estes campos
  embaixador          boolean not null default false,
  embaixador_desde    timestamptz,
  destaque            boolean not null default false,
  retirado            boolean not null default false,
  motivo_retirada     text check (char_length(motivo_retirada) <= 300),
  criado_em           timestamptz not null default now(),
  atualizado_em       timestamptz not null default now(),
  -- As fotos só podem vir da pasta da própria pessoa no armazenamento do Abanô
  constraint influenciadores_fotos check (
    (foto_destaque is null or foto_destaque like 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || perfil::text || '/%')
    and (foto_capa is null or foto_capa like 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || perfil::text || '/%'))
);
create index if not exists influenciadores_estado on public.influenciadores (estado, cidade);
create index if not exists influenciadores_embaixador on public.influenciadores (embaixador) where embaixador;

-- Quem aparece para o público: autorizou, não pausou, não foi retirado,
-- perfil ativo e não é o perfil oficial da Abanô (que é neutro)
create or replace function public.influenciador_publico(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.influenciadores i join public.perfis p on p.id = i.perfil
     where i.perfil = p_perfil and i.vitrine and not i.pausado and not i.retirado
       and p.versao_politica is not null and not p.suspenso and p.usuario <> 'abano'
  );
$$;
revoke all on function public.influenciador_publico(uuid) from public;
grant execute on function public.influenciador_publico(uuid) to anon, authenticated;

alter table public.influenciadores enable row level security;
drop policy if exists "influenciadores visiveis" on public.influenciadores;
create policy "influenciadores visiveis" on public.influenciadores for select to anon, authenticated
  using (perfil = auth.uid() or public.eh_admin() or public.influenciador_publico(perfil));
drop policy if exists "criar o proprio cadastro" on public.influenciadores;
create policy "criar o proprio cadastro" on public.influenciadores for insert to authenticated
  with check (perfil = auth.uid() and public.perfil_ativo(auth.uid()));
drop policy if exists "editar o proprio cadastro" on public.influenciadores;
create policy "editar o proprio cadastro" on public.influenciadores for update to authenticated
  using (perfil = auth.uid() or public.eh_admin()) with check (perfil = auth.uid() or public.eh_admin());
drop policy if exists "apagar o proprio cadastro" on public.influenciadores;
create policy "apagar o proprio cadastro" on public.influenciadores for delete to authenticated
  using (perfil = auth.uid() or public.eh_admin());
revoke all on public.influenciadores from anon, authenticated;
grant select on public.influenciadores to anon, authenticated;
grant insert, update, delete on public.influenciadores to authenticated;

-- Regras que o navegador não consegue burlar
create or replace function public._validar_influenciador() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_admin boolean := public.eh_admin();
begin
  new.nome_criador := btrim(new.nome_criador);
  new.nome_pet := btrim(new.nome_pet);
  new.cidade := btrim(new.cidade);
  new.apresentacao := btrim(new.apresentacao);
  new.atualizado_em := now();
  if new.pet is not null and not exists (select 1 from public.pets where id = new.pet and dono = new.perfil) then
    raise exception 'Escolha um dos seus pets.' using errcode = 'P0001';
  end if;
  if public.parece_venda_de_animal(new.apresentacao) then
    raise exception 'Venda de animais não é permitida no Abanô.' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    new.criado_em := now();
    if not v_admin then
      new.embaixador := false; new.embaixador_desde := null; new.destaque := false;
      new.retirado := false; new.motivo_retirada := null;
    end if;
  else
    new.perfil := old.perfil; new.criado_em := old.criado_em;
    if not v_admin then
      new.embaixador := old.embaixador; new.embaixador_desde := old.embaixador_desde;
      new.destaque := old.destaque; new.retirado := old.retirado; new.motivo_retirada := old.motivo_retirada;
    end if;
  end if;
  if new.embaixador and new.embaixador_desde is null then new.embaixador_desde := now(); end if;
  if not new.embaixador then new.embaixador_desde := null; end if;
  -- O perfil oficial da Abanô é neutro: nunca é embaixador nem destaque
  if exists (select 1 from public.perfis where id = new.perfil and usuario = 'abano') then
    new.embaixador := false; new.embaixador_desde := null; new.destaque := false;
  end if;
  return new;
end $$;
drop trigger if exists influenciadores_validar on public.influenciadores;
create trigger influenciadores_validar before insert or update on public.influenciadores
  for each row execute function public._validar_influenciador();

-- ---------- 2. Redes sociais (uma linha por rede; seguidores nunca somados) ----------
create table if not exists public.influenciador_redes (
  id             uuid primary key default gen_random_uuid(),
  perfil         uuid not null references public.influenciadores (perfil) on delete cascade,
  rede           text not null check (rede in ('instagram', 'tiktok', 'youtube', 'facebook', 'kwai', 'outra')),
  nome_rede      text check (char_length(btrim(nome_rede)) between 2 and 30),
  usuario        text not null check (char_length(btrim(usuario)) between 1 and 60),
  link           text not null check (char_length(link) <= 300 and link ~* '^https://[^\s]+$'),
  seguidores     integer not null check (seguidores between 0 and 2000000000),
  ordem          smallint not null default 0,
  atualizado_em  timestamptz not null default now()
);
create index if not exists influenciador_redes_perfil on public.influenciador_redes (perfil, ordem);

alter table public.influenciador_redes enable row level security;
drop policy if exists "redes visiveis" on public.influenciador_redes;
create policy "redes visiveis" on public.influenciador_redes for select to anon, authenticated
  using (perfil = auth.uid() or public.eh_admin() or public.influenciador_publico(perfil));
drop policy if exists "redes do proprio cadastro" on public.influenciador_redes;
create policy "redes do proprio cadastro" on public.influenciador_redes for all to authenticated
  using (perfil = auth.uid() or public.eh_admin()) with check (perfil = auth.uid() or public.eh_admin());
revoke all on public.influenciador_redes from anon, authenticated;
grant select on public.influenciador_redes to anon, authenticated;
grant insert, update, delete on public.influenciador_redes to authenticated;

create or replace function public._validar_rede() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dominio text;
begin
  new.usuario := regexp_replace(btrim(new.usuario), '^@', '');
  new.link := btrim(new.link);
  new.atualizado_em := now();
  if new.rede <> 'outra' then new.nome_rede := null;
  elsif new.nome_rede is null then raise exception 'Diga o nome da rede social.' using errcode = 'P0001';
  end if;
  v_dominio := lower(substring(new.link from '^https://(?:www\.|m\.|vm\.)?([^/?#]+)'));
  if (new.rede = 'instagram' and v_dominio not in ('instagram.com'))
     or (new.rede = 'tiktok' and v_dominio not in ('tiktok.com'))
     or (new.rede = 'youtube' and v_dominio not in ('youtube.com', 'youtu.be'))
     or (new.rede = 'facebook' and v_dominio not in ('facebook.com', 'fb.com'))
     or (new.rede = 'kwai' and v_dominio not in ('kwai.com', 'kw.ai')) then
    raise exception 'O link não é do % informado.', new.rede using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.influenciador_redes where perfil = new.perfil) >= 8 then
    raise exception 'Até 8 redes sociais por criador.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists influenciador_redes_validar on public.influenciador_redes;
create trigger influenciador_redes_validar before insert or update on public.influenciador_redes
  for each row execute function public._validar_rede();

-- ---------- 3. Contato comercial (privado, a não ser que a pessoa autorize) ----------
create table if not exists public.influenciador_contatos (
  perfil      uuid primary key references public.influenciadores (perfil) on delete cascade,
  email       text check (email is null or (char_length(email) <= 120 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  whatsapp    text check (whatsapp is null or whatsapp ~ '^[0-9]{10,13}$'),
  instagram   text check (instagram is null or char_length(instagram) between 1 and 60),
  publico     boolean not null default false,   -- autorização específica para mostrar o contato no perfil
  atualizado_em timestamptz not null default now()
);
alter table public.influenciador_contatos enable row level security;
drop policy if exists "contato visivel" on public.influenciador_contatos;
create policy "contato visivel" on public.influenciador_contatos for select to anon, authenticated
  using (perfil = auth.uid() or public.eh_admin() or (publico and public.influenciador_publico(perfil)));
drop policy if exists "contato do proprio cadastro" on public.influenciador_contatos;
create policy "contato do proprio cadastro" on public.influenciador_contatos for all to authenticated
  using (perfil = auth.uid()) with check (perfil = auth.uid());
revoke all on public.influenciador_contatos from anon, authenticated;
grant select on public.influenciador_contatos to anon, authenticated;
grant insert, update, delete on public.influenciador_contatos to authenticated;

-- ---------- 4. Favoritos (cada pessoa só vê os próprios) ----------
create table if not exists public.influenciador_favoritos (
  usuario    uuid not null references public.perfis (id) on delete cascade,
  perfil     uuid not null references public.influenciadores (perfil) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (usuario, perfil)
);
alter table public.influenciador_favoritos enable row level security;
drop policy if exists "meus favoritos" on public.influenciador_favoritos;
create policy "meus favoritos" on public.influenciador_favoritos for select to authenticated using (usuario = auth.uid());
drop policy if exists "favoritar" on public.influenciador_favoritos;
create policy "favoritar" on public.influenciador_favoritos for insert to authenticated
  with check (usuario = auth.uid() and public.influenciador_publico(perfil));
drop policy if exists "desfavoritar" on public.influenciador_favoritos;
create policy "desfavoritar" on public.influenciador_favoritos for delete to authenticated using (usuario = auth.uid());
revoke all on public.influenciador_favoritos from anon, authenticated;
grant select, insert, delete on public.influenciador_favoritos to authenticated;

-- ---------- 5. Conferência ----------
select 'influenciadores' as item, case when to_regclass('public.influenciadores') is not null then 'ok' else 'FALTA' end as situacao
union all select 'redes sociais', case when to_regclass('public.influenciador_redes') is not null then 'ok' else 'FALTA' end
union all select 'contatos', case when to_regclass('public.influenciador_contatos') is not null then 'ok' else 'FALTA' end
union all select 'favoritos', case when to_regclass('public.influenciador_favoritos') is not null then 'ok' else 'FALTA' end;
