-- Tabela de clientes do FayPagament
-- Execute no SQL Editor do seu projeto Supabase.

create table if not exists public.clientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  cpf text,
  telefone text,
  email text,
  endereco text,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.clientes enable row level security;

drop policy if exists "Usuários veem seus próprios clientes" on public.clientes;
create policy "Usuários veem seus próprios clientes"
  on public.clientes for select
  using (auth.uid() = user_id);

drop policy if exists "Usuários inserem seus próprios clientes" on public.clientes;
create policy "Usuários inserem seus próprios clientes"
  on public.clientes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Usuários atualizam seus próprios clientes" on public.clientes;
create policy "Usuários atualizam seus próprios clientes"
  on public.clientes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Usuários excluem seus próprios clientes" on public.clientes;
create policy "Usuários excluem seus próprios clientes"
  on public.clientes for delete
  using (auth.uid() = user_id);

create or replace function public.touch_clientes_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists clientes_touch on public.clientes;
create trigger clientes_touch
  before update on public.clientes
  for each row execute function public.touch_clientes_updated_at();

-- Índice para busca rápida por usuário
create index if not exists clientes_user_id_idx on public.clientes(user_id);
