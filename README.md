# FayPagament

Sistema de gestão de empréstimos, contratos, parcelas, recebimentos e cobranças, com integração real ao WhatsApp via QR Code (Baileys) e modo demonstrativo como fallback. A interface foi inspirada no painel de referência (menu lateral verde escuro, cartões de indicadores e tema claro/escuro).

## Começo rápido

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`.

Outros comandos:

O comando `dev` inicia dois processos: a API do WhatsApp na porta `3001` e o Vite na porta `5173`. Se preferir separar:

```bash
npm run dev:server   # API Baileys
npm run dev:web      # interface
```

Outros comandos:

```bash
npm run build     # valida TypeScript e gera dist/
npm run preview   # serve a versão de produção
npm run lint      # oxlint
npm start         # apenas a API do WhatsApp
```

O sistema entra autenticado em modo demonstração. O botão **Sair** leva à tela de login; as credenciais já vêm preenchidas (`admin@faypagament.com.br` / `fay2026`).

## O que está implementado

| Área | Recursos |
|---|---|
| Dashboard | Indicadores da carteira, filtro de período, gráfico de fluxo de caixa, composição da carteira, próximas cobranças, primeiros passos e status da conexão |
| Clientes | Cadastro, edição, exclusão, busca, perfil com contratos e totais, atalho para WhatsApp |
| Contratos | Frequências diária, semanal, quinzenal, mensal e personalizada em dias (ex.: 20 dias), atalhos de prazo 7/15/20/30 dias para o 1º vencimento, simulação de juros, cronograma automático, cancelamento e progresso |
| Parcelas | Filtros por vencimento/atraso/pagas, recebimento parcial ou com encargos, QR de cobrança e recibo |
| Recebimentos | Histórico, filtros, estorno, recibo imprimível/PDF e exportação CSV |
| Despesas | Lançamentos, categorias, resumo por categoria e exportação CSV |
| Financeiro | Fluxo de caixa, resultado mensal, margem, inadimplência e formas de pagamento |
| Notificações | Alertas de atraso, vencimento e pagamento, marcação como lida e atalhos |
| Feedback / Sugestões | Formulário com avaliação por estrelas e histórico de mensagens |
| Relatórios | Seis relatórios prontos para exportar em CSV e resumo executivo para impressão |
| Configurações | Empresa, juros padrão, régua de cobrança, modelos de mensagem, tema, backup/importação e restauração |
| Minha Revenda | Código e link de indicação, QR de convite, comissões, parceiros e nível |
| Meus Sub-clientes | Contas vinculadas, planos, mensalidades, suspensão e exclusão |
| Cobranças | Fila priorizada, régua de cobrança, valor com multa/juros e envio pelo WhatsApp |
| WhatsApp | QR Code de conexão, modelos de mensagem editáveis, automações e teste de envio |

## WhatsApp e QR Code

A integração usa **Baileys** (multi-dispositivo) em um servidor Node:

1. Ao subir a API, ela cria/reutiliza a sessão em `server/auth_info` e gera um **QR Code real**.
2. No celular: **WhatsApp → ⋮ → Dispositivos conectados → Conectar um dispositivo** e aponte a câmera para o QR exibido em **WhatsApp** no painel.
3. A tela consulta `GET /api/whatsapp/status` a cada 2,5 s e Detecta a conexão automaticamente; não é preciso clicar em “Já escaneei”.
4. Com o número conectado, o botão **Enviar pelo WhatsApp** nas cobranças chama `POST /api/whatsapp/send` e envia a mensagem de verdade pelo socket conectado. O teste de envio usa o mesmo caminho.
5. **Desconectar** chama `POST /api/whatsapp/logout`, encerra a sessão e apaga `server/auth_info`; na próxima visita um novo QR é gerado.
6. Cada parcela também possui um **QR de cobrança** com link `wa.me` e mensagem personalizada. Ele continua disponível como alternativa manual, inclusive quando a API está fora do ar.
7. Se a API não estiver rodando, o painel volta automaticamente ao **modo demonstração**: o QR abre o atendimento e a conexão é simulada pelo botão “Já escaneei o código”.

Endpoints da API (todos sob `/api`, com proxy do Vite):

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/api/health` | checagem de saúde |
| GET | `/api/health` | disponibilidade da API |\n| GET | `/api/whatsapp/status` | estado, QR e erro (somente usuário master autenticado) |
| POST | `/api/whatsapp/start` | solicita nova sessão/QR |
| POST | `/api/whatsapp/send` | envia `{ to, message }` |
| POST | `/api/whatsapp/logout` | encerra e remove a sessão |

Em produção, hospede a API Node/Baileys em uma VPS (ela precisa permanecer ativa e manter a sessão em disco; não execute esse processo como função serverless da Vercel). Configure `VITE_WHATSAPP_API_URL` no projeto Vercel com a URL HTTPS pública da API. No `server/.env`, defina `ALLOWED_ORIGIN=https://faypagament.vercel.app`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (chave publicável/anon; nunca `service_role`) e `WHATSAPP_AUTH_DIR` em armazenamento persistente. O endpoint de status que contém o QR e as ações de conexão/envio exigem usuário autenticado no Supabase com `profiles.is_master=true`.

## Supabase (banco + autenticação)

O projeto suporta dois modos:

- **Sem `.env.local`**: modo local atual, dados no navegador e login de demonstração.
- **Com `.env.local`**: autenticação real (Supabase Auth) e carteira sincronizada na tabela `user_data`, com RLS por usuário.

Para ativar:

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Execute o arquivo [`supabase/schema.sql`](supabase/schema.sql) no **SQL Editor** do projeto.
3. Copie `.env.example` para `.env.local` e preencha:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON
```

4. Reinicie `npm run dev`. A tela de login passa a oferecer **Entrar** e **Criar conta**.
5. Cada usuário possui um documento JSON próprio em `public.user_data`, protegido por políticas RLS (`auth.uid() = user_id`). As alterações são salvas automaticamente após ~600 ms de inatividade.

O rodapé do menu mostra o estado da sincronização: **Supabase conectado**, **Sincronizando...** ou **Armazenamento local**. Se a tabela não existir ou as chaves estiverem erradas, o sistema continua funcionando em modo local.

> A chave anon é segura para o front-end porque as políticas RLS limitam o acesso ao próprio usuário. Não coloque a `service_role` em variáveis `VITE_*`.

## Dados

- No modo local, os dados ficam no navegador, na chave `faypagament.db.v2` (`localStorage`).
- O sistema é iniciado com uma carteira vazia: clientes, contratos, parcelas, recebimentos, despesas e indicadores começam em zero. Cadastre seus próprios dados ou use **Configurações → Dados e backup** para importar um backup.
- Em **Configurações → Dados e backup** é possível exportar/importar JSON e restaurar a demonstração.
- Cálculo: juros simples sobre o valor emprestado; cada parcela pode receber multa e juros de mora após o vencimento.

## Estrutura

```
server/
  index.mjs     API Express + Baileys (QR, status, envio e logout)
  auth_info/    sessão do WhatsApp (gerada em runtime, ignorada pelo git)
src/
  components/   layout, tabelas, modais, gráficos, QR e formulários
  context/      autenticação e ponte com a API do WhatsApp
  data/         seed vazio e navegação
  lib/          formatação, datas, cálculos, analytics, CSV e links wa.me
  pages/        telas do sistema
  store/        estado global persistido
  types.ts      modelos de dados
  index.css     design system completo (tema escuro/claro)
```

Stack: React 19, TypeScript, Vite, React Router, Recharts, lucide-react, qrcode.react, Supabase, Express, Baileys e Pino.
