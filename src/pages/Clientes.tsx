import { useEffect, useMemo, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Eye,
  Gauge,
  TrendingUp,
  Clock3,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  MoreHorizontal,
  FilePlus2,
  UserPlus,
  Copy,
  Send,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wallet,
  Archive,
  ArchiveRestore,
  RotateCcw,
} from 'lucide-react'
import type { Client, ClientStatus } from '../types'
import { Modal, ConfirmDialog } from '../components/Modal'
import { CityPicker } from '../components/CityPicker'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Input,
  PageTitle,
  SearchInput,
  Select,
  StatCard,
  Textarea,
} from '../components/ui'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { useWhatsAppGateway } from '../context/WhatsAppGatewayContext'
import { fillTemplate, collectionSummaryVariables } from '../lib/messages'
import { brl, firstName, formatDocument, formatPhone, whatsappLink } from '../lib/format'
import { installmentStatus, remainingAmount, totalPortfolio } from '../lib/loan'
import { formatDate, monthKey, todayISO } from '../lib/dates'

interface ClientForm {
  name: string
  document: string
  phone: string
  email: string
  city: string
  status: ClientStatus
  notes: string
}

const EMPTY_FORM: ClientForm = {
  name: '',
  document: '',
  phone: '',
  email: '',
  city: '',
  status: 'ativo',
  notes: '',
}

type ClientView = 'ativos' | 'arquivados' | 'lixeira'
type PendingAction = { title: string; message: string; confirmLabel: string; run: () => void }

export function Clientes(): ReactNode {
  const { db, saveClient, deleteClient, setClientVisibility } = useData()
  const navigate = useNavigate()
  const { push } = useToast()
  const { status: whatsappStatus, sendMessage } = useWhatsAppGateway()
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('busca') ?? '')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Client | null>(null)
  const [form, setForm] = useState<ClientForm>(EMPTY_FORM)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [messageTarget, setMessageTarget] = useState<Client | null>(null)
  const [selectedMessageId, setSelectedMessageId] = useState('custom')
  const [messageText, setMessageText] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)
  const [actionsMenuId, setActionsMenuId] = useState<string | null>(null)
  const [actionsMenuPosition, setActionsMenuPosition] = useState<{ top: number; left: number } | null>(null)
  const [view, setView] = useState<ClientView>('ativos')
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)

  const toggleActionsMenu = (event: MouseEvent<HTMLButtonElement>, clientId: string) => {
    if (actionsMenuId === clientId) {
      setActionsMenuId(null)
      setActionsMenuPosition(null)
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const menuWidth = 210
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12))
    const estimatedHeight = 224
    const top = rect.bottom + estimatedHeight > window.innerHeight - 12
      ? Math.max(12, rect.top - estimatedHeight - 8)
      : rect.bottom + 8
    setActionsMenuId(clientId)
    setActionsMenuPosition({ top, left })
  }

  useEffect(() => {
    const query = searchParams.get('busca')
    if (query !== null) setSearch(query)
  }, [searchParams])

  const details = detailsId ? db.clients.find((item) => item.id === detailsId) ?? null : null

  const contractsByClient = useMemo(() => {
    const map = new Map<string, { count: number; open: number; overdue: number; total: number }>()
    for (const client of db.clients) {
      const contracts = db.contracts.filter(
        (item) => item.clientId === client.id && item.status === 'ativo',
      )
      const contractIds = new Set(contracts.map((item) => item.id))
      const installments = db.installments.filter((item) => contractIds.has(item.contractId))
      const open = installments.reduce((total, item) => total + remainingAmount(item), 0)
      const overdue = installments.filter((item) => installmentStatus(item) === 'atrasada').length
      map.set(client.id, { count: contracts.length, open, overdue, total: installments.length })
    }
    return map
  }, [db.clients, db.contracts, db.installments])

  const activeClients = useMemo(
    () => db.clients.filter((client) => !client.archivedAt && !client.deletedAt),
    [db.clients],
  )
  const archivedClients = useMemo(
    () => db.clients.filter((client) => client.archivedAt && !client.deletedAt),
    [db.clients],
  )
  const trashedClients = useMemo(() => db.clients.filter((client) => client.deletedAt), [db.clients])
  const viewClients = view === 'ativos' ? activeClients : view === 'arquivados' ? archivedClients : trashedClients

  const filtered = viewClients
    .filter((client) => {
      const term = search.trim().toLowerCase()
      const matchesTerm =
        !term ||
        `${client.name} ${client.document} ${client.phone} ${client.email} ${client.city}`
          .toLowerCase()
          .includes(term)
      return matchesTerm
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  const newThisMonth = activeClients.filter((item) => monthKey(item.createdAt.slice(0, 10)) === monthKey(todayISO())).length
  const clientsWithOverdue = activeClients.filter((client) => (contractsByClient.get(client.id)?.overdue ?? 0) > 0).length
  const activeClientIds = useMemo(() => new Set(activeClients.map((client) => client.id)), [activeClients])
  const activeContracts = useMemo(
    () => db.contracts.filter((contract) => activeClientIds.has(contract.clientId)),
    [db.contracts, activeClientIds],
  )

  const openForm = (client?: Client) => {
    setEditing(client ?? null)
    setForm(
      client
        ? {
            name: client.name,
            document: client.document,
            phone: client.phone,
            email: client.email,
            city: client.city,
            status: client.status,
            notes: client.notes,
          }
        : EMPTY_FORM,
    )
    setError('')
    setFormOpen(true)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!form.name.trim()) {
      setError('Informe o nome completo do cliente.')
      return
    }
    if (!form.phone.trim()) {
      setError('Informe um telefone para contato e cobranças.')
      return
    }
    setSaving(true)
    try {
      const saved = await saveClient({ ...form, id: editing?.id })
      push(
        editing
          ? `Alterações de ${saved.name} salvas com sucesso.`
          : `${saved.name} cadastrado com sucesso.`,
        'success',
      )
      setFormOpen(false)
    } catch (saveError) {
      console.error('[FayPagament] Falha ao salvar cliente:', saveError)
      const errorInfo = saveError && typeof saveError === 'object'
        ? saveError as { code?: string; message?: string; details?: string; hint?: string }
        : null
      const detail = [
        errorInfo?.code ? `Código: ${errorInfo.code}` : '',
        errorInfo?.message ?? (saveError instanceof Error ? saveError.message : String(saveError)),
        errorInfo?.details ? `Detalhes: ${errorInfo.details}` : '',
        errorInfo?.hint ? `Orientação: ${errorInfo.hint}` : '',
      ].filter(Boolean).join(' • ')
      push(`Não foi salvo. ${detail}`, 'danger')
    } finally {
      setSaving(false)
    }
  }

  const openMessageModal = (client: Client) => {
    setMessageTarget(client)
    const firstTemplate = db.settings.customMessages?.[0]
    const firstContract = db.contracts.find((item) => item.clientId === client.id && item.status === 'ativo')
    const variables = firstContract
      ? collectionSummaryVariables(client.name, firstContract, db.installments, db.payments, db.settings.companyName, undefined, 0, db.settings.pixKey || '')
      : { cliente: firstName(client.name), cliente_completo: client.name, empresa: db.settings.companyName || 'Nossa equipe', chave_pix: db.settings.pixKey || '', saudacao: 'bom dia', parcelasPendentes: '0', parcelasPagas: '0', totalParcelas: '0', valorPendente: 'R$ 0,00', detalheParcelas: 'Nenhuma parcela pendente.' }
    const initialText = firstTemplate
      ? fillTemplate(firstTemplate.text, variables)
      : `Olá, ${firstName(client.name)}! Aqui é da ${db.settings.companyName || 'nossa equipe'}. Tudo bem?`
    setSelectedMessageId(firstTemplate?.id ?? 'custom')
    setMessageText(initialText)
  }

  const selectMessageTemplate = (id: string) => {
    setSelectedMessageId(id)
    if (id === 'custom') {
      setMessageText('')
      return
    }
    const template = db.settings.customMessages?.find((item) => item.id === id)
    if (!template || !messageTarget) return
    const contract = db.contracts.find((item) => item.clientId === messageTarget.id && item.status === 'ativo')
    const variables = contract
      ? collectionSummaryVariables(messageTarget.name, contract, db.installments, db.payments, db.settings.companyName, undefined, 0, db.settings.pixKey || '')
      : { cliente: firstName(messageTarget.name), cliente_completo: messageTarget.name, empresa: db.settings.companyName || 'Nossa equipe', chave_pix: db.settings.pixKey || '', saudacao: 'bom dia', parcelasPendentes: '0', parcelasPagas: '0', totalParcelas: '0', valorPendente: 'R$ 0,00', detalheParcelas: 'Nenhuma parcela pendente.' }
    setMessageText(fillTemplate(template.text, variables))
  }

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText)
      push('Mensagem copiada com sucesso.', 'success')
    } catch {
      push('Não foi possível copiar a mensagem neste navegador.', 'danger')
    }
  }

  const sendClientMessage = async () => {
    if (!messageTarget || !messageText.trim()) {
      push('Escreva uma mensagem antes de enviar.', 'danger')
      return
    }
    if (!whatsappStatus.connected) {
      push('Conecte o WhatsApp na aba WhatsApp antes de enviar.', 'danger')
      return
    }
    setSendingMessage(true)
    const result = await sendMessage(messageTarget.phone, messageText.trim())
    setSendingMessage(false)
    if (!result.ok) {
      push(result.error || 'Não foi possível enviar a mensagem.', 'danger')
      return
    }
    push(`Mensagem enviada para ${messageTarget.name} com sucesso.`, 'success')
    setMessageTarget(null)
  }

  const archiveClient = (client: Client) => {
    setClientVisibility(client.id, { archivedAt: new Date().toISOString(), deletedAt: null })
    push(`${client.name} foi arquivado. Você encontra em Arquivados.`, 'success')
  }

  const moveClientToTrash = (client: Client) => {
    setClientVisibility(client.id, { deletedAt: new Date().toISOString() })
    push(`${client.name} foi para a lixeira.`, 'success')
    if (detailsId === client.id) setDetailsId(null)
  }

  const restoreClient = (client: Client) => {
    setClientVisibility(client.id, { archivedAt: null, deletedAt: null })
    push(`${client.name} voltou para Clientes.`, 'success')
  }

  const askArchiveClient = (client: Client) => setPendingAction({
    title: 'Arquivar cliente',
    message: `Arquivar ${client.name}? Ele sai da lista principal e pode ser restaurado depois em Arquivados.`,
    confirmLabel: 'Arquivar',
    run: () => archiveClient(client),
  })

  const askMoveClientToTrash = (client: Client) => setPendingAction({
    title: 'Mover para a lixeira',
    message: `Mover ${client.name} para a lixeira? Ele sai da lista. Você pode restaurar depois na Lixeira.`,
    confirmLabel: 'Mover para lixeira',
    run: () => moveClientToTrash(client),
  })

  const askRestoreClient = (client: Client) => setPendingAction({
    title: 'Restaurar cliente',
    message: `Restaurar ${client.name} para a lista de Clientes?`,
    confirmLabel: 'Restaurar',
    run: () => restoreClient(client),
  })

  // Exclusão definitiva: só acontece a partir da Lixeira, com confirmação.
  const confirmDelete = async () => {
    if (!deleteTarget) return
    await deleteClient(deleteTarget.id)
    push(`${deleteTarget.name} e seus contratos foram excluídos definitivamente.`, 'success')
    if (detailsId === deleteTarget.id) setDetailsId(null)
    setDeleteTarget(null)
  }

  const clientContracts = details
    ? db.contracts.filter((item) => item.clientId === details.id && item.status === 'ativo')
    : []
  const clientOpen = details ? contractsByClient.get(details.id)?.open ?? 0 : 0
  const clientPaid = details
    ? db.payments
        .filter((item) => item.clientId === details.id)
        .reduce((total, item) => total + item.amount, 0)
    : 0

  const clientScore = useMemo(() => {
    if (!details) return null
    const contracts = db.contracts.filter((item) => item.clientId === details.id)
    const contractIds = new Set(contracts.map((item) => item.id))
    const installments = db.installments.filter((item) => contractIds.has(item.contractId))
    if (!installments.length) return null

    const paidInstallments = installments.filter((item) => item.paidAmount >= item.amount - 0.009)
    const onTimePaid = paidInstallments.filter((item) => {
      const relatedPayments = db.payments.filter((payment) => payment.installmentId === item.id)
      const lastPaymentDate = relatedPayments.length
        ? relatedPayments.reduce((latest, payment) => payment.date > latest ? payment.date : latest, '')
        : item.paidAt ?? ''
      return Boolean(lastPaymentDate) && lastPaymentDate <= item.dueDate
    })
    const latePaid = paidInstallments.length - onTimePaid.length
    const currentlyOverdue = installments.filter((item) =>
      item.paidAmount < item.amount - 0.009 && item.dueDate < todayISO(),
    ).length
    const punctuality = paidInstallments.length ? onTimePaid.length / paidInstallments.length : 0
    const completion = paidInstallments.length / installments.length
    const experience = Math.min(1, installments.length / 10)
    const activeContracts = contracts.filter((item) => item.status === 'ativo').length
    const contractExperience = Math.min(1, contracts.length / 3)
    const overduePenalty = Math.min(250, currentlyOverdue * 90 + latePaid * 35)
    const score = paidInstallments.length ? Math.max(0, Math.min(950, Math.round(
      100 + punctuality * 350 + completion * 100 + experience * 100 +
      Math.min(1, activeContracts / 3) * 150 + contractExperience * 150 - overduePenalty,
    ))) : 0
    const label = paidInstallments.length === 0 ? 'Em avaliação' : score >= 800 ? 'Excelente' : score >= 700 ? 'Muito bom' : score >= 600 ? 'Bom' : score >= 450 ? 'Regular' : 'Atenção'
    const tone = score >= 700 ? 'good' : score >= 550 ? 'medium' : 'low'
    return {
      score, label, tone, total: installments.length, paid: paidInstallments.length,
      onTime: onTimePaid.length, latePaid, currentlyOverdue, activeContracts,
    }
  }, [details, db.contracts, db.installments, db.payments])

  return (
    <>
      <PageTitle
        eyebrow="Relacionamento"
        title="Clientes"
        subtitle="Cadastre, acompanhe e mantenha o contato próximo de quem confia no seu crédito."
        actions={
          <div className="clients-header-actions">
            <Button
              variant={view === 'arquivados' ? 'primary' : 'secondary'}
              size="sm"
              icon={<Archive size={15} />}
              aria-pressed={view === 'arquivados'}
              onClick={() => { setActionsMenuId(null); setView(view === 'arquivados' ? 'ativos' : 'arquivados') }}
            >
              Arquivados ({archivedClients.length})
            </Button>
            <Button
              variant={view === 'lixeira' ? 'primary' : 'secondary'}
              size="sm"
              icon={<Trash2 size={15} />}
              aria-pressed={view === 'lixeira'}
              onClick={() => { setActionsMenuId(null); setView(view === 'lixeira' ? 'ativos' : 'lixeira') }}
            >
              Lixeira ({trashedClients.length})
            </Button>
            <Button className="clients-new-button" icon={<Plus size={16} />} onClick={() => openForm()}>
              Novo cliente
            </Button>
          </div>
        }
      />

      <section className="stats-grid">
        <StatCard label="Clientes cadastrados" value={String(activeClients.length)} icon={<Users size={18} />} tone="emerald" hint="Base total da operação" />
        <StatCard label="Novos este mês" value={String(newThisMonth)} icon={<UserPlus size={18} />} tone="gold" hint="Cadastros recentes" />
        <StatCard
          label="Carteira em aberto"
          value={brl(totalPortfolio(activeContracts, db.installments))}
          icon={<Wallet size={18} />}
          tone="violet"
          hint={`${clientsWithOverdue} clientes em atraso`}
        />
      </section>

      <Card className="table-card">
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por nome, CPF, telefone ou cidade..." />
          <div className="table-toolbar__filters">
            <span className="table-toolbar__count">{filtered.length} {filtered.length === 1 ? 'cliente' : 'clientes'}</span>
          </div>
        </div>

        {view !== 'ativos' ? (
          <div className="clients-view-banner">
            <span>
              {view === 'arquivados'
                ? 'Clientes arquivados. Eles não aparecem na lista principal.'
                : 'Lixeira. Restaure um cliente ou exclua de vez.'}
            </span>
            <Button variant="ghost" size="sm" onClick={() => { setActionsMenuId(null); setView('ativos') }}>Voltar para clientes</Button>
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users size={22} />}
            title="Nenhum cliente encontrado"
            description={search ? 'Ajuste a busca para encontrar o que procura.' : 'Cadastre seu primeiro cliente para começar a criar contratos.'}
            action={<Button variant="secondary" size="sm" icon={<Plus size={15} />} onClick={() => openForm()}>Novo cliente</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="table clients-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Contato</th>
                  <th>Documento</th>
                  <th>Contratos</th>
                  <th className="num">Em aberto</th>
                  <th className="actions-col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((client) => {
                  const stats = contractsByClient.get(client.id) ?? { count: 0, open: 0, overdue: 0, total: 0 }
                  return (
                    <tr key={client.id}>
                      <td>
                        <button type="button" className="client-cell client-cell--button" onClick={() => setDetailsId(client.id)}>
                          <Avatar name={client.name} size="sm" />
                          <div>
                            <strong>{client.name}</strong>
                            <span>{client.email || 'Sem e-mail cadastrado'}</span>
                          </div>
                        </button>
                      </td>
                      <td>
                        <div className="stacked-cell">
                          <strong>{client.phone || '—'}</strong>
                          {client.city ? <span>{client.city}</span> : null}
                        </div>
                      </td>
                      <td><span className="mono-cell">{client.document || '—'}</span></td>
                      <td>
                        <div className="stacked-cell">
                          <strong>{stats.count} {stats.count === 1 ? 'contrato' : 'contratos'}</strong>
                          {stats.overdue > 0 ? <span className="text-danger">{stats.overdue} em atraso</span> : <span>{stats.total} parcelas</span>}
                        </div>
                      </td>
                      <td className="num"><strong className="money">{brl(stats.open)}</strong></td>
                      <td className="actions-col">
                        <div className="client-actions-menu">
                          <IconButton label={`Ações de ${client.name}`} className="client-actions-trigger" onClick={(event) => toggleActionsMenu(event, client.id)}>
                            <MoreHorizontal size={19} />
                          </IconButton>
                          {actionsMenuId === client.id ? (
                            <div className="client-actions-dropdown" style={actionsMenuPosition ? { position: "fixed", top: actionsMenuPosition.top, left: actionsMenuPosition.left, right: "auto" } : undefined}>
                              {view === 'ativos' ? (
                                <>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); openMessageModal(client) }}><MessageCircle size={15} className="action-icon action-icon--green" />Enviar mensagem</button>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); setDetailsId(client.id) }}><Eye size={15} className="action-icon action-icon--blue" />Ver cliente</button>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); openForm(client) }}><Pencil size={15} className="action-icon action-icon--gold" />Editar cliente</button>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); navigate(`/contratos?novo=1&cliente=${encodeURIComponent(client.id)}`) }}><FilePlus2 size={15} className="action-icon action-icon--violet" />Novo contrato</button>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); askArchiveClient(client) }}><Archive size={15} className="action-icon action-icon--gold" />Arquivar cliente</button>
                                  <button type="button" className="client-actions-danger" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); askMoveClientToTrash(client) }}><Trash2 size={15} className="action-icon action-icon--red" />Mover para lixeira</button>
                                </>
                              ) : null}
                              {view === 'arquivados' ? (
                                <>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); setDetailsId(client.id) }}><Eye size={15} className="action-icon action-icon--blue" />Ver cliente</button>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); askRestoreClient(client) }}><ArchiveRestore size={15} className="action-icon action-icon--green" />Restaurar cliente</button>
                                  <button type="button" className="client-actions-danger" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); askMoveClientToTrash(client) }}><Trash2 size={15} className="action-icon action-icon--red" />Mover para lixeira</button>
                                </>
                              ) : null}
                              {view === 'lixeira' ? (
                                <>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); setDetailsId(client.id) }}><Eye size={15} className="action-icon action-icon--blue" />Ver cliente</button>
                                  <button type="button" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); askRestoreClient(client) }}><RotateCcw size={15} className="action-icon action-icon--green" />Restaurar cliente</button>
                                  <button type="button" className="client-actions-danger" onClick={() => { setActionsMenuId(null); setActionsMenuPosition(null); setDeleteTarget(client) }}><Trash2 size={15} className="action-icon action-icon--red" />Excluir definitivamente</button>
                                </>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-footer">
          <span>Exibindo {filtered.length} de {viewClients.length} {view === 'ativos' ? 'clientes' : view === 'arquivados' ? 'arquivados' : 'na lixeira'}</span>
          <span className="table-footer__hint">Dica: mantenha o WhatsApp atualizado para cobrar mais rápido.</span>
        </div>
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar cliente' : 'Novo cliente'}
        description={editing ? 'Atualize os dados de contato e cadastro.' : 'Cadastre um novo cliente na sua carteira.'}
        icon={<Users size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button type="submit" form="client-form" loading={saving} disabled={saving}>
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar cliente'}
            </Button>
          </>
        }
      >
        <form id="client-form" onSubmit={submit} className="form-grid form-grid--2">
          <Field label="Nome completo" required htmlFor="client-name" className="field--span-2">
            <Input
              id="client-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="Ex.: Maria Oliveira"
              autoFocus
            />
          </Field>
          <Field label="CPF / CNPJ" htmlFor="client-document">
            <Input
              id="client-document"
              value={form.document}
              onChange={(event) => setForm({ ...form, document: event.target.value })}
              onBlur={(event) => setForm({ ...form, document: formatDocument(event.target.value) })}
              placeholder="000.000.000-00"
            />
          </Field>
          <Field label="Telefone / WhatsApp" required htmlFor="client-phone">
            <Input
              id="client-phone"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              onBlur={(event) => setForm({ ...form, phone: formatPhone(event.target.value) })}
              placeholder="(11) 99999-9999"
            />
          </Field>
          <Field label="E-mail" htmlFor="client-email">
            <Input
              id="client-email"
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="cliente@email.com"
            />
          </Field>
          <Field label="Cidade / UF">
            <CityPicker value={form.city} onChange={(city) => setForm({ ...form, city })} />
          </Field>
          <Field label="Observações" htmlFor="client-notes" className="field--span-2" hint="Preferências de contato, histórico e informações importantes.">
            <Textarea
              id="client-notes"
              rows={3}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
              placeholder="Ex.: prefere contato por WhatsApp à tarde."
            />
          </Field>
          {error ? <p className="form-error field--span-2">{error}</p> : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(details)}
        onClose={() => setDetailsId(null)}
        title="Perfil do cliente"
        description={details?.city || undefined}
        icon={details ? <Avatar name={details.name} size="sm" /> : undefined}
        size="lg"
        footer={
          details ? (
            <>
              <Button variant="ghost" onClick={() => setDetailsId(null)}>Fechar</Button>
              <a
                className="btn btn--secondary btn--md"
                href={whatsappLink(details.phone, `Olá, ${firstName(details.name)}! Aqui é da ${db.settings.companyName}.`)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={15} /> WhatsApp
              </a>
              <Button icon={<Pencil size={15} />} onClick={() => { setDetailsId(null); openForm(details) }}>
                Editar cliente
              </Button>
            </>
          ) : null
        }
      >
        {details ? (
          <div className="client-detail">
            <div className="client-detail__head">
              <Avatar name={details.name} size="lg" />
              <div>
                <h3>{details.name}</h3>
                <span>{details.document || 'Documento não informado'} · cliente desde {formatDate(details.createdAt.slice(0, 10), 'long')}</span>
              </div>
            </div>
            <div className="client-detail__contacts">
              <div><span>Telefone</span><strong>{details.phone || '—'}</strong></div>
              <div><span>E-mail</span><strong>{details.email || '—'}</strong></div>
              <div><span>Cidade</span><strong>{details.city || '—'}</strong></div>
              <div><span>Contratos ativos</span><strong>{clientContracts.length}</strong></div>
            </div>
            {details.notes ? <p className="client-detail__notes">{details.notes}</p> : null}
            <section className={'client-score client-score--' + (clientScore?.tone ?? 'new')} aria-label="Score do cliente">
              <div className="client-score__top">
                <div>
                  <span className="client-score__eyebrow"><Gauge size={14} /> SCORE DO CLIENTE</span>
                  <h4>{clientScore ? clientScore.label : 'Sem histórico suficiente'}</h4>
                  <p>{clientScore ? 'Pontuação calculada pelo comportamento de pagamento.' : 'O score será calculado quando houver parcelas registradas.'}</p>
                </div>
                <div className="client-score__value">
                  <strong>{clientScore ? clientScore.score : '—'}</strong>
                  <span>de 1.000</span>
                </div>
              </div>
              <div className="client-score__gauge-wrap">
                <div className="client-score__gauge">
                  <div className="client-score__needle" style={{ transform: 'rotate(' + ((clientScore ? clientScore.score : 0) * 0.18 - 90) + 'deg)' }} />
                  <div className="client-score__hub" />
                </div>
                <div className="client-score__gauge-labels"><span>0</span><span>500</span><span>1.000</span></div>
              </div>
              {clientScore ? (
                <>
                  <div className="client-score__metrics">
                    <div><CheckCircle2 size={15} /><span>Pagas em dia</span><strong>{clientScore.onTime}</strong></div>
                    <div><Clock3 size={15} /><span>Pagas com atraso</span><strong>{clientScore.latePaid}</strong></div>
                    <div><AlertTriangle size={15} /><span>Em atraso agora</span><strong>{clientScore.currentlyOverdue}</strong></div>
                    <div><TrendingUp size={15} /><span>Parcelas concluídas</span><strong>{clientScore.paid}/{clientScore.total}</strong></div>
                  </div>
                  <p className="client-score__footnote">Considera pontualidade, parcelas quitadas, atrasos em aberto e experiência em contratos. Score interno de apoio à análise; não representa consulta ou classificação oficial de crédito.</p>
                </>
              ) : null}
            </section>
            <div className="detail-stats">
              <div><span>Total contratado</span><strong>{brl(clientContracts.reduce((total, item) => {
                const totalValue = db.installments
                  .filter((entry) => entry.contractId === item.id)
                  .reduce((sum, entry) => sum + entry.amount, 0)
                return total + totalValue
              }, 0))}</strong></div>
              <div><span>Saldo em aberto</span><strong>{brl(clientOpen)}</strong></div>
              <div><span>Total recebido</span><strong>{brl(clientPaid)}</strong></div>
            </div>
            <div className="client-detail__contracts">
              <h4>Contratos ativos</h4>
              {clientContracts.length === 0 ? (
                <p className="muted">Nenhum contrato ativo no momento.</p>
              ) : (
                clientContracts.map((contract) => {
                  const items = db.installments.filter((item) => item.contractId === contract.id)
                  const paidCount = items.filter((item) => installmentStatus(item) === 'paga').length
                  const open = items.reduce((total, item) => total + remainingAmount(item), 0)
                  const overdue = items.some((item) => installmentStatus(item) === 'atrasada')
                  return (
                    <div key={contract.id} className="mini-contract">
                      <div>
                        <strong>{contract.id.replace('ct-', 'CT-').toUpperCase()}</strong>
                        <span>{contract.installmentsCount}x · {paidCount} pagas · saldo {brl(open)}</span>
                      </div>
                      <Badge tone={overdue ? 'red' : 'emerald'} dot>{overdue ? 'Em atraso' : 'Em dia'}</Badge>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(messageTarget)}
        onClose={() => !sendingMessage && setMessageTarget(null)}
        title="Enviar mensagem"
        description={messageTarget ? `Para ${messageTarget.name} · ${messageTarget.phone}` : undefined}
        icon={<MessageCircle size={18} />}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setMessageTarget(null)} disabled={sendingMessage}>Cancelar</Button>
            <Button variant="secondary" icon={<Copy size={15} />} onClick={() => void copyMessage()} disabled={!messageText.trim() || sendingMessage}>Copiar mensagem</Button>
            <Button icon={<Send size={15} />} onClick={() => void sendClientMessage()} loading={sendingMessage} disabled={!messageText.trim() || !whatsappStatus.connected}>Enviar mensagem</Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Mensagem pronta" htmlFor="client-message-template">
            <Select id="client-message-template" value={selectedMessageId} onChange={(event) => selectMessageTemplate(event.target.value)}>
              <option value="custom">Escrever mensagem</option>
              {(db.settings.customMessages ?? []).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </Select>
          </Field>
          <Field label="Texto da mensagem" htmlFor="client-message-text">
            <Textarea id="client-message-text" rows={8} value={messageText} onChange={(event) => { setSelectedMessageId('custom'); setMessageText(event.target.value) }} placeholder="Digite a mensagem para o cliente..." />
          </Field>
          <div className="client-message-status">
            <span className={whatsappStatus.connected ? 'sync-dot sync-dot--synced' : 'sync-dot'} />
            {whatsappStatus.connected ? 'WhatsApp conectado. A mensagem será enviada pelo número ativo.' : 'WhatsApp desconectado. Conecte-o na aba WhatsApp para enviar.'}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={() => { pendingAction?.run(); setPendingAction(null) }}
        title={pendingAction?.title ?? ''}
        message={pendingAction?.message ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirmar'}
        tone={pendingAction?.confirmLabel.startsWith('Restaurar') ? 'primary' : 'danger'}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Excluir definitivamente"
        message={
          deleteTarget
            ? `Tem certeza que deseja excluir ${deleteTarget.name} de vez? Contratos, parcelas e recebimentos vinculados também serão apagados. Esta ação não pode ser desfeita.`
            : ''
        }
        confirmLabel="Excluir definitivamente"
        icon={<Trash2 size={18} />}
      />
    </>
  )
}
