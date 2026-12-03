import type { ReactNode } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, MessageCircle, Sparkles } from 'lucide-react'
import type { NotificationType } from '../types'
import { classNames } from '../lib/format'

export function NotificationIcon({
  type,
  size = 'md',
}: {
  type: NotificationType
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
            : Sparkles
  return (
    <span className={classNames('notification-icon', `notification-icon--${type}`, size === 'sm' && 'notification-icon--sm')}>
      <Icon size={size === 'sm' ? 15 : 17} />
    </span>
  )
}
