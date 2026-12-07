import { timingSafeEqual } from 'node:crypto'

const API_URL = (process.env.EVOLUTION_API_URL || '').trim().replace(/\/+$/, '')
const API_KEY = (process.env.EVOLUTION_API_KEY || '').trim()
const INSTANCE = (process.env.EVOLUTION_INSTANCE_NAME || 'faypagament').trim()
const WEBHOOK_SECRET = (process.env.EVOLUTION_WEBHOOK_SECRET || '').trim()
const WEBHOOK_URL = (process.env.EVOLUTION_WEBHOOK_URL || '').trim()
const REQUEST_TIMEOUT_MS = 12_000

let currentQr = null

export function evolutionIsConfigured() {
  return Boolean(API_URL && API_KEY && INSTANCE)
}

function assertConfigured() {
  if (!evolutionIsConfigured()) {
    throw new Error('Evolution API ainda não configurada na VPS.')
  }
}

async function evolutionRequest(path, options = {}) {
  assertConfigured()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(\${API_URL}\${path}, {
      ...options,
      signal: controller.signal,
      headers: {
        apikey: API_KEY,
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message = payload?.message || payload?.error || \`Evolution API respondeu HTTP \${response.status}.\`
      throw new Error(String(message))
    }
    return payload
  } finally {
    clearTimeout(timer)
  }
}

function normalizedState(payload) {
  const state = payload?.instance?.state || payload?.instance?.connectionStatus || payload?.state || ''
  return String(state).toLowerCase()
}

export async function evolutionStatus() {
  const payload = await evolutionRequest(\`/instance/connectionState/\${encodeURIComponent(INSTANCE)}\`)
  const state = normalizedState(payload)
  const connected = state === 'open' || state === 'connected'
  if (connected) currentQr = null
  return {
    connected,
    connecting: state === 'connecting',
    qr: currentQr,
    lastError: null,
  }
}

export async function evolutionStart() {
  const payload = await evolutionRequest(\`/instance/connect/\${encodeURIComponent(INSTANCE)}\`)
  currentQr = typeof payload?.base64 === 'string'
    ? payload.base64
    : typeof payload?.qrcode?.base64 === 'string'
      ? payload.qrcode.base64
      : typeof payload?.code === 'string'
        ? payload.code
        : null

  if (WEBHOOK_URL && WEBHOOK_SECRET) {
    await evolutionConfigureWebhook()
  }

  const status = await evolutionStatus().catch(() => ({
    connected: false,
    connecting: true,
    qr: currentQr,
    lastError: null,
  }))
  return { ...status, qr: currentQr || status.qr }
}

export async function evolutionLogout() {
  await evolutionRequest(\`/instance/logout/\${encodeURIComponent(INSTANCE)}\`, { method: 'DELETE' })
  currentQr = null
  return { ok: true }
}

export async function evolutionSendText(to, message) {
  const digits = String(to || '').replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) {
    throw new Error('Número de WhatsApp inválido.')
  }
  if (!String(message || '').trim()) {
    throw new Error('A mensagem está vazia.')
  }
  const number = digits.startsWith('55') ? digits : \`55\${digits}\`
  const result = await evolutionRequest(\`/message/sendText/\${encodeURIComponent(INSTANCE)}\`, {
    method: 'POST',
    body: JSON.stringify({
      number,
      textMessage: { text: String(message) },
    }),
  })
  return { ok: true, id: result?.key?.id || result?.messageId || null }
}

export async function evolutionConfigureWebhook() {
  if (!WEBHOOK_URL || !WEBHOOK_SECRET) {
    throw new Error('Defina EVOLUTION_WEBHOOK_URL e EVOLUTION_WEBHOOK_SECRET na VPS antes de configurar o webhook.')
  }
  return evolutionRequest(\`/event/webhook/set/\${encodeURIComponent(INSTANCE)}\`, {
    method: 'POST',
    body: JSON.stringify({
      webhook: {
        enabled: true,
        url: WEBHOOK_URL,
        headers: { 'x-fay-webhook-secret': WEBHOOK_SECRET },
        byEvents: false,
        base64: false,
        events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE', 'QRCODE_UPDATED', 'SEND_MESSAGE'],
      },
    }),
  })
}

export function verifyEvolutionWebhook(req) {
  if (!WEBHOOK_SECRET) return false
  const received = String(req.headers['x-fay-webhook-secret'] || '')
  const expectedBuffer = Buffer.from(WEBHOOK_SECRET)
  const receivedBuffer = Buffer.from(received)
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer)
}

export function summarizeEvolutionWebhook(payload) {
  const event = String(payload?.event || payload?.type || 'UNKNOWN').toUpperCase()
  const instance = String(payload?.instance || INSTANCE)
  const data = payload?.data || {}
  return {
    event,
    instance,
    messageId: data?.key?.id || data?.id || null,
    fromMe: Boolean(data?.key?.fromMe ?? data?.fromMe),
    remoteJid: data?.key?.remoteJid || data?.remoteJid || null,
  }
}
