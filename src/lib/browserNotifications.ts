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
      icon: '/icons/notification-icon.svg',
      badge: '/icons/notification-badge.svg',
      tag: 'faypagament-welcome',
    })
    localStorage.setItem('faypagament:notifications-enabled', 'true')
  } else {
    localStorage.setItem('faypagament:notifications-enabled', 'false')
  }
  return permission
}

export async function showBrowserNotification(title: string, body: string, href?: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return
  const registration = await registerNotificationWorker()
  const options: NotificationOptions = {
    body,
    icon: '/icons/notification-icon.svg',
    badge: '/icons/notification-badge.svg',
    tag: `faypagament-${title}-${Date.now()}`,
    data: { href: href || '/' },
  }
  if (registration) {
    await registration.showNotification(title, options)
  } else {
    new Notification(title, options)
  }
}
