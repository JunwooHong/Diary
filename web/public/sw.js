// 只负责接收每日提醒推送并在点击时打开应用
self.addEventListener('push', (event) => {
  let data = { title: '说说今天', body: '今天过得怎么样？', url: '/' }
  try { data = { ...data, ...event.data.json() } } catch (_) { /* 非 JSON */ }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      data: { url: data.url },
      tag: 'daily-reminder',
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) { c.navigate(url); return c.focus() }
      return clients.openWindow(url)
    }),
  )
})
