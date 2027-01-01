/* =========================================================
   CARLAND 1601 — Entregas (envío / pasa por tienda), panel de pendientes
   y recordatorios. Se carga solo desde admin-extra.js.
   Usa las columnas y funciones de la migración v8 (no crea nada nuevo).
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready || window.CarlandEntrega) return;
  const { db, esc, money, fmtDate, today, addDays, phoneNorm } = S;
  const A = S.A;
  const $ = (id) => document.getElementById(id);
  const TZ = 'America/Tegucigalpa';
  const HORAS = { envio: 1, tienda: 18 };                         // cada cuántas horas se repite el recordatorio
  /* Plazo del apartado en días. Si tu módulo de apartados ya expone el suyo, se usa ese. */
  const PLAZO = Number((window.CarlandApartados && window.CarlandApartados.plazoDias) || window.CARLAND_APARTADO_PLAZO_DIAS) || 10;

  const fmtDT = (iso) => iso ? new Date(iso).toLocaleString('es-HN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '';
  const dayHN = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
  const diffDays = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const who = (v) => v.entrega_nombre || v.cliente_nombre;
  const ago = (iso) => { const h = Math.floor((Date.now() - Date.parse(iso)) / 36e5); return h < 1 ? 'hace menos de 1 h' : h < 48 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} días`; };
  const wa = (t) => 'https://wa.me/504' + String(t || '').replace(/\D/g, '');

  /* ---------------- A) Opción de entrega al facturar ---------------- */
  let tipo = 'ninguna';
  function buildForm() {
    if ($('entBox')) return;
    const note = $('vNote'); if (!note) return;
    const box = document.createElement('div'); box.className = 'entrega'; box.id = 'entBox';
    box.innerHTML = `<label>Entrega (solo informativo)</label>
      <div class="seg" id="entSeg" role="group" aria-label="Entrega">
        <button type="button" data-t="ninguna" class="on" aria-pressed="true">Sin entrega especial</button>
        <button type="button" data-t="envio" aria-pressed="false">📦 Envío</button>
        <button type="button" data-t="tienda" aria-pressed="false">🏬 Pasa por tienda</button></div>
      <div class="entrega__f" id="entF" hidden>
        <div class="field"><label for="entNombre">Nombre de quien recibe</label><input id="entNombre" maxlength="80" autocomplete="off"></div>
        <div class="field"><label for="entTel">Teléfono</label><input id="entTel" inputmode="tel" maxlength="20" autocomplete="off" placeholder="9999-9999"></div>
        <div class="field"><label for="entDepto">Departamento *</label><select id="entDepto"><option value="">Elige el departamento…</option></select></div>
        <div class="field"><label for="entCiudad">Ciudad / municipio *</label><select id="entCiudad" disabled><option value="">Primero elige el departamento</option></select></div>
        <div class="field field--w"><label for="entNotas">Notas del envío</label><textarea id="entNotas" maxlength="300"></textarea></div></div>
      <p class="hint" id="entHint">No cambia precios, descuentos ni el total.</p>`;
    (note.closest('.field') || note.parentElement).after(box);
    fillDeptos();
    $('entDepto').addEventListener('change', () => fillCiudades($('entDepto').value));
    $('entSeg').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      tipo = b.dataset.t;
      box.querySelectorAll('[data-t]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      $('entF').hidden = tipo !== 'envio';
      if (tipo === 'envio') { if (!$('entNombre').value && !isCF()) $('entNombre').value = $('vName').value.trim(); if (!$('entTel').value && !isCF()) $('entTel').value = $('vPhone').value.trim(); }
      $('entHint').textContent = tipo === 'tienda' ? 'Se te recordará cada 18 horas hasta que confirmes la entrega. No cambia el total.'
        : tipo === 'envio' ? 'Se te recordará cada hora hasta que confirmes el envío. No cambia el total.' : 'No cambia precios, descuentos ni el total.';
    });
  }
  const isCF = () => !!(window.CarlandCF && /^consumidor final$/i.test($('vName').value.trim()) && $('vPhone').value.trim() === window.CarlandCF.CF_PHONE);
  function fillDeptos() {
    const H = window.HONDURAS || {}, sel = $('entDepto'); if (!sel) return;
    Object.keys(H).sort((a, b) => a.localeCompare(b, 'es')).forEach(d => { const o = document.createElement('option'); o.value = d; o.textContent = d; sel.appendChild(o); });
  }
  function fillCiudades(dep) {
    const sel = $('entCiudad'), list = ((window.HONDURAS || {})[dep] || []);
    sel.innerHTML = '';
    const first = document.createElement('option'); first.value = ''; first.textContent = dep ? 'Elige la ciudad…' : 'Primero elige el departamento'; sel.appendChild(first);
    list.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); });
    sel.disabled = !dep;
  }
  const val = (id) => ($(id).value || '').trim().replace(/\s+/g, ' ');
  function read() {
    if (tipo === 'ninguna') return { entrega_tipo: 'ninguna' };
    if (tipo === 'tienda') {
      return { entrega_tipo: 'tienda', entrega_estado: 'pendiente', entrega_nombre: $('vName').value.trim().replace(/\s+/g, ' ') || null, entrega_telefono: phoneNorm($('vPhone').value) };
    }
    const cfv = isCF();
    const nombre = val('entNombre') || (cfv ? '' : $('vName').value.trim()), tel = phoneNorm($('entTel').value || (cfv ? '' : $('vPhone').value));
    const ciudad = val('entCiudad'), depto = val('entDepto'), notas = ($('entNotas').value || '').trim();
    if (!nombre) return { error: 'Escribe el nombre de quien recibe el envío.' };
    if (!tel) return { error: cfv ? 'Escribe el teléfono de quien recibe el envío.' : 'Teléfono del envío inválido (8 dígitos, ej.: 9999-9999).' };
    if (!depto) return { error: 'Elige el departamento del envío.' };
    if (!ciudad) return { error: 'Elige la ciudad o municipio del envío.' };
    if (notas.length > 300) return { error: 'Las notas del envío admiten hasta 300 caracteres.' };
    return { entrega_tipo: 'envio', entrega_estado: 'pendiente', entrega_nombre: nombre, entrega_telefono: tel, entrega_ciudad: ciudad || null, entrega_departamento: depto || null, entrega_notas: notas || null };
  }
  function reset() {
    tipo = 'ninguna';
    ['entNombre', 'entTel', 'entDepto', 'entNotas'].forEach(id => { if ($(id)) $(id).value = ''; });
    if ($('entCiudad')) fillCiudades('');
    if ($('entF')) $('entF').hidden = true;
    if ($('entSeg')) $('entSeg').querySelectorAll('[data-t]').forEach(x => { const on = x.dataset.t === 'ninguna'; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    if ($('entHint')) $('entHint').textContent = 'No cambia precios, descuentos ni el total.';
  }

  /* ---------------- datos pendientes ---------------- */
  const SEL = 'id,cliente_nombre,cliente_telefono,total,fecha,created_at,entrega_tipo,entrega_estado,entrega_nombre,entrega_telefono,entrega_ciudad,entrega_departamento,entrega_notas,entrega_ultimo_aviso_at,venta_items(producto_nombre,cantidad)';
  let pend = [], apts = [], loadErr = '', loading = null;
  function load() {
    if (loading) return loading;
    loading = (async () => {
      loadErr = '';
      try { pend = (await db(`ventas?entrega_estado=eq.pendiente&estado=eq.completada&select=${SEL}&order=created_at.asc`)) || []; }
      catch (e) { pend = []; loadErr = e.message; throw e; }
      try { apts = (await db('apartados?estado=eq.activo&select=id,numero,cliente_nombre,cliente_telefono,producto_nombre,cantidad,saldo,fecha_apartado&order=fecha_apartado.asc')) || []; }
      catch (e) { apts = []; }
    })().finally(() => { loading = null; });
    return loading;
  }

  /* ---------------- B) Panel de pendientes (Dashboard) ---------------- */
  function ensurePanel() {
    let p = $('pendPanel'); if (p) return p;
    const anchor = $('dashKpis') || $('dashExtra'); if (!anchor || !anchor.parentNode) return null;
    p = document.createElement('section'); p.id = 'pendPanel'; p.className = 'pend'; p.hidden = true;
    anchor.parentNode.insertBefore(p, anchor);
    p.addEventListener('click', (e) => { const b = e.target.closest('[data-ent-ok]'); if (b) ask(b.dataset.entOk, b); });
    return p;
  }
  function renderPanel() {
    const p = ensurePanel(); if (!p) return;
    if (loadErr) { p.hidden = false; p.innerHTML = `<h3>Pendientes</h3><p class="pend__ok">⚠ ${esc(loadErr)}</p>`; return; }
    const hoy = today();
    const A_ = apts.map(a => { const due = addDays(dayHN(a.fecha_apartado), PLAZO); return Object.assign({ left: diffDays(hoy, due), due }, a); }).sort((x, y) => x.left - y.left);
    const env = pend.filter(v => v.entrega_tipo === 'envio'), tie = pend.filter(v => v.entrega_tipo === 'tienda');
    const items = (v) => (v.venta_items || []).map(i => `${i.cantidad}× ${i.producto_nombre}`).join(', ');
    const row = (v, txt) => `<div class="pend__r"><div><b>${esc(who(v))}</b><small>${esc(items(v))}</small><small>${esc(txt)} · ${ago(v.created_at)}</small></div><button type="button" class="btn sm primary" data-ent-ok="${esc(v.id)}">${v.entrega_tipo === 'envio' ? 'Ya se envió' : 'Ya entregado'}</button></div>`;
    const aptRow = (a) => {
      const bad = a.left < 0, lbl = bad ? `Vencido hace ${-a.left} d` : a.left === 0 ? 'Vence hoy' : `${a.left} día${a.left === 1 ? '' : 's'}`;
      return `<div class="pend__r${a.left <= 0 ? ' is-bad' : ''}"><div><b>${esc(a.cliente_nombre)}</b><small>AP-${String(a.numero).padStart(4, '0')} · ${esc(a.producto_nombre)} · saldo ${money(a.saldo)}</small></div><span class="badge badge--${a.left <= 0 ? 'out' : a.left <= 3 ? 'low' : 'ok'}">${lbl}</span></div>`;
    };
    const shown = A_.slice(0, 8);
    p.hidden = false;
    p.innerHTML = `<h3>Pendientes</h3><div class="pend__g">
      <div class="pend__c"><h4>⏳ Apartados por vencer (${A_.length})</h4>${shown.map(aptRow).join('') || '<p class="pend__ok">Sin apartados activos.</p>'}${A_.length > 8 ? `<p class="pend__ok">…y ${A_.length - 8} más con más plazo.</p>` : ''}</div>
      <div class="pend__c"><h4>📦 Envíos por confirmar (${env.length})</h4>${env.map(v => row(v, [v.entrega_ciudad, v.entrega_departamento].filter(Boolean).join(', ') + (v.entrega_telefono ? ' · ' + v.entrega_telefono : ''))).join('') || '<p class="pend__ok">Ningún envío pendiente.</p>'}</div>
      <div class="pend__c"><h4>🏬 Pasan por tienda (${tie.length})</h4>${tie.map(v => row(v, v.entrega_telefono || v.cliente_telefono || '')).join('') || '<p class="pend__ok">Ningún pedido pendiente.</p>'}</div></div>`;
  }

  /* ---------------- confirmar / "aún no" ---------------- */
  async function confirmar(id, btn) {
    if (btn) btn.disabled = true;
    try {
      const r = await db('rpc/venta_confirmar_entrega', { method: 'POST', body: { p_id: id } });
      const v = Array.isArray(r) ? r[0] : r;
      A.toast((v && v.entrega_tipo === 'envio' ? 'Envío confirmado ✔ ' : 'Entrega confirmada ✔ ') + fmtDT(v && v.entrega_confirmada_at), 'ok');
      dismissCard(id);
      await load().catch(() => {}); renderPanel();
      S.loadSales(true).then(() => S.refresh()).catch(() => {});
    } catch (e) { A.toast(e.message, 'err'); if (btn) btn.disabled = false; }
  }
  /* ---------------- Ventana de confirmación: "¿Deseas confirmar…?  No / Sí" ---------------- */
  const itemsTxt = (v) => (v.venta_items || []).map(i => `${i.cantidad}× ${i.producto_nombre}`).join(', ');
  function findVenta(id) { return pend.find(x => x.id === id) || ((S.getSales && S.getSales()) || []).find(x => x.id === id) || null; }
  function ask(id, btn) {
    if ($('entAsk')) return;
    const v = findVenta(id);
    if (!v) return confirmar(id, btn);                       // sin datos para mostrar: confirma directo
    const env = v.entrega_tipo === 'envio';
    const place = env ? [v.entrega_ciudad, v.entrega_departamento].filter(Boolean).join(', ') : '';
    const lines = [itemsTxt(v), place, v.total != null ? money(v.total) : ''].filter(Boolean);
    const ov = document.createElement('div');
    ov.id = 'entAsk'; ov.className = 'entask';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'entAskT');
    ov.innerHTML = `<div class="entask__box">
      <div class="entask__ico" aria-hidden="true">${env ? '📦' : '🏬'}</div>
      <h3 id="entAskT">${env ? '¿Confirmar el envío?' : '¿Confirmar la entrega?'}</h3>
      <p>¿Deseas confirmar ${env ? 'el envío a' : 'la entrega a'} <b>${esc(who(v))}</b>?</p>
      ${lines.length ? `<small>${lines.map(esc).join(' · ')}</small>` : ''}
      <div class="entask__b"><button type="button" class="btn" data-n>No</button><button type="button" class="btn primary" data-y>Sí, confirmar</button></div>
    </div>`;
    const prev = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    function close() { document.removeEventListener('keydown', onKey, true); ov.remove(); try { if (prev && prev.focus) prev.focus(); } catch (_) { } }
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.closest('[data-n]')) close();
      else if (e.target.closest('[data-y]')) { close(); confirmar(id, btn); }
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    const no = ov.querySelector('[data-n]'); if (no) no.focus();
  }
  async function aunNo(id) { dismissCard(id); try { await db('rpc/venta_entrega_marcar_aviso', { method: 'POST', body: { p_id: id } }); } catch (e) { /* el reloj ya se reinició al mostrar el aviso */ } }

  /* ---------------- C) Recordatorios en pantalla ---------------- */
  const shown = new Set();
  function host() { let h = $('entrem'); if (!h) { h = document.createElement('div'); h.id = 'entrem'; h.className = 'entrem'; document.body.appendChild(h); h.addEventListener('click', (e) => { const c = e.target.closest('[data-id]'); if (!c) return; if (e.target.closest('[data-si]')) ask(c.dataset.id, e.target.closest('button')); else if (e.target.closest('[data-no]')) aunNo(c.dataset.id); }); } return h; }
  function dismissCard(id) { const c = document.querySelector(`#entrem [data-id="${CSS.escape(id)}"]`); if (c) c.remove(); }
  function showCard(v) {
    if (shown.has(v.id) || document.querySelector(`#entrem [data-id="${CSS.escape(v.id)}"]`)) return;
    shown.add(v.id);
    const env = v.entrega_tipo === 'envio';
    const c = document.createElement('div'); c.className = 'entrem__c'; c.dataset.id = v.id;
    c.innerHTML = `<p>${env ? `¿Ya realizaste el envío de ${esc(who(v))}?` : `¿Ya recogió su pedido ${esc(who(v))}?`}</p><small>${ago(v.created_at)}</small><div class="entrem__b"><button type="button" class="btn primary sm" data-si>${env ? 'Sí, ya se envió' : 'Sí, ya entregado'}</button><button type="button" class="btn sm" data-no>Aún no</button></div>`;
    host().appendChild(c);
    db('rpc/venta_entrega_marcar_aviso', { method: 'POST', body: { p_id: v.id } }).catch(() => {});   // reinicia el reloj: evita duplicar con el aviso del servidor
    if (document.hidden) notify(v);
  }
  async function notify(v) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
      const regs = await navigator.serviceWorker.getRegistrations();
      const reg = regs.find(r => r.active && /push-sw\.js/.test(r.active.scriptURL)); if (!reg) return;
      const env = v.entrega_tipo === 'envio';
      reg.showNotification(env ? 'Envío pendiente' : 'Recogida pendiente', {
        body: env ? `¿Ya realizaste el envío de ${who(v)}?` : `¿Ya recogió su pedido ${who(v)}?`, tag: 'entrega-' + v.id, renotify: true,
        icon: new URL('assets/logo.png', location.href).href, data: { url: 'admin.html?entrega=' + v.id, entrega_id: v.id },
        actions: [{ action: 'si', title: env ? 'Sí, ya se envió' : 'Sí, ya entregado' }, { action: 'no', title: 'Aún no' }]
      });
    } catch (e) { /* sin avisos del sistema: queda la tarjeta en pantalla */ }
  }
  const isDue = (v) => { const h = HORAS[v.entrega_tipo]; return !!h && Date.now() - Date.parse(v.entrega_ultimo_aviso_at || v.created_at) >= h * 36e5; };

  /* acciones que llegan desde la notificación (URL ?entrega=…&accion=si o mensaje del SW) */
  let accion = null;
  (function () { const q = new URLSearchParams(location.search); if (q.get('entrega')) { accion = { id: q.get('entrega'), si: q.get('accion') === 'si' }; history.replaceState(null, '', location.pathname + location.hash); } })();
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => { const d = e.data || {}; if (d.type === 'entrega-accion' && d.id) { accion = { id: d.id, si: d.accion === 'si' }; tick(); } });

  async function tick() {
    try { await load(); } catch (e) { if (S.current() === 'dashboard') renderPanel(); return; }
    if (S.current() === 'dashboard') renderPanel();
    if (accion) {
      const v = pend.find(x => x.id === accion.id), a = accion; accion = null;
      if (v) { if (a.si) await confirmar(v.id); else { shown.delete(v.id); showCard(v); } }
    }
    pend.filter(isDue).forEach(showCard);
  }

  /* ---------------- historial: detalle + botón ---------------- */
  function cardHTML(s) {
    if (!s.entrega_tipo || s.entrega_tipo === 'ninguna') return '';
    const env = s.entrega_tipo === 'envio';
    const place = [s.entrega_ciudad, s.entrega_departamento].filter(Boolean).join(', ');
    const st = s.entrega_estado === 'pendiente' ? (env ? 'Envío pendiente de confirmar' : 'Pendiente de recoger en tienda')
      : (env ? 'Enviado' : 'Entregado en tienda') + (s.entrega_confirmada_at ? ' · ' + fmtDT(s.entrega_confirmada_at) : '');
    return `<p class="hint">${env ? '📦' : '🏬'} <b>${esc(st)}</b>${s.entrega_nombre ? ' · ' + esc(s.entrega_nombre) : ''}${s.entrega_telefono ? ' · ' + esc(s.entrega_telefono) : ''}${place ? ' · ' + esc(place) : ''}${s.entrega_notas ? '<br>Notas: ' + esc(s.entrega_notas) : ''}</p>`
      + (s.entrega_estado === 'pendiente' && s.estado !== 'anulada' ? `<div class="sale__act"><button type="button" class="btn sm primary" data-ent-ok="${esc(s.id)}">${env ? 'Confirmar envío' : 'Confirmar entrega'}</button></div>` : '');
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('#hList [data-ent-ok], #hoyList [data-ent-ok]'); if (b) ask(b.dataset.entOk, b); });

  window.CarlandEntrega = { read, reset, cardHTML, reload: () => tick() };
  buildForm(); tick();
  document.addEventListener('carland:pane', (e) => { if (e.detail === 'ventas') buildForm(); if (e.detail === 'dashboard') tick(); });
  setInterval(tick, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
})();
