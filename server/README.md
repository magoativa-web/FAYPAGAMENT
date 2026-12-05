# Servidor WhatsApp — FayPagament

API Express + Baileys para manter a sessão do WhatsApp conectada 24 horas em uma VPS.

## Requisitos

- Node.js 20 ou superior
- PM2 instalado globalmente (`npm install -g pm2`)
- Tabela `public.profiles` no Supabase com a coluna `is_master` (boolean) e política RLS permitindo que o usuário leia o próprio perfil.

## Variáveis de ambiente

Copie `server/.env.example` para `server/.env` e preencha:

| Variável | Obrigatória | Descrição |
|---|---|---|
| `PORT` | Não | Porta HTTP. Padrão: `3001`. |
| `ALLOWED_ORIGIN` | Sim em produção | Origem exata do front-end, sem barra final. Ex.: `https://faypagament.vercel.app`. |
| `SUPABASE_URL` | Sim | URL do projeto Supabase. |
| `SUPABASE_ANON_KEY` | Sim | Chave publicável (sb_publishable_...) ou anon legada. Usada para validar o token e consultar `profiles.is_master`. Nunca use `service_role`. |
| `WHATSAPP_AUTH_DIR` | Recomendado | Diretório persistente da sessão Baileys. Padrão: `server/auth_info`. Em VPS, use um caminho absoluto, ex.: `/var/lib/faypagament/whatsapp-auth`. |

Nunca use a chave `service_role` no servidor. Nenhuma chave fica escrita no código.

## Instalação na VPS

```bash
cd /var/www/faypagament
npm ci
npm run build
cp server/.env.example server/.env
# edite server/.env com os valores reais
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

O comando `pm2 startup` imprime um comando `sudo` que deve ser executado uma única vez para o PM2 iniciar com a VPS. Depois rode `pm2 save` novamente se alterar a lista de processos.

### Atualizações

```bash
git pull
npm ci
npm run build
pm2 restart faypagament-whatsapp --update-env
```

## Endpoints

| Método | Rota | Autenticação | Finalidade |
|---|---|---|---|
| GET | `/api/health` | Pública | Verificação simples de disponibilidade. |
| GET | `/api/whatsapp/status` | Bearer + master | Estado, QR e erro da sessão. O QR nunca é público. |
| POST | `/api/whatsapp/start` | Bearer + master | Inicia/reinicia a sessão e gera um QR, se necessário. |
| POST | `/api/whatsapp/logout` | Bearer + master | Encerra a sessão e apaga o diretório de autenticação. |
| POST | `/api/whatsapp/send` | Bearer + master | Envia `{ "to": "DDDNUMERO", "message": "texto" }`. |

As rotas de status, QR, conexão e envio exigem `Authorization: Bearer <access_token>` de um usuário com `profiles.is_master = true`. O token é validado com `supabase.auth.getUser`. O QR é informação de pareamento e nunca deve ficar em endpoint público.

## Conexão com o painel Vercel

No projeto Vercel `faypagament`, configure a variável de ambiente:

```env
VITE_WHATSAPP_API_URL=https://api.seudominio.com
```

Use somente a origem pública HTTPS da API (sem acrescentar `/api`). Configure no servidor `ALLOWED_ORIGIN=https://faypagament.vercel.app`. Depois de salvar a variável na Vercel, gere um novo deployment de produção.

## Operação

- A sessão fica em `WHATSAPP_AUTH_DIR` e sobrevive a reinícios do PM2.
- O QR aparece em `GET /api/whatsapp/status` enquanto a conexão não é concluída.
- Para conectar: abra **WhatsApp → Dispositivos conectados → Conectar um dispositivo** e escaneie o QR exibido no painel.
- Se o celular desconectar o dispositivo, a sessão é apagada e um novo QR é gerado ao chamar `/start`.
- Logs: `pm2 logs faypagament-whatsapp`.
- O servidor deve ficar atrás de HTTPS (Nginx/Caddy) em produção. Libere apenas a porta do proxy no firewall.

## Segurança

- CORS restrito a `ALLOWED_ORIGIN`.
- Rotas de conexão e envio exigem usuário master autenticado no Supabase.
- O status público não expõe telefone, sessão ou dados de clientes.
- O diretório `WHATSAPP_AUTH_DIR` contém credenciais da sessão: mantenha permissões restritas e fora do Git.
