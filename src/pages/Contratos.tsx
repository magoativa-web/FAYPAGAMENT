import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Ban,
  CalendarClock,
  Eye,
  FileText,
  MessageCircle,
  Pencil,
  Percent,
  Plus,
  Trash2,
  Archive,
  ArchiveRestore,
  RotateCcw,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import type { Contract, Frequency, Installment } from '../types'
import { ConfirmDialog, Modal } from '../components/Modal'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeading,
  EmptyState,
  Field,
  IconButton,
  Input,
  PageTitle,
  Progress,
  SearchInput,
  Select,
  StatCard,
  Textarea,
} from '../components/ui'
import { ChargeModal } from '../components/ChargeModal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { useWhatsAppGateway } from '../context/WhatsAppGatewayContext'
import {
  addFrequency,
  contractDerivedStatus,
  contractNextDue,
  contractOpenValue,
  contractProgress,
  contractStatusLabel,
  contractTotalValue,
  contractTotals,
  contractPaidValue,
  FREQUENCIES,
  installmentStatus,
  totalPortfolio,
} from '../lib/loan'
import { brl, classNames, frequencyLabel } from '../lib/format'
import { addDays, dueDescription, formatDate, todayISO } from '../lib/dates'
import { fillTemplate } from '../lib/messages'

interface ContractForm {
  clientId: string
  principal: string
  rate: string
  count: string
  frequency: Frequency
  includeSaturday: boolean
  includeSunday: boolean
  periodDays: string
  firstDueDate: string
  fine: string
  dailyInterest: string
  notes: string
}

const STATUS_FILTERS = [
  { value: 'todos', label: 'Todos os contratos' },
  { value: 'ativo', label: 'Ativos' },
  { value: 'atrasado', label: 'Em atraso' },
  { value: 'concluido', label: 'Concluídos' },
  { value: 'cancelado', label: 'Cancelados' },
]


function printContractReceipt(contract: Contract, client: NonNullable<ReturnType<typeof useData>['db']['clients'][number]>, installments: Installment[], companyName: string) {
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
  const money = (value: number) => brl(value)
  const rows = [...installments].sort((a, b) => a.number - b.number).map((item) => `
    <tr><td>${item.number}/${contract.installmentsCount}</td><td>${formatDate(item.dueDate, 'numeric')}</td><td>${money(item.amount)}</td></tr>
  `).join('')
  const total = contractTotalValue(contract)
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Comprovante do empréstimo</title>
  <style>
    *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#17231f;margin:0;padding:32px;background:#fff}.sheet{max-width:760px;margin:auto;border:1px solid #d7e2dc;border-radius:14px;padding:32px}.head{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #087f5b;padding-bottom:20px;margin-bottom:24px}.brand{font-size:21px;font-weight:700;color:#087f5b}.muted{color:#64746d;font-size:12px}.code{font-size:12px;color:#64746d;text-align:right}.title{font-size:22px;margin:0 0 6px}.section{margin:22px 0}.section h2{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#64746d;margin:0 0 12px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.field{background:#f3f7f4;border-radius:8px;padding:12px}.field span{display:block;font-size:11px;color:#64746d;margin-bottom:5px}.field strong{font-size:14px}.total{font-size:22px;color:#087f5b}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:11px;border-bottom:1px solid #e0e8e3}th{background:#f3f7f4;color:#64746d;font-size:11px;text-transform:uppercase}.terms{font-size:12px;line-height:1.6;color:#46564e}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:36px;margin-top:58px}.sign{border-top:1px solid #64746d;text-align:center;padding-top:8px;font-size:12px}.foot{margin-top:26px;font-size:10px;color:#75827b;text-align:center}@media print{body{padding:0}.sheet{border:0;max-width:none;padding:12mm}@page{size:A4;margin:10mm}}@media(max-width:520px){body{padding:12px}.sheet{padding:18px}.grid{grid-template-columns:1fr}.head{flex-direction:column}.code{text-align:left}}
  </style></head><body><main class="sheet">
  <header class="head"><div><div class="brand">${escapeHtml(companyName || 'FayPagament')}</div><p class="muted">Comprovante de empréstimo e cronograma de pagamento</p></div><div class="code">CONTRATO ${escapeHtml(contract.id.replace('ct-','CT-').toUpperCase())}<br>Emitido em ${formatDate(todayISO(),'numeric')}</div></header>
  <h1 class="title">Comprovante do empréstimo</h1><p class="muted">Confira os dados e as condições registradas para esta operação.</p>
  <section class="section"><h2>Identificação</h2><div class="grid"><div class="field"><span>Credor</span><strong>${escapeHtml(companyName || '—')}</strong></div><div class="field"><span>Cliente / Devedor</span><strong>${escapeHtml(client.name)}</strong></div><div class="field"><span>CPF/CNPJ</span><strong>${escapeHtml(client.document || 'Não informado')}</strong></div><div class="field"><span>Telefone</span><strong>${escapeHtml(client.phone || 'Não informado')}</strong></div></div></section>
  <section class="section"><h2>Resumo financeiro</h2><div class="grid"><div class="field"><span>Valor emprestado</span><strong>${money(contract.principal)}</strong></div><div class="field"><span>Juros ${contract.interestMode === 'total' ? 'totais' : 'mensais'}</span><strong>${contract.rate}%</strong></div><div class="field"><span>Total do contrato</span><strong class="total">${money(total)}</strong></div><div class="field"><span>Quantidade de parcelas</span><strong>${contract.installmentsCount}</strong></div><div class="field"><span>Frequência</span><strong>${escapeHtml(frequencyLabel(contract.frequency, contract.periodDays))}</strong></div><div class="field"><span>Multa / mora</span><strong>${contract.finePercent}% / ${contract.dailyInterest}% ao dia</strong></div></div></section>
  <section class="section"><h2>Cronograma de parcelas</h2><table><thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody>${rows}</tbody></table></section>
  ${contract.notes ? `<section class="section"><h2>Observações</h2><p class="terms">${escapeHtml(contract.notes)}</p></section>` : ''}
  <section class="section"><h2>Declaração</h2><p class="terms">Este comprovante resume os dados cadastrados no sistema. As partes devem conferir as informações e formalizar a operação em instrumento próprio, quando necessário. A emissão deste comprovante não representa assinatura eletrônica nem comprova, por si só, a entrega do dinheiro.</p></section>
  <div class="signatures"><div class="sign">Assinatura do credor</div><div class="sign">Assinatura do cliente</div></div>
  <p class="foot">Documento gerado pelo FayPagament · Guarde uma cópia deste comprovante.</p></main><script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250))</script></body></html>`
  const printWindow = window.open('', '_blank')
  if (!printWindow) return false
  printWindow.document.open()
  printWindow.document.write(html)
  printWindow.document.close()
  return true
}

type ContractView = 'ativos' | 'arquivados' | 'lixeira'
type PendingAction = { title: string; message: string; confirmLabel: string; run: () => void }

export function Contratos(): ReactNode {
  const { db, saveContract, editContract, renewContract, cancelContract, deleteContract, setContractVisibility } = useData()
  const [view, setView] = useState<ContractView>('ativos')
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  const { push } = useToast()
  const whatsapp = useWhatsAppGateway()
  const [createdContractId, setCreatedContractId] = useState<string | null>(null)
  const [sendingContractMessage, setSendingContractMessage] = useState(false)
  const [receiptTemplateId, setReceiptTemplateId] = useState('msg-contract-receipt')
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('busca') ?? '')
  const [statusFilter, setStatusFilter] = useState('todos')
  const [formOpen, setFormOpen] = useState(false)
  const [editingContractId, setEditingContractId] = useState<string | null>(null)
  const [clientPickerOpen, setClientPickerOpen] = useState(false)
  const [frequencyPickerOpen, setFrequencyPickerOpen] = useState(false)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Contract | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Contract | null>(null)
  const [renewTarget, setRenewTarget] = useState<Contract | null>(null)
  const [chargeTarget, setChargeTarget] = useState<Installment | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<ContractForm>({
    clientId: '',
    principal: '',
    rate: String(db.settings.defaultRate),
    count: '',
    frequency: 'mensal',
    includeSaturday: true,
    includeSunday: false,
    periodDays: '20',
    firstDueDate: addDays(todayISO(), 30),
    fine: String(db.settings.defaultFine),
    dailyInterest: String(db.settings.defaultDailyInterest),
    notes: '',
  })

  const openForm = (clientId = '') => {
    setEditingContractId(null)
    setForm({
      clientId,
      principal: '',
      rate: String(db.settings.defaultRate),
      count: '',
      frequency: 'mensal',
      includeSaturday: false,
      includeSunday: false,
      periodDays: '20',
      firstDueDate: addDays(todayISO(), 30),
      fine: String(db.settings.defaultFine),
      dailyInterest: String(db.settings.defaultDailyInterest),
      notes: '',
    })
    setError('')
    setClientPickerOpen(false)
    setFrequencyPickerOpen(false)
    setFormOpen(true)
  }

  const openEditForm = (contract: Contract) => {
    setEditingContractId(contract.id)
    setForm({
      clientId: contract.clientId,
      principal: String(contract.principal),
      rate: String(contract.rate),
      count: String(contract.installmentsCount),
      frequency: contract.frequency,
      includeSaturday: contract.includeSaturday ?? false,
      includeSunday: contract.includeSunday ?? false,
      periodDays: String(contract.periodDays ?? 20),
      firstDueDate: contract.firstDueDate,
      fine: String(contract.finePercent),
      dailyInterest: String(contract.dailyInterest),
      notes: contract.notes ?? '',
    })
    setError('')
    setClientPickerOpen(false)
    setFrequencyPickerOpen(false)
    setDetailsId(null)
    setFormOpen(true)
  }

  useEffect(() => {
    if (searchParams.get('novo') === '1') {
      openForm(searchParams.get('cliente') ?? '')
      setSearchParams({}, { replace: true })
    }
    const busca = searchParams.get('busca')
    if (busca !== null) setSearch(busca)
  }, [searchParams, setSearchParams])

  const enriched = useMemo(
    () =>
      db.contracts.map((contract) => {
        const client = db.clients.find((item) => item.id === contract.clientId)
        const installments = db.installments.filter((item) => item.contractId === contract.id)
        const derived = contractDerivedStatus(contract, db.installments)
        const next = derived === 'cancelado' ? undefined : contractNextDue(contract, db.installments)
        return {
          contract,
          client,
          installments,
          derived,
          next,
          open: contractOpenValue(contract, db.installments),
          total: contractTotalValue(contract),
          paid: contractPaidValue(contract, db.installments),
          progress: contractProgress(contract, db.installments),
        }
      }),
    [db.clients, db.contracts, db.installments],
  )

  const visibleEnriched = useMemo(
    () => enriched.filter((item) => !item.contract.archivedAt && !item.contract.deletedAt),
    [enriched],
  )
  const archivedContractsCount = enriched.filter((item) => item.contract.archivedAt && !item.contract.deletedAt).length
  const trashedContractsCount = enriched.filter((item) => item.contract.deletedAt).length
  const viewEnriched = view === 'ativos'
    ? visibleEnriched
    : view === 'arquivados'
      ? enriched.filter((item) => item.contract.archivedAt && !item.contract.deletedAt)
      : enriched.filter((item) => item.contract.deletedAt)
  const visibleContractList = useMemo(() => visibleEnriched.map((item) => item.contract), [visibleEnriched])

  const filtered = viewEnriched
    .filter((item) => {
      const term = search.trim().toLowerCase()
      const matchesTerm =
        !term ||
        `${item.client?.name ?? ''} ${item.contract.id}`.toLowerCase().includes(term)
      const matchesStatus = statusFilter === 'todos' || item.derived === statusFilter
      return matchesTerm && matchesStatus
    })
    .sort((a, b) => b.contract.createdAt.localeCompare(a.contract.createdAt))

  const active = visibleEnriched.filter((item) => item.derived !== 'cancelado' && item.derived !== 'concluido')
  const overdue = visibleEnriched.filter((item) => item.derived === 'atrasado')
  const averageTicket = active.length
    ? active.reduce((total, item) => total + item.contract.principal, 0) / active.length
    : 0
  const averageRate = active.length
    ? active.reduce((total, item) => total + item.contract.rate, 0) / active.length
    : 0

  const details = enriched.find((item) => item.contract.id === detailsId) ?? null

  const principal = Number(form.principal) || 0
  const rate = Number(form.rate) || 0
  const count = Number(form.count) || 0
  const periodDays = Math.max(1, Number(form.periodDays) || 1)
  const totals = contractTotals(principal, rate, count, form.frequency, periodDays)

  const contractMessageFor = (contract: Contract, clientName: string, installmentAmount: number, templateId = receiptTemplateId) => {
    const template = db.settings.customMessages?.find((item) => item.id === templateId)?.text
      ?? 'Olá, {cliente}!\n\nSeu novo contrato foi cadastrado. Contrato: {contrato}\nValor emprestado: {valor_emprestado}\nJuros: {juros}% {modo_juros}\nTotal: {valor_total}\nParcelas: {quantidade_parcelas}x de {valor_parcela}\nFrequência: {frequencia}\nPrimeiro vencimento: {vencimento}\nMulta: {multa}%\nJuros de mora: {juros_mora}% ao dia\n{empresa}'
    return fillTemplate(template, {
      cliente: clientName.split(' ')[0] ?? clientName,
      cliente_completo: clientName,
      contrato: contract.id.replace('ct-', 'CT-').toUpperCase(),
      valor_emprestado: brl(contract.principal),
      valor_contratado: brl(contract.principal),
      juros: String(contract.rate),
      modo_juros: contract.interestMode === 'total' ? 'total' : 'ao mês',
      valor_total: brl(contractTotalValue(contract)),
      quantidade_parcelas: String(contract.installmentsCount),
      prazo: `${contract.installmentsCount} parcelas`,
      valor_parcela: brl(installmentAmount),
      frequencia: frequencyLabel(contract.frequency, contract.periodDays),
      vencimento: formatDate(contract.firstDueDate, 'numeric'),
      multa: String(contract.finePercent),
      juros_mora: String(contract.dailyInterest),
      empresa: db.settings.companyName || 'FayPagament',
    })
  }
  const previewClient = db.clients.find((item) => item.id === form.clientId)
  const contractPreview = previewClient && principal > 0 && count > 0 && form.firstDueDate
    ? contractMessageFor({
        id: 'ct-preview',
        clientId: form.clientId,
        principal,
        rate,
        interestMode: 'total',
        installmentsCount: count,
        frequency: form.frequency,
        includeSaturday: form.includeSaturday,
        includeSunday: form.includeSunday,
        periodDays: form.frequency === 'personalizado' ? periodDays : undefined,
        firstDueDate: form.firstDueDate,
        finePercent: Number(form.fine) || 0,
        dailyInterest: Number(form.dailyInterest) || 0,
        notes: '',
      } as Contract, previewClient.name, totals.installment, receiptTemplateId)
    : ''
  const lastDue =
    form.firstDueDate && count > 0
      ? addFrequency(form.firstDueDate, form.frequency, count - 1, periodDays, form.includeSaturday, form.includeSunday)
      : ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!form.clientId) {
      setError('Selecione o cliente do contrato.')
      return
    }
    if (principal <= 0) {
      setError('Informe um valor de empréstimo maior que zero.')
      return
    }
    if (count < 1 || count > 60) {
      setError('A quantidade de parcelas deve estar entre 1 e 60.')
      return
    }
    if (!form.firstDueDate) {
      setError('Informe a data do primeiro vencimento.')
      return
    }
    if (form.frequency === 'personalizado' && (periodDays < 1 || periodDays > 365)) {
      setError('Informe um intervalo entre 1 e 365 dias para o prazo personalizado.')
      return
    }
    const input = {
      clientId: form.clientId,
      principal,
      rate,
      installmentsCount: count,
      frequency: form.frequency,
      includeSaturday: form.frequency === 'diaria' ? form.includeSaturday : false,
      includeSunday: form.frequency === 'diaria' ? form.includeSunday : false,
      periodDays: form.frequency === 'personalizado' ? periodDays : undefined,
      firstDueDate: form.firstDueDate,
      finePercent: Number(form.fine) || 0,
      dailyInterest: Number(form.dailyInterest) || 0,
      notes: form.notes,
    }
    let contract: Contract
    try {
      contract = editingContractId ? editContract(editingContractId, input) : saveContract(input)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o contrato.')
      return
    }
    if (editingContractId) {
      push('Contrato atualizado com sucesso. As parcelas foram recalculadas.', 'success')
      setFormOpen(false)
      setEditingContractId(null)
      setDetailsId(contract.id)
      return
    }
    push('Contrato criado com ' + count + ' parcelas de ' + brl(totals.installment) + '.', 'success')
    const client = db.clients.find((item) => item.id === contract.clientId)
    if (!client?.phone) {
      push('Cliente sem telefone cadastrado. Contrato criado, mas a mensagem não foi enviada.', 'info')
    } else if (whatsapp.available && whatsapp.status.connected) {
      const automaticMessage = contractMessageFor(contract, client.name, totals.installment, receiptTemplateId)
      void whatsapp.sendMessage(client.phone, automaticMessage).then((result) => {
        if (result.ok) push('Recibo do novo contrato enviado automaticamente pelo WhatsApp.', 'success')
        else push('Contrato criado, mas a mensagem não foi enviada: ' + (result.error || 'falha no WhatsApp') + '. Use as opções do recibo.', 'danger')
      })
    } else {
      push('Conecte o WhatsApp para enviar automaticamente. O recibo já está disponível para copiar ou salvar em PDF.', 'info')
    }
    setFormOpen(false)
    setCreatedContractId(contract.id)
  }

  const createdContract = enriched.find((item) => item.contract.id === createdContractId) ?? null
  const createdClient = createdContract?.client
  const contractMessage = createdContract && createdClient
    ? contractMessageFor(createdContract.contract, createdClient.name, createdContract.installments[0]?.amount ?? 0)
    : ''

  const copyContractMessage = async () => {
    if (!contractMessage) return
    try {
      await navigator.clipboard.writeText(contractMessage)
      push('Mensagem do contrato copiada.', 'success')
    } catch {
      push('Não foi possível copiar. Verifique a permissão do navegador.', 'danger')
    }
  }

  const sendContractMessage = async () => {
    if (!createdContract || !createdClient || !contractMessage) return
    const phone = createdClient.phone || ''
    if (!phone) { push('Este cliente não tem telefone cadastrado.', 'danger'); return }
    if (!whatsapp.status.connected) { push('Conecte o WhatsApp antes de enviar. Você ainda pode copiar a mensagem ou salvar o PDF.', 'danger'); return }
    setSendingContractMessage(true)
    const result = await whatsapp.sendMessage(phone, contractMessage)
    setSendingContractMessage(false)
    if (result.ok) push('Recibo do novo contrato enviado pelo WhatsApp.', 'success')
    else push(result.error || 'Não foi possível enviar a mensagem.', 'danger')
  }

  const cancelCreatedContract = () => {
    if (!createdContract) return
    cancelContract(createdContract.contract.id)
    setCreatedContractId(null)
    push('Contrato cancelado. As parcelas em aberto deixaram de ser cobradas.', 'info')
  }

  const confirmRenew = () => {
    if (!renewTarget) return
    const renewed = renewContract(renewTarget.id)
    if (renewed) {
      setDetailsId(renewed.id)
      push('Dívida renovada. Novo vencimento em 30 dias.', 'success')
    } else {
      push('Não foi possível renovar: não há saldo em aberto.', 'danger')
    }
    setRenewTarget(null)
  }

  const confirmCancel = () => {
    if (cancelTarget) {
      cancelContract(cancelTarget.id)
      push('Contrato cancelado. As parcelas deixaram de entrar na cobrança.', 'info')
    }
  }

  const archiveContract = (contract: Contract) => {
    setContractVisibility(contract.id, { archivedAt: new Date().toISOString(), deletedAt: null })
    push('Contrato arquivado. Você encontra em Arquivados.', 'success')
  }

  const moveContractToTrash = (contract: Contract) => {
    setContractVisibility(contract.id, { deletedAt: new Date().toISOString() })
    push('Contrato foi para a lixeira.', 'success')
    if (detailsId === contract.id) setDetailsId(null)
  }

  const restoreContract = (contract: Contract) => {
    setContractVisibility(contract.id, { archivedAt: null, deletedAt: null })
    push('Contrato voltou para a lista de contratos.', 'success')
  }

  const askArchiveContract = (contract: Contract) => setPendingAction({
    title: 'Arquivar contrato',
    message: 'Arquivar este contrato? Ele sai da lista principal e pode ser restaurado depois em Arquivados.',
    confirmLabel: 'Arquivar',
    run: () => archiveContract(contract),
  })

  const askMoveContractToTrash = (contract: Contract) => setPendingAction({
    title: 'Mover para a lixeira',
    message: 'Mover este contrato para a lixeira? Ele sai da lista. Você pode restaurar depois na Lixeira.',
    confirmLabel: 'Mover para lixeira',
    run: () => moveContractToTrash(contract),
  })

  const askRestoreContract = (contract: Contract) => setPendingAction({
    title: 'Restaurar contrato',
    message: 'Restaurar este contrato para a lista de contratos?',
    confirmLabel: 'Restaurar',
    run: () => restoreContract(contract),
  })

  // Exclusão definitiva: só a partir da Lixeira, com confirmação.
  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteContract(deleteTarget.id)
    push('Contrato e parcelas excluídos definitivamente.', 'success')
    if (detailsId === deleteTarget.id) setDetailsId(null)
    setDeleteTarget(null)
  }

  return (
    <>
      <PageTitle
        eyebrow="Crédito"
        title="Contratos"
        subtitle="Gerencie empréstimos, simule parcelas e acompanhe o desempenho da sua carteira."
        actions={
          <div className="clients-header-actions">
            <Button
              variant={view === 'arquivados' ? 'primary' : 'secondary'}
              size="sm"
              icon={<Archive size={15} />}
              aria-pressed={view === 'arquivados'}
              onClick={() => setView(view === 'arquivados' ? 'ativos' : 'arquivados')}
            >
              Arquivados ({archivedContractsCount})
            </Button>
            <Button
              variant={view === 'lixeira' ? 'primary' : 'secondary'}
              size="sm"
              icon={<Trash2 size={15} />}
              aria-pressed={view === 'lixeira'}
              onClick={() => setView(view === 'lixeira' ? 'ativos' : 'lixeira')}
            >
              Lixeira ({trashedContractsCount})
            </Button>
            <Button icon={<Plus size={16} />} onClick={() => openForm()}>
              Novo contrato
            </Button>
          </div>
        }
      />

      <section className="stats-grid">
        <StatCard label="Carteira em aberto" value={brl(totalPortfolio(visibleContractList, db.installments))} icon={<Wallet size={18} />} tone="emerald" hint={`${active.length} contratos em andamento`} />
        <StatCard label="Ticket médio" value={brl(averageTicket)} icon={<TrendingUp size={18} />} tone="blue" hint="Valor médio emprestado" />
        <StatCard label="Juros médios totais" value={`${averageRate.toFixed(1).replace('.', ',')}%` } icon={<Percent size={18} />} tone="gold" hint="Juros dos contratos ativos" />
        <StatCard label="Contratos em atraso" value={String(overdue.length)} icon={<CalendarClock size={18} />} tone="red" hint={overdue.length ? 'Priorize a régua de cobrança' : 'Nenhuma parcela atrasada'} />
      </section>

      <Card className="table-card">
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por cliente ou código do contrato..." />
          <div className="table-toolbar__filters">
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filtrar por status">
              {STATUS_FILTERS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </Select>
            <span className="table-toolbar__count">{filtered.length} {filtered.length === 1 ? 'contrato' : 'contratos'}</span>
          </div>
        </div>

        {view !== 'ativos' ? (
          <div className="clients-view-banner">
            <span>
              {view === 'arquivados'
                ? 'Contratos arquivados. Eles não aparecem na lista principal.'
                : 'Lixeira. Restaure um contrato ou exclua de vez.'}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setView('ativos')}>Voltar para contratos</Button>
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <EmptyState
            icon={<FileText size={22} />}
            title="Nenhum contrato encontrado"
            description="Cadastre um novo contrato ou ajuste os filtros de busca."
            action={<Button size="sm" variant="secondary" icon={<Plus size={15} />} onClick={() => openForm()}>Novo contrato</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th className="num">Emprestado</th>
                  <th>Parcelas</th>
                  <th className="num">Saldo devedor</th>
                  <th>Próximo venc.</th>
                  <th>Status</th>
                  <th className="actions-col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ contract, client, next, derived, progress, installments }) => {
                  const paidCount = installments.filter((item) => installmentStatus(item) === 'paga').length
                  return (
                    <tr key={contract.id}>
                      <td>
                        <button type="button" className="client-cell client-cell--button" onClick={() => setDetailsId(contract.id)}>
                          <Avatar name={client?.name ?? 'Cliente'} size="sm" />
                          <div>
                            <strong>{client?.name ?? 'Cliente removido'}</strong>
                            <span>{contract.id.replace('ct-', 'CT-').toUpperCase()} · {frequencyLabel(contract.frequency, contract.periodDays)}</span>
                          </div>
                        </button>
                      </td>
                      <td className="num">
                        <strong className="money">{brl(contract.principal)}</strong>
                        <span className="cell-sub">{contract.rate.toString().replace('.', ',')}% {contract.interestMode === 'total' ? 'total' : 'a.m.'}</span>
                      </td>
                      <td>
                        <div className="progress-cell">
                          <div className="progress-cell__top">
                            <span>{paidCount}/{contract.installmentsCount} pagas</span>
                            <strong>{progress}%</strong>
                          </div>
                          <Progress value={progress} tone={derived === 'atrasado' ? 'red' : 'emerald'} />
                        </div>
                      </td>
                      <td className="num"><strong className="money">{brl(contractOpenValue(contract, db.installments))}</strong></td>
                      <td>
                        {next ? (
                          <div className={classNames('date-cell', installmentStatus(next) === 'atrasada' && 'date-cell--late')}>
                            <strong>{formatDate(next.dueDate, 'numeric')}</strong>
                            <span>{dueDescription(next.dueDate)}</span>
                          </div>
                        ) : (
                          <div className="date-cell"><strong>—</strong><span>Finalizado</span></div>
                        )}
                      </td>
                      <td>
                        <Badge
                          tone={
                            derived === 'ativo' ? 'emerald' : derived === 'atrasado' ? 'red' : derived === 'concluido' ? 'blue' : 'neutral'
                          }
                          dot
                        >
                          {contractStatusLabel(derived)}
                        </Badge>
                      </td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <IconButton label="Ver contrato" onClick={() => setDetailsId(contract.id)}><Eye size={15} /></IconButton>
                          {view === 'ativos' ? (
                            <>
                              <IconButton label="Editar contrato" onClick={() => openEditForm(contract)}><Pencil size={15} /></IconButton>
                              {next ? (
                                <IconButton label="Cobrar pelo WhatsApp" onClick={() => setChargeTarget(next)}><MessageCircle size={15} /></IconButton>
                              ) : null}
                              <IconButton label="Arquivar contrato" onClick={() => askArchiveContract(contract)}><Archive size={15} /></IconButton>
                              <IconButton label="Mover para a lixeira" className="icon-btn--danger" onClick={() => askMoveContractToTrash(contract)}><Trash2 size={15} /></IconButton>
                            </>
                          ) : null}
                          {view === 'arquivados' ? (
                            <>
                              <IconButton label="Restaurar contrato" onClick={() => askRestoreContract(contract)}><ArchiveRestore size={15} /></IconButton>
                              <IconButton label="Mover para a lixeira" className="icon-btn--danger" onClick={() => askMoveContractToTrash(contract)}><Trash2 size={15} /></IconButton>
                            </>
                          ) : null}
                          {view === 'lixeira' ? (
                            <>
                              <IconButton label="Restaurar contrato" onClick={() => askRestoreContract(contract)}><RotateCcw size={15} /></IconButton>
                              <IconButton label="Excluir definitivamente" className="icon-btn--danger" onClick={() => setDeleteTarget(contract)}><Trash2 size={15} /></IconButton>
                            </>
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
          <span>Exibindo {filtered.length} de {db.contracts.length} contratos</span>
          <span className="table-footer__hint">Juros fixos totais do contrato, distribuídos igualmente entre as parcelas.</span>
        </div>
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingContractId ? "Editar contrato" : "Novo contrato"}
        description={editingContractId ? "Atualize as condições do contrato e recalcule as parcelas." : "Defina os valores e o sistema gera as parcelas automaticamente."}
        icon={<FileText size={18} />}
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancelar</Button>
            <Button type="submit" form="contract-form" icon={editingContractId ? <Pencil size={15} /> : <Plus size={15} />}>{editingContractId ? "Salvar alterações" : "Criar contrato"}</Button>
          </>
        }
      >
        <form id="contract-form" onSubmit={submit} className="contract-form">
          <div className="contract-form__fields">
            <div className="form-grid form-grid--2">
              <Field label="Cliente" required htmlFor="contract-client" className="field--span-2">
                <div className="panel-select">
                  <button id="contract-client" type="button" className={`input select panel-select__trigger${clientPickerOpen ? ' panel-select__trigger--open' : ''}`} aria-haspopup="listbox" aria-expanded={clientPickerOpen} onClick={() => setClientPickerOpen((open) => !open)}>
                    <span>{db.clients.find((client) => client.id === form.clientId)?.name ?? 'Selecione um cliente'}</span>
                    <span className="panel-select__chevron">⌄</span>
                  </button>
                  {clientPickerOpen ? <div className="panel-select__menu" role="listbox" aria-label="Clientes disponíveis">
                    {db.clients.length ? db.clients.map((client) => <button type="button" role="option" aria-selected={form.clientId === client.id} key={client.id} className={`panel-select__option${form.clientId === client.id ? ' panel-select__option--active' : ''}`} onClick={() => { setForm({ ...form, clientId: client.id }); setClientPickerOpen(false) }}><span className="panel-select__avatar">{client.name.trim().charAt(0).toUpperCase()}</span><span className="panel-select__name">{client.name}<small>{client.status === 'inativo' ? 'Inativo' : 'Cliente cadastrado'}</small></span>{form.clientId === client.id ? <span className="panel-select__check">✓</span> : null}</button>) : <p className="panel-select__empty">Nenhum cliente cadastrado.</p>}
                  </div> : null}
                </div>
              </Field>
              <Field label="Valor emprestado" required htmlFor="contract-principal">
                <div className="input-prefix">
                  <span>R$</span>
                  <Input id="contract-principal" type="number" min="1" step="0.01" value={form.principal} onChange={(event) => setForm({ ...form, principal: event.target.value })} />
                </div>
              </Field>
              <Field label="Juros totais do contrato" required htmlFor="contract-rate" hint="Percentual único sobre o empréstimo inteiro, independentemente da quantidade de parcelas ou do prazo.">
                <div className="input-suffix">
                  <Input id="contract-rate" type="number" min="0" step="0.01" value={form.rate} onChange={(event) => setForm({ ...form, rate: event.target.value })} />
                  <span>% total</span>
                </div>
              </Field>
              <Field label="Número de parcelas" required htmlFor="contract-count">
                <Input id="contract-count" type="number" min="1" max="60" step="1" value={form.count} onChange={(event) => setForm({ ...form, count: event.target.value })} />
              </Field>
              <Field label="Frequência" required htmlFor="contract-frequency">
                <div className="panel-select">
                  <button id="contract-frequency" type="button" className={'input select panel-select__trigger' + (frequencyPickerOpen ? ' panel-select__trigger--open' : '')} aria-haspopup="listbox" aria-expanded={frequencyPickerOpen} onClick={() => setFrequencyPickerOpen((open) => !open)}>
                    <span>{FREQUENCIES.find((item) => item.value === form.frequency)?.label ?? 'Selecione a frequência'}</span>
                    <span className="panel-select__chevron">⌄</span>
                  </button>
                  {frequencyPickerOpen ? <div className="panel-select__menu" role="listbox" aria-label="Frequências disponíveis">
                    {FREQUENCIES.map((item) => <button type="button" role="option" aria-selected={form.frequency === item.value} key={item.value} className={'panel-select__option panel-select__option--frequency' + (form.frequency === item.value ? ' panel-select__option--active' : '')} onClick={() => {
                      const days = Math.max(1, Number(form.periodDays) || 20)
                      setForm({ ...form, frequency: item.value, firstDueDate: addFrequency(todayISO(), item.value, 1, days, form.includeSaturday, form.includeSunday) })
                      setFrequencyPickerOpen(false)
                    }}><span className="panel-select__name">{item.label}</span>{form.frequency === item.value ? <span className="panel-select__check">✓</span> : null}</button>)}
                  </div> : null}
                </div>
              </Field>
              {form.frequency === 'diaria' ? (
                <div className="contract-weekend-options">
                  <strong>Dias de cobrança</strong>
                  <label><input type="checkbox" checked={form.includeSaturday} onChange={(event) => setForm({ ...form, includeSaturday: event.target.checked })} /> Cobrar aos sábados</label>
                  <label><input type="checkbox" checked={form.includeSunday} onChange={(event) => setForm({ ...form, includeSunday: event.target.checked })} /> Cobrar aos domingos</label>
                  <small>Marque os dias em que deseja permitir cobranças para este contrato diário. Se deixar desmarcado, não haverá cobrança nesses dias.</small>
                </div>
              ) : null}
              {form.frequency === 'personalizado' ? (
                <Field label="Intervalo entre parcelas" required htmlFor="contract-period-days" hint="Ex.: 20 dias entre cada pagamento.">
                  <div className="input-suffix">
                    <Input
                      id="contract-period-days"
                      type="number"
                      min="1"
                      max="365"
                      step="1"
                      value={form.periodDays}
                      onChange={(event) => setForm({ ...form, periodDays: event.target.value })}
                    />
                    <span>dias</span>
                  </div>
                </Field>
              ) : null}
              <Field label="Prazo do 1º vencimento" required htmlFor="contract-first-due" hint="Use um atalho ou escolha uma data específica.">
                <div className="due-quick">
                  {[7, 15, 20, 30, 60, 90, 180, 365].map((days) => (
                    <button
                      key={days}
                      type="button"
                      className={classNames('due-quick__btn', form.firstDueDate === addDays(todayISO(), days) && 'due-quick__btn--active')}
                      onClick={() => setForm({ ...form, firstDueDate: addDays(todayISO(), days) })}
                    >
                      {days} dias
                    </button>
                  ))}
                </div>
                <Input id="contract-first-due" type="date" value={form.firstDueDate} onChange={(event) => setForm({ ...form, firstDueDate: event.target.value })} />
              </Field>
              <Field label="Multa por atraso" htmlFor="contract-fine">
                <div className="input-suffix">
                  <Input id="contract-fine" type="number" min="0" step="0.01" value={form.fine} onChange={(event) => setForm({ ...form, fine: event.target.value })} />
                  <span>%</span>
                </div>
              </Field>
              <Field label="Juros de mora ao dia" htmlFor="contract-daily">
                <div className="input-suffix">
                  <Input id="contract-daily" type="number" min="0" step="0.01" value={form.dailyInterest} onChange={(event) => setForm({ ...form, dailyInterest: event.target.value })} />
                  <span>% ao dia</span>
                </div>
              </Field>
              <Field label="Observações" htmlFor="contract-notes" className="field--span-2">
                <Textarea id="contract-notes" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Finalidade do empréstimo, garantias, combinados..." />
              </Field>
            </div>
            {error ? <p className="form-error">{error}</p> : null}
            {db.clients.length === 0 ? (
              <p className="form-note">Cadastre um cliente antes de criar um contrato. <Link to="/clientes">Ir para clientes</Link></p>
            ) : null}
          </div>

          <aside className="contract-sim">
            <div className="contract-sim__head">
              <span>Simulação do contrato</span>
              <Badge tone="emerald" dot>Atualizada</Badge>
            </div>
            <div className="contract-sim__big">
              <span>Valor total a receber</span>
              <strong>{brl(totals.total)}</strong>
            </div>
            <div className="contract-sim__rows">
              <div><span>Valor emprestado</span><strong>{brl(principal)}</strong></div>
              <div><span>Juros totais</span><strong>{brl(totals.interest)}</strong></div>
              <div><span>Parcelas</span><strong>{count}x de {brl(totals.installment)}</strong></div>
              <div><span>Último vencimento</span><strong>{lastDue ? formatDate(lastDue, 'numeric') : '—'}</strong></div>
              <div><span>Frequência</span><strong>{frequencyLabel(form.frequency, form.frequency === 'personalizado' ? periodDays : undefined)}</strong></div>
            </div>
            <p className="contract-sim__note">
              O percentual é aplicado uma única vez sobre o valor emprestado. O total com juros é dividido igualmente pela quantidade de parcelas; a frequência define somente as datas.
            </p>
          </aside>
          <div className="contract-template">
            <Field label="Mensagem enviada ao cliente ao criar o contrato" htmlFor="contract-template" hint="Enviada automaticamente pelo WhatsApp quando o contrato é criado.">
              <Select id="contract-template" value={receiptTemplateId} onChange={(event) => setReceiptTemplateId(event.target.value)}>
                {(db.settings.customMessages ?? []).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </Select>
            </Field>
            {contractPreview ? (
              <pre className="contract-template__preview">{contractPreview}</pre>
            ) : (
              <p className="contract-template__empty">Preencha cliente, valor, parcelas e primeiro vencimento para ver a mensagem.</p>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(createdContract)}
        onClose={() => setCreatedContractId(null)}
        title="Recibo do novo contrato"
        description={createdClient ? createdClient.name + ' · ' + createdContract?.contract.id.replace('ct-', 'CT-').toUpperCase() : undefined}
        icon={<FileText size={18} />}
        size="lg"
        footer={createdContract ? (
          <div className="contract-detail-actions">
            <Button variant="secondary" icon={<MessageCircle size={15} />} onClick={() => void sendContractMessage()} disabled={sendingContractMessage || !whatsapp.status.connected || !createdClient?.phone}>{sendingContractMessage ? 'Enviando...' : 'Enviar pelo WhatsApp'}</Button>
            <Button variant="secondary" icon={<FileText size={15} />} onClick={() => { if (!createdClient) return; const opened = printContractReceipt(createdContract.contract, createdClient, createdContract.installments, db.settings.companyName); if (!opened) push('Permita abrir janelas para gerar o PDF.', 'danger') }}>Baixar / imprimir PDF</Button>
            <Button variant="secondary" onClick={() => void copyContractMessage()}>Copiar mensagem</Button>
            <Button variant="ghost" className="btn--danger-text" icon={<Ban size={15} />} onClick={cancelCreatedContract}>Cancelar contrato</Button>
            <Button onClick={() => { setCreatedContractId(null); setDetailsId(createdContract.contract.id) }}>Concluir</Button>
          </div>
        ) : null}
      >
        {createdContract && createdClient ? (
          <div className="contract-detail">
            <div className="contract-detail__stats">
              <div><span>Valor emprestado</span><strong>{brl(createdContract.contract.principal)}</strong></div>
              <div><span>Juros</span><strong>{createdContract.contract.rate}% {createdContract.contract.interestMode === 'total' ? 'total' : 'ao mês'}</strong></div>
              <div><span>Total do contrato</span><strong>{brl(createdContract.total)}</strong></div>
              <div><span>Parcelas</span><strong>{createdContract.contract.installmentsCount}x de {brl(createdContract.installments[0]?.amount ?? 0)}</strong></div>
              <div><span>Frequência</span><strong>{frequencyLabel(createdContract.contract.frequency, createdContract.contract.periodDays)}</strong></div>
              <div><span>Primeiro vencimento</span><strong>{formatDate(createdContract.contract.firstDueDate, 'numeric')}</strong></div>
              <div><span>Multa / juros de mora</span><strong>{createdContract.contract.finePercent}% / {createdContract.contract.dailyInterest}% ao dia</strong></div>
              <div><span>Cliente</span><strong>{createdClient.name}</strong></div>
            </div>
            <div className="contract-term"><strong>Mensagem para o cliente</strong><pre>{contractMessage}</pre></div>
            {!whatsapp.status.connected ? <p className="form-note">WhatsApp não conectado. Copie a mensagem ou salve o comprovante em PDF; o envio não será simulado.</p> : null}
            <p className="form-note">Registro eletrônico dos dados informados. A emissão deste recibo não comprova, por si só, assinatura digital nem entrega do valor emprestado.</p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(details)}
        onClose={() => setDetailsId(null)}
        title="Detalhes do contrato"
        description={details ? `${details.client?.name ?? 'Cliente'} · ${details.contract.id.replace('ct-', 'CT-').toUpperCase()}` : undefined}
        icon={<FileText size={18} />}
        size="xl"
        footer={
          details ? (
            <div className="contract-detail-actions">
              <Button variant="secondary" icon={<FileText size={15} />} onClick={() => { const opened = printContractReceipt(details.contract, details.client ?? { id: '', name: 'Cliente', document: '', phone: '', email: '', city: '', status: 'ativo', notes: '', createdAt: '' }, details.installments, db.settings.companyName); if (!opened) push('Permita abrir janelas para gerar o comprovante em PDF.', 'danger') }}>Comprovante PDF</Button>
              {details.derived === 'atrasado' ? (
                <Button variant="secondary" className="contract-detail-actions__renew" onClick={() => setRenewTarget(details.contract)}>Renovar dívida por 30 dias</Button>
              ) : null}
              {details.next ? (
                <Button className="contract-detail-actions__charge" icon={<MessageCircle size={16} />} onClick={() => setChargeTarget(details.next ?? null)}>Cobrar parcela</Button>
              ) : null}
              <div className="contract-detail-actions__secondary">
                {details.derived !== 'cancelado' && details.derived !== 'concluido' ? (
                  <Button variant="ghost" className="btn--danger-text contract-detail-actions__cancel" icon={<Ban size={15} />} onClick={() => setCancelTarget(details.contract)}>Cancelar contrato</Button>
                ) : <span />}
                <Button variant="secondary" className="contract-detail-actions__close" onClick={() => setDetailsId(null)}>Fechar</Button>
              </div>
            </div>
          ) : null
        }
      >
        {details ? (
          <div className="contract-detail">
            <div className="contract-detail__top">
              <div className="contract-detail__client">
                <Avatar name={details.client?.name ?? 'Cliente'} size="md" />
                <div>
                  <strong>{details.client?.name ?? 'Cliente'}</strong>
                  <span>{details.contract.notes || 'Sem observações.'}</span>
                </div>
                <Badge
                  tone={details.derived === 'ativo' ? 'emerald' : details.derived === 'atrasado' ? 'red' : details.derived === 'concluido' ? 'blue' : 'neutral'}
                  dot
                >
                  {contractStatusLabel(details.derived)}
                </Badge>
              </div>
              <div className="contract-detail__stats">
                <div><span>Valor emprestado</span><strong>{brl(details.contract.principal)}</strong></div>
                <div><span>Total do contrato</span><strong>{brl(details.total)}</strong></div>
                <div><span>Total recebido</span><strong>{brl(details.paid)}</strong></div>
                <div><span>Saldo devedor</span><strong>{brl(details.open)}</strong></div>
              </div>
              <div className="contract-detail__progress">
                <div><span>{details.progress}% concluído</span><span>{details.installments.filter((item) => installmentStatus(item) === 'paga').length} de {details.contract.installmentsCount} parcelas pagas</span></div>
                <Progress value={details.progress} tone={details.derived === 'atrasado' ? 'red' : 'emerald'} />
              </div>
            </div>

            <div className="detail-meta-row">
              <div><span>{details.contract.interestMode === 'total' ? 'Juros totais' : 'Taxa mensal'}</span><strong>{details.contract.rate.toString().replace('.', ',')}%</strong></div>
              <div><span>Frequência</span><strong>{frequencyLabel(details.contract.frequency, details.contract.periodDays)}</strong></div>
              <div><span>Primeiro vencimento</span><strong>{formatDate(details.contract.firstDueDate, 'numeric')}</strong></div>
              <div><span>Multa / mora</span><strong>{details.contract.finePercent}% / {details.contract.dailyInterest}% ao dia</strong></div>
            </div>

            {details.contract.termText ? (
              <div className="contract-term">
                <CardHeading title="Termo de renovação" subtitle="Registro das condições desta renovação" />
                <pre>{details.contract.termText}</pre>
              </div>
            ) : (
              <div className="contract-term contract-term--notice">
                <strong>Termo do contrato</strong>
                <p>O contrato registra valor, taxa, vencimentos e condições de atraso. Qualquer renovação com nova taxa depende de concordância expressa e de condições juridicamente válidas.</p>
              </div>
            )}
            <CardHeading title="Cronograma de parcelas" subtitle="Acompanhe o status de cada vencimento" />
            <div className="table-wrap">
              <table className="table table--compact">
                <thead>
                  <tr>
                    <th>Parcela</th>
                    <th>Vencimento</th>
                    <th className="num">Valor</th>
                    <th className="num">Recebido</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {details.installments
                    .sort((a, b) => a.number - b.number)
                    .map((item) => {
                      const status = installmentStatus(item)
                      return (
                        <tr key={item.id}>
                          <td><strong>{item.number}/{details.contract.installmentsCount}</strong></td>
                          <td>{formatDate(item.dueDate, 'numeric')}</td>
                          <td className="num">{brl(item.amount)}</td>
                          <td className="num">{brl(item.paidAmount)}</td>
                          <td>
                            <Badge tone={status === 'paga' ? 'emerald' : status === 'atrasada' ? 'red' : 'amber'} dot>
                              {status === 'paga' ? 'Paga' : status === 'atrasada' ? `Atrasada · ${dueDescription(item.dueDate)}` : 'Em aberto'}
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        onConfirm={confirmRenew}
        title="Renovar dívida por 30 dias"
        message="O saldo devedor atual será usado como novo principal, a mesma taxa será aplicada novamente e será criado um novo vencimento em 30 dias. O contrato anterior será encerrado para evitar cobranças duplicadas. Deseja confirmar a renovação?"
        confirmLabel="Confirmar renovação"
        icon={<CalendarClock size={18} />}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={confirmCancel}
        title="Cancelar contrato"
        message="As parcelas em aberto deste contrato deixarão de ser cobradas e o contrato será marcado como cancelado. Os recebimentos já registrados serão mantidos."
        confirmLabel="Cancelar contrato"
        icon={<Ban size={18} />}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => setPendingAction(null)}
        onConfirm={() => { pendingAction?.run(); setPendingAction(null) }}
        title={pendingAction?.title ?? ''}
        message={pendingAction?.message ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirmar'}
        tone={pendingAction?.confirmLabel === 'Restaurar' ? 'primary' : 'danger'}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Excluir definitivamente"
        message="O contrato, todas as parcelas e os recebimentos vinculados serão removidos definitivamente. Esta ação não pode ser desfeita."
        confirmLabel="Excluir definitivamente"
        icon={<Trash2 size={18} />}
      />

      <ChargeModal installment={chargeTarget} onClose={() => setChargeTarget(null)} />
    </>
  )
}
