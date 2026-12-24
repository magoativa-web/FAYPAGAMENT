-- Arquivar / lixeira de clientes: o cron de cobrança ignora clientes com essas datas preenchidas.
alter table public.clientes add column if not exists arquivado_em timestamptz;
alter table public.clientes add column if not exists excluido_em timestamptz;
