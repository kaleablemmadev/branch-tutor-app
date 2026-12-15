// Shows one tutor offer notification at a time. The same tag replaces the previous one.
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = data.title || 'New tutoring offer';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Open Branch Tutor to see it.',
    tag: 'branch-tutor-offers',
    renotify: true,
    data: { url: data.url || '/tutor' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/tutor';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if ('focus' in client) { client.navigate(url); return client.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
