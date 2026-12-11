/* CARLAND 1601 · Servicio de avisos (notificaciones push) del panel.
   Archivo independiente: no toca ni reemplaza tu sw.js. Solo muestra la notificación
   que envía el servidor y, al tocarla, abre el panel.
   v8: los recordatorios de entrega (envío / recogida) llevan botones "Sí" y "Aún no". */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { body: event.data ? event.data.text() : '' }; }
  const icon = new URL('assets/logo.png', self.location).href;
  const opts = {
    body: d.body || '',
    icon, badge: icon,
    tag: d.tag || 'carland-aviso',
    renotify: true,
    data: { url: d.url || 'admin.html', entrega_id: d.entrega_id || null }
  };
  if (d.entrega_id) opts.actions = [{ action: 'si', title: d.si_label || 'Sí' }, { action: 'no', title: 'Aún no' }];
  event.waitUntil(self.registration.showNotification(d.title || 'Carland 1601', opts));
});

self.addEventListener('notificationclick', (event) => {
  const d = event.notification.data || {};
  event.notification.close();
  if (event.action === 'no') return;                 // "Aún no": el servidor volverá a avisar en 1 h / 18 h
  let rel = d.url || 'admin.html';
  if (d.entrega_id && event.action === 'si') rel += (rel.includes('?') ? '&' : '?') + 'accion=si';
  const url = new URL(rel, self.location).href;
  const base = (u) => u.split('#')[0].split('?')[0];
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const abierta = all.find((c) => base(c.url) === base(url));
    if (abierta) {
      await abierta.focus();
      if (d.entrega_id) abierta.postMessage({ type: 'entrega-accion', id: d.entrega_id, accion: event.action === 'si' ? 'si' : '' });
      return;
    }
    return self.clients.openWindow(url);
  })());
});
