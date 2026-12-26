import type { ReactNode } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, FilePlus2, MessageCircle, UserRoundPlus } from 'lucide-react'
import type { NotificationType } from '../types'
import { classNames } from '../lib/format'

export function NotificationIcon({
  type,
  title,
  size = 'md',
}: {
  type: NotificationType
  title?: string
  size?: 'sm' | 'md'
}): ReactNode {
  const Icon =
    type === 'overdue'
      ? AlertTriangle
      : type === 'due'
        ? CalendarClock
        : type === 'payment'
          ? CheckCircle2
          : type === 'whatsapp'
            ? MessageCircle
            : title === 'Novo contrato criado'
              ? FilePlus2
              : UserRoundPlus
  return (
    <span className={classNames('notification-icon', `notification-icon--${type}`, size === 'sm' && 'notification-icon--sm')}>
      <Icon size={size === 'sm' ? 15 : 17} />
    </span>
  )
}
