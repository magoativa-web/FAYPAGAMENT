import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Megaphone,
  MessageCircle,
  ReceiptText,
  Wallet,
} from 'lucide-react'
import type { Installment, Payment } from '../types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  PageTitle,
  SearchInput,
  StatCard,
} from '../components/ui'
import { PaymentModal } from '../components/PaymentModal'
import { ChargeModal } from '../components/ChargeModal'
import { ReceiptModal } from '../components/ReceiptModal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { exportCsv, slugDate } from '../lib/csv'
import { brl, classNames } from '../lib/format'
import {
  dueDescription,
  formatDate,
  todayISO,
} from '../lib/dates'
import {
  daysLate,
  installmentStatus,
  overduePortfolio,
  remainingAmount,
  totalPortfolio,
} from '../lib/loan'
import { sumBy } from '../lib/analytics'

type FilterKey = 'todas' | 'abertas' | 'hoje' | 'atrasadas' | 'pagas'

export function Parcelas(): ReactNode {
  const { db } = useData()
  const { push } = useToast()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<FilterKey>('todas')
  const [paymentTarget, setPaymentTarget] = useState<Installment | null>(null)
  const [chargeTarget, setChargeTarget] = useState<Installment | null>(null)
  const [receipt, setReceipt] = useState<Payment | null>(null)

  const activeContracts = new Set(
    db.contracts.filter((item) => item.status === 'ativo').map((item) => item.id),
  )
  const rows = db.installments.filter((item) => activeContracts.has(item.contractId))

  const enriched = rows.map((installment) => {
    const contract = db.contracts.find((item) => item.id === installment.contractId)
    const client = contract ? db.clients.find((item) => item.id === contract.clientId) : undefined
    const status = installmentStatus(installment)
    const lastPayment = db.payments
      .filter((item) => item.installmentId === installment.id)
      .sort((a, b) => b.date.localeCompare(a.date))[0]
    return { installment, contract, client, status, lastPayment }
  })

  const counts = {
    todas: enriched.length,
    abertas: enriched.filter((item) => item.status === 'aberta' && item.installment.dueDate > todayISO()).length,
    hoje: enriched.filter((item) => remainingAmount(item.installment) > 0 && item.installment.dueDate === todayISO()).length,
    atrasadas: enriched.filter((item) => item.status === 'atrasada').length,
    pagas: enriched.filter((item) => item.status === 'paga').length,
  }

  const filtered = enriched
    .filter((item) => {
      const term = search.trim().toLowerCase()
      const matchesTerm =
        !term ||
        `${item.client?.name ?? ''} ${item.contract?.id ?? ''} ${item.installment.number}`
          .toLowerCase()
          .includes(term)
      if (!matchesTerm) return false
      if (filter === 'todas') return true
      if (filter === 'abertas') return item.status === 'aberta' && item.installment.dueDate > todayISO()
      if (filter === 'hoje') return remainingAmount(item.installment) > 0 && item.installment.dueDate === todayISO()
      if (filter === 'atrasadas') return item.status === 'atrasada'
      return item.status === 'paga'
    })
    .sort((a, b) => {
      if (a.status === 'paga' && b.status !== 'paga') return 1
      if (b.status === 'paga' && a.status !== 'paga') return -1
      return a.installment.dueDate.localeCompare(b.installment.dueDate)
    })

  const openTotal = totalPortfolio(db.contracts, db.installments)
  const overdueTotal = overduePortfolio(db.contracts, db.installments)
  const receivedTotal = sumBy(db.payments, (item) => item.amount)
  const dueSoon = enriched.filter(
    (item) =>
      remainingAmount(item.installment) > 0 &&
      item.installment.dueDate >= todayISO() &&
      item.installment.dueDate <= formatDateToLimit(),
  ).length

  function formatDateToLimit(): string {
    const date = new Date()
    date.setDate(date.getDate() + 7)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  }

  const selectedReceiptPayment = useMemo(() => {
    if (!receipt) return null
    return receipt
  }, [receipt])

  const exportList = () => {
    exportCsv(`parcelas-${slugDate()}.csv`, [
      ['Cliente', 'Contrato', 'Parcela', 'Vencimento', 'Valor', 'Recebido', 'Status'],
      ...filtered.map(({ installment, contract, client, status }) => [
        client?.name ?? '',
        contract?.id.replace('ct-', 'CT-').toUpperCase() ?? '',
        `${installment.number}/${contract?.installmentsCount ?? ''}`,
        installment.dueDate,
        installment.amount.toFixed(2).replace('.', ','),
        installment.paidAmount.toFixed(2).replace('.', ','),
        status === 'paga' ? 'Paga' : status === 'atrasada' ? 'Atrasada' : 'Em aberto',
      ]),
    ])
    push('Relatório de parcelas exportado em CSV.', 'success')
  }

  const tabs: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: 'todas', label: 'Todas', count: counts.todas },
    { key: 'abertas', label: 'A vencer', count: counts.abertas },
    { key: 'hoje', label: 'Vencem hoje', count: counts.hoje },
    { key: 'atrasadas', label: 'Em atraso', count: counts.atrasadas },
    { key: 'pagas', label: 'Pagas', count: counts.pagas },
  ]

  return (
    <>
      <PageTitle
        eyebrow="Cobrança"
        title="Parcelas"
        subtitle="Visualize vencimentos, registre pagamentos e envie cobranças em poucos cliques."
        actions={
          <>
            <Button variant="secondary" icon={<Download size={15} />} onClick={exportList}>Exportar</Button>
            <Button icon={<Megaphone size={16} />} onClick={() => navigate('/cobrancas')}>Central de cobranças</Button>
          </>
        }
      />

      <section className="stats-grid">
        <StatCard label="Total a receber" value={brl(openTotal)} icon={<Wallet size={18} />} tone="emerald" hint={`${counts.abertas + counts.atrasadas} parcelas em aberto`} />
        <StatCard label="Recebido" value={brl(receivedTotal)} icon={<CircleDollarSign size={18} />} tone="blue" hint={`${db.payments.length} recebimentos registrados`} />
        <StatCard label="Em atraso" value={brl(overdueTotal)} icon={<AlertCircle size={18} />} tone="red" hint={`${counts.atrasadas} parcelas para cobrar`} />
        <StatCard label="A vencer em 7 dias" value={String(dueSoon)} icon={<CalendarCheck size={18} />} tone="gold" hint="Envie lembretes antecipados" />
      </section>

      <Card className="table-card">
        <div className="table-toolbar table-toolbar--stack">
          <div className="tab-bar">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={classNames('tab', filter === tab.key && 'tab--active')}
                onClick={() => setFilter(tab.key)}
              >
                {tab.label}
                <span>{tab.count}</span>
              </button>
            ))}
          </div>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por cliente, contrato ou parcela..." />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={22} />}
            title="Nenhuma parcela nesta visualização"
            description="Troque o filtro ou limpe a busca para ver outras parcelas."
            action={<Button variant="secondary" size="sm" onClick={() => { setFilter('todas'); setSearch('') }}>Limpar filtros</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Parcela / Contrato</th>
                  <th>Vencimento</th>
                  <th className="num">Valor</th>
                  <th className="num">Recebido</th>
                  <th>Status</th>
                  <th className="actions-col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ installment, contract, client, status, lastPayment }) => {
                  const late = status === 'atrasada'
                  const partial = installment.paidAmount > 0 && status !== 'paga'
                  return (
                    <tr key={installment.id}>
                      <td>
                        <div className="client-cell">
                          <span className="table-avatar">{client?.name.slice(0, 1) ?? '?'}</span>
                          <div>
                            <strong>{client?.name ?? 'Cliente'}</strong>
                            <span>{client?.phone ?? ''}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="stacked-cell">
                          <strong>Parcela {installment.number}/{contract?.installmentsCount}</strong>
                          <span>{contract?.id.replace('ct-', 'CT-').toUpperCase()}</span>
                        </div>
                      </td>
                      <td>
                        <div className={classNames('date-cell', late && 'date-cell--late')}>
                          <strong>{formatDate(installment.dueDate, 'numeric')}</strong>
                          <span>{remainingAmount(installment) > 0 ? dueDescription(installment.dueDate) : 'Pagamento concluído'}</span>
                        </div>
                      </td>
                      <td className="num"><strong className="money">{brl(installment.amount)}</strong></td>
                      <td className="num">
                        <div className="stacked-cell stacked-cell--end">
                          <strong>{brl(installment.paidAmount)}</strong>
                          {lastPayment ? <span>{lastPayment.method} · {formatDate(lastPayment.date, 'short')}</span> : <span>—</span>}
                        </div>
                      </td>
                      <td>
                        {status === 'paga' ? (
                          <Badge tone="emerald" dot>Paga</Badge>
                        ) : late ? (
                          <Badge tone="red" dot>Atrasada · {daysLate(installment)}d</Badge>
                        ) : partial ? (
                          <Badge tone="violet" dot>Parcial</Badge>
                        ) : installment.dueDate === todayISO() ? (
                          <Badge tone="amber" dot>Vence hoje</Badge>
                        ) : (
                          <Badge tone="blue" dot>Em aberto</Badge>
                        )}
                      </td>
                      <td className="actions-col">
                        <div className="row-actions">
                          {remainingAmount(installment) > 0 ? (
                            <>
                              <Button size="sm" variant="soft" onClick={() => setPaymentTarget(installment)}>Receber</Button>
                              <IconButton label="Cobrar pelo WhatsApp" onClick={() => setChargeTarget(installment)}><MessageCircle size={15} /></IconButton>
                            </>
                          ) : (
                            lastPayment ? (
                              <Button size="sm" variant="ghost" icon={<ReceiptText size={14} />} onClick={() => setReceipt(lastPayment)}>Recibo</Button>
                            ) : null
                          )}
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
          <span>{filtered.length} parcelas exibidas</span>
          <span className="table-footer__hint">Parcelas de contratos cancelados não entram nesta lista.</span>
        </div>
      </Card>

      <PaymentModal installment={paymentTarget} onClose={() => setPaymentTarget(null)} />
      <ChargeModal installment={chargeTarget} onClose={() => setChargeTarget(null)} />
      <ReceiptModal payment={selectedReceiptPayment} onClose={() => setReceipt(null)} />
    </>
  )
}
