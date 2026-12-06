create or replace function public.require_existing_profile_for_social_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  auth_provider text;
begin
  auth_provider := coalesce(new.raw_app_meta_data->>'provider', '');

  if auth_provider in ('google', 'apple') and not exists (
    select 1
    from auth.users u
    join public.profiles p on p.id = u.id
    where lower(u.email) = lower(new.email)
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Faça seu cadastro primeiro com nome, e-mail, WhatsApp e senha. Depois entre com Google ou Apple usando o mesmo e-mail.';
  end if;

  return new;
end;
$$;

revoke all on function public.require_existing_profile_for_social_auth() from public, anon, authenticated;

drop trigger if exists require_existing_profile_for_social_auth on auth.users;
create trigger require_existing_profile_for_social_auth
before insert on auth.users
for each row
execute function public.require_existing_profile_for_social_auth();
