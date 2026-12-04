-- FayPagament — schema Supabase
-- Execute no SQL Editor do seu projeto Supabase.

create table if not exists public.lembretes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('antecipado', 'vencimento', 'atrasado')),
  ativo boolean not null default false,
  dias integer not null default 0,
  horario text not null default '09:00',
  mensagem text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.lembretes enable row level security;

drop policy if exists "Usuários leem seus próprios lembretes" on public.lembretes;
create policy "Usuários leem seus próprios lembretes"
  on public.lembretes for select
  using (auth.uid() = user_id);

drop policy if exists "Usuários inserem seus próprios lembretes" on public.lembretes;
create policy "Usuários inserem seus próprios lembretes"
  on public.lembretes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Usuários atualizam seus próprios lembretes" on public.lembretes;
create policy "Usuários atualizam seus próprios lembretes"
  on public.lembretes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuários excluem seus próprios lembretes" on public.lembretes;
create policy "Usuários excluem seus próprios lembretes"
  on public.lembretes for delete
  using (auth.uid() = user_id);

create or replace function public.touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch
  before update on public.user_data
  for each row execute function public.touch_updated_at();

drop trigger if exists lembrete_touch on public.lembretes;
create trigger lembrete_touch
  before update on public.lembretes
  for each row execute function public.touch_updated_at();

create table if not exists public.envios_lembretes (
  id uuid primary key default gen_random_uuid(),
  parcela_id text not null,
  tipo text not null check (tipo in ('antecipado', 'vencimento', 'atrasado')),
  enviado_em timestamptz not null default now(),
  usuario_id uuid not null references auth.users(id) on delete cascade
);

alter table public.envios_lembretes enable row level security;

create table if not exists public.instalments (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contratos(id) on delete cascade,
  number integer not null,
  due_date date not null,
  amount numeric(10,2) not null default 0,
  paid_amount numeric(10,2) not null default 0,
  status text not null default 'aberta'
    check (status in ('aberta', 'paga', 'atrasada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.instalments enable row level security;

drop policy if exists "Usuários leem suas próprias parcelas" on public.instalments;
create policy "Usuários leem suas próprias parcelas"
  on public.instalments for select
  using (auth.uid() = (select user_id from public.contratos where id = contract_id));

drop policy if exists "Usuários atualizam suas próprias parcelas" on public.instalments;
create policy "Usuários atualizam suas próprias parcelas"
  on public.instalments for update
  using (auth.uid() = (select user_id from public.contratos where id = contract_id));

drop trigger if exists instalments_touch on public.instalments;
create trigger instalments_touch
  before update on public.instalments
  for each row execute function public.touch_updated_at();

drop policy if exists "Usuários leem seus próprios envios de lembrete" on public.envios_lembretes;
create policy "Usuários leem seus próprios envios de lembrete"
  on public.envios_lembretes for select
  using (auth.uid() = usuario_id);

drop policy if exists "Usuários inserem seus próprios envios de lembrete" on public.envios_lembretes;
create policy "Usuários inserem seus próprios envios de lembrete"
  on public.envios_lembretes for insert
  with check (auth.uid() = usuario_id);

alter table public.user_data enable row level security;

drop policy if exists "Usuários leem seus próprios dados" on public.user_data;
create policy "Usuários leem seus próprios dados"
  on public.user_data for select
  using (auth.uid() = user_id);

drop policy if exists "Usuários inserem seus próprios dados" on public.user_data;
create policy "Usuários inserem seus próprios dados"
  on public.user_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "Usuários atualizam seus próprios dados" on public.user_data;
create policy "Usuários atualizam seus próprios dados"
  on public.user_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuários excluem seus próprios dados" on public.user_data;
create policy "Usuários excluem seus próprios dados"
  on public.user_data for delete
  using (auth.uid() = user_id);

create or replace function public.touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch
  before update on public.user_data
  for each row execute function public.touch_updated_at();
