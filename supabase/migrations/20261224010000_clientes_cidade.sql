-- Cidade do cliente (formato "Cidade/UF") salva junto do cadastro.
alter table public.clientes add column if not exists cidade text;
