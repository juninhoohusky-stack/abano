-- =========================================================
-- Abanô Empresas — contatos de empresas (página /empresas/)
-- Dois formulários gravam aqui:
--   • "Quero o Abanô Care"  → interesse = 'care' (lista de interesse do sistema)
--   • "Fale com a gente"    → parceria, publicidade, rede de profissionais ou outro
-- Como usar: copie este arquivo em texto puro (link "raw" do
-- GitHub, com a tradução do navegador DESLIGADA), cole no
-- SQL Editor do Supabase e clique em "Run". Pode rodar de novo.
-- Precisa ter rodado antes: emails.sql (para o aviso por e-mail).
--
-- Os contatos aparecem em Table Editor → contatos_empresas.
-- Depois de responder, mude o "status" para em_conversa,
-- fechado ou descartado.
-- =========================================================

create table if not exists public.contatos_empresas (
  id               bigint generated always as identity primary key,
  criado_em        timestamptz not null default now(),
  interesse        text not null check (interesse in ('care','parceria','publicidade','profissional','outro')),
  tipo_empresa     text not null check (tipo_empresa in ('clinica','hospital','petshop','banho_tosa','adestramento','hospedagem',
                                                         'marca','laboratorio','seguradora','ong','profissional','outro')),
  empresa          text not null check (char_length(empresa) between 1 and 160),
  cidade           text not null check (char_length(cidade) between 1 and 120),
  nome             text not null check (char_length(nome) between 1 and 120),
  email            text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp         text check (char_length(whatsapp) <= 30),
  profissionais    text check (profissionais in ('1','2-5','6-15','16+')),   -- tamanho da equipe (Care)
  sistema_atual    text check (char_length(sistema_atual) <= 80),           -- sistema que usa hoje (Care)
  mensagem         text check (char_length(mensagem) <= 2000),
  versao_politica  text not null,
  status           text not null default 'novo' check (status in ('novo','em_conversa','fechado','descartado')),
  observacoes      text
);
create index if not exists contatos_empresas_quando on public.contatos_empresas (interesse, criado_em desc);
alter table public.contatos_empresas enable row level security;

-- Visitantes só podem ENVIAR. Ninguém de fora lê a tabela.
drop policy if exists "visitantes podem enviar contato de empresa" on public.contatos_empresas;
create policy "visitantes podem enviar contato de empresa"
  on public.contatos_empresas for insert to anon, authenticated
  with check (status = 'novo' and observacoes is null);
revoke all on public.contatos_empresas from anon, authenticated;
grant insert (interesse, tipo_empresa, empresa, cidade, nome, email, whatsapp, profissionais, sistema_atual, mensagem, versao_politica)
  on public.contatos_empresas to anon, authenticated;

-- A administração lê e atualiza pelo painel (mesma regra das outras áreas de admin).
drop policy if exists "admin ve contatos de empresas" on public.contatos_empresas;
create policy "admin ve contatos de empresas" on public.contatos_empresas for select to authenticated using (public.eh_admin());
drop policy if exists "admin atualiza contatos de empresas" on public.contatos_empresas;
create policy "admin atualiza contatos de empresas" on public.contatos_empresas for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());
grant select, update (status, observacoes) on public.contatos_empresas to authenticated;

-- ---------- Aviso por e-mail a cada contato novo ----------
-- ✏️ Troque o endereço abaixo se quiser receber em outro e-mail.
--    Ele precisa estar encaminhado no ImprovMX (como o contato@).
create or replace function public._aviso_contato_empresa() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cfg public.config_email;
  destino constant text := 'contato@abano.com.br';
  v_assunto text;
begin
  select * into cfg from public.config_email where id = 1;
  if cfg is null then return new; end if;
  v_assunto := case new.interesse
    when 'care'         then 'Interesse no Abanô Care: '
    when 'parceria'     then 'Parceria Abanô Empresas: '
    when 'publicidade'  then 'Publicidade Abanô Empresas: '
    when 'profissional' then 'Rede de profissionais: '
    else 'Contato Abanô Empresas: ' end;
  perform public._resend_lote(jsonb_build_array(jsonb_build_object(
    'from', cfg.remetente,
    'to', jsonb_build_array(destino),
    'reply_to', new.email,
    'subject', v_assunto || left(new.empresa, 80) || ' (' || new.cidade || ')',
    'html', '<p><b>Novo contato pelo Abanô Empresas</b></p>'
         || '<p>Interesse: ' || public._esc(new.interesse)
         || '<br>Tipo de empresa: ' || public._esc(new.tipo_empresa)
         || '<br>Empresa: ' || public._esc(new.empresa)
         || '<br>Cidade: ' || public._esc(new.cidade)
         || '<br>Nome: ' || public._esc(new.nome)
         || '<br>E-mail: ' || public._esc(new.email)
         || '<br>WhatsApp: ' || public._esc(coalesce(new.whatsapp, '(não informado)'))
         || case when new.profissionais is not null then '<br>Profissionais na equipe: ' || public._esc(new.profissionais) else '' end
         || case when new.sistema_atual is not null then '<br>Sistema que usa hoje: ' || public._esc(new.sistema_atual) else '' end
         || '<br>Recebido em: ' || to_char(new.criado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') || '</p>'
         || '<p>Mensagem:<br>' || replace(public._esc(coalesce(new.mensagem, '(sem mensagem)')), E'\n', '<br>') || '</p>'
         || '<p>Responda este e-mail para falar direto com a pessoa. Depois, atualize o status em Table Editor → contatos_empresas.</p>'
  )));
  return new;
exception when others then
  raise warning 'Abanô: aviso de contato de empresa não enviado: %', sqlerrm;
  return new;
end $$;

drop trigger if exists contatos_empresas_aviso on public.contatos_empresas;
create trigger contatos_empresas_aviso
  after insert on public.contatos_empresas
  for each row execute function public._aviso_contato_empresa();

-- ---------- Retenção: apaga contatos com mais de 2 anos ----------
-- (mesmo prazo dos pedidos de divulgação na Política de privacidade)
create or replace function public.limpar_contatos_empresas_antigos() returns int
language sql security definer set search_path = public as $$
  with apagados as (
    delete from public.contatos_empresas where criado_em < now() - interval '2 years' returning 1
  ) select count(*)::int from apagados;
$$;
revoke all on function public.limpar_contatos_empresas_antigos() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'abano-limpar-contatos-empresas';
  perform cron.schedule('abano-limpar-contatos-empresas', '20 6 * * *', 'select public.limpar_contatos_empresas_antigos()');
exception when others then
  raise warning 'Abanô: não foi possível agendar a limpeza (ative pg_cron em Database > Extensions e rode de novo): %', sqlerrm;
end $$;

-- Avisa a API do Supabase sobre as mudanças
notify pgrst, 'reload schema';

-- Conferência: deve listar 3 itens com "ok"
select 'tabela de contatos de empresas' as item, case when to_regclass('public.contatos_empresas') is not null then 'ok' else 'FALTA' end as status
union all select 'aviso por e-mail', case when exists (select 1 from pg_trigger where tgname = 'contatos_empresas_aviso') then 'ok' else 'FALTA' end
union all select 'limpeza automática', case when exists (select 1 from cron.job where jobname = 'abano-limpar-contatos-empresas') then 'ok' else 'FALTA (ative pg_cron em Database > Extensions e rode de novo)' end;
