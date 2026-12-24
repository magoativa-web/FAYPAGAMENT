import { useState, type ReactNode } from 'react'
import {
  CircleDollarSign,
  Download,
  ReceiptText,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import type { Payment } from '../types'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  PageTitle,
  SearchInput,
  Select,
  StatCard,
} from '../components/ui'
import { ReceiptModal } from '../components/ReceiptModal'
import { ConfirmDialog } from '../components/Modal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { exportCsv, slugDate } from '../lib/csv'
import { brl, classNames } from '../lib/format'
import { addDays, formatDate, isSameMonth, startOfMonth, todayISO } from '../lib/dates'
import { sumBy } from '../lib/analytics'
import { formatMethod } from '../lib/loan'
import { visibleDb } from '../lib/visibleDb'

type Period = 'mes' | '30d' | '90d' | 'todos'

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'mes', label: 'Este mês' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'todos', label: 'Todo o período' },
]

export function Recebimentos(): ReactNode {
  const { db, deletePayment } = useData()
  const dbv = visibleDb(db)
  const { push } = useToast()
  const [period, setPeriod] = useState<Period>('mes')
  const [method, setMethod] = useState('todas')
  const [search, setSearch] = useState('')
  const [receipt, setReceipt] = useState<Payment | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null)

  const rangeStart =
    period === 'mes'
      ? startOfMonth()
      : period === '30d'
        ? addDays(todayISO(), -29)
        : period === '90d'
          ? addDays(todayISO(), -89)
          : '1900-01-01'

  const rows = dbv.payments
    .filter((payment) => {
      if (payment.date < rangeStart) return false
      if (method !== 'todas' && payment.method !== method) return false
      const client = db.clients.find((item) => item.id === payment.clientId)
      const contract = dbv.contracts.find((item) => item.id === payment.contractId)
      const term = search.trim().toLowerCase()
      if (!term) return true
      return `${client?.name ?? ''} ${contract?.id ?? ''} ${payment.method}`.toLowerCase().includes(term)
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))

  const total = sumBy(rows, (item) => item.amount)
  const allTotal = sumBy(dbv.payments, (item) => item.amount)
  const monthPayments = dbv.payments.filter((item) => isSameMonth(item.date))
  const monthTotal = sumBy(monthPayments, (item) => item.amount)
  const average = dbv.payments.length ? allTotal / dbv.payments.length : 0
  const methods = [...new Set(dbv.payments.map((item) => item.method))]

  const exportList = () => {
    exportCsv(`recebimentos-${slugDate()}.csv`, [
      ['Data', 'Cliente', 'Contrato', 'Parcela', 'Forma de pagamento', 'Valor', 'Observação'],
      ...rows.map((payment) => {
        const client = db.clients.find((item) => item.id === payment.clientId)
        const contract = dbv.contracts.find((item) => item.id === payment.contractId)
        const installment = dbv.installments.find((item) => item.id === payment.installmentId)
        return [
          payment.date,
          client?.name ?? '',
          contract?.id.replace('ct-', 'CT-').toUpperCase() ?? '',
          `${installment?.number ?? ''}/${contract?.installmentsCount ?? ''}`,
          payment.method,
          payment.amount.toFixed(2).replace('.', ','),
          payment.note,
        ]
      }),
    ])
    push('Relatório de recebimentos exportado em CSV.', 'success')
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deletePayment(deleteTarget.id)
    push('Recebimento estornado. A parcela foi atualizada.', 'info')
    setDeleteTarget(null)
  }

  return (
    <>
      <PageTitle
        eyebrow="Financeiro"
        title="Recebimentos"
        subtitle="Histórico completo de pagamentos, formas de recebimento e recibos da operação."
        actions={
          <Button variant="secondary" icon={<Download size={15} />} onClick={exportList}>
            Exportar
          </Button>
        }
      />

      <section className="stats-grid">
        <StatCard label="Recebido no período" value={brl(total)} icon={<CircleDollarSign size={18} />} tone="emerald" hint={`${rows.length} lançamentos`} />
        <StatCard label="Recebido no mês" value={brl(monthTotal)} icon={<Wallet size={18} />} tone="blue" hint={`${monthPayments.length} pagamentos`} />
        <StatCard label="Ticket médio" value={brl(average)} icon={<TrendingUp size={18} />} tone="gold" hint="Média por recebimento" />
        <StatCard label="Total histórico" value={brl(allTotal)} icon={<ReceiptText size={18} />} tone="violet" hint={`${dbv.payments.length} recibos emitidos`} />
      </section>

      <Card className="table-card">
        <div className="table-toolbar">
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar por cliente, contrato ou forma..." />
          <div className="table-toolbar__filters">
            <Select value={period} onChange={(event) => setPeriod(event.target.value as Period)} aria-label="Filtrar período">
              {PERIODS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </Select>
            <Select value={method} onChange={(event) => setMethod(event.target.value)} aria-label="Filtrar forma de pagamento">
              <option value="todas">Todas as formas</option>
              {methods.map((item) => (
                <option key={item} value={item}>{formatMethod(item)}</option>
              ))}
            </Select>
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon={<ReceiptText size={22} />}
            title="Nenhum recebimento encontrado"
            description="Ajuste o período ou a busca. Os pagamentos registrados nas parcelas aparecem aqui automaticamente."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Cliente</th>
                  <th>Referência</th>
                  <th>Forma</th>
                  <th className="num">Valor</th>
                  <th className="actions-col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((payment) => {
                  const client = db.clients.find((item) => item.id === payment.clientId)
                  const contract = dbv.contracts.find((item) => item.id === payment.contractId)
                  const installment = dbv.installments.find((item) => item.id === payment.installmentId)
                  return (
                    <tr key={payment.id}>
                      <td>
                        <div className="date-cell">
                          <strong>{formatDate(payment.date, 'numeric')}</strong>
                          <span>{formatDate(payment.date, 'short')}</span>
                        </div>
                      </td>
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
                          <strong>{contract?.id.replace('ct-', 'CT-').toUpperCase() ?? '—'}</strong>
                          <span>Parcela {installment?.number ?? '—'}/{contract?.installmentsCount ?? '—'}</span>
                        </div>
                      </td>
                      <td>
                        <Badge tone={payment.method === 'PIX' ? 'emerald' : payment.method === 'Dinheiro' ? 'gold' : 'blue'}>
                          {payment.method}
                        </Badge>
                      </td>
                      <td className="num"><strong className="money">{brl(payment.amount)}</strong></td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <Button size="sm" variant="ghost" icon={<ReceiptText size={14} />} onClick={() => setReceipt(payment)}>
                            Recibo
                          </Button>
                          <IconButton label="Estornar recebimento" className="icon-btn--danger" onClick={() => setDeleteTarget(payment)}>
                            <Trash2 size={15} />
                          </IconButton>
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
          <span>{rows.length} recebimentos · <strong>{brl(total)}</strong></span>
          <span className={classNames('table-footer__hint')}>Recibos podem ser impressos ou salvos em PDF.</span>
        </div>
      </Card>

      <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Estornar recebimento"
        message="O pagamento será excluído e o saldo da parcela será reaberto. Esta ação não pode ser desfeita."
        confirmLabel="Estornar recebimento"
        icon={<Trash2 size={18} />}
      />
    </>
  )
}
