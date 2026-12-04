-- =========================================================
-- Abanô — Novas perguntas do cadastro "Sou UGC Creator"
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo.
-- NÃO apaga nenhum dado: só acrescenta colunas e afrouxa campos
-- que não se aplicam a quem é só UGC Creator.
-- =========================================================

-- ---------- 1. Respostas do UGC Creator (uma coluna, formato livre e validado) ----------
alter table public.influenciadores add column if not exists ugc jsonb;

-- Valida uma lista de escolhas (array de textos permitidos)
create or replace function public._ugc_lista(j jsonb, ok text[]) returns boolean
language sql immutable as $$
  select j is null or (
    jsonb_typeof(j) = 'array' and jsonb_array_length(j) <= 15
    and not exists (select 1 from jsonb_array_elements(j) e
                     where jsonb_typeof(e) <> 'string' or not ((e #>> '{}') = any (ok))));
$$;

create or replace function public.ugc_valido(u jsonb) returns boolean
language plpgsql immutable as $$
declare l jsonb;
begin
  if u is null then return true; end if;
  if jsonb_typeof(u) <> 'object' or octet_length(u::text) > 8000 then return false; end if;
  if exists (select 1 from jsonb_object_keys(u) k where k not in
      ('aparece','experiencia','servicos','equipamentos','edita','conteudos','animais','pets_gravacao','portfolio','abrangencia','recebe_produtos','formatos')) then
    return false;
  end if;
  if u ? 'aparece'         and coalesce(u->>'aparece', '')         not in ('falando','sem_falar','so_pets','nao_aparece') then return false; end if;
  if u ? 'experiencia'     and coalesce(u->>'experiencia', '')     not in ('profissional','propria','iniciante') then return false; end if;
  if u ? 'edita'           and coalesce(u->>'edita', '')           not in ('sim','nao','parcial') then return false; end if;
  if u ? 'pets_gravacao'   and coalesce(u->>'pets_gravacao', '')   not in ('sim','nao','terceiros') then return false; end if;
  if u ? 'abrangencia'     and coalesce(u->>'abrangencia', '')     not in ('brasil','regiao','depende') then return false; end if;
  if u ? 'recebe_produtos' and coalesce(u->>'recebe_produtos', '') not in ('sim','nao','depende') then return false; end if;
  if not public._ugc_lista(u->'servicos', array['gravacao','edicao','fotografia','unboxing','demonstracao','depoimentos','narracao','roteiros','anuncios']) then return false; end if;
  if not public._ugc_lista(u->'equipamentos', array['celular','camera','iluminacao','microfone','tripe']) then return false; end if;
  if not public._ugc_lista(u->'conteudos', array['unboxing','rotina','teste','avaliacoes','antes_depois','criativos','educativo','lifestyle','cuidados','alimentacao','passeios']) then return false; end if;
  if not public._ugc_lista(u->'animais', array['cachorros','gatos','aves','roedores','repteis','outros']) then return false; end if;
  if not public._ugc_lista(u->'formatos', array['remunerado','permuta','anuncios','fotografias','pacotes']) then return false; end if;
  if u ? 'portfolio' then
    if jsonb_typeof(u->'portfolio') <> 'array' or jsonb_array_length(u->'portfolio') > 5 then return false; end if;
    for l in select e from jsonb_array_elements(u->'portfolio') e loop
      if jsonb_typeof(l) <> 'object'
         or coalesce(l->>'url', '') !~* '^https://[^\s]+\.[^\s]+$' or char_length(l->>'url') > 300
         or char_length(coalesce(l->>'titulo', '')) > 80
         or (l ? 'categoria' and coalesce(l->>'categoria', '') not in ('', 'unboxing','demonstracao','avaliacao','rotina','anuncio','foto','outro')) then
        return false;
      end if;
    end loop;
  end if;
  return true;
end $$;

alter table public.influenciadores drop constraint if exists influenciadores_ugc_check;
alter table public.influenciadores add constraint influenciadores_ugc_check check (public.ugc_valido(ugc));

-- ---------- 2. Campos que só fazem sentido para Pet Influencer ----------
-- Quem é só UGC Creator pode não ter pet próprio, não "publica" com frequência
-- e não precisa ter feito parcerias. Para Pet Influencer continuam obrigatórios.
alter table public.influenciadores alter column nome_pet drop not null;
alter table public.influenciadores alter column frequencia drop not null;
alter table public.influenciadores alter column parcerias_feitas drop not null;
alter table public.influenciadores drop constraint if exists influenciadores_campos_influencer;
alter table public.influenciadores add constraint influenciadores_campos_influencer check (
  tipo_criador = 'ugc' or (nome_pet is not null and frequencia is not null and parcerias_feitas is not null));

-- O gatilho de validação usava btrim(nome_pet): continua funcionando com nulo.

-- ---------- 3. Nome completo (privado: só a pessoa e a administração veem) ----------
alter table public.influenciador_contatos add column if not exists nome_completo text;
alter table public.influenciador_contatos drop constraint if exists influenciador_contatos_nome_completo_check;
alter table public.influenciador_contatos add constraint influenciador_contatos_nome_completo_check
  check (nome_completo is null or char_length(btrim(nome_completo)) between 3 and 120);

-- ---------- Conferência ----------
select 'coluna ugc' as item, case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'influenciadores' and column_name = 'ugc') then 'ok' else 'FALTA' end as status
union all select 'nome completo privado', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'influenciador_contatos' and column_name = 'nome_completo') then 'ok' else 'FALTA' end
union all select 'cadastros preservados', (select count(*)::text from public.influenciadores);
