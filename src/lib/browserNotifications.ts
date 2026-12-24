export async function registerNotificationWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !window.isSecureContext) return null
  try {
    return await navigator.serviceWorker.register('/sw.js')
  } catch (error) {
    console.error('[FayPagament] Não foi possível registrar o service worker:', error)
    return null
  }
}

export async function requestBrowserNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  if (!window.isSecureContext) return 'unsupported'
  const registration = await registerNotificationWorker()
  const permission = await Notification.requestPermission()
  if (permission === 'granted') {
    await registration?.showNotification('Notificações ativadas', {
      body: 'O FayPagament avisará quando houver novidades na sua carteira.',
      icon: '/icons/notification-icon.png',
      badge: '/icons/notification-badge.png',
      tag: 'faypagament-welcome',
    })
    localStorage.setItem('faypagament:notifications-enabled', 'true')
  } else {
    localStorage.setItem('faypagament:notifications-enabled', 'false')
  }
  return permission
}

export interface BrowserNotificationItem {
  id: string
  type: string
  title: string
  message: string
  href?: string
}

const SHOWN_KEY = 'faypagament:shown-notifications'
const SHOWN_LIMIT = 300

function loadShown(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveShown(ids: string[]): void {
  try {
    localStorage.setItem(SHOWN_KEY, JSON.stringify(ids.slice(-SHOWN_LIMIT)))
  } catch {
    // Armazenamento cheio ou bloqueado: segue sem registrar.
  }
}

const GROUP_LABEL: Record<string, { title: (n: number) => string; href: string; tag: string }> = {
  payment: { title: (n) => `${n} pagamentos recebidos`, href: '/recebimentos', tag: 'faypagament-payments' },
  overdue: { title: (n) => `${n} parcelas em atraso`, href: '/parcelas', tag: 'faypagament-overdue' },
  due: { title: (n) => `${n} avisos de vencimento`, href: '/parcelas', tag: 'faypagament-due' },
}

/**
 * Mostra avisos do sistema no aparelho sem repetir o que já foi mostrado.
 * Avisos do mesmo tipo que chegam juntos viram uma notificação agrupada;
 * cada tipo usa um tag fixo, então o aviso seguinte substitui o anterior em vez de empilhar.
 */
export async function showBrowserNotifications(items: BrowserNotificationItem[]): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return
  const shown = new Set(loadShown())
  const fresh = items.filter((item) => !shown.has(item.id))
  if (fresh.length === 0) return
  saveShown([...shown, ...fresh.map((item) => item.id)])

  const registration = await registerNotificationWorker()
  const byType = new Map<string, BrowserNotificationItem[]>()
  for (const item of fresh) {
    const list = byType.get(item.type) ?? []
    list.push(item)
    byType.set(item.type, list)
  }

  for (const [type, list] of byType) {
    const group = GROUP_LABEL[type]
    let title: string
    let body: string
    let href: string
    let tag: string
    if (list.length === 1 || !group) {
      title = list[0].title
      body = list[0].message
      href = list[0].href || '/'
      tag = `faypagament-${type}`
    } else {
      title = group.title(list.length)
      const lines = list.slice(0, 3).map((item) => item.message)
      body = lines.join(' | ') + (list.length > 3 ? ` | +${list.length - 3} ...` : '')
      href = group.href
      tag = group.tag
    }
    // renotify: quando o aviso substitui o anterior do mesmo tipo, o aparelho avisa de novo.
    const options = {
      body,
      icon: '/icons/notification-icon.png',
      badge: '/icons/notification-badge.png',
      tag,
      renotify: true,
      data: { href },
    } as NotificationOptions
    if (registration) {
      await registration.showNotification(title, options)
    } else {
      new Notification(title, options)
    }
  }
}
