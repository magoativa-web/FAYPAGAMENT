-- Resolve apenas o nome público do indicador a partir do código compartilhado.
create or replace function public.get_referrer_name(p_referral_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select nullif(btrim(p.nome), '')
  from public.profiles p
  where p.referral_code = btrim(p_referral_code)
    and length(btrim(p_referral_code)) between 4 and 64
  limit 1;
$function$;

revoke all on function public.get_referrer_name(text) from public;
grant execute on function public.get_referrer_name(text) to anon, authenticated;
