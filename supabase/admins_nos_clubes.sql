-- =========================================================
-- Abanô — Contas administradoras publicam em qualquer clube
-- sem precisar participar dele (e sem aparecer como membro).
-- Como usar: copie em texto puro, cole no SQL Editor do Supabase
-- e clique em "Run". Pode rodar de novo. Não apaga nada.
-- =========================================================

-- 1. A conta oficial da Abanô também é administradora
--    (o Juninho, juninhoohusky@gmail.com, já está na lista)
insert into public.admins (email) values ('somosabano@gmail.com') on conflict do nothing;

-- 2. Publicar em clube: quem participa OU administrador
create or replace function public._validar_post() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prefixo text := 'https://igpwzidpiypzukmnskdb.supabase.co/storage/v1/object/public/fotos/' || new.autor::text || '/';
        v_foto text; v_opcao text;
        -- Publicações automáticas do Abanô (adoção concluída): a foto é a do anúncio e não entram no freio
        v_sistema boolean := coalesce(current_setting('abano.post_sistema', true), '') = '1';
begin
  if tg_op = 'UPDATE' then
    if coalesce(btrim(new.texto), '') = '' and new.tipo in ('texto', 'pergunta', 'enquete') then
      raise exception 'A publicação precisa de um texto.' using errcode = 'P0001';
    end if;
    if new.texto is distinct from old.texto then
      new.texto := nullif(btrim(new.texto), '');
      if public.parece_venda_de_animal(new.texto) then
        raise exception 'Venda de animais não é permitida na Comunidade Abanô.' using errcode = 'P0001';
      end if;
      new.editado_em := now();
    end if;
    return new;
  end if;

  new.texto := nullif(btrim(new.texto), '');
  new.removido := false; new.total_curtidas := 0; new.total_comentarios := 0; new.total_votos := 0; new.votos := null;
  new.criado_em := now(); new.editado_em := null;

  if new.tipo in ('texto', 'pergunta', 'enquete') and new.texto is null then
    raise exception 'Escreva alguma coisa antes de publicar.' using errcode = 'P0001';
  end if;
  if public.parece_venda_de_animal(new.texto) then
    raise exception 'Venda de animais não é permitida na Comunidade Abanô. Para adoção responsável, use a área de adoção.' using errcode = 'P0001';
  end if;
  if new.tipo = 'pergunta' and char_length(new.texto) < 10 then
    raise exception 'Conte um pouco mais na pergunta (pelo menos 10 letras).' using errcode = 'P0001';
  end if;

  -- Fotos: até 4, só da pasta do próprio autor
  if new.fotos is not null and cardinality(new.fotos) = 0 then new.fotos := null; end if;
  if new.tipo = 'foto' and new.fotos is null then raise exception 'Escolha pelo menos uma foto.' using errcode = 'P0001'; end if;
  if new.fotos is not null then
    if cardinality(new.fotos) > 4 then raise exception 'Até 4 fotos por publicação.' using errcode = 'P0001'; end if;
    foreach v_foto in array new.fotos loop
      if v_foto is null or (left(v_foto, char_length(v_prefixo)) <> v_prefixo and not v_sistema) or char_length(v_foto) > 300 then
        raise exception 'Foto inválida.' using errcode = 'P0001';
      end if;
    end loop;
  end if;

  if new.tipo = 'video' and new.video_url is null then raise exception 'Cole o link do vídeo (YouTube, Instagram ou TikTok).' using errcode = 'P0001'; end if;
  if new.tipo <> 'video' then new.video_url := null; end if;

  -- Enquete: de 2 a 4 opções
  if new.tipo = 'enquete' then
    if new.opcoes is null or cardinality(new.opcoes) not between 2 and 4 then
      raise exception 'A enquete precisa de 2 a 4 opções.' using errcode = 'P0001';
    end if;
    foreach v_opcao in array new.opcoes loop
      if v_opcao is null or char_length(btrim(v_opcao)) not between 1 and 80 then
        raise exception 'Cada opção da enquete precisa ter de 1 a 80 letras.' using errcode = 'P0001';
      end if;
    end loop;
    new.votos := array_fill(0, array[cardinality(new.opcoes)]);
  else
    new.opcoes := null;
  end if;

  -- Publicar num clube: só quem participa dele (administradores podem em todos)
  if new.clube is not null and not v_sistema and not public.eh_admin() and not exists (select 1 from public.clube_membros m where m.clube = new.clube and m.usuario = new.autor) then
    raise exception 'Participe do clube para publicar nele.' using errcode = 'P0001';
  end if;

  -- Freio: 1 publicação a cada 20 segundos e no máximo 15 por hora
  if not v_sistema then
    if exists (select 1 from public.posts where autor = new.autor and criado_em > now() - interval '20 seconds') then
      raise exception 'Espere alguns segundos antes de publicar de novo.' using errcode = 'P0001';
    end if;
    if (select count(*) from public.posts where autor = new.autor and criado_em > now() - interval '1 hour') >= 15 then
      raise exception 'Você atingiu o limite de publicações por hora. Tente mais tarde.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

-- 3. Conferência
select 'Abanô administradora' as item,
  case when exists (select 1 from public.admins where email = 'somosabano@gmail.com') then 'ok' else 'FALTA' end as situacao
union all
select 'administrador publica em clube',
  case when pg_get_functiondef('public._validar_post()'::regprocedure) like '%not public.eh_admin() and not exists%' then 'ok' else 'FALTA' end;
