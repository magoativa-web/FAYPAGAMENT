import express from 'express'
import cors from 'cors'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import pino from 'pino'
import {
  evolutionConfigureWebhook,
  evolutionIsConfigured,
  evolutionInstanceForUser,
  evolutionLogout,
  evolutionSendText,
  evolutionStart,
  evolutionStatus,
  summarizeEvolutionWebhook,
  updateEvolutionQr,
  verifyEvolutionWebhook,
} from './evolution.mjs'
import cron from 'node-cron'
import { getLocalPool, installLocalAuth, authenticateLocalToken } from './local-auth.mjs'
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '.env') })

const PORT = Number(process.env.PORT || 3001)
const WHATSAPP_PROVIDER = (process.env.WHATSAPP_PROVIDER || 'baileys').trim().toLowerCase()
const ALLOWED_ORIGINS = new Set((process.env.ALLOWED_ORIGIN || '').split(',').map((origin) => origin.trim().replace(/\/+$/, '')).filter(Boolean))
const AUTH_DIR = process.env.WHATSAPP_AUTH_DIR?.trim()
  ? path.resolve(process.env.WHATSAPP_AUTH_DIR.trim())
  : path.join(__dirname, 'auth_info')


const app = express()
app.disable('x-powered-by')

// ---------- Variáveis de módulo do WhatsApp ----------
let sock = null
let connecting = false
let connected = false
let qr = null
let phone = null
let lastError = null
let reconnectAttempts = 0
let manualLogout = false
let reconnectTimer = null

function clearReconnect() {
  if (reconnectTimer) clearTimeout(reconnectTimer)
  reconnectTimer = null
}

// ---------- CORS restrito à origem do front-end configurada em ALLOWED_ORIGIN.
// Requisições sem Origin (curl, health check, proxy interno) continuam permitidas.
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true)
      if (ALLOWED_ORIGINS.has(origin)) return callback(null, true)
      return callback(null, false)
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
)
app.use(express.json({ limit: '2mb' }))

installLocalAuth(app)

// ---------- Autenticação Bearer local + profiles.is_master ----------

function authenticateToken(req, res, next) { return authenticateLocalToken(req, res, next) }

// Webhook Evolution: recebe eventos diretamente na VPS. A chave compartilhada
// é validada antes de aceitar qualquer evento; conteúdo de mensagens não vai para logs.
app.post('/api/whatsapp/webhook', (req, res) => {
  if (WHATSAPP_PROVIDER !== 'evolution') return res.status(404).json({ ok: false })
  if (!verifyEvolutionWebhook(req)) return res.status(401).json({ ok: false, error: 'Webhook não autorizado.' })
  const summary = summarizeEvolutionWebhook(req.body || {})
  if (summary.event === 'QRCODE_UPDATED') updateEvolutionQr(req.body || {})
  if (summary.event === 'CONNECTION_UPDATE') {
    const state = String(req.body?.data?.state || req.body?.data?.status || '').toLowerCase()
    connected = state === 'open' || state === 'connected'
  }
  console.info('[evolution-webhook]', JSON.stringify(summary))
  return res.status(202).json({ ok: true })
})

// ---------- Status privado: o QR é uma credencial temporária de pareamento ----------

function statusPrivado() {
  return { connected, connecting, qr, lastError }
}

// Rota raiz para verificação de domínio da VPS.
app.get('/', (_req, res) => {
  res.status(200).json({ ok: true, service: 'FAY PAGAMENT API' })
})

// Health check público: não revela QR, número ou estado da sessão.
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

// O status e o QR só podem ser consultados por um usuário master autenticado.
app.get('/api/whatsapp/status', authenticateToken, async (req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    if (!evolutionIsConfigured()) return res.status(503).json({ ok: false, error: 'Evolution API ainda não configurada na VPS.' })
    try {
      const instance = evolutionInstanceForUser(req.user.id, req.user.is_master)
      const status = await evolutionStatus(instance)
      return res.json(status)
    } catch (error) {
      return res.status(503).json({ ok: false, error: error?.message || 'Não foi possível consultar a Evolution API.' })
    }
  }
  return res.json(statusPrivado())
})

// Rotas protegidas: exigem Bearer + is_master

app.post('/api/whatsapp/start', authenticateToken, async (req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    try {
      if (!evolutionIsConfigured()) return res.status(503).json({ ok: false, error: 'Evolution API ainda não configurada na VPS.' })
      const instance = evolutionInstanceForUser(req.user.id, req.user.is_master)
      const status = await evolutionStart(instance)
      return res.json(status)
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || 'Falha ao iniciar a instância Evolution.' })
    }
  }
  if (!req.user.is_master) return res.status(403).json({ ok: false, error: 'Conexão individual ainda não está disponível neste provedor.' })
  reconnectAttempts = 0
  clearReconnect()
  if (!sock && !connecting) await startSocket()
  return res.json(statusPrivado())
})

app.post('/api/whatsapp/logout', authenticateToken, async (req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    try {
      const instance = evolutionInstanceForUser(req.user.id, req.user.is_master)
      await evolutionLogout(instance)
      return res.json({ ok: true })
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || 'Falha ao desconectar a instância Evolution.' })
    }
  }
  if (!req.user.is_master) return res.status(403).json({ ok: false, error: 'Desconexão individual ainda não está disponível neste provedor.' })
  await stopSocket()
  return res.json({ ok: true })
})

app.post('/api/whatsapp/send', authenticateToken, async (req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    try {
      if (!evolutionIsConfigured()) return res.status(503).json({ ok: false, error: 'Evolution API ainda não configurada na VPS.' })
      const body = req.body || {}
      const instance = evolutionInstanceForUser(req.user.id, req.user.is_master)
      const result = await evolutionSendText(body.telefone ?? body.to, body.mensagem ?? body.message, instance)
      return res.json(result)
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || 'Falha ao enviar mensagem pela Evolution API.' })
    }
  }
  if (!req.user.is_master) return res.status(403).json({ ok: false, error: 'Envio individual ainda não está disponível neste provedor.' })
  if (!connected || !sock) {
    return res.status(503).json({ ok: false, error: 'O WhatsApp não está conectado.' })
  }

  const body = req.body || {}
  const telefone = body.telefone ?? body.to
  const mensagem = body.mensagem ?? body.message
  if (!telefone) {
    return res.status(400).json({ ok: false, error: 'Telefone é obrigatório.' })
  }
  const digits = String(telefone).replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) {
    return res.status(400).json({ ok: false, error: 'Número de telefone inválido.' })
  }
  if (!mensagem) {
    return res.status(400).json({ ok: false, error: 'A mensagem está vazia.' })
  }
  const number = digits.startsWith('55') ? digits : `55${digits}`
  try {
    const result = await sock.sendMessage(`${number}@s.whatsapp.net`, { text: mensagem })
    res.json({ ok: true, id: result?.key?.id || null })
  } catch (error) {
    res.status(500).json({ ok: false, error: error?.message || 'Falha ao enviar a mensagem.' })
  }
})

// ---------- Message templates já definidos em seed.ts ----------

function optionalFooter(vars) {
  return [
    vars.chave_pix?.trim() ? `Chave Pix: ${vars.chave_pix.trim()}` : '',
    vars.empresa?.trim() || '',
  ].filter(Boolean).join('\n\n')
}

const TEMPLATES = {
  reminder: (vars) =>
    `Olá, ${vars.cliente}!\n\nSua parcela no valor de ${vars.valor} vence em ${vars.vencimento}, daqui a ${vars.dias} dias.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nQualquer dúvida, fale com a gente.${optionalFooter(vars) ? `\n\n${optionalFooter(vars)}` : ''}`,

  dueToday: (vars) =>
    `Olá, ${vars.cliente}!\n\nSua parcela no valor de ${vars.valor} vence hoje, ${vars.vencimento}.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nObrigado!${optionalFooter(vars) ? `\n\n${optionalFooter(vars)}` : ''}`,

  overdue: (vars) =>
    `Olá, ${vars.cliente}!\n\nIdentificamos que a parcela no valor de ${vars.valor}, com vencimento em ${vars.vencimento}, está em aberto.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nCaso já tenha pago, desconsidere esta mensagem. Se precisar de ajuda, fale com a gente.${optionalFooter(vars) ? `\n\n${optionalFooter(vars)}` : ''}`,
}

const localPool = getLocalPool()

function dataLocalISO(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

function horaLocal(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
}

function diasEntre(dataA, dataB) {
  return Math.round((Date.parse(`${dataB}T12:00:00Z`) - Date.parse(`${dataA}T12:00:00Z`)) / 86400000)
}

async function jaEnviouHoje(userId, installmentId, tipo, referenceDate) {
  const result = await localPool.query(
    'select 1 from public.lembrete_envios_local where user_id=$1 and installment_id=$2 and tipo=$3 and reference_date=$4 limit 1',
    [userId, String(installmentId), tipo, referenceDate],
  )
  return result.rowCount > 0
}

async function registrarEnvio(userId, installmentId, tipo, referenceDate) {
  await localPool.query(
    `insert into public.lembrete_envios_local(user_id, installment_id, tipo, reference_date)
     values($1,$2,$3,$4) on conflict(user_id, installment_id, tipo, reference_date) do nothing`,
    [userId, String(installmentId), tipo, referenceDate],
  )
}

function montarMensagemLembrete(tipo, vars, customMessage = '') {
  if (customMessage.trim()) {
    return customMessage
      .replaceAll('{cliente}', vars.cliente)
      .replaceAll('{valor}', vars.valor)
      .replaceAll('{vencimento}', vars.vencimento)
      .replaceAll('{dias}', String(vars.dias))
      .replaceAll('{parcela}', String(vars.parcela))
      .replaceAll('{contrato}', vars.contrato)
  }
  const footer = [vars.chave_pix ? `Chave Pix: ${vars.chave_pix}` : '', vars.empresa].filter(Boolean).join('\n\n')
  const suffix = footer ? `\n\n${footer}` : ''
  if (tipo === 'vencimento') return `Olá, ${vars.cliente}!\n\nSua parcela no valor de ${vars.valor} vence hoje, ${vars.vencimento}.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nObrigado!${suffix}`
  if (tipo === 'atrasado') return `Olá, ${vars.cliente}!\n\nIdentificamos que a parcela no valor de ${vars.valor}, com vencimento em ${vars.vencimento}, está em aberto.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nCaso já tenha pago, desconsidere esta mensagem. Se precisar de ajuda, fale com a gente.${suffix}`
  return `Olá, ${vars.cliente}!\n\nSua parcela no valor de ${vars.valor} vence em ${vars.vencimento}, daqui a ${vars.dias} dias.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nQualquer dúvida, fale com a gente.${suffix}`
}

async function rotinaEnviosAutomaticos() {
  const hoje = dataLocalISO()
  const horarioAtual = horaLocal()
  try {
    const { rows } = await localPool.query('select user_id, data from public.user_data')
    for (const row of rows) {
      const data = row.data || {}
      const settings = data.settings || {}
      if (settings.remindersEnabled !== true) continue
      const configs = Array.isArray(settings.lembretes) ? settings.lembretes : []
      const ativos = configs.filter((item) => item?.ativo === true && (item.horario || '09:00') === horarioAtual)
      if (!ativos.length) continue
      const clients = Array.isArray(data.clients) ? data.clients : []
      const contracts = Array.isArray(data.contracts) ? data.contracts : []
      const installments = Array.isArray(data.installments) ? data.installments : []
      for (const config of ativos) {
        for (const installment of installments) {
          const contract = contracts.find((item) => item.id === installment.contractId)
          if (!contract || contract.status !== 'ativo' || contract.archivedAt || contract.deletedAt) continue
          const client = clients.find((item) => item.id === contract.clientId)
          if (!client || client.status !== 'ativo' || client.archivedAt || client.deletedAt) continue
          const remaining = Math.max(0, Number(installment.amount || 0) - Number(installment.paidAmount || 0))
          if (remaining <= 0.009 || !installment.dueDate) continue
          const delta = diasEntre(hoje, installment.dueDate)
          let shouldSend = false
          if (config.tipo === 'vencimento') shouldSend = delta === 0
          else if (config.tipo === 'antecipado') shouldSend = delta >= 1 && delta <= Math.max(1, Number(config.dias || 1))
          else if (config.tipo === 'atrasado') {
            const every = Math.max(1, Number(settings.overdueEveryDays || 1))
            shouldSend = delta < 0 && Math.abs(delta) % every === 0
          }
          if (!shouldSend || await jaEnviouHoje(row.user_id, installment.id, config.tipo, hoje)) continue
          const phoneDigits = String(client.phone || '').replace(/\D/g, '')
          if (phoneDigits.length < 10 || phoneDigits.length > 15) continue
          const vars = {
            cliente: String(client.name || 'Cliente'),
            valor: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(remaining),
            vencimento: String(installment.dueDate).split('-').reverse().join('/'),
            dias: Math.max(0, delta),
            parcela: installment.number || '',
            contrato: String(contract.id || '').replace('ct-', 'CT-').toUpperCase(),
            chave_pix: String(settings.pixKey || '').trim(),
            empresa: String(settings.companyName || '').trim(),
          }
          const message = montarMensagemLembrete(config.tipo, vars, String(config.mensagem || ''))
          try {
            await enviarWhatsAppDoUsuario(row.user_id, client.phone, message)
            await registrarEnvio(row.user_id, installment.id, config.tipo, hoje)
            console.log(`[cron-local] lembrete ${config.tipo} enviado para usuário ${row.user_id}, parcela ${installment.id}`)
          } catch (error) {
            console.error('[cron-local] falha no envio:', error?.message || error)
          }
        }
      }
    }
  } catch (error) {
    console.error('[cron-local] erro na rotina:', error?.message || error)
  }
}

// Verifica a cada minuto os horários individuais configurados no PostgreSQL local.
const TZ = 'America/Sao_Paulo'
cron.schedule('* * * * *', rotinaEnviosAutomaticos, { timezone: TZ })
console.log(`[cron-local] Rotina de lembretes conectada ao PostgreSQL (${TZ}).`)

// Agendar a rotina para rodar diariamente no horário configurado (padrão 09:00 do fuso de Brasília)
// Nota: O node-cron usa o fuso horário do sistema. Em produção, certifique-se de que o TZ esteja definido.
const TZ = process.env.TZ || 'America/Sao_Paulo'
cron.schedule('0 9 * * *', rotinaEnviosAutomaticos, { TZ })

console.log(`[cron] Rotina de envios automáticos agendada para as 09:00 (fuso ${TZ})`)

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[whatsapp] API ouvindo em http://0.0.0.0:${PORT}`)
  if (ALLOWED_ORIGINS.size === 0) {
    console.warn('[whatsapp] ALLOWED_ORIGIN não definido: requisições de navegador serão bloqueadas pelo CORS.')
  }
  if (WHATSAPP_PROVIDER === 'evolution') {
    console.log('[whatsapp] provedor Evolution API selecionado; instâncias isoladas por usuário.')
    if (!evolutionIsConfigured()) console.warn('[whatsapp] aguardando EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE_NAME na VPS.')
    if (process.env.EVOLUTION_WEBHOOK_URL && process.env.EVOLUTION_WEBHOOK_SECRET && evolutionIsConfigured()) {
      void evolutionConfigureWebhook().catch((error) => console.error('[whatsapp] falha ao configurar webhook Evolution:', error?.message || error))
    }
  } else {
    void startSocket()
  }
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