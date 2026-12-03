-- FayPagament — schema Supabase
-- Execute no SQL Editor do seu projeto Supabase.

create table if not exists public.user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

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
