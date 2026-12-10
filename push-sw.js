/* CARLAND 1601 · Servicio de avisos (notificaciones push) del panel.
   Archivo independiente: no toca ni reemplaza tu sw.js. Solo muestra la notificación
   que envía el servidor y, al tocarla, abre el panel. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { body: event.data ? event.data.text() : '' }; }
  const icon = new URL('assets/logo.png', self.location).href;
  event.waitUntil(self.registration.showNotification(d.title || 'Carland 1601', {
    body: d.body || '',
    icon, badge: icon,
    tag: d.tag || 'carland-aviso',
    renotify: true,
    data: { url: d.url || 'admin.html' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || 'admin.html', self.location).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const abierta = all.find((c) => c.url.split('#')[0].split('?')[0] === url.split('#')[0].split('?')[0]);
    if (abierta) return abierta.focus();
    return self.clients.openWindow(url);
  })());
});
