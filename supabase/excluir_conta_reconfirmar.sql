-- Abanô — Excluir conta só depois de a pessoa confirmar que é ela.
-- A página pede a senha (ou um novo login com o Google) logo antes de excluir.
-- Aqui o banco garante o mesmo: só exclui se a pessoa entrou nos últimos 15 minutos.
-- Pode rodar de novo.

create or replace function public.excluir_minha_conta() returns boolean
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_email text; v_login timestamptz;
begin
  if v_uid is null then raise exception 'Entre na sua conta.' using errcode = '42501'; end if;
  select email, last_sign_in_at into v_email, v_login from auth.users where id = v_uid;
  if v_login is null or v_login < now() - interval '15 minutes' then
    raise exception 'Por segurança, confirme sua senha (ou entre de novo com o Google) antes de excluir a conta.' using errcode = '42501';
  end if;
  delete from public.lista_espera where lower(email) = lower(v_email);
  delete from auth.users where id = v_uid;
  return true;
end $$;
revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;

-- Conferência
select case when position('15 minutes' in pg_get_functiondef('public.excluir_minha_conta()'::regprocedure)) > 0
  then 'ok: excluir conta pede login recente' else 'FALTA: excluir conta pede login recente' end as conferencia;
