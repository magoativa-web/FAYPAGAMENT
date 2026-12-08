-- Programa Indique e Ganhe
-- Recompensa de um mês por primeira assinatura paga de cada usuário indicado.
create table if not exists public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  referrer_user_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null references public.profiles(id) on delete cascade,
  payment_id text not null unique,
  months_rewarded integer not null default 1 check (months_rewarded = 1),
  created_at timestamptz not null default now(),
  constraint referral_rewards_one_per_referred unique (referred_user_id),
  constraint referral_rewards_not_self check (referrer_user_id <> referred_user_id)
);


create unique index if not exists profiles_referral_code_unique_idx
  on public.profiles (referral_code)
  where referral_code is not null;

create index if not exists referral_rewards_referrer_created_idx
  on public.referral_rewards (referrer_user_id, created_at desc);

alter table public.referral_rewards enable row level security;
revoke all on public.referral_rewards from anon, authenticated;
grant all on public.referral_rewards to service_role;

create or replace function public.get_referral_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_code text;
  v_total integer;
  v_active integer;
  v_months integer;
  v_referrals jsonb;
begin
  if v_user is null then
    raise exception 'Autenticação necessária';
  end if;

  select p.referral_code into v_code
  from public.profiles p
  where p.id = v_user;

  select count(*)::integer,
         count(*) filter (
           where p.plan_status = 'active'
             and p.plan_expires_at > now()
         )::integer
    into v_total, v_active
  from public.profiles p
  where p.referred_by = v_user;

  select coalesce(sum(r.months_rewarded), 0)::integer
    into v_months
  from public.referral_rewards r
  where r.referrer_user_id = v_user;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', coalesce(nullif(p.nome, ''), 'Indicação'),
        'created_at', p.created_at,
        'status', case
          when p.plan_status = 'active' and p.plan_expires_at > now() then 'active'
          when p.trial_ends_at > now() then 'trial'
          else 'inactive'
        end,
        'rewarded', exists (
          select 1 from public.referral_rewards r
          where r.referred_user_id = p.id
        )
      )
      order by p.created_at desc
    ),
    '[]'::jsonb
  )
  into v_referrals
  from public.profiles p
  where p.referred_by = v_user;

  return jsonb_build_object(
    'referral_code', v_code,
    'invited_count', coalesce(v_total, 0),
    'active_count', coalesce(v_active, 0),
    'months_earned', coalesce(v_months, 0),
    'referrals', v_referrals
  );
end;
$function$;

revoke all on function public.get_referral_dashboard() from public, anon;
grant execute on function public.get_referral_dashboard() to authenticated;

create or replace function public.process_referral_payment(p_paid_user uuid, p_payment_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_referrer uuid;
  v_reward_id uuid;
  v_base timestamptz;
  v_new_expiry timestamptz;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Acesso restrito ao serviço de pagamentos';
  end if;
  if p_paid_user is null or nullif(trim(p_payment_id), '') is null then
    raise exception 'Dados de pagamento inválidos';
  end if;

  select p.referred_by into v_referrer
  from public.profiles p
  where p.id = p_paid_user
    and p.is_master = false;

  if v_referrer is null then
    return jsonb_build_object('awarded', false, 'reason', 'no_referrer');
  end if;

  insert into public.referral_rewards (referrer_user_id, referred_user_id, payment_id)
  values (v_referrer, p_paid_user, trim(p_payment_id))
  on conflict do nothing
  returning id into v_reward_id;

  if v_reward_id is null then
    return jsonb_build_object('awarded', false, 'reason', 'already_rewarded');
  end if;

  select greatest(coalesce(p.plan_expires_at, p.trial_ends_at, now()), now())
    into v_base
  from public.profiles p
  where p.id = v_referrer
    and p.is_master = false;

  if v_base is null then
    delete from public.referral_rewards where id = v_reward_id;
    return jsonb_build_object('awarded', false, 'reason', 'referrer_not_found');
  end if;

  v_new_expiry := (
    (
      (v_base at time zone 'America/Sao_Paulo')::date + interval '1 month'
    )::date + time '23:59:59.999'
  ) at time zone 'America/Sao_Paulo';

  update public.profiles
  set plan_status = 'active',
      plan_expires_at = v_new_expiry,
      trial_ends_at = null
  where id = v_referrer
    and is_master = false;

  update public.user_data
  set data = jsonb_set(
        coalesce(data, '{}'::jsonb),
        '{notifications}',
        coalesce(data -> 'notifications', '[]'::jsonb) ||
        jsonb_build_array(jsonb_build_object(
          'id', 'referral-' || replace(gen_random_uuid()::text, '-', ''),
          'type', 'system',
          'title', 'Você ganhou 1 mês grátis!',
          'message', 'Sua indicação assinou o FayPagament. Seu plano recebeu mais 1 mês grátis.',
          'date', now(),
          'read', false,
          'href', '/indique-e-ganhe',
          'eventKey', 'referral-reward:' || v_reward_id::text
        )),
        true
      ),
      updated_at = now()
  where user_id = v_referrer;

  return jsonb_build_object(
    'awarded', true,
    'referrer_user_id', v_referrer,
    'months_rewarded', 1,
    'plan_expires_at', v_new_expiry
  );
end;
$function$;

revoke all on function public.process_referral_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.process_referral_payment(uuid, text) to service_role;
