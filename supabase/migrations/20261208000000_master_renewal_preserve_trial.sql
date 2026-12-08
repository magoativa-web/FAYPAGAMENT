-- Keep remaining trial time when a Master converts a trial into a paid plan.
-- Every selected term is added as calendar months and expires at 23:59:59.999 in São Paulo.
create or replace function public.master_renew_profile(target_user uuid, months_to_add integer)
returns timestamptz
language plpgsql
security definer
set search_path to ''
as $function$
declare
  new_expiry timestamptz;
  renewal_base timestamptz;
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and is_master = true
  ) then
    raise exception 'Acesso negado';
  end if;

  if months_to_add not in (1, 3, 6, 12) then
    raise exception 'Período inválido';
  end if;

  select greatest(coalesce(p.plan_expires_at, p.trial_ends_at, now()), now())
    into renewal_base
  from public.profiles p
  where p.id = target_user and p.is_master = false;

  if renewal_base is null then
    raise exception 'Conta não encontrada';
  end if;

  new_expiry := (
    (
      (renewal_base at time zone 'America/Sao_Paulo')::date
      + make_interval(months => months_to_add)
    )::date
    + time '23:59:59.999'
  ) at time zone 'America/Sao_Paulo';

  update public.profiles
  set plan_status = 'active',
      plan_expires_at = new_expiry,
      trial_ends_at = null
  where id = target_user and is_master = false;

  return new_expiry;
end;
$function$;
