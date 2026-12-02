-- O perfil oficial do Abanô é neutro: não entra no ranking de membros destaque.
-- Rode no SQL Editor do Supabase. O site já filtra esse perfil; isto deixa o banco igual.
create or replace function public.membros_destaque(p_dias int default 30, p_clube text default null, p_limite int default 12)
returns table (id uuid, usuario text, nome text, foto_url text, cidade text, estado text, instagram text,
               publicacoes int, comentarios int, respostas int, curtidas int, pontos int)
language sql stable security definer set search_path = public as $$
  with desde as (select now() - make_interval(days => least(greatest(coalesce(p_dias, 30), 7), 365)) as t),
  pub as (
    select p.autor as u, count(*)::int as n from public.posts p, desde
     where not p.removido and p.especial is null and p.criado_em > desde.t and (p_clube is null or p.clube = p_clube)
     group by p.autor),
  com as (
    select c.autor as u, count(*) filter (where p.tipo <> 'pergunta')::int as n, count(*) filter (where p.tipo = 'pergunta')::int as r
      from public.comentarios c join public.posts p on p.id = c.post, desde
     where not c.removido and not p.removido and c.autor <> p.autor and c.criado_em > desde.t and (p_clube is null or p.clube = p_clube)
     group by c.autor),
  cur as (
    select p.autor as u, count(*)::int as n from public.curtidas k join public.posts p on p.id = k.post, desde
     where k.usuario <> p.autor and not p.removido and k.criado_em > desde.t and (p_clube is null or p.clube = p_clube)
     group by p.autor),
  todos as (select u from pub union select u from com union select u from cur)
  select pf.id, pf.usuario, pf.nome, pf.foto_url, pf.cidade, pf.estado, pf.instagram,
         coalesce(pub.n, 0), coalesce(com.n, 0), coalesce(com.r, 0), coalesce(cur.n, 0),
         coalesce(pub.n, 0) * 5 + coalesce(com.r, 0) * 4 + coalesce(com.n, 0) * 2 + coalesce(cur.n, 0)
    from todos
    join public.perfis pf on pf.id = todos.u
    left join pub on pub.u = todos.u
    left join com on com.u = todos.u
    left join cur on cur.u = todos.u
   where public.perfil_ativo(pf.id)
     and pf.usuario <> 'abano'
     and pf.id is distinct from (select perfil_boas_vindas from public.config_comunidade limit 1)
     and coalesce(pub.n, 0) * 5 + coalesce(com.r, 0) * 4 + coalesce(com.n, 0) * 2 + coalesce(cur.n, 0) >= 10
   order by 12 desc, pf.nome
   limit least(greatest(coalesce(p_limite, 12), 1), 50);
$$;
revoke all on function public.membros_destaque(int, text, int) from public;
grant execute on function public.membros_destaque(int, text, int) to anon, authenticated;
