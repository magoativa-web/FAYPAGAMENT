import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  AppNotification,
  Client,
  Contract,
  ContractInput,
  Db,
  Expense,
  Feedback,
  Installment,
  NewClient,
  NewExpense,
  NewSubClient,
  Payment,
  PaymentInput,
  Settings,
  SubClient,
} from '../types'
import { seedDb } from '../data/seed'
import { buildInstallments, contractTotals, remainingAmount } from '../lib/loan'
import { brl, firstName, round2 } from '../lib/format'
import { addDays, timestampNow, todayISO } from '../lib/dates'
import { useAuth } from '../context/AuthContext'
import { supabase, supabaseEnabled } from '../lib/supabase'
import { showBrowserNotifications } from '../lib/browserNotifications'

const STORAGE_KEY = 'faypagament.db.v2'

function uid(prefix: string): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${random}`
}

function normalizeDb(parsed: Partial<Db>): Db {
  const fallback = seedDb()
  return {
    ...fallback,
    ...parsed,
    version: 2,
    settings: {
      ...fallback.settings,
      ...(parsed.settings ?? {}),
      templates: {
        ...fallback.settings.templates,
        ...(parsed.settings?.templates ?? {}),
      },
      collectionRules: parsed.settings?.collectionRules?.length
        ? parsed.settings.collectionRules
        : fallback.settings.collectionRules,
      lembretes: parsed.settings?.lembretes?.length
        ? parsed.settings.lembretes
        : fallback.settings.lembretes,
      // Preserva todos os modelos personalizados e inclui os modelos oficiais ausentes.
      customMessages: [
        ...(fallback.settings.customMessages ?? []).map((defaultMessage) => {
          const savedMessage = parsed.settings?.customMessages?.find((message) => message.id === defaultMessage.id)
          if (!savedMessage) return defaultMessage
          return savedMessage
        }),
        ...(parsed.settings?.customMessages ?? []).filter((savedMessage) =>
          !(fallback.settings.customMessages ?? []).some((defaultMessage) => defaultMessage.id === savedMessage.id),
        ),
      ],
      // Preserva exatamente as automações salvas pelo usuário; usa o seed apenas em contas sem esse campo.
      automations: parsed.settings?.automations ?? fallback.settings.automations ?? [],
    },
    whatsapp: { ...fallback.whatsapp, ...(parsed.whatsapp ?? {}) },
  } as Db
}

function isValidDb(value: unknown): value is Partial<Db> {
  const parsed = value as Partial<Db> | null
  return Boolean(
    parsed &&
      parsed.version === 2 &&
      Array.isArray(parsed.clients) &&
      Array.isArray(parsed.contracts) &&
      Array.isArray(parsed.installments) &&
      parsed.settings,
  )
}

function loadDb(): Db {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as unknown
      if (isValidDb(parsed)) return normalizeDb(parsed)
    }
  } catch {
    // Cache local inválido é substituído pela carteira vazia.
  }
  return seedDb()
}

function makeNotification(
  type: AppNotification['type'],
  title: string,
  message: string,
  href?: string,
  eventKey?: string,
): AppNotification {
  return {
    id: uid('nt'),
    type,
    title,
    message,
    date: timestampNow(),
    read: false,
    href,
    eventKey,
  }
}

export type SyncState = 'local' | 'loading' | 'synced' | 'error'

interface DataContextValue {
  db: Db
  syncState: SyncState
  saveClient: (input: NewClient) => Promise<Client>
  deleteClient: (id: string) => Promise<void>
  setContractVisibility: (id: string, patch: { archivedAt?: string | null; deletedAt?: string | null }) => void
  setClientVisibility: (id: string, patch: { archivedAt?: string | null; deletedAt?: string | null }) => void
  saveContract: (input: ContractInput) => Contract
  editContract: (id: string, input: ContractInput) => Contract
  renewContract: (id: string) => Contract | null
  cancelContract: (id: string) => void
  deleteContract: (id: string) => void
  payInstallment: (input: PaymentInput) => void
  deletePayment: (id: string) => void
  saveExpense: (input: NewExpense) => Expense
  deleteExpense: (id: string) => void
  saveFeedback: (input: Omit<Feedback, 'id' | 'date'>) => Feedback
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => Promise<void>
  updateSettings: (patch: Partial<Settings>) => void
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  connectWhatsApp: (number?: string) => void
  disconnectWhatsApp: () => void
  saveSubClient: (input: NewSubClient) => SubClient
  deleteSubClient: (id: string) => void
  resetDemo: () => void
  importDb: (data: Db) => void
}

const DataContext = createContext<DataContextValue | null>(null)

export function DataProvider({ children }: { children: ReactNode }): ReactNode {
  const { userId } = useAuth()
  const [db, setDb] = useState<Db>(() => loadDb())
  const latestDbRef = useRef(db)
  latestDbRef.current = db
  const [remoteReady, setRemoteReady] = useState(!supabaseEnabled)
  const [remoteFailed, setRemoteFailed] = useState(false)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const latestLocalRevision = useRef(0)
  const persistedFingerprint = useRef<string | null>(null)
  const pendingLocalWrite = useRef(false)

  // Cache local: mantém o sistema utilizável mesmo sem conexão com o Supabase.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
    } catch {
      // Armazenamento indisponível — a sessão segue em memória.
    }
  }, [db])

  useEffect(() => {
    document.documentElement.dataset.theme = db.settings.theme
  }, [db.settings.theme])

  // Carrega o documento deste usuário no Supabase.
  useEffect(() => {
    if (!supabaseEnabled || !supabase) return
    if (!userId) {
      setRemoteReady(false)
      setRemoteFailed(false)
      setDb(seedDb())
      return
    }
    const client = supabase
    let active = true
    setRemoteReady(false)
    setRemoteFailed(false)
    persistedFingerprint.current = null
    pendingLocalWrite.current = false
    latestLocalRevision.current += 1
    void (async () => {
      try {
        const { data, error } = await client
          .from('user_data')
          .select('data')
          .eq('user_id', userId)
          .maybeSingle()
        if (!active) return
        if (error) {
          setRemoteFailed(true)
          setRemoteReady(false)
          return
        }
        const payload = data?.data as unknown
        if (isValidDb(payload)) {
          const normalized = normalizeDb(payload)
          persistedFingerprint.current = JSON.stringify(normalized)
          setDb(normalized)
        } else {
          // Se ainda não existe cópia remota, preserva o cache deste navegador
          // e cria a primeira cópia persistente no Supabase.
          const fresh = loadDb()
          persistedFingerprint.current = JSON.stringify(fresh)
          setDb(fresh)
          const { error: seedError } = await client.from('user_data').upsert(
            { user_id: userId, data: fresh, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' },
          )
          if (seedError) throw seedError
          pendingLocalWrite.current = false
        }
        setRemoteReady(true)
      } catch {
        if (!active) return
        setRemoteFailed(true)
        setRemoteReady(false)
      }
    })()
    return () => {
      active = false
    }
  }, [userId])

  // Mantém os dispositivos da mesma conta sincronizados em tempo real.
  // O registro user_data já é protegido por RLS; o filtro limita o canal ao usuário autenticado.
  useEffect(() => {
    if (!supabase || !userId || !remoteReady) return
    const client = supabase
    const channel = client
      .channel(`faypagament-user-data-${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'user_data', filter: `user_id=eq.${userId}` },
        (payload) => {
          const remote = (payload.new as { data?: unknown }).data
          if (!isValidDb(remote) || pendingLocalWrite.current) return
          // Também protege a janela entre o clique local e a execução do efeito
          // de persistência: o evento antigo não pode ressuscitar registros apagados.
          const currentLocalFingerprint = JSON.stringify(latestDbRef.current)
          if (persistedFingerprint.current && currentLocalFingerprint !== persistedFingerprint.current) return
          const normalized = normalizeDb(remote)
          const fingerprint = JSON.stringify(normalized)
          if (fingerprint === persistedFingerprint.current) return
          // Só aplica atualizações externas quando este dispositivo não tem gravação pendente.
          persistedFingerprint.current = fingerprint
          setDb(normalized)
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[FayPagament] Falha na sincronização em tempo real:', status)
        }
      })
    return () => { void client.removeChannel(channel) }
  }, [userId, remoteReady])

  // Exibe no dispositivo apenas notificações criadas depois que os dados remotos foram carregados.
  const notificationBaselineReady = useRef(false)
  const knownNotificationIds = useRef(new Set<string>())
  useEffect(() => {
    if (!remoteReady) return
    const currentIds = new Set(db.notifications.map((item) => item.id))
    if (!notificationBaselineReady.current) {
      knownNotificationIds.current = currentIds
      notificationBaselineReady.current = true
      return
    }
    const fresh = db.notifications.filter((item) => !knownNotificationIds.current.has(item.id))
    knownNotificationIds.current = currentIds
    if (fresh.length) void showBrowserNotifications(fresh)
  }, [db.notifications, remoteReady])

  // Gera lembretes internos para parcelas que vencem amanhã, hoje ou já estão atrasadas.
  // A chave estável evita repetir o mesmo aviso a cada atualização da página.
  useEffect(() => {
    if (!userId || !remoteReady) return
    const checkInstallmentReminders = () => {
      const today = todayISO()
      const tomorrow = addDays(today, 1)
      setDb((prev) => {
        const existingKeys = new Set(prev.notifications.map((item) => item.eventKey).filter(Boolean))
        const reminders: AppNotification[] = []
        for (const installment of prev.installments) {
          if (installment.paidAmount >= installment.amount - 0.009) continue
          let type: AppNotification['type'] | null = null
          let title = ''
          if (installment.dueDate < today) {
            type = 'overdue'
            title = 'Parcela em atraso'
          } else if (installment.dueDate === today) {
            type = 'due'
            title = 'Parcela vence hoje'
          } else if (installment.dueDate === tomorrow) {
            type = 'due'
            title = 'Cobrança próxima'
          }
          if (!type) continue
          const eventKey = `${type}:${installment.id}:${installment.dueDate}`
          if (existingKeys.has(eventKey)) continue
          const contract = prev.contracts.find((item) => item.id === installment.contractId)
          const client = prev.clients.find((item) => item.id === contract?.clientId)
          // Arquivado ou na lixeira: nenhum aviso automático de cobrança.
          if (!contract || contract.archivedAt || contract.deletedAt) continue
          if (!client || client.archivedAt || client.deletedAt) continue
          const balance = Math.max(0, round2(installment.amount - installment.paidAmount))
          const dueLabel = installment.dueDate.split('-').reverse().join('/')
          const message = `${client?.name ?? 'Cliente'} • Parcela ${installment.number} • ${brl(balance)} • Vencimento: ${dueLabel}.`
          reminders.push(makeNotification(type, title, message, `/parcelas?parcela=${encodeURIComponent(installment.id)}`, eventKey))
          existingKeys.add(eventKey)
        }
        return reminders.length
          ? { ...prev, notifications: [...reminders, ...prev.notifications] }
          : prev
      })
    }
    checkInstallmentReminders()
    const timer = window.setInterval(checkInstallmentReminders, 5 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [userId, remoteReady])

  // Salva automaticamente o estado completo. Gravações antigas nunca podem
  // ultrapassar uma versão mais recente, e eventos Realtime não sobrescrevem
  // alterações locais que ainda aguardam persistência.
  useEffect(() => {
    const client = supabase
    if (!client || !userId || !remoteReady) return
    const snapshot = db
    const fingerprint = JSON.stringify(snapshot)
    if (fingerprint === persistedFingerprint.current) return

    const revision = ++latestLocalRevision.current
    pendingLocalWrite.current = true
    const timer = window.setTimeout(() => {
      saveQueue.current = saveQueue.current
        .catch(() => undefined)
        .then(async () => {
          if (revision !== latestLocalRevision.current) return
          const { error } = await client.from('user_data').upsert(
            { user_id: userId, data: snapshot, updated_at: new Date().toISOString() },
            { onConflict: 'user_id' },
          )
          if (revision !== latestLocalRevision.current) return
          if (error) {
            setRemoteFailed(true)
            pendingLocalWrite.current = true
            console.error('[FayPagament] Falha ao salvar dados no Supabase:', error.message)
            return
          }
          persistedFingerprint.current = fingerprint
          pendingLocalWrite.current = false
          setRemoteFailed(false)
        })
        .catch((error: unknown) => {
          if (revision === latestLocalRevision.current) {
            pendingLocalWrite.current = true
            setRemoteFailed(true)
            console.error('[FayPagament] Erro inesperado ao salvar dados:', error)
          }
        })
    }, 250)

    return () => window.clearTimeout(timer)
  }, [db, userId, remoteReady])

  // Carrega clientes do Supabase quando o usuário está autenticado.
  useEffect(() => {
    const client = supabase
    if (!client || !userId || supabaseEnabled === false || !remoteReady) return
    let active = true
    void (async () => {
      try {
        const { data, error } = await client
          .from('clientes')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
        if (!active) return
        if (error) return
        const clientesDoSupabase: Client[] = (data ?? []).map((item) => ({
          id: item.id,
          user_id: item.user_id ? String(item.user_id) : undefined,
          name: item.nome,
          document: item.cpf ?? '',
          phone: item.telefone ?? '',
          email: item.email ?? '',
          city: item.cidade ?? '',
          address: item.endereco,
          status: 'ativo',
          notes: item.observacoes ?? '',
          createdAt: item.created_at ?? timestampNow(),
          updatedAt: item.updated_at,
        }))
        setDb((prev) => {
          // O Supabase é a fonte de verdade dos dados de contato.
          // Substitui registros em cache pelo registro remoto de mesmo ID,
          // preservando apenas clientes locais que ainda não existem na tabela.
          const idsRemotos = new Set(clientesDoSupabase.map((c) => c.id))
          const locaisSemRegistroRemoto = prev.clients.filter((c) => !idsRemotos.has(c.id))
          // Arquivado / lixeira não vem do banco de contatos: mantém o estado local.
          const remotosComEstado = clientesDoSupabase.map((remote) => {
            const local = prev.clients.find((c) => c.id === remote.id)
            return {
              ...remote,
              city: remote.city || local?.city || '',
              archivedAt: local?.archivedAt ?? null,
              deletedAt: local?.deletedAt ?? null,
            }
          })
          return {
            ...prev,
            clients: [...remotosComEstado, ...locaisSemRegistroRemoto],
          }
        })
      } catch {
        // Ignora falha de rede, mantém dados locais.
      }
    })()
    return () => {
      active = false
    }
  }, [userId, remoteReady])

  const value = useMemo<DataContextValue>(() => {
    const saveClient = async (input: NewClient): Promise<Client> => {
      const existing = input.id ? db.clients.find((item) => item.id === input.id) : undefined
      const client: Client = existing
        ? { ...existing, ...input, id: existing.id, createdAt: existing.createdAt }
        : {
            ...input,
            id: input.id ?? uid('cl'),
            user_id: userId ?? undefined,
            createdAt: timestampNow(),
            updatedAt: timestampNow(),
          }

      if (supabase && userId && supabaseEnabled) {
        try {
          // A coluna clientes.id no Supabase é UUID. IDs antigos gerados como
          // "cl-..." não são UUIDs válidos; migra esse cliente para um UUID real.
          const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(client.id)
          const previousId = client.id
          const remoteId = isUuid ? client.id : crypto.randomUUID()
          const clientToSave = { ...client, id: remoteId }
          const { data, error } = await supabase
            .from('clientes')
            .upsert(
              {
                id: clientToSave.id,
                user_id: userId,
                nome: clientToSave.name,
                cpf: clientToSave.document,
                telefone: clientToSave.phone,
                email: clientToSave.email,
                endereco: clientToSave.address,
                cidade: clientToSave.city || null,
                observacoes: clientToSave.notes,
                updated_at: new Date().toISOString(),
              } as unknown as Record<string, unknown>,
              { onConflict: 'id' },
            )
            .select()
            .single()
          if (!error && data) {
            const dbClient: Client = {
              id: data.id,
              user_id: data.user_id ? String(data.user_id) : undefined,
              name: data.nome,
              city: data.cidade ?? clientToSave.city ?? '',
              archivedAt: clientToSave.archivedAt ?? null,
              deletedAt: clientToSave.deletedAt ?? null,
              document: data.cpf,
              phone: data.telefone,
              email: data.email,
              address: data.endereco,
              status: clientToSave.status,
              notes: data.observacoes ?? '',
              createdAt: data.created_at ?? clientToSave.createdAt,
              updatedAt: data.updated_at,
            }
            setDb((prev) => {
              const clients = existing
                ? prev.clients.map((item) => (item.id === previousId || item.id === dbClient.id ? dbClient : item))
                : [dbClient, ...prev.clients]
              const contracts = previousId === dbClient.id
                ? prev.contracts
                : prev.contracts.map((item) => item.clientId === previousId ? { ...item, clientId: dbClient.id } : item)
              const payments = previousId === dbClient.id
                ? prev.payments
                : prev.payments.map((item) => item.clientId === previousId ? { ...item, clientId: dbClient.id } : item)
              const notifications = existing
                ? prev.notifications
                : [
                    makeNotification(
                      'system',
                      'Novo cliente cadastrado',
                      `${dbClient.name} foi adicionado à sua carteira.`,
                      '/clientes',
                    ),
                    ...prev.notifications,
                  ]
              return { ...prev, clients, contracts, payments, notifications }
            })
            return dbClient
          }
          if (error) throw error
          throw new Error('O Supabase não retornou o cliente salvo.')
        } catch (error) {
          // Não confirma uma edição que falhou no banco remoto.
          throw error
        }
      }

      setDb((prev) => {
        const clients = existing
          ? prev.clients.map((item) => (item.id === client.id ? client : item))
          : [client, ...prev.clients]
        const notifications = existing
          ? prev.notifications
          : [
              makeNotification(
                'system',
                'Novo cliente cadastrado',
                `${client.name} foi adicionado à sua carteira.`,
                '/clientes',
              ),
              ...prev.notifications,
            ]
        return { ...prev, clients, notifications }
      })
      return client
    }

    // Arquivar / lixeira ficam só no cliente dentro do db (user_data), sem colunas novas no Supabase.
    const setClientVisibility = (id: string, patch: { archivedAt?: string | null; deletedAt?: string | null }): void => {
      setDb((prev) => ({
        ...prev,
        clients: prev.clients.map((item) =>
          item.id === id ? { ...item, ...patch, updatedAt: timestampNow() } : item,
        ),
      }))
      // O cron de cobrança no servidor lê a tabela clientes: ele precisa saber do arquivo/lixeira.
      if (supabase && userId && supabaseEnabled) {
        void supabase
          .from('clientes')
          .update({
            arquivado_em: patch.archivedAt ?? null,
            excluido_em: patch.deletedAt ?? null,
          } as unknown as Record<string, unknown>)
          .eq('id', id)
          .then(({ error }) => {
            if (error) console.error('[FayPagament] Falha ao salvar arquivo/lixeira do cliente:', error.message)
          })
      }
    }

    const deleteClient = async (id: string): Promise<void> => {
      if (supabase && userId && supabaseEnabled) {
        try {
          await supabase.from('clientes').delete().eq('id', id)
        } catch {
          // Falha no Supabase, continua com localStorage como fallback.
        }
      }

      setDb((prev) => {
        const contractIds = new Set(
          prev.contracts.filter((item) => item.clientId === id).map((item) => item.id),
        )
        return {
          ...prev,
          clients: prev.clients.filter((item) => item.id !== id),
          contracts: prev.contracts.filter((item) => item.clientId !== id),
          installments: prev.installments.filter((item) => !contractIds.has(item.contractId)),
          payments: prev.payments.filter((item) => item.clientId !== id),
        }
      })
    }

    const saveContract = (input: ContractInput): Contract => {
      const id = uid('ct')
      const client = db.clients.find((item) => item.id === input.clientId)
      const initialTotals = contractTotals(input.principal, input.rate, input.installmentsCount, input.frequency, input.periodDays, 'total')
      const contract: Contract = {
        ...input,
        interestMode: 'total',
        id,
        status: 'ativo',
        createdAt: timestampNow(),
        termText: [
          'TERMO DE EMPRÉSTIMO',
          'Credor: ' + (db.settings.ownerName || db.settings.companyName || 'Credor não informado'),
          'Devedor: ' + (client?.name || 'Cliente'),
          'Valor principal: ' + brl(input.principal),
          'Taxa total contratada: ' + input.rate + '%',
          'Total previsto: ' + brl(initialTotals.total),
          'Quantidade de parcelas: ' + input.installmentsCount,
          'Frequência: ' + input.frequency,
          'Primeiro vencimento: ' + input.firstDueDate,
          'Multa informada: ' + input.finePercent + '%',
          'Juros de mora informados: ' + input.dailyInterest + '% ao dia',
          'Renovações com nova incidência de juros exigem concordância expressa das partes e devem respeitar a legislação aplicável.',
          'Este registro é um resumo operacional e não substitui instrumento jurídico revisado e assinado pelas partes.',
        ].join('\n'),
      }
      const installments = buildInstallments(contract)
      setDb((prev) => {
        const client = prev.clients.find((item) => item.id === input.clientId)
        return {
          ...prev,
          contracts: [contract, ...prev.contracts],
          installments: [...installments, ...prev.installments],
          notifications: [
            makeNotification(
              'system',
              'Novo contrato criado',
              `${client?.name ?? 'Cliente'} • ${input.installmentsCount}x de ${brl(
                installments[0]?.amount ?? 0,
              )}.`,
              '/contratos',
            ),
            ...prev.notifications,
          ],
        }
      })
      return contract
    }

    const editContract = (id: string, input: ContractInput): Contract => {
      const existing = db.contracts.find((item) => item.id === id)
      if (!existing) throw new Error('O contrato não foi encontrado.')
      if (db.payments.some((payment) => payment.contractId === id) || db.installments.some((item) => item.contractId === id && item.paidAmount > 0)) {
        throw new Error('Este contrato já possui recebimentos. Para preservar o histórico financeiro, não é possível alterar seus valores ou parcelas.')
      }
      const updated: Contract = {
        ...existing,
        ...input,
        id: existing.id,
        status: existing.status,
        createdAt: existing.createdAt,
        interestMode: 'total',
        termText: [
          'TERMO DE EMPRÉSTIMO ATUALIZADO',
          'Credor: ' + (db.settings.ownerName || db.settings.companyName || 'Credor não informado'),
          'Devedor: ' + (db.clients.find((item) => item.id === input.clientId)?.name || 'Cliente'),
          'Valor principal: ' + brl(input.principal),
          'Taxa total contratada: ' + input.rate + '%',
          'Total previsto: ' + brl(contractTotals(input.principal, input.rate, input.installmentsCount, input.frequency, input.periodDays, 'total').total),
          'Quantidade de parcelas: ' + input.installmentsCount,
          'Frequência: ' + input.frequency,
          'Primeiro vencimento: ' + input.firstDueDate,
          'Multa informada: ' + input.finePercent + '%',
          'Juros de mora informados: ' + input.dailyInterest + '% ao dia',
          'Contrato atualizado em: ' + timestampNow(),
          'As alterações devem ser conferidas e aceitas pelas partes.',
        ].join('\n'),
      }
      const installments = buildInstallments(updated)
      setDb((prev) => ({
        ...prev,
        contracts: prev.contracts.map((item) => item.id === id ? updated : item),
        installments: [...installments, ...prev.installments.filter((item) => item.contractId !== id)],
      }))
      return updated
    }

    const renewContract = (id: string): Contract | null => {
      const original = db.contracts.find((item) => item.id === id)
      if (!original || original.status !== 'ativo') return null
      const related = db.installments.filter((item) => item.contractId === id)
      const outstanding = round2(related.reduce((sum, item) => sum + remainingAmount(item), 0))
      if (outstanding <= 0) return null
      const renewalId = uid('ct')
      const dueDate = addDays(todayISO(), 30)
      const client = db.clients.find((item) => item.id === original.clientId)
      const renewed: Contract = {
        ...original,
        id: renewalId,
        principal: outstanding,
        installmentsCount: 1,
        frequency: 'mensal',
        periodDays: undefined,
        firstDueDate: dueDate,
        notes: 'Renovação do contrato ' + id + (original.notes ? ' • ' + original.notes : ''),
        parentContractId: id,
        termText: [
          'TERMO DE RENOVAÇÃO DE DÍVIDA',
          'Credor: ' + (db.settings.ownerName || db.settings.companyName || 'Credor não informado'),
          'Devedor: ' + (client?.name ?? 'Cliente'),
          'Contrato anterior: ' + id,
          'Saldo anterior em aberto: ' + brl(outstanding),
          'Taxa informada para esta renovação: ' + original.rate + '%',
          'Novo valor contratado: ' + brl(round2(outstanding * (1 + original.rate / 100))),
          'Novo vencimento: ' + dueDate,
          'A renovação depende de concordância expressa das partes e da validade jurídica das condições pactuadas.',
        ].join('\n'),
        createdAt: timestampNow(),
        status: 'ativo',
        interestMode: 'total',
      }
      const newInstallments = buildInstallments(renewed)
      setDb((prev) => ({
        ...prev,
        contracts: [
          renewed,
          ...prev.contracts.map((item) => item.id === id ? { ...item, status: 'cancelado' as const } : item),
        ],
        installments: [...newInstallments, ...prev.installments],
        notifications: [
          makeNotification('system', 'Dívida renovada', (client?.name ?? 'Cliente') + ' • novo saldo de ' + brl(newInstallments[0]?.amount ?? 0) + ' com vencimento em 30 dias.', '/contratos'),
          ...prev.notifications,
        ],
      }))
      return renewed
    }

    const cancelContract = (id: string): void => {
      setDb((prev) => ({
        ...prev,
        contracts: prev.contracts.map((item) =>
          item.id === id ? { ...item, status: 'cancelado' } : item,
        ),
        notifications: [
          makeNotification(
            'system',
            'Contrato cancelado',
            `O contrato ${id.replace('ct-', 'CT-').toUpperCase()} foi cancelado.`,
            '/contratos',
          ),
          ...prev.notifications,
        ],
      }))
    }

    // Arquivar / lixeira de contratos: só o campo no contrato (user_data), sem colunas novas no Supabase.
    const setContractVisibility = (id: string, patch: { archivedAt?: string | null; deletedAt?: string | null }): void => {
      setDb((prev) => ({
        ...prev,
        contracts: prev.contracts.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      }))
    }

    const deleteContract = (id: string): void => {
      setDb((prev) => ({
        ...prev,
        contracts: prev.contracts.filter((item) => item.id !== id),
        installments: prev.installments.filter((item) => item.contractId !== id),
        payments: prev.payments.filter((item) => item.contractId !== id),
      }))
    }

    const payInstallment = (input: PaymentInput): void => {
      setDb((prev) => {
        const selected = prev.installments.find((item) => item.id === input.installmentId)
        if (!selected) return prev
        const contract = prev.contracts.find((item) => item.id === selected.contractId)
        if (!contract) return prev
        const client = prev.clients.find((item) => item.id === contract.clientId)
        let remainingToAllocate = Math.round((input.amount + Number.EPSILON) * 100) / 100
        const eligible = prev.installments
          .filter((item) => item.contractId === contract.id && item.paidAmount + 0.009 < item.amount)
          .filter((item) => item.dueDate <= input.date || item.id === selected.id)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)
        const allocations: Array<{ installment: Installment; amount: number }> = []
        for (const item of eligible) {
          if (remainingToAllocate <= 0.009) break
          const balance = Math.max(0, Math.round((item.amount - item.paidAmount + Number.EPSILON) * 100) / 100)
          const amount = Math.min(balance, remainingToAllocate)
          if (amount <= 0) continue
          allocations.push({ installment: item, amount })
          remainingToAllocate = Math.round((remainingToAllocate - amount + Number.EPSILON) * 100) / 100
        }
        const received = allocations.reduce((sum, item) => sum + item.amount, 0)
        if (received <= 0) return prev
        const payments: Payment[] = allocations.map(({ installment, amount }) => ({
          id: uid('pg'),
          installmentId: installment.id,
          contractId: contract.id,
          clientId: contract.clientId,
          amount,
          date: input.date,
          method: input.method,
          note: input.note || (allocations.length > 1 ? 'Recebimento distribuído automaticamente pelas parcelas mais antigas.' : ''),
          createdAt: timestampNow(),
          interestOnly: input.interestOnly,
          previousPaidAmount: installment.paidAmount,
        }))
        const allocationById = new Map(allocations.map(({ installment, amount }) => [installment.id, amount]))
        return {
          ...prev,
          installments: prev.installments.map((item) => {
            const amount = allocationById.get(item.id)
            if (amount === undefined) return item
            const paidAmount = Math.round((item.paidAmount + amount + Number.EPSILON) * 100) / 100
            return { ...item, paidAmount, paidAt: input.date }
          }),
          payments: [...payments, ...prev.payments],
          notifications: [
            makeNotification(
              'payment',
              'Pagamento recebido',
              `${firstName(client?.name ?? 'Cliente')} pagou ${brl(received)} via ${input.method} • parcela${allocations.length > 1 ? 's' : ''} ${allocations.map(({ installment }) => installment.number).join(', ')}.`,
              '/recebimentos',
            ),
            ...prev.notifications,
          ],
        }
      })
    }

    const deletePayment = (id: string): void => {
      setDb((prev) => {
        const payment = prev.payments.find((item) => item.id === id)
        if (!payment) return prev
        return {
          ...prev,
          payments: prev.payments.filter((item) => item.id !== id),
          installments: prev.installments.map((item) => {
            if (item.id !== payment.installmentId) return item
            const nextPaid = payment.interestOnly
              ? (payment.previousPaidAmount ?? 0)
              : Math.max(0, Math.round((item.paidAmount - payment.amount + Number.EPSILON) * 100) / 100)
            return {
              ...item,
              paidAmount: nextPaid,
              paidAt: nextPaid <= 0 ? undefined : item.paidAt,
            }
          }),
        }
      })
    }

    const saveExpense = (input: NewExpense): Expense => {
      const existing = input.id ? db.expenses.find((item) => item.id === input.id) : undefined
      const expense: Expense = existing
        ? { ...existing, ...input, id: existing.id, createdAt: existing.createdAt }
        : {
            ...input,
            id: input.id ?? uid('ex'),
            createdAt: timestampNow(),
          }
      setDb((prev) => ({
        ...prev,
        expenses: existing
          ? prev.expenses.map((item) => (item.id === expense.id ? expense : item))
          : [expense, ...prev.expenses],
      }))
      return expense
    }

    const deleteExpense = (id: string): void => {
      setDb((prev) => ({ ...prev, expenses: prev.expenses.filter((item) => item.id !== id) }))
    }

    const saveFeedback = (input: Omit<Feedback, 'id' | 'date'>): Feedback => {
      const feedback: Feedback = {
        ...input,
        id: uid('fb'),
        date: todayISO(),
      }
      setDb((prev) => ({
        ...prev,
        feedbacks: [feedback, ...prev.feedbacks],
        notifications: [
          makeNotification('system', 'Feedback recebido', `Obrigado por compartilhar sua opinião, ${input.name}.`, '/clientes'),
          ...prev.notifications,
        ],
      }))
      return feedback
    }

    const markNotificationRead = (id: string): void => {
      setDb((prev) => ({
        ...prev,
        notifications: prev.notifications.map((item) =>
          item.id === id ? { ...item, read: true } : item,
        ),
      }))
    }

    const markAllNotificationsRead = async (): Promise<void> => {
      const nextDb = {
        ...db,
        notifications: db.notifications.map((item) => ({ ...item, read: true })),
      }
      setDb(nextDb)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextDb))
      } catch {
        // A gravação remota ainda pode concluir mesmo sem cache local.
      }
      if (!supabase || !userId || !remoteReady) return
      const { error } = await supabase.from('user_data').upsert(
        { user_id: userId, data: nextDb, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      )
      if (error) {
        setRemoteFailed(true)
        throw error
      }
      setRemoteFailed(false)
    }

    const updateSettings = (patch: Partial<Settings>): void => {
      setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
    }

    const saveSettings = async (patch: Partial<Settings>): Promise<void> => {
      // Nunca informa sucesso quando a persistência remota não está disponível.
      if (!supabaseEnabled || !supabase) {
        throw new Error('Banco de dados indisponível. As alterações não foram salvas.')
      }
      if (!userId) {
        throw new Error('Sessão não identificada. Entre novamente na sua conta antes de salvar.')
      }
      if (!remoteReady) {
        throw new Error(remoteFailed
          ? 'Não foi possível sincronizar com o banco de dados. Verifique a conexão e tente novamente.'
          : 'Aguarde o carregamento dos dados da conta antes de salvar.')
      }

      const nextDb = { ...db, settings: { ...db.settings, ...patch } }
      const { data: savedRow, error } = await supabase
        .from('user_data')
        .upsert(
          { user_id: userId, data: nextDb, updated_at: new Date().toISOString() },
          { onConflict: 'user_id' },
        )
        .select('user_id, data')
        .single()
      if (error) {
        setRemoteFailed(true)
        throw error
      }
      if (!savedRow || savedRow.user_id !== userId || !isValidDb(savedRow.data)) {
        setRemoteFailed(true)
        throw new Error('O Supabase não confirmou a gravação dos dados. Nenhuma confirmação foi exibida.')
      }

      // Atualiza a interface e o cache somente depois de ler a gravação confirmada no Supabase.
      setDb(nextDb)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextDb))
      } catch {
        // A cópia remota já foi confirmada; o cache local é apenas auxiliar.
      }
      setRemoteFailed(false)
    }

    const connectWhatsApp = (number = db.settings.phone): void => {
      setDb((prev) => {
        const alreadyNotified = prev.notifications.some((item) =>
          item.type === 'whatsapp' &&
          (item.eventKey === 'whatsapp-connected' || item.title === 'WhatsApp conectado'),
        )
        return {
          ...prev,
          whatsapp: {
            connected: true,
            number,
            device: 'WhatsApp Web • FayPagament',
            connectedAt: prev.whatsapp.connectedAt || timestampNow(),
          },
          // A confirmação de conexão é registrada uma única vez, não a cada atualização do site.
          notifications: alreadyNotified
            ? prev.notifications
            : [
                makeNotification(
                  'whatsapp',
                  'WhatsApp conectado',
                  'Seu número está conectado. As cobranças podem ser enviadas pelo WhatsApp.',
                  '/whatsapp',
                  'whatsapp-connected',
                ),
                ...prev.notifications,
              ],
        }
      })
    }

    const disconnectWhatsApp = (): void => {
      setDb((prev) => ({
        ...prev,
        whatsapp: { connected: false, number: '', device: '', connectedAt: '' },
      }))
    }

    const saveSubClient = (input: NewSubClient): SubClient => {
      const existing = input.id ? db.subclients.find((item) => item.id === input.id) : undefined
      const subclient: SubClient = existing
        ? { ...existing, ...input, id: existing.id, since: existing.since }
        : {
            ...input,
            id: input.id ?? uid('sub'),
            since: input.since ?? todayISO(),
          }
      setDb((prev) => ({
        ...prev,
        subclients: existing
          ? prev.subclients.map((item) => (item.id === subclient.id ? subclient : item))
          : [subclient, ...prev.subclients],
      }))
      return subclient
    }

    const deleteSubClient = (id: string): void => {
      setDb((prev) => ({ ...prev, subclients: prev.subclients.filter((item) => item.id !== id) }))
    }

    const resetDemo = (): void => {
      setDb(seedDb())
    }

    const importDb = (data: Db): void => {
      setDb(data)
    }

    const syncState: SyncState = !supabaseEnabled
      ? 'local'
      : remoteFailed
        ? 'error'
        : remoteReady
          ? 'synced'
          : 'loading'

    return {
      db,
      syncState,
      saveClient,
      deleteClient,
      setClientVisibility,
      saveContract,
      editContract,
      renewContract,
      cancelContract,
      deleteContract,
      setContractVisibility,
      payInstallment,
      deletePayment,
      saveExpense,
      deleteExpense,
      saveFeedback,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
      saveSettings,
      connectWhatsApp,
      disconnectWhatsApp,
      saveSubClient,
      deleteSubClient,
      resetDemo,
      importDb,
    }
  }, [db, userId, remoteReady, remoteFailed])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const context = useContext(DataContext)
  if (!context) throw new Error('useData deve ser usado dentro de DataProvider')
  return context
}
