import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleDollarSign,
  FileText,
  MessageCircle,
  QrCode,
  ReceiptText,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { Badge, Button, Card, CardHeading, EmptyState, PageTitle, StatCard } from '../components/ui'
import { CashflowChart, PortfolioDonut } from '../components/charts'
import { ChargeModal } from '../components/ChargeModal'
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

const PERIODS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'hoje', label: 'Hoje' },
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: 'mes', label: 'Este mês' },
  { value: 'custom', label: 'Personalizado' },
]

export function Dashboard(): ReactNode {
  const { db } = useData()
  const navigate = useNavigate()
  const [period, setPeriod] = useState<PeriodPreset>('mes')
  const [customFrom, setCustomFrom] = useState(presetRange('mes').from)
  const [customTo, setCustomTo] = useState(todayISO())
  const [selected, setSelected] = useState<Installment | null>(null)

  const range = presetRange(period, customFrom, customTo)
  const previous = previousRange(range)
  const activeContracts = db.contracts.filter((item) => item.status === 'ativo')
  const activeContractIds = new Set(activeContracts.map((item) => item.id))

  const paymentsInRange = db.payments.filter((item) => item.date >= range.from && item.date <= range.to)
  const received = sumBy(paymentsInRange, (item) => item.amount)
  const receivedPrevious = sumBy(
    db.payments.filter((item) => item.date >= previous.from && item.date <= previous.to),
    (item) => item.amount,
  )
  const receivedTrend = receivedPrevious > 0 ? ((received - receivedPrevious) / receivedPrevious) * 100 : 0

  const openInstallments = db.installments.filter(
    (item) => activeContractIds.has(item.contractId) && remainingAmount(item) > 0,
  )
  const overdueItems = openInstallments
    .filter((item) => installmentStatus(item) === 'atrasada')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const overdueValue = overduePortfolio(db.contracts, db.installments)
  const totalOpen = totalPortfolio(db.contracts, db.installments)
  const composition = portfolioComposition(db)
  const cashflow = monthlyFlow(db.payments, db.expenses, 6)
  const upcoming = [...openInstallments]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6)
  const activeClients = db.clients.filter((item) => item.status === 'ativo').length
  const unread = db.notifications.filter((item) => !item.read).length

  const steps = useMemo(
    () => [
      { label: 'Configure sua empresa', done: Boolean(db.settings.companyName && db.settings.email), to: '/configuracoes' },
      { label: 'Cadastre seu primeiro cliente', done: db.clients.length > 0, to: '/clientes' },
      { label: 'Crie seu primeiro contrato', done: db.contracts.length > 0, to: '/contratos' },
      { label: 'Registre seu primeiro pagamento', done: db.payments.length > 0, to: '/recebimentos' },
      { label: 'Conecte seu WhatsApp', done: db.whatsapp.connected, to: '/whatsapp' },
    ],
    [db.clients.length, db.contracts.length, db.payments.length, db.settings.companyName, db.settings.email, db.whatsapp.connected],
  )
  const stepsDone = steps.filter((step) => step.done).length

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

      <div className="dashboard-meta">
        <span className={classNames('status-pill', overdueItems.length > 0 ? 'status-pill--warn' : 'status-pill--ok')}>
          {overdueItems.length > 0 ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
          Situação geral: {overdueItems.length > 0 ? `${overdueItems.length} parcelas em atraso` : 'Em dia'}
        </span>
        <span className="dashboard-meta__note">
          {formatDate(range.from, 'numeric')} — {formatDate(range.to, 'numeric')} · atualizado agora
        </span>
        <div className="dashboard-meta__actions">
          <Link to="/notificacoes" className="text-link">
            {unread > 0 ? `${unread} novas notificações` : 'Central de notificações'}
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <section className="stats-grid">
        <StatCard
          label="Total a receber"
          value={brl(totalOpen)}
          icon={<Wallet size={18} />}
          tone="emerald"
          hint={`${activeContracts.length} contratos ativos`}
          spark={cashflow.map((item) => item.receitas)}
        />
        <StatCard
          label={receivedLabel}
          value={brl(received)}
          icon={<CircleDollarSign size={18} />}
          tone="blue"
          hint={`${paymentsInRange.length} recebimentos`}
          trend={receivedPrevious > 0 ? { value: receivedTrend, label: 'vs. período anterior' } : undefined}
          spark={cashflow.map((item) => item.receitas)}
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
            action={
              <div className="chart-legend">
                <span><i className="legend-dot legend-dot--emerald" /> Receitas</span>
                <span><i className="legend-dot legend-dot--red" /> Despesas</span>
              </div>
            }
          />
          <CashflowChart data={cashflow} />
          <div className="chart-card__footer">
            <div>
              <span>Saldo acumulado</span>
              <strong>
                {brl(cashflow.reduce((total, item) => total + item.saldo, 0))}
              </strong>
            </div>
            <Link to="/financeiro" className="text-link">
              Ver financeiro <ArrowRight size={14} />
            </Link>
          </div>
        </Card>

        <Card className="chart-card">
          <CardHeading title="Composição da carteira" subtitle="Como está o seu capital" />
          <PortfolioDonut
            paid={composition.paid}
            open={composition.open}
            overdue={composition.overdue}
            total={composition.total}
          />
          <div className="chart-card__footer">
            <div>
              <span>Taxa de inadimplência</span>
              <strong>
                {composition.total > 0
                  ? `${((composition.overdue / composition.total) * 100).toFixed(1).replace('.', ',')}%`
                  : '0%'}
              </strong>
            </div>
            <Badge tone={composition.overdue > 0 ? 'amber' : 'emerald'} dot>
              {composition.overdue > 0 ? 'Atenção' : 'Saudável'}
            </Badge>
          </div>
        </Card>
      </div>

      <div className="dashboard-grid dashboard-grid--lower">
        <Card className="due-card">
          <CardHeading
            title="Próximas cobranças"
            subtitle="Parcelas com vencimento mais próximo, incluindo atrasos"
            action={
              <Badge tone={overdueItems.length > 0 ? 'red' : 'emerald'} dot>
                {overdueItems.length > 0 ? `${overdueItems.length} em atraso` : 'Em dia'}
              </Badge>
            }
          />
          {upcoming.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 size={22} />}
              title="Nenhuma parcela cadastrada"
              description="Crie um contrato para gerar o cronograma de pagamentos e acompanhar os vencimentos."
              action={
                <Button size="sm" variant="secondary" onClick={() => navigate('/contratos?novo=1')}>
                  Novo contrato
                </Button>
              }
            />
          ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Vencimento</th>
                  <th className="num">Valor</th>
                  <th className="actions-col">Ação</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map((item) => {
                  const contract = db.contracts.find((entry) => entry.id === item.contractId)
                  const client = db.clients.find((entry) => entry.id === contract?.clientId)
                  const late = installmentStatus(item) === 'atrasada'
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="client-cell">
                          <span className="table-avatar">{client?.name.slice(0, 1) ?? '?'}</span>
                          <div>
                            <strong>{client?.name ?? 'Cliente'}</strong>
                            <span>
                              {contract?.id.replace('ct-', 'CT-').toUpperCase()} · parcela {item.number}/{contract?.installmentsCount}
                            </span>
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
                      <td className="actions-col">
                        <button type="button" className="row-action" onClick={() => setSelected(item)}>
                          <MessageCircle size={14} />
                          Cobrar
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          )}
          <div className="due-card__footer">
            <Button variant="ghost" size="sm" onClick={() => navigate('/parcelas')} iconRight={<ArrowRight size={14} />}>
              Ver todas as parcelas
            </Button>
            <span>{upcoming.length} de {openInstallments.length} parcelas em aberto</span>
          </div>
        </Card>

        <div className="dashboard-side">
          <div className={classNames('wa-connect-card', db.whatsapp.connected && 'wa-connect-card--on')}>
            <div className="wa-connect-card__glow" />
            <div className="wa-connect-card__head">
              <span className="wa-connect-card__icon">
                {db.whatsapp.connected ? <MessageCircle size={20} /> : <QrCode size={20} />}
              </span>
              <span className="wa-connect-card__label">
                <span className={classNames('pulse-dot', db.whatsapp.connected && 'pulse-dot--on')} />
                WhatsApp
              </span>
            </div>
            <strong className="wa-connect-card__title">
              {db.whatsapp.connected ? 'Cobranças no automático' : 'Conecte seu WhatsApp'}
            </strong>
            <p>
              {db.whatsapp.connected
                ? `${db.whatsapp.number} conectado. Envie lembretes e QR Codes de cobrança em segundos.`
                : 'Leia o QR Code com seu celular e dispare lembretes, atrasos e recibos direto da sua operação.'}
            </p>
            <div className="wa-connect-card__actions">
              <Link to="/whatsapp" className="btn btn--primary btn--sm">
                {db.whatsapp.connected ? 'Gerenciar conexão' : 'Conectar agora'}
                <ArrowRight size={14} />
              </Link>
              <Link to="/cobrancas" className="wa-connect-card__secondary">
                Ver cobranças
              </Link>
            </div>
          </div>

          <Card className="steps-card">
            <div className="steps-card__head">
              <div>
                <span className="eyebrow"><Sparkles size={13} /> Comece por aqui</span>
                <h2>Primeiros passos</h2>
              </div>
              <span className="steps-card__count">{stepsDone}/{steps.length}</span>
            </div>
            <div className="steps-card__progress">
              <span style={{ width: `${(stepsDone / steps.length) * 100}%` }} />
            </div>
            <div className="steps-list">
              {steps.map((step, index) => (
                <Link
                  key={step.label}
                  to={step.to}
                  className={classNames('steps-list__item', step.done && 'steps-list__item--done')}
                >
                  <span className="steps-list__marker">
                    {step.done ? <Check size={13} /> : index + 1}
                  </span>
                  <span>{step.label}</span>
                  {step.done ? <CheckCircle2 size={15} className="steps-list__check" /> : <ArrowRight size={14} />}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <div className="quick-links">
        <Link to="/clientes" className="quick-link">
          <span className="quick-link__icon quick-link__icon--emerald"><Users size={18} /></span>
          <div><strong>Novo cliente</strong><span>Cadastre e organize sua carteira</span></div>
          <ArrowRight size={16} />
        </Link>
        <Link to="/contratos?novo=1" className="quick-link">
          <span className="quick-link__icon quick-link__icon--gold"><FileText size={18} /></span>
          <div><strong>Novo contrato</strong><span>Simule parcelas e gere o contrato</span></div>
          <ArrowRight size={16} />
        </Link>
        <Link to="/recebimentos" className="quick-link">
          <span className="quick-link__icon quick-link__icon--blue"><ReceiptText size={18} /></span>
          <div><strong>Recebimentos</strong><span>Confira os pagamentos do período</span></div>
          <ArrowRight size={16} />
        </Link>
        <Link to="/configuracoes" className="quick-link">
          <span className="quick-link__icon quick-link__icon--violet"><Settings size={18} /></span>
          <div><strong>Configurações</strong><span>Ajuste juros, empresa e aparência</span></div>
          <ArrowRight size={16} />
        </Link>
      </div>

      <ChargeModal installment={selected} onClose={() => setSelected(null)} />
    </>
  )
}
