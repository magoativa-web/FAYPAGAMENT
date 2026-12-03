import express from 'express'
import cors from 'cors'
import fs from 'node:fs/promises'
import path from 'node:path'
import pino from 'pino'
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys'

const PORT = Number(process.env.PORT || 3001)
const AUTH_DIR = path.resolve(process.cwd(), 'server', 'auth_info')
const API_TOKEN = process.env.FAY_WHATSAPP_TOKEN || ''

const app = express()
app.use(cors({ origin: true }))
app.use(express.json({ limit: '64kb' }))

// Token opcional para expor o serviço além do localhost.
app.use('/api', (req, res, next) => {
  if (!API_TOKEN || req.headers['x-api-key'] === API_TOKEN) return next()
  return res.status(401).json({ ok: false, error: 'Não autorizado.' })
})

let sock = null
let connecting = false
let connected = false
let qr = null
let phone = null
let lastError = null
let reconnectTimer = null
let reconnectAttempts = 0

function status() {
  return { connected, connecting, qr, phone, lastError }
}

async function startSocket() {
  if (sock || connecting) return status()
  connecting = true
  lastError = null
  try {
    await fs.mkdir(AUTH_DIR, { recursive: true })
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)

    let version
    try {
      const latest = await fetchLatestBaileysVersion()
      version = latest.version
    } catch {
      // Baileys usa a versão padrão quando não consegue consultar a versão atual.
    }

    const socket = makeWASocket({
      version,
      auth: state,
      printQRInTerminal: false,
      browser: ['FayPagament', 'Chrome', '1.0.0'],
      logger: pino({ level: 'silent' }),
      getMessage: async () => undefined,
      connectTimeoutMs: 60_000,
    })

    sock = socket
    socket.ev.on('creds.update', saveCreds)
    socket.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr: newQr } = update
      if (newQr) {
        qr = newQr
        lastError = null
      }
      if (connection === 'connecting') connecting = true

      if (connection === 'open') {
        connected = true
        connecting = false
        qr = null
        lastError = null
        reconnectAttempts = 0
        if (reconnectTimer) clearTimeout(reconnectTimer)
        reconnectTimer = null
        const rawId = socket.user?.id || ''
        phone = rawId.split(':')[0]?.split('@')[0] || null
        console.log(`[whatsapp] conectado como ${phone || 'número desconhecido'}`)
      }

      if (connection === 'close') {
        connected = false
        connecting = false
        qr = null
        const code = lastDisconnect?.error?.output?.statusCode
        if (code === DisconnectReason.loggedOut) {
          lastError = 'Sessão encerrada no celular. Escaneie um novo QR Code.'
          sock = null
          phone = null
          return
        }
        lastError = lastDisconnect?.error?.message || 'Conexão perdida. Tentando reconectar.'
        sock = null
        phone = null
        if (reconnectAttempts < 5) {
          reconnectAttempts += 1
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null
            startSocket()
          }, 3000)
        }
      }
    })
  } catch (error) {
    lastError = error?.message || 'Falha ao iniciar o WhatsApp.'
    sock = null
    connecting = false
  }
  return status()
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'faypagament-whatsapp' }))

app.get('/api/whatsapp/status', (_req, res) => res.json(status()))

app.post('/api/whatsapp/start', async (_req, res) => {
  reconnectAttempts = 0
  if (!sock && !connecting) await startSocket()
  res.json(status())
})

app.post('/api/whatsapp/logout', async (_req, res) => {
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = null
  reconnectAttempts = 0
  const current = sock
  sock = null
  if (current) {
    try { await current.logout() } catch { /* sessão já inválida */ }
    try { current.end(new Error('logout')) } catch { /* socket já fechado */ }
  }
  await fs.rm(AUTH_DIR, { recursive: true, force: true }).catch(() => {})
  connected = false
  connecting = false
  qr = null
  phone = null
  lastError = null
  res.json({ ok: true })
})

app.post('/api/whatsapp/send', async (req, res) => {
  if (!connected || !sock) {
    return res.status(503).json({ ok: false, error: 'O WhatsApp não está conectado.' })
  }
  const digits = String(req.body?.to || '').replace(/\D/g, '')
  const message = String(req.body?.message || '').trim()
  if (digits.length < 10) {
    return res.status(400).json({ ok: false, error: 'Número de destino inválido.' })
  }
  if (!message) {
    return res.status(400).json({ ok: false, error: 'A mensagem está vazia.' })
  }
  const number = digits.startsWith('55') ? digits : `55${digits}`
  try {
    const result = await sock.sendMessage(`${number}@s.whatsapp.net`, { text: message })
    return res.json({ ok: true, id: result?.key?.id || null })
  } catch (error) {
    return res.status(500).json({ ok: false, error: error?.message || 'Falha ao enviar a mensagem.' })
  }
})

app.listen(PORT, () => {
  console.log(`[whatsapp] API ouvindo em http://127.0.0.1:${PORT}`)
  startSocket()
})
