import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  MessageCircle,
  QrCode,
  Send,
  Settings,
  Wallet,
} from 'lucide-react'
import type { Installment } from '../types'
import {
  Badge,
  Button,
  Card,
  CardHeading,
  EmptyState,
  IconButton,
  PageTitle,
  SearchInput,
  StatCard,
  Toggle,
} from '../components/ui'
import { ChargeModal } from '../components/ChargeModal'
import { PaymentModal } from '../components/PaymentModal'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { brl, classNames } from '../lib/format'
import {
  addDays,
  dueDescription,
  formatDate,
  isSameMonth,
  todayISO,
} from '../lib/dates'
import {
  daysLate,
  installmentStatus,
  lateCharges,
  overduePortfolio,
  remainingAmount,
} from '../lib/loan'
import { sumBy } from '../lib/analytics'
import { visibleDb } from '../lib/visibleDb'

type QueueFilter = 'prioridade' | 'atrasadas' | 'hoje' | 'proximas'

export function Cobrancas(): ReactNode {
  const { db, updateSettings } = useData()
  const dbv = visibleDb(db)
  const { push } = useToast()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<QueueFilter>('prioridade')
  const [search, setSearch] = useState('')
  const [chargeTarget, setChargeTarget] = useState<Installment | null>(null)
  const [paymentTarget, setPaymentTarget] = useState<Installment | null>(null)

  const today = todayISO()
  const activeIds = new Set(dbv.contracts.filter((item) => item.status === 'ativo').map((item) => item.id))
  const open = dbv.installments.filter((item) => activeIds.has(item.contractId) && remainingAmount(item) > 0)
  const overdue = open.filter((item) => installmentStatus(item) === 'atrasada').sort((a, b) => daysLate(b) - daysLate(a))
  const dueToday = open.filter((item) => item.dueDate === today)
  const nextDays = open.filter((item) => item.dueDate > today && item.dueDate <= addDays(today, 7)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const next = open.filter((item) => item.dueDate > addDays(today, 7)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const monthPayments = dbv.payments.filter((item) => isSameMonth(item.date))

  const queue = (() => {
    let items: Installment[]
    if (filter === 'atrasadas') items = overdue
    else if (filter === 'hoje') items = dueToday
    else if (filter === 'proximas') items = [...nextDays, ...next]
    else items = [...overdue, ...dueToday, ...nextDays]
    const term = search.trim().toLowerCase()
    if (term) {
      items = items.filter((item) => {
        const contract = dbv.contracts.find((entry) => entry.id === item.contractId)
        const client = contract ? db.clients.find((entry) => entry.id === contract.clientId) : undefined
        return `${client?.name ?? ''} ${contract?.id ?? ''}`.toLowerCase().includes(term)
      })
    }
    return items
  })()

  const totalOverdue = overduePortfolio(dbv.contracts, dbv.installments)
  const todayValue = dueToday.reduce((total, item) => total + remainingAmount(item), 0)
  const nextValue = nextDays.reduce((total, item) => total + remainingAmount(item), 0)
  const recovered = sumBy(monthPayments, (item) => item.amount)
  const activeRules = db.settings.collectionRules.filter((rule) => rule.enabled).length
  const connected = db.whatsapp.connected

  const ruleCount = (offsetDays: number) => {
    const target = addDays(today, -offsetDays)
    return open.filter((item) => item.dueDate === target).length
  }

  const toggleRule = (id: string) => {
    updateSettings({
      collectionRules: db.settings.collectionRules.map((rule) =>
        rule.id === id ? { ...rule, enabled: !rule.enabled } : rule,
      ),
    })
    push('Régua de cobrança atualizada.', 'info')
  }

  const templateLabel = (key: string) => {
    if (key === 'reminder') return 'Lembrete'
    if (key === 'dueToday') return 'Vencimento'
    if (key === 'overdue') return 'Atraso'
    if (key === 'negotiation') return 'Negociação'
    return 'Mensagem'
  }

  return (
    <>
      <PageTitle
        eyebrow="Operação"
        title="Cobranças"
        subtitle="Organize a fila de cobrança, acompanhe a régua e recupere crédito pelo WhatsApp."
        actions={
          <>
            <Button variant="secondary" icon={<Settings size={15} />} onClick={() => navigate('/configuracoes')}>Automações</Button>
            <Button icon={<MessageCircle size={16} />} onClick={() => navigate('/whatsapp')}>Abrir WhatsApp</Button>
          </>
        }
      />

      {!connected ? (
        <div className="collection-banner">
          <span className="collection-banner__icon"><QrCode size={20} /></span>
          <div>
            <strong>Conecte seu WhatsApp para cobrar em segundos</strong>
            <p>Leia o QR Code no celular e envie lembretes, avisos e negociações com um clique.</p>
          </div>
          <Button size="sm" onClick={() => navigate('/whatsapp')}>Conectar agora</Button>
        </div>
      ) : (
        <div className="collection-banner collection-banner--on">
          <span className="collection-banner__icon"><CheckCircle2 size={20} /></span>
          <div>
            <strong>WhatsApp conectado · {db.whatsapp.number}</strong>
            <p>{activeRules} etapas da régua estão ativas. As mensagens saem com o contexto de cada parcela.</p>
          </div>
          <Badge tone="emerald" dot>Pronto para cobrar</Badge>
        </div>
      )}

      <section className="stats-grid">
        <StatCard label="Em atraso" value={brl(totalOverdue)} icon={<AlertTriangle size={18} />} tone="red" hint={`${overdue.length} parcelas para recuperar`} />
        <StatCard label="Vencem hoje" value={brl(todayValue)} icon={<Clock size={18} />} tone="gold" hint={`${dueToday.length} cobranças no dia`} />
        <StatCard label="Próximos 7 dias" value={brl(nextValue)} icon={<CalendarClock size={18} />} tone="blue" hint={`${nextDays.length} vencimentos previstos`} />
        <StatCard label="Recuperado no mês" value={brl(recovered)} icon={<Wallet size={18} />} tone="emerald" hint={`${monthPayments.length} pagamentos recebidos`} />
      </section>

      <Card className="regua-card">
        <CardHeading
          title="Régua de cobrança"
          subtitle="Comunicação certa, no momento certo. Ligue ou desligue cada etapa."
          action={
            <Button size="sm" variant="ghost" iconRight={<ArrowRight size={14} />} onClick={() => navigate('/whatsapp')}>
              Editar mensagens
            </Button>
          }
        />
        <div className="regua-grid">
          {db.settings.collectionRules.map((rule) => {
            const affected = ruleCount(rule.offsetDays)
            return (
              <div key={rule.id} className={classNames('regua-step', !rule.enabled && 'regua-step--off')}>
                <div className="regua-step__top">
                  <span className={classNames('regua-step__day', rule.enabled && 'regua-step__day--on')}>
                    {rule.offsetDays < 0 ? `D${rule.offsetDays}` : rule.offsetDays === 0 ? 'D0' : `D+${rule.offsetDays}`}
                  </span>
                  <Toggle checked={rule.enabled} onChange={() => toggleRule(rule.id)} label={`Ativar ${rule.label}`} />
                </div>
                <strong>{rule.label}</strong>
                <span className="regua-step__desc">{rule.description}</span>
                <div className="regua-step__foot">
                  <Badge tone="neutral">{templateLabel(rule.template)}</Badge>
                  <span>{affected} {affected === 1 ? 'parcela' : 'parcelas'}</span>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      <Card className="table-card">
        <div className="table-toolbar table-toolbar--stack">
          <div>
            <CardHeading title="Fila de cobrança" subtitle="Prioridade por atraso e proximidade do vencimento" />
            <div className="tab-bar">
              <button type="button" className={classNames('tab', filter === 'prioridade' && 'tab--active')} onClick={() => setFilter('prioridade')}>
                Prioridade <span>{overdue.length + dueToday.length}</span>
              </button>
              <button type="button" className={classNames('tab', filter === 'atrasadas' && 'tab--active')} onClick={() => setFilter('atrasadas')}>
                Em atraso <span>{overdue.length}</span>
              </button>
              <button type="button" className={classNames('tab', filter === 'hoje' && 'tab--active')} onClick={() => setFilter('hoje')}>
                Hoje <span>{dueToday.length}</span>
              </button>
              <button type="button" className={classNames('tab', filter === 'proximas' && 'tab--active')} onClick={() => setFilter('proximas')}>
                A vencer <span>{nextDays.length + next.length}</span>
              </button>
            </div>
          </div>
          <SearchInput value={search} onChange={setSearch} placeholder="Buscar cliente na fila..." />
        </div>

        {queue.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={22} />}
            title="Fila de cobrança vazia"
            description="Nenhuma parcela nesta etapa. Sua operação está em dia por aqui."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Prioridade</th>
                  <th>Cliente</th>
                  <th>Vencimento</th>
                  <th className="num">Valor atualizado</th>
                  <th className="actions-col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => {
                  const contract = dbv.contracts.find((entry) => entry.id === item.contractId)
                  const client = contract ? db.clients.find((entry) => entry.id === contract.clientId) : undefined
                  const status = installmentStatus(item)
                  const late = status === 'atrasada'
                  const value = contract ? lateCharges(item, contract).total : remainingAmount(item)
                  const priority = late ? (daysLate(item) > 7 ? 'Alta' : 'Média') : item.dueDate === today ? 'Média' : 'Baixa'
                  return (
                    <tr key={item.id}>
                      <td>
                        <Badge tone={priority === 'Alta' ? 'red' : priority === 'Média' ? 'amber' : 'neutral'} dot>
                          {priority}
                        </Badge>
                      </td>
                      <td>
                        <div className="client-cell">
                          <span className="table-avatar">{client?.name.slice(0, 1) ?? '?'}</span>
                          <div>
                            <strong>{client?.name ?? 'Cliente'}</strong>
                            <span>{contract?.id.replace('ct-', 'CT-').toUpperCase()} · parcela {item.number}/{contract?.installmentsCount}</span>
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
                        <strong className="money">{brl(value)}</strong>
                        {late ? <span className="cell-sub">inclui encargos</span> : null}
                      </td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <Button size="sm" variant="soft" icon={<Send size={13} />} onClick={() => setChargeTarget(item)}>
                            Cobrar
                          </Button>
                          <IconButton label="Registrar recebimento" onClick={() => setPaymentTarget(item)}>
                            <Wallet size={15} />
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
          <span>{queue.length} cobranças na fila</span>
          <span className="table-footer__hint">Valor atualizado inclui multa e juros de mora do contrato.</span>
        </div>
      </Card>

      <Card className="collection-tip">
        <span className="collection-tip__icon"><Send size={18} /></span>
        <div>
          <strong>Mensagem certa na hora certa</strong>
          <p>
            A régua envia um lembrete 3 dias antes, avisa no vencimento e retoma o contato no primeiro dia de atraso.
            Você pode pausar qualquer etapa a qualquer momento.
          </p>
        </div>
        <span className="collection-tip__meta">{activeRules} de {db.settings.collectionRules.length} etapas ativas</span>
      </Card>

      <ChargeModal installment={chargeTarget} onClose={() => setChargeTarget(null)} />
      <PaymentModal installment={paymentTarget} onClose={() => setPaymentTarget(null)} />
    </>
  )
}
