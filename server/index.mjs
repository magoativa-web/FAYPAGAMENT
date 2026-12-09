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
  evolutionLogout,
  evolutionSendText,
  evolutionStart,
  evolutionStatus,
  summarizeEvolutionWebhook,
  verifyEvolutionWebhook,
} from './evolution.mjs'
import cron from 'node-cron'
import { createClient } from '@supabase/supabase-js'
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
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim()
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim()
const AUTH_DIR = process.env.WHATSAPP_AUTH_DIR?.trim()
  ? path.resolve(process.env.WHATSAPP_AUTH_DIR.trim())
  : path.join(__dirname, 'auth_info')

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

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
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }),
)
app.use(express.json({ limit: '64kb' }))

// ---------- Autenticação Bearer + Supabase + profiles.is_master ----------

// Autenticação de sessão para leitura do estado global do WhatsApp.
// Qualquer conta autenticada pode consultar conectado/desconectado; QR e ações
// administrativas continuam restritos ao Master.
async function authenticateSession(req, res, next) {
  const header = req.headers.authorization || ''
  const match = /^Bearer\\s+(.+)$/i.exec(header)
  if (!match) return res.status(401).json({ ok: false, error: 'Token ausente.' })

  const token = match[1].trim()
  try {
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const { data, error } = await userClient.auth.getUser(token)
    if (error || !data?.user) return res.status(401).json({ ok: false, error: 'Sessão inválida ou expirada.' })
    req.user = data.user
    next()
  } catch (err) {
    console.error('[whatsapp] falha na autenticação de status:', err?.message || err)
    return res.status(500).json({ ok: false, error: 'Falha ao validar a autenticação.' })
  }
}

async function authenticateToken(req, res, next) {
  const header = req.headers.authorization || ''
  const match = /^Bearer\s+(.+)$/i.exec(header)
  if (!match) return res.status(401).json({ ok: false, error: 'Token ausente.' })

  const token = match[1].trim()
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
      return res.status(500).json({ ok: false, error: 'Não foi possível validar o perfil.' })
    }
    if (!profile?.is_master) {
      return res.status(403).json({ ok: false, error: 'Acesso restrito ao administrador.' })
    }

    req.user = userData.user
    next()
  } catch (err) {
    console.error('[websocket] falha na autenticação:', err?.message || err)
    return res.status(500).json({ ok: false, error: 'Falha ao validar a autenticação.' })
  }
}

// Webhook Evolution: recebe eventos diretamente na VPS. A chave compartilhada
// é validada antes de aceitar qualquer evento; conteúdo de mensagens não vai para logs.
app.post('/api/whatsapp/webhook', (req, res) => {
  if (WHATSAPP_PROVIDER !== 'evolution') return res.status(404).json({ ok: false })
  if (!verifyEvolutionWebhook(req)) return res.status(401).json({ ok: false, error: 'Webhook não autorizado.' })
  const summary = summarizeEvolutionWebhook(req.body || {})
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

// Health check público: não revela QR, número ou estado da sessão.
app.get('/api/health', (_req, res) => {
  res.json({ ok: true })
})

// O status e o QR só podem ser consultados por um usuário master autenticado.
app.get('/api/whatsapp/status', authenticateSession, async (req, res) => {
  const { data: profile } = await supabase
    .from('profiles')
    .select('is_master')
    .eq('id', req.user.id)
    .maybeSingle()
  const isMaster = Boolean(profile?.is_master)

  if (WHATSAPP_PROVIDER === 'evolution') {
    if (!evolutionIsConfigured()) return res.status(503).json({ ok: false, error: 'Evolution API ainda não configurada na VPS.' })
    try {
      const status = await evolutionStatus()
      connected = status.connected
      // QR Code é dado sensível de pareamento e só pode ser visto pelo Master.
      return res.json(isMaster ? status : { ...status, qr: null })
    } catch (error) {
      return res.status(503).json({ ok: false, error: error?.message || 'Não foi possível consultar a Evolution API.' })
    }
  }
  const status = statusPrivado()
  return res.json(isMaster ? status : { ...status, qr: null })
})

// Rotas protegidas: exigem Bearer + is_master

app.post('/api/whatsapp/start', authenticateToken, async (_req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    try {
      if (!evolutionIsConfigured()) return res.status(503).json({ ok: false, error: 'Evolution API ainda não configurada na VPS.' })
      const status = await evolutionStart()
      connected = status.connected
      return res.json(status)
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || 'Falha ao iniciar a instância Evolution.' })
    }
  }
  reconnectAttempts = 0
  clearReconnect()
  if (!sock && !connecting) await startSocket()
  return res.json(statusPrivado())
})

app.post('/api/whatsapp/logout', authenticateToken, async (_req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    try {
      await evolutionLogout()
      connected = false
      return res.json({ ok: true })
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || 'Falha ao desconectar a instância Evolution.' })
    }
  }
  await stopSocket()
  return res.json({ ok: true })
})

app.post('/api/whatsapp/send', authenticateToken, async (req, res) => {
  if (WHATSAPP_PROVIDER === 'evolution') {
    try {
      if (!evolutionIsConfigured()) return res.status(503).json({ ok: false, error: 'Evolution API ainda não configurada na VPS.' })
      const body = req.body || {}
      const result = await evolutionSendText(body.telefone ?? body.to, body.mensagem ?? body.message)
      return res.json(result)
    } catch (error) {
      return res.status(502).json({ ok: false, error: error?.message || 'Falha ao enviar mensagem pela Evolution API.' })
    }
  }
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

async function buscarChavePix(usuarioId) {
  if (!usuarioId) return ''
  const { data, error } = await supabase
    .from('user_data')
    .select('data')
    .eq('user_id', usuarioId)
    .maybeSingle()
  if (error) {
    console.error('[cron] não foi possível carregar a chave Pix:', error.message)
    return ''
  }
  return String(data?.data?.settings?.pixKey ?? '').trim()
}

// ---------- Verifica se já enviou mensagem para esta parcela neste dia ----------

async function jaEnviouHoje(supabase, parcelaId, tipo, usuarioId) {
  const { data } = await supabase
    .from('envios_lembretes')
    .select('id')
    .eq('parcela_id', parcelaId)
    .eq('tipo', tipo)
    .eq('usuario_id', usuarioId)
    .maybeSingle()
  return data ? true : false
}

// ---------- Registra o envio de lembrete ----------

async function registrarEnvio(supabase, parcelaId, tipo, usuarioId) {
  await supabase.from('envios_lembretes').insert({
    parcela_id: parcelaId,
    tipo,
    usuario_id: usuarioId,
  })
}

// ---------- Gera mensagens usando a biblioteca editável do usuário ----------

async function gerarMensagem(tipo, vars, usuarioId) {
  const ids = { antecipado: 'msg-reminder', vencimento: 'msg-due-today', atrasado: 'msg-overdue' }
  const messageId = ids[tipo]
  if (usuarioId && messageId) {
    try {
      const { data } = await supabase
        .from('user_data')
        .select('data')
        .eq('user_id', usuarioId)
        .maybeSingle()
      const custom = data?.data?.settings?.customMessages?.find((item) => item.id === messageId)
      if (custom?.text?.trim()) {
        const optional = ['empresa', 'chave_pix']
        const text = custom.text.split('\n')
          .filter((line) => optional.every((key) => String(vars[key] ?? '').trim() || !line.includes(`{${key}}`)))
          .join('\n')
        return text.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`)
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      }
    } catch (error) {
      console.error('[cron] não foi possível carregar o modelo personalizado:', error?.message || error)
    }
  }
  const fallbackKey = { antecipado: 'reminder', vencimento: 'dueToday', atrasado: 'overdue' }[tipo]
  return fallbackKey && TEMPLATES[fallbackKey] ? TEMPLATES[fallbackKey](vars) : ''
}

// ---------- Função startSocket: inicializa a sessão Baileys ----------

async function startSocket() {
  if (sock || connecting) return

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
        // Backoff exponencial
        const delay = Math.min(5000 * 2 ** reconnectAttempts, 60_000)
        reconnectAttempts += 1
        console.log(`[whatsapp] reconectando em ${Math.round(delay / 1000)}s...`)
        setTimeout(() => {
          reconnectTimer = null
          void startSocket()
        }, delay)
      }
    })
  } catch (error) {
    lastError = error?.message || 'Falha ao iniciar o WhatsApp.'
    sock = null
    connecting = false
    // Tentar reconectar após atraso
    reconnectAttempts += 1
    const delay = Math.min(5000 * 2 ** reconnectAttempts, 60_000)
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void startSocket()
    }, delay)
  }
}

// ---------- Função stopSocket: encerra a sessão Baileys ----------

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

// ---------- Rotina diária de envio de lembretes automáticos ----------

async function rotinaEnviosAutomaticos() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.log('[cron] Supabase não configurado. Pulei a rotina de envios.')
    return
  }

  try {
    const { data: lembretesAtivos, error: lembreteError } = await supabase
      .from('lembretes')
      .select('*')
      .eq('ativo', true)

    if (lembreteError) {
      console.error('[cron] erro ao ler lembretes:', lembreteError.message)
      return
    }

    if (!lembretesAtivos || lembretesAtivos.length === 0) {
      console.log('[cron] nenhum lembrete ativo encontrado.')
      return
    }

    for (const lembrete of lembretesAtivos) {
      const tipo = lembrete.tipo
      const dias = lembrete.dias || 0
      const horario = lembrete.horario || '09:00'

      if (tipo === 'vencimento') {
        const { data: vencendoHoje, error: error1 } = await supabase
          .from('instalments')
          .select('*')
          .eq('status', 'ativo')
          .gt('due_date', null)
          .lte('due_date', new Date().toISOString().split('T')[0])

        if (error1) {
          console.error('[cron] erro ao buscar vencendo hoje:', error1.message)
          continue
        }

        if (vencendoHoje && vencendoHoje.length > 0) {
          for (const item of vencendoHoje) {
            // Verificar se já enviou hoje
            const jaEnviou = await jaEnviouHoje(supabase, item.id, tipo, item.user_id)
            if (jaEnviou) continue

            // Buscar dados do cliente e contrato
            const { data: cliente, error: error2 } = await supabase
              .from('clientes')
              .select('nome, email, telefone')
              .eq('id', item.clientId)
              .single()

            const { data: contrato, error: error3 } = await supabase
              .from('contratos')
              .select('principal, installmentsCount, rate')
              .eq('id', item.contractId)
              .single()

            if (error2 || error3 || !cliente || !contrato) continue

            // Montar variáveis
            const valor = (contrato.principal * contrato.installmentsCount).toFixed(2).replace('.', ',')
            const mensagem = await gerarMensagem(tipo, {
              cliente: cliente.nome,
              valor,
              parcela: item.number.toString(),
              contrato: item.contractId.replace('ct-', 'CT-').toUpperCase(),
              vencimento: item.dueDate,
              dias: '',
              chave_pix: await buscarChavePix(item.user_id),
              empresa: cliente.email ? 'FayPagament' : '',
            }, item.user_id)

            // Enviar via WhatsApp se conectado
            if (connected && sock) {
              const digits = String(item.client?.telefone || '').replace(/\D/g, '')
              const number = digits.startsWith('55') ? digits : `55${digits}`

              if (digits.length >= 10) {
                try {
                  const result = await sock.sendMessage(`${number}@s.whatsapp.net`, { text: mensagem })
                  await registrarEnvio(supabase, item.id, tipo, item.user_id || '')
                  console.log(`[cron] lembrete ${tipo} enviado para parcela ${item.id}`)
                } catch (sendError) {
                  console.error('[cron] erro ao enviar mensagem:', sendError.message)
                }
              }
            } else {
              console.log('[cron] WhatsApp não conectado. Pulei envio para parcela', item.id)
            }
          }
        }
      } else if (tipo === 'antecipado') {
        // Parcelas vencendo em 'dias' dias a partir de hoje
        for (let d = 1; d <= dias; d++) {
          const dataAlvo = new Date()
          dataAlvo.setDate(dataAlvo.getDate() + d)
          const dataStr = dataAlvo.toISOString().split('T')[0]

          const { data: vencendoNaData, error: error1 } = await supabase
            .from('instalments')
            .select('*')
            .eq('status', 'ativo')
            .lte('due_date', dataStr)
            .gte('due_date', dataStr)

          if (error1) {
            console.error('[cron] erro ao buscar vencendo na data:', error1.message)
            continue
          }

          if (vencendoNaData && vencendoNaData.length > 0) {
            for (const item of vencendoNaData) {
              const jaEnviou = await jaEnviouHoje(supabase, item.id, tipo, item.user_id)
              if (jaEnviou) continue

              const { data: cliente, error: error2 } = await supabase
                .from('clientes')
                .select('nome, email, telefone')
                .eq('id', item.clientId)
                .single()

              const { data: contrato, error: error3 } = await supabase
                .from('contratos')
                .select('principal, installmentsCount, rate')
                .eq('id', item.contractId)
                .single()

              if (error2 || error3 || !cliente || !contrato) continue

              const valor = (contrato.principal * contrato.installmentsCount).toFixed(2).replace('.', ',')
              const mensagem = await gerarMensagem(tipo, {
                cliente: cliente.nome,
                valor,
                parcela: item.number.toString(),
                contrato: item.contractId.replace('ct-', 'CT-').toUpperCase(),
                vencimento: item.dueDate,
                dias: d.toString(),
                chave_pix: await buscarChavePix(item.user_id),
                empresa: '',
              }, item.user_id)

              if (connected && sock) {
                const digits = String(item.client?.telefone || '').replace(/\D/g, '')
                const number = digits.startsWith('55') ? digits : `55${digits}`

                if (digits.length >= 10) {
                  try {
                    const result = await sock.sendMessage(`${number}@s.whatsapp.net`, { text: mensagem })
                    await registrarEnvio(supabase, item.id, tipo, item.user_id || '')
                    console.log(`[cron] lembrete ${tipo} (em ${d} dias) enviado para parcela ${item.id}`)
                  } catch (sendError) {
                    console.error('[cron] erro ao enviar mensagem:', sendError.message)
                  }
                }
              } else {
                console.log('[cron] WhatsApp não conectado. Pulei envio para parcela', item.id)
              }
            }
          }
        }
      } else if (tipo === 'atrasado') {
        // Parcelas já em atraso (vencimento passado)
        const { data: atrasadas, error: error1 } = await supabase
          .from('instalments')
          .select('*')
          .eq('status', 'ativo')
          .lt('due_date', new Date().toISOString().split('T')[0])

        if (error1) {
          console.error('[cron] erro ao buscar atrasadas:', error1.message)
          continue
        }

        if (atrasadas && atrasadas.length > 0) {
          for (const item of atrasadas) {
            const jaEnviou = await jaEnviouHoje(supabase, item.id, tipo, item.user_id)
            if (jaEnviou) continue

            const { data: cliente, error: error2 } = await supabase
              .from('clientes')
              .select('nome, email, telefone')
              .eq('id', item.clientId)
              .single()

            const { data: contrato, error: error3 } = await supabase
              .from('contratos')
              .select('principal, installmentsCount, rate')
              .eq('id', item.contractId)
              .single()

            if (error2 || error3 || !cliente || !contrato) continue

            const valor = (contrato.principal * contrato.installmentsCount).toFixed(2).replace('.', ',')
            const mensagem = await gerarMensagem(tipo, {
              cliente: cliente.nome,
              valor,
              parcela: item.number.toString(),
              contrato: item.contractId.replace('ct-', 'CT-').toUpperCase(),
              vencimento: item.dueDate,
              dias: '',
              dias_atraso: String(Math.max(0, Math.floor((Date.now() - new Date(item.dueDate).getTime()) / 86_400_000))),
              empresa: '',
            }, item.user_id)

            if (connected && sock) {
              const digits = String(item.client?.telefone || '').replace(/\D/g, '')
              const number = digits.startsWith('55') ? digits : `55${digits}`

              if (digits.length >= 10) {
                try {
                  const result = await sock.sendMessage(`${number}@s.whatsapp.net`, { text: mensagem })
                  await registrarEnvio(supabase, item.id, tipo, item.user_id || '')
                  console.log(`[cron] lembrete ${tipo} enviado para parcela ${item.id}`)
                } catch (sendError) {
                  console.error('[cron] erro ao enviar mensagem:', sendError.message)
                }
              }
            } else {
              console.log('[cron] WhatsApp não conectado. Pulei envio para parcela', item.id)
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('[cron] erro inesperado na rotina:', err)
  }
}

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
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn('[whatsapp] SUPABASE_URL/SUPABASE_ANON_KEY ausentes: rotas protegidas responderão 503.')
  }
  if (WHATSAPP_PROVIDER === 'evolution') {
    console.log('[whatsapp] provedor Evolution API selecionado.')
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
