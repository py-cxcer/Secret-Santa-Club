// Shows phone alerts, even when the app is closed. It never stores or fetches anything.
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {};
  event.waitUntil((async () => {
    // when the app is already open and in view, its own pop-up does the job
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some((w) => w.visibilityState === 'visible')) return;
    await self.registration.showNotification(data.title || 'The Secret Santa Club', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/favicon-32.png',
      tag: data.tag,
      data: { url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    // reuse an open tab if it really works; otherwise (common on Android) open a new one
    try {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const w of windows) {
        const focused = await w.focus();
        if (!focused) continue;
        const moved = await focused.navigate(url);
        if (moved) return;
      }
    } catch { /* fall through to a new window */ }
    await self.clients.openWindow(url);
  })());
});
