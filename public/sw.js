self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : '' }
  }
  const title = payload.title || 'FayPagament'
  const options = {
    body: payload.body || 'Você tem uma nova atualização na sua carteira.',
    icon: payload.icon || '/icons/notification-icon.svg',
    badge: payload.badge || '/icons/notification-badge.svg',
    data: { href: payload.href || '/' },
    tag: payload.tag || 'faypagament-push',
    renotify: true,
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const href = event.notification.data?.href || '/'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus()
        if ('navigate' in client) await client.navigate(new URL(href, self.location.origin).href)
        return
      }
    }
    await self.clients.openWindow(new URL(href, self.location.origin).href)
  })())
})
