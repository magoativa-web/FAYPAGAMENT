# Integração WhatsApp com Evolution API na VPS

## Objetivo

O frontend FayPagament conversa somente com o backend próprio (/api/whatsapp). O backend, hospedado na VPS, conversa com a Evolution API. A chave global da Evolution nunca deve ser enviada ao navegador nem armazenada em variáveis VITE_*.

## Arquitetura

1. FayPagament (Vercel) chama o backend da VPS com o token de sessão Supabase.
2. Backend FayPagament valida a sessão e o perfil master.
3. Backend FayPagament chama a Evolution API usando EVOLUTION_API_KEY.
4. Evolution API envia eventos para POST /api/whatsapp/webhook.
5. O backend valida x-fay-webhook-secret antes de aceitar eventos.

## Variáveis do backend na VPS

Copiar server/.env.example para server/.env e preencher somente quando DNS e HTTPS estiverem prontos:

- WHATSAPP_PROVIDER=evolution
- EVOLUTION_API_URL: URL base HTTPS da Evolution API, sem barra final.
- EVOLUTION_API_KEY: chave global da Evolution API.
- EVOLUTION_INSTANCE_NAME=faypagament
- EVOLUTION_WEBHOOK_URL: URL HTTPS pública do endpoint FayPagament /api/whatsapp/webhook.
- EVOLUTION_WEBHOOK_SECRET: segredo aleatório forte usado no header x-fay-webhook-secret.
- SUPABASE_URL, SUPABASE_ANON_KEY, ALLOWED_ORIGIN e PORT: variáveis já utilizadas pelo backend.

Não colocar EVOLUTION_API_KEY ou EVOLUTION_WEBHOOK_SECRET em .env.local, VITE_*, no código React, no repositório ou em configurações públicas do Vercel.

## Variável do frontend

Quando o backend da VPS estiver publicado, configurar no Vercel:

- VITE_WHATSAPP_API_URL: URL HTTPS do backend FayPagament na VPS (não é a URL direta da Evolution API).

## Fluxo de ativação quando a VPS estiver pronta

1. Instalar e validar a Evolution API, banco/Redis e persistência de sessões na VPS.
2. Criar a instância faypagament na Evolution API com QR Code habilitado.
3. Configurar domínio, certificado HTTPS, firewall e proxy reverso para Evolution e backend FayPagament.
4. Preencher as variáveis privadas do backend.
5. Configurar VITE_WHATSAPP_API_URL no Vercel.
6. Reiniciar o backend; ele configura o webhook da instância quando URL e segredo estiverem preenchidos.
7. Abrir /whatsapp, solicitar QR Code e validar o estado real da conexão.
8. Enviar mensagem de teste e verificar a chegada dos eventos MESSAGES_UPSERT, MESSAGES_UPDATE, CONNECTION_UPDATE, QRCODE_UPDATED e SEND_MESSAGE.

## Endpoints implementados no backend FayPagament

- GET /api/whatsapp/status: consulta o estado da instância.
- POST /api/whatsapp/start: solicita conexão/QR Code.
- POST /api/whatsapp/logout: encerra a sessão.
- POST /api/whatsapp/send: envia texto.
- POST /api/whatsapp/webhook: recebe eventos da Evolution API; exige o header secreto.

As rotas administrativas continuam protegidas por sessão Supabase e perfil master. O webhook não usa sessão de usuário; ele valida o segredo compartilhado configurado na Evolution.

## Situação atual

A integração está preparada no código, mas permanece inativa até que a VPS, os domínios, HTTPS e as variáveis privadas estejam prontos. O painel não deve exibir QR Code fictício nem afirmar que o WhatsApp está conectado antes da confirmação real da Evolution API.

Antes de instalar em produção, confirmar a versão estável suportada da Evolution API e seus requisitos de ativação/licenciamento. Não usar automaticamente a tag latest sem validar as notas da versão escolhida.
