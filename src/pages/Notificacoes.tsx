import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  MessageCircle,
  Settings,
  Sparkles,
} from 'lucide-react'
import { Badge, Button, Card, CardHeading, EmptyState, PageTitle, Select } from '../components/ui'
import { NotificationIcon } from '../components/NotificationIcon'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { classNames } from '../lib/format'
import { formatDateTime, formatTime, relativeDay } from '../lib/dates'
import type { AppNotification } from '../types'

function groupLabel(value: string): string {
  const date = new Date(value)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Hoje'
  if (date.toDateString() === yesterday.toDateString()) return 'Ontem'
  return 'Anteriores'
}

export function Notificacoes(): ReactNode {
  const { db, markNotificationRead, markAllNotificationsRead } = useData()
  const { push } = useToast()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<'todas' | 'nao-lidas'>('todas')
  const [type, setType] = useState('todos')

  const unread = db.notifications.filter((item) => !item.read).length
  const sorted = [...db.notifications].sort((a, b) => b.date.localeCompare(a.date))
  const filtered = sorted.filter((item) => {
    if (filter === 'nao-lidas' && item.read) return false
    if (type !== 'todos' && item.type !== type) return false
    return true
  })

  const groups: Array<{ label: string; items: AppNotification[] }> = []
  for (const item of filtered) {
    const label = groupLabel(item.date)
    const existing = groups.find((group) => group.label === label)
    if (existing) existing.items.push(item)
    else groups.push({ label, items: [item] })
  }

  const activeRules = db.settings.collectionRules.filter((rule) => rule.enabled).length

  const openNotification = (item: AppNotification) => {
    markNotificationRead(item.id)
    if (item.href) navigate(item.href)
  }

  return (
    <>
      <PageTitle
        eyebrow="Central"
        title="Notificações"
        subtitle="Acompanhe vencimentos, atrasos, recebimentos e avisos importantes da operação."
        actions={
          <Button
            variant="secondary"
            icon={<CheckCheck size={15} />}
            onClick={() => {
              markAllNotificationsRead()
              push('Todas as notificações foram marcadas como lidas.', 'success')
            }}
            disabled={unread === 0}
          >
            Marcar todas como lidas
          </Button>
        }
      />

      <div className="notifications-layout">
        <Card className="table-card notifications-card">
          <div className="table-toolbar">
            <div className="tab-bar">
              <button type="button" className={classNames('tab', filter === 'todas' && 'tab--active')} onClick={() => setFilter('todas')}>
                Todas <span>{db.notifications.length}</span>
              </button>
              <button type="button" className={classNames('tab', filter === 'nao-lidas' && 'tab--active')} onClick={() => setFilter('nao-lidas')}>
                Não lidas <span>{unread}</span>
              </button>
            </div>
            <Select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filtrar tipo">
              <option value="todos">Todos os tipos</option>
              <option value="overdue">Atrasos</option>
              <option value="due">Vencimentos</option>
              <option value="payment">Pagamentos</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="system">Sistema</option>
            </Select>
          </div>

          {filtered.length === 0 ? (
            <EmptyState icon={<Bell size={22} />} title="Tudo em dia por aqui" description="Nenhuma notificação encontrada com os filtros atuais." />
          ) : (
            <div className="notifications-feed">
              {groups.map((group) => (
                <div key={group.label} className="notification-group">
                  <span className="notification-group__label">{group.label}</span>
                  {group.items.map((item) => (
                    <div key={item.id} className={classNames('notification-item', !item.read && 'notification-item--unread')}>
                      <NotificationIcon type={item.type} />
                      <button type="button" className="notification-item__body" onClick={() => openNotification(item)}>
                        <div className="notification-item__title">
                          <strong>{item.title}</strong>
                          {!item.read ? <span className="notification-item__new">Nova</span> : null}
                        </div>
                        <p>{item.message}</p>
                        <span className="notification-item__time">
                          {formatDateTime(item.date)}
                          {groupLabel(item.date) === 'Hoje' ? ` · ${formatTime(item.date)}` : ` · ${relativeDay(item.date.slice(0, 10))}`}
                        </span>
                      </button>
                      <div className="notification-item__actions">
                        {!item.read ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Marcar como lida"
                            title="Marcar como lida"
                            onClick={() => markNotificationRead(item.id)}
                          >
                            <Check size={15} />
                          </button>
                        ) : null}
                        {item.href ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Abrir"
                            title="Abrir"
                            onClick={() => openNotification(item)}
                          >
                            <ArrowRight size={15} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Card>

        <aside className="notifications-side">
          <Card className="notif-summary">
            <CardHeading title="Resumo" subtitle="Sua central em números" />
            <div className="notif-summary__big">
              <strong>{unread}</strong>
              <span>notificações não lidas</span>
            </div>
            <div className="notif-summary__rows">
              <div><span>Atrasos</span><strong>{db.notifications.filter((item) => item.type === 'overdue').length}</strong></div>
              <div><span>Vencimentos</span><strong>{db.notifications.filter((item) => item.type === 'due').length}</strong></div>
              <div><span>Pagamentos</span><strong>{db.notifications.filter((item) => item.type === 'payment').length}</strong></div>
              <div><span>Automações ativas</span><strong>{activeRules}</strong></div>
            </div>
          </Card>

          <Card className="automation-mini">
            <span className="automation-mini__icon"><MessageCircle size={19} /></span>
            <h3>Régua de cobrança</h3>
            <p>Lembretes, avisos de vencimento e atraso enviados pelo WhatsApp.</p>
            <Badge tone={db.whatsapp.connected ? 'emerald' : 'amber'} dot>
              {db.whatsapp.connected ? 'WhatsApp conectado' : 'WhatsApp desconectado'}
            </Badge>
            <div className="automation-mini__actions">
              <Button size="sm" variant="secondary" icon={<Settings size={14} />} onClick={() => navigate('/configuracoes')}>Configurar</Button>
              <Button size="sm" variant="ghost" icon={<ArrowRight size={14} />} onClick={() => navigate('/whatsapp')}>Abrir</Button>
            </div>
          </Card>

          <div className="tip-card">
            <Sparkles size={17} />
            <div>
              <strong>Dica de gestão</strong>
              <p>Clientes que recebem um lembrete 3 dias antes do vencimento tendem a pagar mais em dia.</p>
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}
