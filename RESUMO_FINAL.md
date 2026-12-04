# FayPagament — Resumo da implementação

## Commit
- `4550992` — "Backend WhatsApp para VPS, tema e notificacoes"
- Anterior: `03115b7` — "Simplifica interface e remove dados ficticios"

## 1. Backend WhatsApp para VPS

### `server/index.mjs`
- Porta `PORT` via variável de ambiente (padrão 3001)
- CORS restrito a `ALLOWED_ORIGIN` (ex.: `https://faypagament.vercel.app`)
- Rotas protegidas (`/api/whatsapp/start`, `/logout`, `/send`):
  - Exigem `Authorization: Bearer <access_token>`
  - Validam o token com Supabase (`supabase.auth.getUser`)
  - Só aceitam se `profiles.is_master = true` na tabela profiles
- Rota pública (`/api/whatsapp/status`):
  - Apenas `{ connected, connecting, qr, lastError }`
  - Não expõe telefone nem dados de clientes
- Sessão Baileys salva em `WHATSAPP_AUTH_DIR` (sobrescreve ao reiniciar)
- Nenhuma chave escrita no código — tudo por variáveis de ambiente

### `server/.env.example`
```
# Porta HTTP do servidor (padrão: 3001)
PORT=

# Origem exata do front-end no CORS (ex.: https://faypagament.vercel.app)
ALLOWED_ORIGIN=

# Projeto Supabase usado para validar o access token e profiles.is_master
SUPABASE_URL=
SUPABASE_ANON_KEY=

# Diretório persistente da sessão Baileys
WHATSAPP_AUTH_DIR=
```

### `ecosystem.config.cjs`
- Configuração PM2 para `server/index.mjs`
- Instances 1, fork, autorestart, env vars

### `server/README.md`
- Instruções de instalação na VPS (`npm ci`, `npm run build`, `pm2 start`, `pm2 save`, `pm2 startup`)
- Documentação dos endpoints
- Segurança e operação

## 2. Front (Vercel)

### Integração WhatsApp
- `VITE_WHATSAPP_API_URL` definida → front usa essa URL como base das chamadas `/api/whatsapp`
- Header `Authorization: Bearer <token>` enviado automaticamente via `WhatsAppGatewayContext`
- Sem a variável → continua mostrando "WhatsApp indisponível" e modo demonstração

### Tema
- Botão no topo alterna `db.settings.theme` entre `'dark'` e `'light'`
- CSS já tem tokens `:root` e `[data-theme='light']`

### Notificações
- Botão no topo abre página `/notificacoes`
- Página `Notificacoes.tsx` lista notificações, pode ficar vazia com mensagem "Nenhuma notificação"

### Cabeçalho (Topbar)
- Tema claro/escuro
- Sino de notificações
- Dropdown perfil: nome/email do usuário logado, botão "Sair da conta"
- Removidos: busca, "Minha revenda", "Novo contrato", sparkles/enfeites

### Navegação (Sidebar)
- Mantido: Dashboard, Clientes, Contratos, Parcelas, Recebimentos, Financeiro, WhatsApp, Configurações
- Removido: Despesas, Notificações (página própria mas simplificada), Feedback, Relatórios, Minha Revenda, Sub-clientes, Cobranças

### Dashboard
- Removido: cartão WhatsApp, "Primeiros passos", status pill, período texto ("01/12/2026 — 04/12/2026 · atualizado agora")
- Mantido: título, breadcrumb, frase de apoio, selector de período com "Este mês" por padrão, cards, gráficos, próximas cobranças

### Páginas simplificadas
- `Configuracoes.tsx`: apenas nome, e-mail, WhatsApp do usuário, alterar senha, sair
- `Financeiro.tsx`: streamlined, removed "Insight do mês", links para rotas removidas
- `Notificacoes.tsx`: simples, vazia quando sem dados
- `WhatsApp.tsx`: usa gateway real quando `VITE_WHATSAPP_API_URL` setado

### Dados
- `seed.ts`: empresa, responsável, CPF/CNPJ, telefone, e-mail, endereço → todos vazios (carteira zero)
- Templates de mensagem → strings vazias
- Regras de cobrança → array vazio

## 3. Variáveis de ambiente

### Front (.env.local / Vercel)
```
VITE_SUPABASE_URL=https://gncyjgueahjdxchcxuvy.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua_chave
# Opcional: VITE_WHATSAPP_API_URL=https://seu-dominio.com
```

### Server (server/.env)
```
PORT=3001
ALLOWED_ORIGIN=https://faypagament.vercel.app
SUPABASE_URL=https://gncyjgueahjdxchcxuvy.supabase.co
SUPABASE_ANON_KEY=sua_chave
WHATSAPP_AUTH_DIR=server/auth_info
```

## Comandos VPS
```bash
cd /var/www/faypagament
npm ci
npm run build           # tsc -b && vite build
cp server/.env.example server/.env
# edite server/.env com os valores reais
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup            # segue o comando que o PM2 exibe
```

## O que foi removido (em tópico)
- Dados fictícios em seed.ts, navigation, configurações
- Rotas: /despesas, /feedback, /relatorios, /revenda, /sub-clientes, /cobranças
- Itens de menu: Despesas, Notificações (item de menu), Feedback/Sugestões, Relatórios, Minha Revenda, Meus Sub-clientes, Cobranças (footer)
- Botões: "Tema claro", "Novo contrato", busca, sparkles
- Textos: "Fernanda", "Fay Pagamentos", "contato@faypagament.com.br", status pill, período texto
- Ícones desnecessários

## O que foi mantido
- Login, Cadastro, RedefinirSenha (lógicas originais)
- Tabela `clientes` no Supabase (não alterada)
- Páginas ativas: Dashboard, Clientes, Contratos, Parcelas, Recebimentos, Financeiro, WhatsApp, Configurações
- Lógica de autenticação (signUp com options.data, resetPasswordForEmail, etc.)
- Carteira vazia (sem dados de exemplo)
- Tema dark-green inspirado no referência
- Google SVG oficial + Apple icon Simple Icons
- RLS por usuário na tabela `user_data`
