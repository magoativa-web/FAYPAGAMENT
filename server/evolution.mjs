import { timingSafeEqual } from 'node:crypto'

function readConfig() {
  return {
    apiUrl: (process.env.EVOLUTION_API_URL || '').trim().replace(/\/+$/, ''),
    apiKey: (process.env.EVOLUTION_API_KEY || '').trim(),
    masterInstance: (process.env.EVOLUTION_INSTANCE_NAME || 'faypagament').trim(),
    webhookSecret: (process.env.EVOLUTION_WEBHOOK_SECRET || '').trim(),
    webhookUrl: (process.env.EVOLUTION_WEBHOOK_URL || '').trim(),
  }
}

const REQUEST_TIMEOUT_MS = 12_000
const qrByInstance = new Map()

export function evolutionInstanceForUser(userId, isMaster = false) {
  const { masterInstance } = readConfig()
  if (isMaster) return masterInstance
  const id = String(userId || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
  if (id.length < 16) throw new Error('Não foi possível identificar a conta para conectar o WhatsApp.')
  return `fay_${id.slice(0, 32)}`
}

export function evolutionIsConfigured() {
  const config = readConfig()
  return Boolean(config.apiUrl && config.apiKey && config.masterInstance)
}

function assertConfigured() {
  if (!evolutionIsConfigured()) throw new Error('Evolution API ainda não configurada na VPS.')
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
      const error = new Error(Array.isArray(message) ? message.join(', ') : String(message))
      error.status = response.status
      throw error
    }
    return payload
  } finally {
    clearTimeout(timer)
  }
}

async function ensureInstance(instance) {
  const list = await evolutionRequest('/instance/fetchInstances')
  const instances = Array.isArray(list) ? list : (list?.instances || [])
  if (instances.some((item) => (item?.name || item?.instance?.instanceName || item?.instanceName) === instance)) return

  try {
    await evolutionRequest('/instance/create', {
      method: 'POST',
      body: JSON.stringify({
        instanceName: instance,
        integration: 'WHATSAPP-BAILEYS',
        qrcode: true,
        groupsIgnore: true,
        rejectCall: true,
        alwaysOnline: false,
        readMessages: false,
        readStatus: false,
      }),
    })
  } catch (error) {
    // Creation may race with another request. Accept only if the instance now exists.
    const refreshed = await evolutionRequest('/instance/fetchInstances')
    const current = Array.isArray(refreshed) ? refreshed : (refreshed?.instances || [])
    if (!current.some((item) => (item?.name || item?.instance?.instanceName || item?.instanceName) === instance)) throw error
  }
}

function normalizedState(payload) {
  const state = payload?.instance?.state || payload?.instance?.connectionStatus || payload?.state || ''
  return String(state).toLowerCase()
}

export async function evolutionStatus(instance) {
  let payload
  try {
    payload = await evolutionRequest(`/instance/connectionState/${encodeURIComponent(instance)}`)
  } catch (error) {
    // A new customer has no Evolution instance until they press Connect.
    if (error?.status === 404) return { connected: false, connecting: false, qr: null, lastError: null }
    throw error
  }
  const state = normalizedState(payload)
  const connected = state === 'open' || state === 'connected'
  if (connected) qrByInstance.delete(instance)
  return {
    connected,
    connecting: state === 'connecting',
    qr: qrByInstance.get(instance) || null,
    lastError: null,
  }
}

export async function evolutionStart(instance) {
  await ensureInstance(instance)
  const payload = await evolutionRequest(`/instance/connect/${encodeURIComponent(instance)}`)
  const candidate = payload?.base64 || payload?.qrcode?.base64 || payload?.data?.qrcode?.base64 || null
  if (typeof candidate === 'string' && candidate.length > 40) qrByInstance.set(instance, candidate)
  const status = await evolutionStatus(instance).catch(() => ({
    connected: false, connecting: true, qr: qrByInstance.get(instance) || null, lastError: null,
  }))
  return { ...status, qr: qrByInstance.get(instance) || status.qr }
}

export async function evolutionLogout(instance) {
  await evolutionRequest(`/instance/logout/${encodeURIComponent(instance)}`, { method: 'DELETE' })
  qrByInstance.delete(instance)
  return { ok: true }
}

export async function evolutionSendText(to, message, instance) {
  const digits = String(to || '').replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) throw new Error('Número de WhatsApp inválido.')
  if (!String(message || '').trim()) throw new Error('A mensagem está vazia.')
  if (!instance) throw new Error('Conta WhatsApp não identificada.')
  const number = digits.startsWith('55') ? digits : `55${digits}`
  const result = await evolutionRequest(`/message/sendText/${encodeURIComponent(instance)}`, {
    method: 'POST',
    body: JSON.stringify({ number, text: String(message) }),
  })
  return { ok: true, id: result?.key?.id || result?.messageId || null }
}

export async function evolutionConfigureWebhook(instance = readConfig().masterInstance) {
  const { webhookUrl, webhookSecret } = readConfig()
  if (!webhookUrl || !webhookSecret) throw new Error('Defina EVOLUTION_WEBHOOK_URL e EVOLUTION_WEBHOOK_SECRET na VPS antes de configurar o webhook.')
  return evolutionRequest(`/webhook/set/${encodeURIComponent(instance)}`, {
    method: 'POST',
    body: JSON.stringify({ webhook: {
      enabled: true,
      url: webhookUrl,
      headers: { 'x-fay-webhook-secret': webhookSecret },
      webhookByEvents: false,
      webhookBase64: false,
      events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'CONNECTION_UPDATE', 'QRCODE_UPDATED', 'SEND_MESSAGE'],
    } }),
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

export function updateEvolutionQr(payload) {
  const data = payload?.data || {}
  const instance = String(payload?.instance || '')
  const candidate = data?.qrcode?.base64 || data?.base64 || payload?.qrcode?.base64 || null
  if (instance && typeof candidate === 'string' && candidate.length > 40) {
    qrByInstance.set(instance, candidate)
    return true
  }
  return false
}

export function summarizeEvolutionWebhook(payload) {
  const event = String(payload?.event || payload?.type || 'UNKNOWN').toUpperCase().replace(/[.-]/g, '_')
  const instance = String(payload?.instance || '')
  const data = payload?.data || {}
  return {
    event,
    instance,
    messageId: data?.key?.id || data?.id || null,
    fromMe: Boolean(data?.key?.fromMe ?? data?.fromMe),
    remoteJid: data?.key?.remoteJid || data?.remoteJid || null,
  }
}

[executed on device: NEXOSGESTOR (ab0218b6-bf38-404a-bcd8-9c6fc9924df2)]