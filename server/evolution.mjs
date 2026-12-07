import { timingSafeEqual } from 'node:crypto'

function readConfig() {
  return {
    apiUrl: (process.env.EVOLUTION_API_URL || '').trim().replace(/\/+$/, ''),
    apiKey: (process.env.EVOLUTION_API_KEY || '').trim(),
    instance: (process.env.EVOLUTION_INSTANCE_NAME || 'faypagament').trim(),
    webhookSecret: (process.env.EVOLUTION_WEBHOOK_SECRET || '').trim(),
    webhookUrl: (process.env.EVOLUTION_WEBHOOK_URL || '').trim(),
  }
}
const REQUEST_TIMEOUT_MS = 12_000

let currentQr = null

export function evolutionIsConfigured() {
  const config = readConfig()
  return Boolean(config.apiUrl && config.apiKey && config.instance)
}

function assertConfigured() {
  if (!evolutionIsConfigured()) {
    throw new Error('Evolution API ainda não configurada na VPS.')
  }
  return readConfig()
}

async function evolutionRequest(path, options = {}) {
  const config = assertConfigured()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${config.apiUrl}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        apikey: config.apiKey,
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const message = payload?.message || payload?.error || `Evolution API respondeu HTTP ${response.status}.`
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
  const { instance } = readConfig()
  const payload = await evolutionRequest(`/instance/connectionState/${encodeURIComponent(instance)}`)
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
  const { instance, webhookUrl, webhookSecret } = readConfig()
  const payload = await evolutionRequest(`/instance/connect/${encodeURIComponent(instance)}`)
  currentQr = typeof payload?.base64 === 'string'
    ? payload.base64
    : typeof payload?.qrcode?.base64 === 'string'
      ? payload.qrcode.base64
      : typeof payload?.code === 'string'
        ? payload.code
        : null

  if (webhookUrl && webhookSecret) {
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
  const { instance } = readConfig()
  await evolutionRequest(`/instance/logout/${encodeURIComponent(instance)}`, { method: 'DELETE' })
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
  const { instance } = readConfig()
  const number = digits.startsWith('55') ? digits : `55${digits}`
  const result = await evolutionRequest(`/message/sendText/${encodeURIComponent(instance)}`, {
    method: 'POST',
    body: JSON.stringify({
      number,
      textMessage: { text: String(message) },
    }),
  })
  return { ok: true, id: result?.key?.id || result?.messageId || null }
}

export async function evolutionConfigureWebhook() {
  const { instance, webhookUrl, webhookSecret } = readConfig()
  if (!webhookUrl || !webhookSecret) {
    throw new Error('Defina EVOLUTION_WEBHOOK_URL e EVOLUTION_WEBHOOK_SECRET na VPS antes de configurar o webhook.')
  }
  return evolutionRequest(`/event/webhook/set/${encodeURIComponent(instance)}`, {
    method: 'POST',
    body: JSON.stringify({
      webhook: {
        enabled: true,
        url: webhookUrl,
        headers: { 'x-fay-webhook-secret': webhookSecret },
        byEvents: false,
        base64: false,
        events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE', 'QRCODE_UPDATED', 'SEND_MESSAGE'],
      },
    }),
  })
}

export function verifyEvolutionWebhook(req) {
  const { webhookSecret } = readConfig()
  if (!webhookSecret) return false
  const received = String(req.headers['x-fay-webhook-secret'] || '')
  const expectedBuffer = Buffer.from(webhookSecret)
  const receivedBuffer = Buffer.from(received)
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer)
}

export function summarizeEvolutionWebhook(payload) {
  const event = String(payload?.event || payload?.type || 'UNKNOWN').toUpperCase().replace(/[.-]/g, '_')
  const { instance: configuredInstance } = readConfig()
  const instance = String(payload?.instance || configuredInstance)
  const data = payload?.data || {}
  return {
    event,
    instance,
    messageId: data?.key?.id || data?.id || null,
    fromMe: Boolean(data?.key?.fromMe ?? data?.fromMe),
    remoteJid: data?.key?.remoteJid || data?.remoteJid || null,
  }
}
