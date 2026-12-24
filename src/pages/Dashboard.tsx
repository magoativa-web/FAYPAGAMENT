import { useState, type ReactNode } from 'react'

import {
  AlertCircle,
  CheckCircle2,
  CircleDollarSign,
  FileText,
  Wallet,
  Medal,
  Trophy,
} from 'lucide-react'
import { Avatar, Badge, Card, CardHeading, EmptyState, PageTitle, Progress, StatCard } from '../components/ui'
import { CashflowChart, PortfolioDonut } from '../components/charts'
import { ChargeModal } from '../components/ChargeModal'
import { PlanStatusBanner } from '../components/PlanStatusBanner'
import { useData } from '../store/DataContext'
import {
  installmentStatus,
  remainingAmount,
  totalPortfolio,
  overduePortfolio,
} from '../lib/loan'
import { brl } from '../lib/format'
import {
  dueDescription,
  formatDate,
  presetRange,
  previousRange,
  todayISO,
  type PeriodPreset,
} from '../lib/dates'
import { monthlyFlow, portfolioComposition, sumBy } from '../lib/analytics'
import type { Installment } from '../types'
import { classNames } from '../lib/format'
import { visibleDb } from '../lib/visibleDb'

const PERIODS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: 'mes', label: 'Este mês' },
  { value: 'custom', label: 'Personalizado' },
]

export function Dashboard(): ReactNode {
  const { db } = useData()
  const dbv = visibleDb(db)
  const [period, setPeriod] = useState<PeriodPreset>('mes')
  const [customFrom, setCustomFrom] = useState(presetRange('mes').from)
  const [customTo, setCustomTo] = useState(todayISO())
  const [selected, setSelected] = useState<Installment | null>(null)

  const range = presetRange(period, customFrom, customTo)
  const previous = previousRange(range)
  const activeContracts = dbv.contracts.filter((item) => item.status === 'ativo')
  const activeContractIds = new Set(activeContracts.map((item) => item.id))
  const today = todayISO()

  // Ranking de pontualidade: uma parcela só conta como pontual quando foi quitada
  // integralmente com recebimentos registrados até a data original do vencimento.
  const punctualityStats = new Map<string, { name: string; due: number; onTime: number }>()
  for (const installment of dbv.installments) {
    if (!activeContractIds.has(installment.contractId) || installment.dueDate > today) continue
    const contract = dbv.contracts.find((item) => item.id === installment.contractId)
    const client = db.clients.find((item) => item.id === contract?.clientId)
    if (!client) continue
    const stats = punctualityStats.get(client.id) ?? { name: client.name, due: 0, onTime: 0 }
    stats.due += 1
    const paidByDueDate = dbv.payments
      .filter((payment) =>
        payment.installmentId === installment.id &&
        !payment.interestOnly &&
        payment.date <= installment.dueDate,
      )
      .reduce((total, payment) => total + payment.amount, 0)
    if (paidByDueDate + 0.009 >= installment.amount) stats.onTime += 1
    punctualityStats.set(client.id, stats)
  }
  const punctualityRanking = [...punctualityStats.entries()]
    .map(([clientId, stats]) => ({
      clientId,
      ...stats,
      score: stats.due > 0 ? (stats.onTime / stats.due) * 100 : 0,
    }))
    .filter((item) => item.onTime > 0)
    .sort((a, b) => b.score - a.score || b.onTime - a.onTime || b.due - a.due || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, 5)

  const paymentsInRange = dbv.payments.filter((item) => item.date >= range.from && item.date <= range.to)
  const received = sumBy(paymentsInRange, (item) => item.amount)
  const receivedPrevious = sumBy(
    dbv.payments.filter((item) => item.date >= previous.from && item.date <= previous.to),
    (item) => item.amount,
  )
  const receivedTrend = receivedPrevious > 0 ? ((received - receivedPrevious) / receivedPrevious) * 100 : 0

  const openInstallments = dbv.installments.filter(
    (item) => activeContractIds.has(item.contractId) && remainingAmount(item) > 0,
  )
  const overdueItems = openInstallments
    .filter((item) => installmentStatus(item) === 'atrasada')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const overdueValue = overduePortfolio(dbv.contracts, dbv.installments)
  const totalOpen = totalPortfolio(dbv.contracts, dbv.installments)
  // Capital principal ainda na rua: parcela do principal proporcional ao saldo das parcelas em aberto.
  const capitalNaRua = activeContracts.reduce((total, contract) => {
    const contractInstallments = dbv.installments.filter((item) => item.contractId === contract.id)
    const contractReceivable = contractInstallments.reduce((sum, item) => sum + item.amount, 0)
    const contractOutstanding = contractInstallments.reduce((sum, item) => sum + remainingAmount(item), 0)
    if (contractReceivable <= 0 || contractOutstanding <= 0) return total
    return total + contract.principal * Math.min(1, contractOutstanding / contractReceivable)
  }, 0)
  const composition = portfolioComposition(dbv)
  const cashflow = monthlyFlow(dbv.payments, db.expenses, 6)
  const upcoming = [...openInstallments]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6)
  const activeClients = db.clients.filter((item) => item.status === 'ativo' && !item.archivedAt && !item.deletedAt).length

  const receivedLabel =
    period === 'mes' ? 'Recebido no mês' : period === 'hoje' ? 'Recebido hoje' : 'Recebido no período'

  return (
    <>
      <PageTitle
        eyebrow="Visão geral"
        title="Dashboard"
        subtitle="Acompanhe a saúde da carteira e as próximas cobranças da sua operação."
        actions={
          <div className="period-control">
            <div className="segmented" role="group" aria-label="Filtrar período">
              {PERIODS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  className={classNames('segmented__btn', period === item.value && 'segmented__btn--active')}
                  onClick={() => setPeriod(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {period === 'custom' ? (
              <div className="period-custom">
                <input
                  type="date"
                  className="input input--date"
                  value={customFrom}
                  max={customTo}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  aria-label="Data inicial"
                />
                <span>até</span>
                <input
                  type="date"
                  className="input input--date"
                  value={customTo}
                  max={todayISO()}
                  onChange={(event) => setCustomTo(event.target.value)}
                  aria-label="Data final"
                />
              </div>
            ) : null}
          </div>
        }
      />
      <PlanStatusBanner />

      <section className="stats-grid">
        <StatCard
          label="Total a receber"
          value={brl(totalOpen)}
          icon={<Wallet size={18} />}
          tone="emerald"
          hint={`${activeContracts.length} contratos ativos`}
        />
        <StatCard
          label={receivedLabel}
          value={brl(received)}
          icon={<CircleDollarSign size={18} />}
          tone="blue"
          hint={`${paymentsInRange.length} recebimentos`}
          trend={receivedPrevious > 0 ? { value: receivedTrend, label: 'vs. período anterior' } : undefined}
        />
        <StatCard
          label="Em atraso"
          value={brl(overdueValue)}
          icon={<AlertCircle size={18} />}
          tone="red"
          hint={`${overdueItems.length} parcelas para cobrar`}
        />
        <StatCard
          label="Contratos ativos"
          value={String(activeContracts.length)}
          icon={<FileText size={18} />}
          tone="gold"
          hint={`${activeClients} clientes na carteira`}
        />
      </section>

      <div className="dashboard-grid dashboard-grid--charts">
        <Card className="chart-card">
          <CardHeading
            title="Evolução financeira"
            subtitle="Receitas recebidas e despesas dos últimos 6 meses"
          />
          <CashflowChart data={cashflow} />
        </Card>

        <div className="dashboard-side-stack">
        <Card className="chart-card">
          <CardHeading title="Composição da carteira" subtitle="Como está o seu capital" />
          <PortfolioDonut
            paid={composition.paid}
            open={composition.open}
            overdue={composition.overdue}
            total={composition.total}
            capitalNaRua={capitalNaRua}
          />
        </Card>
          <Card className="punctuality-card">
            <CardHeading
              title="Ranking de pontualidade"
              subtitle="Clientes que mantêm as parcelas em dia"
              action={<Badge tone="emerald">Em dia</Badge>}
            />
            {punctualityRanking.length === 0 ? (
              <EmptyState
                icon={<Trophy size={22} />}
                title="O ranking está começando"
                description="Os clientes mais pontuais aparecerão aqui quando houver parcelas quitadas até o vencimento."
              />
            ) : (
              <div className="punctuality-list">
                {punctualityRanking.map((item, index) => (
                  <div className={classNames('punctuality-row', index === 0 && 'punctuality-row--first')} key={item.clientId}>
                    <span className={classNames('punctuality-position', index === 0 && 'punctuality-position--first')}>
                      {index === 0 ? <Trophy size={17} /> : index === 1 ? <Medal size={17} /> : String(index + 1) + 'º'}
                    </span>
                    <Avatar name={item.name} size="md" />
                    <div className="punctuality-row__details">
                      <div className="punctuality-row__topline">
                        <strong>{item.name}</strong>
                        <span>{item.onTime}/{item.due} em dia</span>
                      </div>
                      <Progress value={item.score} tone={index === 0 ? 'gold' : 'emerald'} />
                    </div>
                    <strong className="punctuality-score">{Math.round(item.score)}%</strong>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="dashboard-grid dashboard-grid--lower">
        <Card className="due-card">
          <CardHeading
            title="Próximas cobranças"
            subtitle="Parcelas com vencimento mais próximo, incluindo atrasos"
          />
          {upcoming.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 size={22} />}
              title="Nenhuma parcela cadastrada"
              description="Crie um contrato para gerar o cronograma de pagamentos e acompanhar os vencimentos."
            />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Vencimento</th>
                    <th className="num">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.map((item) => {
                    const contract = dbv.contracts.find((entry) => entry.id === item.contractId)
                    const client = db.clients.find((entry) => entry.id === contract?.clientId)
                    const late = installmentStatus(item) === 'atrasada'
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="client-cell">
                            <span className="table-avatar">{client?.name.slice(0, 1) ?? '?'}</span>
                            <div>
                              <strong>{client?.name ?? 'Cliente'}</strong>
                              <span>{contract?.id.replace('ct-', 'CT-').toUpperCase()}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className={classNames('date-cell', late && 'date-cell--late')}>
                            <strong>{formatDate(item.dueDate, 'numeric')}</strong>
                            <span>{dueDescription(item.dueDate)}</span>
                          </div>
                        </td>
                        <td className="num">
                          <strong className="money">{brl(remainingAmount(item))}</strong>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <ChargeModal installment={selected} onClose={() => setSelected(null)} />
    </>
  )
}
