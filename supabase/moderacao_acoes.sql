-- =========================================================
-- Abanô — Moderação: advertir, banir, excluir de vez e observação interna
-- Novas ações no painel admin/moderacao.html:
--   • Advertir usuário: o autor recebe um aviso no sininho e lê a
--     mensagem em Minha conta (pode tirar o conteúdo do ar junto).
--   • Banir usuário: conta suspensa e marcada como banida; tudo o que
--     a pessoa publicou e comentou sai do ar.
--   • Excluir: apaga a publicação ou o comentário para sempre. Uma cópia
--     do texto fica guardada na denúncia, para o histórico.
--   • Observação interna: anotação do administrador, salva nas denúncias
--     (nunca aparece para o autor).
-- Como usar: copie em texto puro (link "raw" do GitHub, com a tradução
-- do navegador DESLIGADA), cole no SQL Editor e clique em "Run".
-- Pode rodar de novo. Precisa ter rodado antes: moderacao.sql,
-- notificacoes.sql e oportunidades.sql.
-- =========================================================

-- ---------- 1. Colunas novas ----------
alter table public.perfis add column if not exists banido boolean not null default false;
alter table public.denuncias add column if not exists observacao text check (char_length(observacao) <= 500);
alter table public.denuncias add column if not exists conteudo_apagado jsonb;

-- ---------- 2. Advertências (só o próprio autor e os administradores leem) ----------
create table if not exists public.advertencias (
  id         bigint generated always as identity primary key,
  para       uuid not null references public.perfis (id) on delete cascade,
  denuncia   bigint references public.denuncias (id) on delete set null,
  mensagem   text not null check (char_length(mensagem) between 10 and 600),
  criado_em  timestamptz not null default now(),
  criado_por text
);
create index if not exists advertencias_para on public.advertencias (para, criado_em desc);
alter table public.advertencias enable row level security;
drop policy if exists "minhas advertencias" on public.advertencias;
create policy "minhas advertencias" on public.advertencias for select to authenticated
  using (para = auth.uid() or public.eh_admin());
revoke all on public.advertencias from anon, authenticated;
grant select on public.advertencias to authenticated;

-- Aviso no sininho
alter table public.notificacoes drop constraint if exists notificacoes_tipo_check;
alter table public.notificacoes add constraint notificacoes_tipo_check
  check (tipo in ('curtida', 'comentario', 'resposta', 'curtida_comentario', 'seguidor', 'pedido_adocao', 'pedido_aceito', 'adocao_concluida', 'convite_clube', 'boas_vindas', 'mencao',
                  'parceria_pedido', 'parceria_aceita', 'parceria_recusada', 'parceria_confirmar', 'oportunidade_interesse', 'advertencia')) not valid;

create or replace function public.minhas_advertencias() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'mensagem', a.mensagem, 'criado_em', a.criado_em) order by a.criado_em desc), '[]'::jsonb)
    from public.advertencias a where a.para = auth.uid();
$$;
revoke all on function public.minhas_advertencias() from public, anon;
grant execute on function public.minhas_advertencias() to authenticated;

-- ---------- 3. Lista do painel (agora com observação, banido e advertências) ----------
create or replace function public.moderacao_lista(p_status text default 'aberta') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Acesso restrito a administradores.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x order by x ->> 'criado_em' desc) from (
      select jsonb_build_object(
        'id', d.id, 'criado_em', d.criado_em, 'alvo_tipo', d.alvo_tipo, 'motivo', d.motivo, 'detalhe', d.detalhe,
        'status', d.status, 'acao', d.acao, 'resolvida_por', d.resolvida_por, 'resolvida_em', d.resolvida_em,
        'observacao', d.observacao, 'conteudo_apagado', d.conteudo_apagado,
        'denunciante', (select usuario from public.perfis where id = d.denunciante),
        'total_denuncias', (select count(*) from public.denuncias d2 where d2.status = 'aberta' and coalesce(d2.post, d2.comentario, d2.perfil) = coalesce(d.post, d.comentario, d.perfil)),
        'post', case when d.post is not null then (select jsonb_build_object('id', p.id, 'tipo', p.tipo, 'texto', p.texto, 'fotos', p.fotos, 'video_url', p.video_url, 'removido', p.removido,
                   'autor', public._autor_moderacao(p.autor))
                 from public.posts p where p.id = d.post) end,
        'comentario', case when d.comentario is not null then (select jsonb_build_object('id', c.id, 'post', c.post, 'texto', c.texto, 'removido', c.removido,
                   'autor', public._autor_moderacao(c.autor))
                 from public.comentarios c where c.id = d.comentario) end,
        'perfil', case when d.perfil is not null then public._autor_moderacao(d.perfil) || (select jsonb_build_object('bio', a.bio, 'foto_url', a.foto_url) from public.perfis a where a.id = d.perfil) end
      ) as x
      from public.denuncias d
      where d.status = p_status or (p_status = 'fechadas' and d.status <> 'aberta')
      order by d.criado_em desc
      limit 200
    ) t), '[]'::jsonb);
end $$;

create or replace function public._autor_moderacao(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', a.id, 'usuario', a.usuario, 'nome', a.nome, 'suspenso', a.suspenso, 'banido', a.banido,
           'advertencias', (select count(*) from public.advertencias w where w.para = a.id))
    from public.perfis a where a.id = p_id;
$$;
revoke all on function public._autor_moderacao(uuid) from public, anon, authenticated;
revoke all on function public.moderacao_lista(text) from public, anon;
grant execute on function public.moderacao_lista(text) to authenticated;

-- ---------- 4. Ações ----------
-- p_acao: descartar | remover | restaurar | suspender | reativar | advertir | advertir_remover | banir | excluir
-- p_obs: observação interna (opcional). p_mensagem: texto da advertência (obrigatório para advertir).
create or replace function public.moderar_acao(p_denuncia bigint, p_acao text, p_obs text default null, p_mensagem text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare d public.denuncias; v_autor uuid; v_admin text := lower(coalesce(auth.jwt() ->> 'email', ''));
        v_de uuid; v_obs text := nullif(btrim(coalesce(p_obs, '')), ''); v_msg text := nullif(btrim(coalesce(p_mensagem, '')), '');
        v_copia jsonb; v_status text;
begin
  if not public.eh_admin() then raise exception 'Acesso restrito a administradores.' using errcode = '42501'; end if;
  if p_acao not in ('descartar', 'remover', 'restaurar', 'suspender', 'reativar', 'advertir', 'advertir_remover', 'banir', 'excluir') then raise exception 'Ação inválida.'; end if;
  if char_length(v_obs) > 500 then raise exception 'A observação pode ter até 500 letras.'; end if;
  select * into d from public.denuncias where id = p_denuncia;
  if d.id is null then raise exception 'Denúncia não encontrada.'; end if;

  v_autor := coalesce(d.perfil, (select autor from public.posts where id = d.post), (select autor from public.comentarios where id = d.comentario));

  if p_acao in ('remover', 'advertir_remover') then
    update public.posts set removido = true where id = d.post;
    update public.comentarios set removido = true where id = d.comentario;
  elsif p_acao = 'restaurar' then
    update public.posts set removido = false where id = d.post;
    update public.comentarios set removido = false where id = d.comentario;
  elsif p_acao = 'suspender' then
    update public.perfis set suspenso = true where id = v_autor;
  elsif p_acao = 'reativar' then
    update public.perfis set suspenso = false, banido = false where id = v_autor;
  elsif p_acao = 'banir' then
    if v_autor is null then raise exception 'Não há autor para banir.'; end if;
    update public.perfis set suspenso = true, banido = true where id = v_autor;
    update public.posts set removido = true where autor = v_autor;
    update public.comentarios set removido = true where autor = v_autor;
  elsif p_acao = 'excluir' then
    if d.post is null and d.comentario is null then raise exception 'Só publicações e comentários podem ser excluídos.'; end if;
    select case when d.post is not null then (select jsonb_build_object('tipo', 'post', 'texto', p.texto, 'fotos', p.fotos, 'video_url', p.video_url, 'autor', a.usuario)
                                              from public.posts p left join public.perfis a on a.id = p.autor where p.id = d.post)
                else (select jsonb_build_object('tipo', 'comentario', 'texto', c.texto, 'autor', a.usuario)
                        from public.comentarios c left join public.perfis a on a.id = c.autor where c.id = d.comentario) end
      into v_copia;
  end if;

  if p_acao in ('advertir', 'advertir_remover') then
    if v_autor is null then raise exception 'Não há autor para advertir.'; end if;
    if v_msg is null or char_length(v_msg) < 10 then raise exception 'Escreva a mensagem da advertência (pelo menos 10 letras).'; end if;
    if char_length(v_msg) > 600 then raise exception 'A mensagem pode ter até 600 letras.'; end if;
    insert into public.advertencias (para, denuncia, mensagem, criado_por) values (v_autor, d.id, v_msg, v_admin);
    -- O aviso sai em nome do perfil oficial do Abanô (ou do próprio administrador, se ele não existir)
    v_de := coalesce((select id from public.perfis where usuario = 'abano'), (select id from public.perfis where id = auth.uid()));
    if v_de is not null and v_de <> v_autor then
      insert into public.notificacoes (para, de, tipo) values (v_autor, v_de, 'advertencia');
    end if;
  end if;

  v_status := case when p_acao in ('descartar', 'restaurar', 'reativar') then 'descartada' else 'resolvida' end;
  -- Fecha todas as denúncias abertas sobre o mesmo conteúdo (e guarda a observação)
  update public.denuncias
     set status = v_status,
         acao = p_acao, resolvida_em = now(), resolvida_por = v_admin,
         observacao = coalesce(v_obs, observacao),
         conteudo_apagado = coalesce(v_copia, conteudo_apagado)
   where (id = d.id or (status = 'aberta' and coalesce(post, comentario, perfil) = coalesce(d.post, d.comentario, d.perfil)));

  if p_acao = 'excluir' then
    -- Solta as denúncias do conteúdo antes de apagar, para o histórico não sumir junto
    if d.post is not null then
      update public.denuncias set post = null, conteudo_apagado = coalesce(conteudo_apagado, v_copia) where post = d.post;
      delete from public.posts where id = d.post;
    else
      update public.denuncias set comentario = null, conteudo_apagado = coalesce(conteudo_apagado, v_copia) where comentario = d.comentario;
      delete from public.comentarios where id = d.comentario;
    end if;
  end if;
  return true;
end $$;
revoke all on function public.moderar_acao(bigint, text, text, text) from public, anon;
grant execute on function public.moderar_acao(bigint, text, text, text) to authenticated;

-- Salvar só a observação, sem tomar nenhuma ação
create or replace function public.moderacao_observar(p_denuncia bigint, p_obs text) returns boolean
language plpgsql security definer set search_path = public as $$
declare d public.denuncias;
begin
  if not public.eh_admin() then raise exception 'Acesso restrito a administradores.' using errcode = '42501'; end if;
  if char_length(p_obs) > 500 then raise exception 'A observação pode ter até 500 letras.'; end if;
  select * into d from public.denuncias where id = p_denuncia;
  if d.id is null then raise exception 'Denúncia não encontrada.'; end if;
  update public.denuncias set observacao = nullif(btrim(coalesce(p_obs, '')), '')
   where id = d.id or (d.status = 'aberta' and status = 'aberta' and coalesce(post, comentario, perfil) = coalesce(d.post, d.comentario, d.perfil));
  return true;
end $$;
revoke all on function public.moderacao_observar(bigint, text) from public, anon;
grant execute on function public.moderacao_observar(bigint, text) to authenticated;

-- ---------- 5. Conferência ----------
select 'banido' as item, case when exists (select 1 from information_schema.columns where table_name = 'perfis' and column_name = 'banido') then 'ok' else 'FALTA' end as status
union all select 'advertências', case when to_regclass('public.advertencias') is not null then 'ok' else 'FALTA' end
union all select 'moderar_acao', case when exists (select 1 from pg_proc where proname = 'moderar_acao') then 'ok' else 'FALTA' end;
