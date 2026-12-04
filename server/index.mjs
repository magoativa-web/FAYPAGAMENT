import express from 'express'
import cors from 'cors'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import pino from 'pino'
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
const ALLOWED_ORIGIN = (process.env.ALLOWED_ORIGIN || '').trim().replace(/\/+$/, '')
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim()
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim()
const AUTH_DIR = process.env.WHATSAPP_AUTH_DIR?.trim()
  ? path.resolve(process.env.WHATSAPP_AUTH_DIR.trim())
  : path.join(__dirname, 'auth_info')

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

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

// Message templates já definidos em seed.ts
const TEMPLATES = {
  reminder: (vars: { cliente: string; valor: string; parcela: string; contrato: string; vencimento: string; dias: string; empresa: string }) =>
    `Olá, ${vars.cliente}!\n\nSua parcela no valor de ${vars.valor} vence em ${vars.vencimento}, daqui a ${vars.dias} dias.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nQualquer dúvida, fale com a gente.\n${vars.empresa}`,

  dueToday: (vars: { cliente: string; valor: string; parcela: string; contrato: string; vencimento: string; empresa: string }) =>
    `Olá, ${vars.cliente}!\n\nSua parcela no valor de ${vars.valor} vence hoje, ${vars.vencimento}.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nObrigado!\n${vars.empresa}`,

  overdue: (vars: { cliente: string; valor: string; parcela: string; contrato: string; vencimento: string; empresa: string }) =>
    `Olá, ${vars.cliente}!\n\nIdentificamos que a parcela no valor de ${vars.valor}, com vencimento em ${vars.vencimento}, está em aberto.\n\nContrato: ${vars.contrato}\nParcela: ${vars.parcela}\n\nCaso já tenha pago, desconsidere esta mensagem. Se precisar de ajuda, fale com a gente.\n${vars.empresa}`,
}

/** Verifica se já enviou mensagem para esta parcela neste dia */
async function jaEnviouHoje(supabase, parcelaId: string, tipo: string, usuarioId: string): Promise<boolean> {
  const { data } = await supabase
    .from('envios_lembretes')
    .select('id')
    .eq('parcela_id', parcelaId)
    .eq('tipo', tipo)
    .eq('usuario_id', usuarioId)
    .maybeSingle()
  return data ? true : false
}

/** Registra o envio de lembrete */
async function registrarEnvio(supabase, parcelaId: string, tipo: string, usuarioId: string) {
  await supabase.from('envios_lembretes').insert({
    parcela_id: parcelaId,
    tipo,
    usuario_id: usuarioId,
  })
}

/** Gera a mensagem substituindo as variáveis */
function gerarMensagem(tipo: string, vars: Record<string, string>): string {
  return TEMPLATES[tipo]?(vars) || ''
}

/** Rotina diária de envio de lembretes automáticos */
async function rotinaEnviosAutomaticos() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.log('[cron] Supabase não configurado. Pulei a rotina de envios.')
    return
  }

  try {
    // 1. Ler lemretes ativos do Supabase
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

    // 2. Para cada lembrete ativo, processar
    for (const lembrete of lembretesAtivos) {
      const tipo = lembrete.tipo
      const dias = lembrete.dias || 0
      const horario = lembrete.horario || '09:00'

      // Determinar as parcelas a serem atingidas baseadas no tipo
      let parcelaHoje: string // flag para "hoje"
      let diasAteVencimento: number // para antecipado

      if (tipo === 'vencimento') {
        // Parcelas com vencimento hoje
        const { data: vencendoHoje, error: error1 } = await supabase
          .from('instalments') // assuming table name is public.instalments or similar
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
            const mensagem = gerarMensagem(tipo, {
              cliente: cliente.nome,
              valor,
              parcela: item.number.toString(),
              contrato: item.contractId.replace('ct-', 'CT-').toUpperCase(),
              vencimento: item.dueDate,
              dias: '',
              empresa: cliente.email ? 'FayPagament' : '',
            })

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
        datasFuturas: for (let d = 1; d <= dias; d++) {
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
              const mensagem = gerarMensagem(tipo, {
                cliente: cliente.nome,
                valor,
                parcela: item.number.toString(),
                contrato: item.contractId.replace('ct-', 'CT-').toUpperCase(),
                vencimento: item.dueDate,
                dias: d.toString(),
                empresa: '',
              })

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
            const mensagem = gerarMensagem(tipo, {
              cliente: cliente.nome,
              valor,
              parcela: item.number.toString(),
              contrato: item.contractId.replace('ct-', 'CT-').toUpperCase(),
              vencimento: item.dueDate,
              dias: '',
              empresa: '',
            })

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
