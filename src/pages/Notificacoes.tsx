import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { Button, Card, EmptyState, PageTitle } from '../components/ui'
import { NotificationIcon } from '../components/NotificationIcon'
import { useData } from '../store/DataContext'
import { useToast } from '../components/Toast'
import { classNames } from '../lib/format'
import { formatDateTime } from '../lib/dates'
import type { AppNotification } from '../types'

export function Notificacoes(): ReactNode {
  const { db, markNotificationRead, markAllNotificationsRead } = useData()
  const { push } = useToast()
  const navigate = useNavigate()
  const [markingAll, setMarkingAll] = useState(false)

  const notifications = [...db.notifications].sort((a, b) => b.date.localeCompare(a.date))
  const unread = notifications.filter((item) => !item.read).length

  const openNotification = (item: AppNotification) => {
    markNotificationRead(item.id)
    if (item.href) navigate(item.href)
  }

  return (
    <>
      <PageTitle
        eyebrow="Central"
        title="Notificações"
        subtitle="Avisos de vencimentos, atrasos e recebimentos."
        actions={
          unread > 0 ? (
            <Button
              variant="secondary"
              icon={<CheckCheck size={15} />}
              disabled={markingAll}
              loading={markingAll}
              onClick={async () => {
                if (markingAll) return
                setMarkingAll(true)
                try {
                  await markAllNotificationsRead()
                  push('Todas as notificações foram marcadas como lidas.', 'success')
                } catch {
                  push('Não foi possível sincronizar a leitura. Tente novamente.', 'danger')
                } finally {
                  setMarkingAll(false)
                }
              }}
            >
              Marcar todas como lidas
            </Button>
          ) : undefined
        }
      />

      <Card className="table-card notifications-card">
        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell size={22} />}
            title="Nenhuma notificação"
            description="Você não tem notificações no momento."
          />
        ) : (
          <div className="notifications-feed">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={classNames('notification-item', !item.read && 'notification-item--unread')}
              >
                <NotificationIcon type={item.type} title={item.title} />
                <button
                  type="button"
                  className="notification-item__body"
                  onClick={() => openNotification(item)}
                >
                  <div className="notification-item__title">
                    <strong>{item.title}</strong>
                    {!item.read ? <span className="notification-item__new">Nova</span> : null}
                  </div>
                  <p>{item.message}</p>
                  <span className="notification-item__time">{formatDateTime(item.date)}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  )
}
