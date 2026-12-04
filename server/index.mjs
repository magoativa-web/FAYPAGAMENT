import express from 'express'
import cors from 'cors'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import pino from 'pino'
import { createClient } from '@supabase/supabase-js'
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '.env') })

const PORT = Number(process.env.PORT || 3001)
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim().replace(/\/+$/, '')
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim()
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim()
const AUTH_DIR = process.env.WHATSAPP_AUTH_DIR?.trim()
  ? path.resolve(process.env.WHATSAPP_AUTH_DIR.trim())
  : path.join(__dirname, 'auth_info')

const app = express()
app.disable('x-powered-by')

// CORS restrito à origem do front-end configurada em ALLOWED_ORIGIN.
// Requisições sem Origin (curl, health check, proxy interno) continuam permitidas.
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true)
      if (ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) return callback(null, true)
      return callback(null, false)
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
)
app.use(express.json({ limit: '64kb' }))

let sock = null
let connecting = false
let connected = false
let qr = null
let phone = null
let lastError = null
let reconnectTimer = null
let reconnectAttempts = 0
let manualLogout = false

/** Status público: nunca expõe telefone, sessão ou dados de clientes. */
function publicStatus() {
  return { connected, connecting, qr, lastError }
}

function scheduleReconnect() {
  if (reconnectTimer) return
  const delay = Math.min(5000 * 2 ** reconnectAttempts, 60_000)
  reconnectAttempts += 1
  console.log(`[whatsapp] reconectando em ${Math.round(delay / 1000)}s...`)
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    void startSocket()
  }, delay)
}

function clearReconnect() {
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = null
}

async function startSocket() {
  if (sock || connecting) return publicStatus()
  connecting = true
  lastError = null
  manualLogout = false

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
        clearReconnect()
        const rawId = socket.user?.id || ''
        phone = rawId.split(':')[0]?.split('@')[0] || null
        console.log(`[whatsapp] conectado como ${phone || 'número desconhecido'}`)
      }

      if (connection === 'close') {
        connected = false
        connecting = false
        qr = null
        sock = null
        phone = null

        if (manualLogout) {
          manualLogout = false
          return
        }

        const code = lastDisconnect?.error?.output?.statusCode
        if (code === DisconnectReason.loggedOut) {
          lastError = 'Sessão encerrada no celular. Escaneie um novo QR Code.'
          void fs.rm(AUTH_DIR, { recursive: true, force: true }).catch(() => {})
          return
        }

        lastError = lastDisconnect?.error?.message || 'Conexão perdida. Tentando reconectar.'
        scheduleReconnect()
      }
    })
  } catch (error) {
    lastError = error?.message || 'Falha ao iniciar o WhatsApp.'
    sock = null
    connecting = false
    scheduleReconnect()
  }

  return publicStatus()
}

async function stopSocket() {
  clearReconnect()
  reconnectAttempts = 0
  const current = sock
  sock = null
  manualLogout = Boolean(current)

  if (current) {
    try {
      await current.logout()
    } catch {
      // Sessão já inválida no WhatsApp.
    }
    try {
      current.end(new Error('logout'))
    } catch {
      // Socket já fechado.
    }
  }

  await fs.rm(AUTH_DIR, { recursive: true, force: true }).catch(() => {})
  connected = false
  connecting = false
  qr = null
  phone = null
  lastError = null
}

function bearerToken(req) {
  const header = req.headers.authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match ? match[1].trim() : ''
}

/**
 * Valida o access token do Supabase e confirma profiles.is_master = true.
 * A consulta ao perfil usa o token do usuário para respeitar as políticas RLS.
 */
async function requireMaster(req, res, next) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return res.status(503).json({ ok: false, error: 'Supabase não configurado no servidor.' })
  }

  const token = bearerToken(req)
  if (!token) {
    return res.status(401).json({ ok: false, error: 'Token de autenticação ausente.' })
  }

  try {
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })

    const { data: userData, error: userError } = await userClient.auth.getUser(token)
    if (userError || !userData?.user) {
      return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' })
    }

    const { data: profile, error: profileError } = await userClient
      .from('profiles')
      .select('is_master')
      .eq('id', userData.user.id)
      .maybeSingle()

    if (profileError) {
      console.error('[whatsapp] erro ao consultar profiles:', profileError.message)
      return res.status(500).json({ ok: false, error: 'Não foi possível validar o perfil do usuário.' })
    }
    if (!profile?.is_master) {
      return res.status(403).json({ ok: false, error: 'Acesso restrito ao administrador.' })
    }

    req.user = userData.user
    return next()
  } catch (error) {
    console.error('[whatsapp] falha na autenticação:', error?.message || error)
    return res.status(500).json({ ok: false, error: 'Falha ao validar a autenticação.' })
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'faypagament-whatsapp' })
})

// Pública: apenas estado da conexão e QR. Sem telefone e sem dados de clientes.
app.get('/api/whatsapp/status', (_req, res) => {
  res.json(publicStatus())
})

app.post('/api/whatsapp/start', requireMaster, async (_req, res) => {
  reconnectAttempts = 0
  clearReconnect()
  if (!sock && !connecting) await startSocket()
  return res.json(publicStatus())
})

app.post('/api/whatsapp/logout', requireMaster, async (_req, res) => {
  await stopSocket()
  return res.json({ ok: true })
})

app.post('/api/whatsapp/send', requireMaster, async (req, res) => {
  if (!connected || !sock) {
    return res.status(503).json({ ok: false, error: 'O WhatsApp não está conectado.' })
  }

  const digits = String(req.body?.to || '').replace(/\D/g, '')
  const message = String(req.body?.message || '').trim()

  if (digits.length < 10 || digits.length > 15) {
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

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[whatsapp] API ouvindo em http://0.0.0.0:${PORT}`)
  if (!ALLOWED_ORIGIN) {
    console.warn('[whatsapp] ALLOWED_ORIGIN não definido: requisições de navegador serão bloqueadas pelo CORS.')
  }
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn('[whatsapp] SUPABASE_URL/SUPABASE_ANON_KEY ausentes: rotas protegidas responderão 503.')
  }
  void startSocket()
})

async function shutdown(signal) {
  console.log(`[whatsapp] encerrando (${signal})...`)
  clearReconnect()
  try {
    sock?.end(new Error('shutdown'))
  } catch {
    // Socket já encerrado.
  }
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
