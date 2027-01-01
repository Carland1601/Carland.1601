/* =========================================================
   CARLAND 1601 — PANEL v2 (módulos nuevos)
   · Ventas de hoy / por fecha      · Gráficos del Dashboard
   · Cierre de caja                 · Facturas (número correlativo en Supabase)
   · Clientes (ranking, frecuentes) · Clientes potenciales (WhatsApp)
   · Exportar CSV
   Todo sale de datos reales (Supabase + productos.js). Sin librerías.
   Se carga DESPUÉS de admin-panel.js.
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready) return;
  const { db, esc, money, num, fmtDate, today, addDays, norm, hbars, BANKS, GROUPS, groupOf, payOf, invOf, prods } = S;
  const A = S.A;
  const $ = (id) => document.getElementById(id);
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const daysBetween = (a, b) => Math.max(0, Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5));
  const card = (label, value, sub, cls) => `<div class="kpi ${cls || ''}"><span>${esc(label)}</span><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  /* ¿hay datos de ventas listos? si no, deja un mensaje en el contenedor */
  function gate(host) {
    if (!S.configured) { host.innerHTML = '<p class="empty">Conecta Supabase para usar esta sección.</p>'; return false; }
    if (S.getError()) { host.innerHTML = `<p class="empty">${esc(S.getError())}</p>`; return false; }
    if (!S.isLoaded()) { host.innerHTML = '<p class="empty">Cargando ventas…</p>'; return false; }
    return true;
  }
  function needV2(host) {
    if (S.isV2()) return false;
    host.innerHTML = '<p class="empty">Falta ejecutar <b>supabase-migracion-v2.sql</b> en Supabase (SQL Editor) para usar esta sección.</p>';
    return true;
  }

  /* resumen por método de pago / banco */
  function mix(list) {
    const m = { n: list.length, total: 0, efectivo: { monto: 0, n: 0 }, transf: { monto: 0, n: 0 }, sin: { monto: 0, n: 0 }, bancos: {} };
    BANKS.forEach(b => { m.bancos[b] = { monto: 0, n: 0 }; });
    list.forEach(s => {
      const t = Number(s.total) || 0; m.total += t;
      if (s.metodo_pago === 'Efectivo') { m.efectivo.monto += t; m.efectivo.n++; }
      else if (s.metodo_pago === 'Transferencia') { m.transf.monto += t; m.transf.n++; const b = m.bancos[s.banco]; if (b) { b.monto += t; b.n++; } }
      else { m.sin.monto += t; m.sin.n++; }
    });
    return m;
  }
  function mixRows(m, banks) {                                   // banks: 'all' | 'used' | false
    const row = (l, v, n, cls) => `<div class="crow ${cls || ''}"><span>${l}${n != null ? ` <small>(${num(n)})</small>` : ''}</span><b>${money(v)}</b></div>`;
    let h = row('💵 Efectivo', m.efectivo.monto, m.efectivo.n) + row('🏦 Transferencias', m.transf.monto, m.transf.n);
    if (banks) BANKS.forEach(b => { if (banks === 'all' || m.bancos[b].n) h += row(b, m.bancos[b].monto, m.bancos[b].n, 'crow--sub'); });
    if (m.sin.n) h += row('Sin método de pago registrado (ventas anteriores a esta función)', m.sin.monto, m.sin.n, 'crow--warn');
    return h + row('Total vendido', m.total, m.n, 'crow--tot');
  }

  /* =========================================================
     DASHBOARD: periodo 7/30 días, comparación, método y banco
     ========================================================= */
  let dashDays = 7;
  function delta(c, p, fmt) {
    if (!p) return c ? 'Sin ventas en el periodo anterior' : 'Sin datos en ambos periodos';
    const d = (c - p) / p * 100;
    return `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}%</span> vs periodo anterior (${fmt(p)})`;
  }
  function donut2(parts, centerN, centerT) {
    const total = parts.reduce((s, p) => s + p.value, 0);
    if (!total) return '<p class="empty">Sin ventas en este periodo.</p>';
    let acc = 0; const R = 15.9155;
    const segs = parts.filter(p => p.value > 0).map(p => { const pc = p.value / total * 100; const x = `<circle r="${R}" cx="21" cy="21" fill="transparent" stroke="${p.color}" stroke-width="6" stroke-dasharray="${pc} ${100 - pc}" stroke-dashoffset="${25 - acc}"></circle>`; acc += pc; return x; }).join('');
    return `<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="Ventas por método de pago">${segs}<text x="21" y="20.5" text-anchor="middle" class="d-n">${num(centerN)}</text><text x="21" y="26" text-anchor="middle" class="d-t">${esc(centerT)}</text></svg>
      <ul>${parts.map(p => `<li><i style="background:${p.color}"></i>${esc(p.label)} <b>${money(p.value)}</b> <small>(${num(p.n)} · ${(p.value / total * 100).toFixed(0)}%)</small></li>`).join('')}</ul></div>`;
  }
  function pairBars(cur, prev, labels, titles) {
    const max = Math.max(1, ...cur, ...prev), h = (v) => Math.max(v ? 3 : 0, v / max * 100);
    return `<div class="vb vb--dense">${cur.map((v, i) => `<div class="vb__col" title="${esc(titles[i])}: ${money(v)} · periodo anterior: ${money(prev[i])}"><div class="vb__bar vb__pair"><span class="prev" style="height:${h(prev[i])}%"></span><span class="cur" style="height:${h(v)}%"></span></div><small>${esc(labels[i])}</small></div>`).join('')}</div>
      <p class="legend"><i class="cur"></i> Periodo actual <i class="prev"></i> Periodo anterior</p>`;
  }
  function renderDash() {
    const host = $('dashExtra'); if (!host) return;
    if (!S.isLoaded()) { host.innerHTML = (S.configured && !S.getError()) ? '<p class="empty">Cargando ventas…</p>' : ''; return; }
    const N = dashDays, end = today(), from = addDays(end, -(N - 1)), pFrom = addDays(from, -N), pTo = addDays(from, -1);
    const ok = S.okSales();
    const cur = ok.filter(s => s.fecha >= from && s.fecha <= end), prev = ok.filter(s => s.fecha >= pFrom && s.fecha <= pTo);
    const mc = mix(cur), mp = mix(prev), tk = (m) => m.n ? m.total / m.n : 0;
    const share = mc.total ? Math.round(mc.transf.monto / mc.total * 100) : 0;
    host.innerHTML = `
      <div class="rowhead"><h3 class="subh" style="margin:0">Resumen · últimos ${N} días</h3>
        <div class="seg seg--sm" id="dashSeg" role="group" aria-label="Periodo"><button type="button" data-d="7" class="${N === 7 ? 'on' : ''}">7 días</button><button type="button" data-d="30" class="${N === 30 ? 'on' : ''}">30 días</button></div></div>
      <div class="kpis">
        ${card('Ventas del periodo', money(mc.total), delta(mc.total, mp.total, money), 'kpi--hero')}
        ${card('N.º de ventas', num(mc.n), delta(mc.n, mp.n, num))}
        ${card('Ticket promedio', mc.n ? money(tk(mc)) : '—', delta(tk(mc), tk(mp), money))}
        ${card('Transferencias', money(mc.transf.monto), `${num(mc.transf.n)} operaciones · ${share}% de lo vendido`)}
      </div>
      <div class="grid-2">
        <div class="box"><h3>Ventas por método de pago</h3>${donut2([
          { label: 'Efectivo', value: mc.efectivo.monto, n: mc.efectivo.n, color: '#4ccd86' },
          { label: 'Transferencia', value: mc.transf.monto, n: mc.transf.n, color: '#7bb8ff' },
          { label: 'Sin dato', value: mc.sin.monto, n: mc.sin.n, color: '#7d7479' }], mc.n, 'ventas')}
          <p class="hint">Mismo periodo (${fmtDate(from)} al ${fmtDate(end)}). "Sin dato" = ventas hechas antes de existir el método de pago.</p></div>
        <div class="box"><h3>Transferencias por banco</h3>${mc.transf.n
          ? hbars(BANKS.map(b => ({ label: `${b} (${mc.bancos[b].n})`, value: mc.bancos[b].monto })), money) + `<p class="hint">Monto y número de transferencias de cada banco en el periodo.</p>`
          : '<p class="empty">No hay transferencias en este periodo.</p>'}</div>
      </div>`;
    // gráfico diario con comparación (reemplaza el de 14 días)
    const days = []; for (let i = 0; i < N; i++) days.push(addDays(from, i));
    const by = {}; ok.forEach(s => { by[s.fecha] = (by[s.fecha] || 0) + Number(s.total); });
    const labels = days.map((d, i) => (N <= 7 || i % 5 === 0 || i === N - 1) ? d.slice(8) : '');
    $('dashSalesTitle').textContent = `Ventas por día · últimos ${N} días vs ${N} anteriores`;
    $('dashSalesChart').innerHTML = pairBars(days.map(d => by[d] || 0), days.map(d => by[addDays(d, -N)] || 0), labels, days.map(fmtDate));
  }
  $('dashExtra').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) { dashDays = Number(b.dataset.d) === 30 ? 30 : 7; renderDash(); } });

  /* =========================================================
     VENTAS DE HOY / POR FECHA
     ========================================================= */
  let hoyDate = '', hoyFollow = true;                           // hoyFollow: mientras se mira "hoy", la fecha avanza sola al cambiar el día (hora de Honduras)
  function renderHoy() {
    if (hoyFollow) hoyDate = today();
    const d = hoyDate || (hoyDate = today()); $('hoyDate').value = d;
    const list = $('hoyList');
    if (!gate(list)) { $('hoyKpis').innerHTML = ''; $('hoyMix').hidden = true; return; }
    $('hoyMix').hidden = false;
    const day = S.getSales().filter(s => s.fecha === d), ok = day.filter(s => s.estado !== 'anulada'), m = mix(ok);
    const nul = day.length - ok.length;
    $('hoyKpis').innerHTML =
      card(d === today() ? 'Total de hoy' : 'Total del ' + fmtDate(d), money(m.total), '', 'kpi--hero') +
      card('Ventas', num(m.n), nul ? `${nul} anulada${nul === 1 ? '' : 's'} (no cuentan)` : '') +
      card('Ticket promedio', m.n ? money(m.total / m.n) : '—', 'Total ÷ número de ventas') +
      card('Transferencias', money(m.transf.monto), `${num(m.transf.n)} · Efectivo ${money(m.efectivo.monto)}`);
    $('hoyMix').innerHTML = `<h3>Cómo se pagó</h3>${mixRows(m, 'used')}`;
    list.innerHTML = day.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map(S.saleCardHTML).join('') || `<p class="empty">No hay ventas registradas el ${fmtDate(d)}.</p>`;
  }
  const setHoy = (d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { hoyDate = d; hoyFollow = (d === today()); renderHoy(); } };
  $('hoyPrev').addEventListener('click', () => setHoy(addDays(hoyDate || today(), -1)));
  $('hoyNext').addEventListener('click', () => setHoy(addDays(hoyDate || today(), 1)));
  $('hoyToday').addEventListener('click', () => setHoy(today()));
  $('hoyDate').addEventListener('change', (e) => setHoy(e.target.value));
  $('hoyReload').addEventListener('click', async () => { await S.loadSales(true); S.refresh(); });
  $('hoyList').addEventListener('click', S.saleActionHandler);
  /* Cambio de día automático (hora de Honduras) y datos frescos al abrir "Hoy" */
  let lastDay = today();
  async function dayWatch() {
    const t = today(); if (t === lastDay) return; lastDay = t;
    if (S.isLoaded()) await S.loadSales(true);
    S.refresh();
  }
  setInterval(dayWatch, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dayWatch(); });
  document.addEventListener('carland:pane', (e) => { if (e.detail === 'hoy' && S.isLoaded()) S.loadSales(true).then(() => { if (S.current() === 'hoy') S.refresh(); }); });

  /* =========================================================
     DOCUMENTOS IMPRIMIBLES (factura y reporte de caja)
     ========================================================= */
  let docEl = null;
  function ensureDoc() {
    if (docEl) return docEl;
    docEl = document.createElement('div'); docEl.id = 'docModal'; docEl.className = 'docmodal'; docEl.hidden = true;
    docEl.innerHTML = '<div class="doc-bar"><button type="button" class="btn primary" data-print>🖨 Imprimir / Guardar PDF</button><button type="button" class="btn" data-close>Cerrar</button></div><div class="doc-scroll"><div class="doc-sheet" id="docSheet"></div></div>';
    document.body.appendChild(docEl);
    docEl.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeDoc(); else if (e.target.closest('[data-print]')) printDoc(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !docEl.hidden) closeDoc(); });
    return docEl;
  }
  function showDoc(html) {
    ensureDoc(); $('docSheet').innerHTML = html; docEl.hidden = false;
    document.body.classList.add('print-doc', 'is-locked'); docEl.querySelector('.doc-scroll').scrollTop = 0;
  }
  function closeDoc() { if (!docEl) return; docEl.hidden = true; document.body.classList.remove('print-doc'); if ($('authGate').hidden) document.body.classList.remove('is-locked'); }
  const li = (v) => v ? `<p>${esc(v)}</p>` : '';
  const brandHTML = (e) => `<div class="doc-brand"><img src="assets/logo.png" alt="" onerror="this.style.display='none'"><div><h1>${esc(e.nombre_comercial || 'CARLAND.1601')}</h1>${li(e.razon_social)}${e.rtn ? `<p>RTN: ${esc(e.rtn)}</p>` : ''}${li(e.direccion)}${li([e.telefono, e.correo].filter(Boolean).join(' · '))}</div></div>`;

  /* Fotos de la factura: se toman de venta_items.producto_imagen (misma ruta que usa el catálogo) */
  const imgSrc = (f, i) => i.imagen || i.producto_imagen || (f._imgs && f._imgs[String(i.producto || '').trim().toLowerCase()]) || '';
  async function attachImgs(f) {
    if (!f || !f.venta_id || f._imgs) return f;
    try {
      const rows = await db('venta_items?venta_id=eq.' + encodeURIComponent(f.venta_id) + '&select=producto_nombre,producto_imagen');
      f._imgs = {}; (rows || []).forEach(r => { if (r.producto_imagen) f._imgs[String(r.producto_nombre || '').trim().toLowerCase()] = r.producto_imagen; });
    } catch (e) { f._imgs = {}; }
    return f;
  }
  const waitImgs = (root) => Promise.all([...root.querySelectorAll('img')].map(im => im.complete ? 0 : new Promise(r => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); setTimeout(r, 4000); })));
  async function printDoc() { const sh = $('docSheet'); if (sh) await waitImgs(sh); window.print(); }

  function invoiceHTML(f) {
    const e = f.emisor || {}, fiscal = !!String(e.cai || '').trim(), det = Array.isArray(f.detalle) ? f.detalle : [];
    const pago = f.metodo_pago ? f.metodo_pago + (f.banco ? ' · ' + f.banco : '') : 'Sin dato';
    return `<div class="inv-doc">${f.estado === 'anulada' ? '<div class="doc-void">ANULADA</div>' : ''}
      <div class="doc-head">${brandHTML(e)}
        <div class="doc-no"><h2>${fiscal ? 'FACTURA' : 'COMPROBANTE DE VENTA'}</h2><p class="doc-num">N.º ${esc(f.numero_fmt)}</p><p>Fecha: ${fmtDate(f.fecha)}</p></div></div>
      ${fiscal ? `<div class="doc-cai"><p>CAI: ${esc(e.cai)}</p>${(e.rango_desde || e.rango_hasta) ? `<p>Rango autorizado: ${esc(e.rango_desde)} al ${esc(e.rango_hasta)}</p>` : ''}${e.fecha_limite ? `<p>Fecha límite de emisión: ${fmtDate(e.fecha_limite)}</p>` : ''}</div>` : ''}
      <div class="doc-cli"><p><b>Cliente:</b> ${esc(f.cliente_nombre)}</p>${f.cliente_telefono === '9999-9999' && /^consumidor final$/i.test(String(f.cliente_nombre || '').trim()) ? '' : `<p><b>Teléfono:</b> ${esc(f.cliente_telefono)}</p>`}</div>
      <div class="doc-items"><div class="doc-row has-img doc-th"><span>Foto</span><span>Descripción</span><span>Cant.</span><span>Precio</span><span>Subtotal</span></div>
        ${det.map(i => { const im = imgSrc(f, i); return `<div class="doc-row has-img"><span>${im ? `<img class="doc-img" src="${esc(im)}" alt="" loading="eager" decoding="sync" onerror="this.style.visibility='hidden'">` : ''}</span><span>${esc(i.producto)}</span><span>${num(i.cantidad)}</span><span>${money(i.precio)}</span><span>${money(i.subtotal)}</span></div>`; }).join('')}</div>
      <div class="doc-total"><span>TOTAL</span><b>${money(f.total)}</b></div>
      <p class="doc-pay"><b>Forma de pago:</b> ${esc(pago)}${f.referencia_pago ? ` · Ref.: ${esc(f.referencia_pago)}` : ''}</p>
      ${e.pie ? `<p class="doc-foot">${esc(e.pie)}</p>` : ''}
      ${fiscal ? '' : '<p class="doc-note">Documento sin validez fiscal: los datos fiscales (RTN / CAI / rango autorizado) todavía no están configurados.</p>'}</div>`;
  }
  const showInvoice = async (f) => { await attachImgs(f); showDoc(invoiceHTML(f)); };

  function cierreHTML(c) {
    const m = closingMix(c), e = fcfg || {};
    const kv = (k, v, cls) => `<div class="doc-kv ${cls || ''}"><span>${k}</span><b>${v}</b></div>`;
    const dif = Number(c.diferencia), difTxt = dif > 0 ? 'Sobrante' : dif < 0 ? 'Faltante' : 'Cuadra';
    return `<div class="inv-doc"><div class="doc-head">${brandHTML({ nombre_comercial: e.nombre_comercial })}<div class="doc-no"><h2>CIERRE DE CAJA</h2><p class="doc-num">${fmtDate(c.fecha)}</p><p>Ventas: ${num(c.ventas_n)}</p></div></div>
      <h3 class="doc-h3">Ventas del día</h3>
      ${kv(`Efectivo (${num(m.efectivo.n)})`, money(m.efectivo.monto))}${kv(`Transferencias (${num(m.transf.n)})`, money(m.transf.monto))}
      ${BANKS.map(b => kv('&nbsp;&nbsp;↳ ' + b + ` (${num(m.bancos[b].n)})`, money(m.bancos[b].monto), 'doc-sub')).join('')}
      ${m.sin.n ? kv(`Sin método de pago (${num(m.sin.n)})`, money(m.sin.monto)) : ''}${kv('Total vendido', money(m.total), 'doc-strong')}
      <h3 class="doc-h3">Efectivo en caja</h3>
      ${kv('Fondo inicial', money(c.fondo_inicial))}${kv('Efectivo esperado (fondo + ventas en efectivo)', money(c.efectivo_esperado))}${kv('Efectivo contado', money(c.efectivo_contado))}${kv(difTxt, money(Math.abs(dif)), 'doc-strong')}
      ${c.notas ? `<h3 class="doc-h3">Notas</h3><p>${esc(c.notas)}</p>` : ''}
      <p class="doc-pay">Cerrado por: ${esc(c.cerrado_por || '—')} · ${esc(String(c.created_at || '').slice(0, 16).replace('T', ' '))}</p>
      <div class="doc-sign"><div>Entrega</div><div>Revisa</div></div></div>`;
  }

  /* =========================================================
     FACTURAS
     ========================================================= */
  let fcfg = null, facturas = [], factErr = '', factLoaded = false, factP = null;
  function loadFacturas(force) {
    if (factP) return factP;
    if (factLoaded && !force) return Promise.resolve();
    factP = (async () => {
      factErr = '';
      try {
        const [c, f] = await Promise.all([db('factura_config?id=eq.1&select=*'), db('facturas?select=id,numero,numero_fmt,fecha,cliente_nombre,total,metodo_pago,banco,estado,venta_id&order=numero.desc&limit=500')]);
        fcfg = (c && c[0]) || null; facturas = f || []; factLoaded = true;
      } catch (e) { factErr = e.message; factLoaded = false; }
    })().finally(() => { factP = null; });
    return factP;
  }
  async function createInvoice(ventaId) {
    let f = await db('rpc/crear_factura', { method: 'POST', body: { p_venta_id: ventaId } });
    if (Array.isArray(f)) f = f[0];
    if (!f || !f.id) throw new Error('respuesta vacía');
    factLoaded = false;
    return f;
  }
  async function newInvoiceForSale(ventaId) {
    const s = S.getSales().find(x => x.id === ventaId); if (!s) return;
    if (!confirm(`¿Generar la factura de ${s.cliente_nombre} por ${money(s.total)}?\n\nSe le asignará el siguiente número correlativo y no se puede borrar (solo anular la venta).`)) return;
    try { const f = await createInvoice(ventaId); await S.loadSales(true); S.refresh(); A.toast('Factura ' + f.numero_fmt + ' generada ✔', 'ok'); showInvoice(f); }
    catch (e) { A.toast(e.message, 'err'); }
  }
  async function viewInvoice(filter) {
    try { const rows = await db('facturas?' + filter + '&select=*'); if (!rows || !rows[0]) throw new Error('No se encontró la factura.'); if (!fcfg && !factLoaded) loadFacturas(); await showInvoice(rows[0]); }
    catch (e) { A.toast(e.message, 'err'); }
  }
  const viewInvoiceBySale = (id) => viewInvoice('venta_id=eq.' + encodeURIComponent(id));

  const CFG_FIELDS = [
    ['nombre_comercial', 'Nombre comercial', 80], ['razon_social', 'Razón social', 120], ['rtn', 'RTN', 30], ['cai', 'CAI', 60],
    ['rango_desde', 'Rango autorizado: desde', 40], ['rango_hasta', 'Rango autorizado: hasta', 40], ['fecha_limite', 'Fecha límite de emisión', 'date'],
    ['direccion', 'Dirección', 200], ['telefono', 'Teléfono', 40], ['correo', 'Correo', 120], ['prefijo', 'Prefijo del número (opcional)', 20], ['pie', 'Texto al pie (opcional)', 300]];
  function renderFacturas() {
    const cfgHost = $('fCfg'), list = $('fList');
    if (!S.configured) { cfgHost.innerHTML = list.innerHTML = '<p class="empty">Conecta Supabase para usar esta sección.</p>'; return; }
    if (needV2(cfgHost)) { list.innerHTML = ''; return; }
    if (!factLoaded) {
      if (factErr) { cfgHost.innerHTML = `<p class="empty">${esc(factErr)}</p>`; list.innerHTML = ''; return; }
      cfgHost.innerHTML = list.innerHTML = '<p class="empty">Cargando…</p>';
      loadFacturas().then(() => { if (S.current() === 'facturas') renderFacturas(); });
      return;
    }
    const c = fcfg || {};
    const missing = ['rtn', 'cai', 'rango_desde', 'rango_hasta'].filter(k => !String(c[k] || '').trim());
    cfgHost.innerHTML = `${missing.length ? '<p class="notice"><b>Faltan datos fiscales (RTN, CAI y/o rango).</b> Mientras el CAI esté vacío, lo que se imprime se llama <b>"Comprobante de venta"</b> y dice que no tiene validez fiscal. Escribe aquí solo los datos que te autorizó la autoridad tributaria; el sistema no inventa ninguno.</p>' : ''}
      <div class="cfgform">${CFG_FIELDS.map(([k, l, max]) => `<div class="field"><label for="fc_${k}">${l}</label><input id="fc_${k}" data-k="${k}" ${max === 'date' ? 'type="date"' : `maxlength="${max}"`} value="${esc(c[k] || '')}" autocomplete="off"></div>`).join('')}</div>
      <p class="hint">Los cambios valen para las facturas NUEVAS. Las ya emitidas conservan los datos con los que salieron.</p>
      <div class="status" id="fcStatus" role="status"></div><div class="row-btns"><button type="button" class="btn primary" id="fcSave">Guardar datos de factura</button></div>`;
    list.innerHTML = facturas.length ? facturas.map(f => `<div class="frow${f.estado === 'anulada' ? ' frow--void' : ''}" data-fid="${esc(f.id)}"><b class="frow__n">${esc(f.numero_fmt)}</b><span class="frow__c">${esc(f.cliente_nombre)}<small>${fmtDate(f.fecha)} · ${esc(f.metodo_pago ? f.metodo_pago + (f.banco ? ' · ' + f.banco : '') : 'Sin dato')}</small></span><span class="sale__t">${money(f.total)}</span>${f.estado === 'anulada' ? '<span class="badge badge--out">Anulada</span>' : ''}<button type="button" class="btn sm" data-fv>Ver / imprimir</button></div>`).join('') : '<p class="empty">Todavía no se ha emitido ninguna factura.</p>';
  }
  $('fCfg').addEventListener('click', async (e) => {
    if (!e.target.closest('#fcSave')) return;
    const st = $('fcStatus'), btn = e.target.closest('#fcSave'); st.textContent = '';
    const body = { updated_at: new Date().toISOString() };
    CFG_FIELDS.forEach(([k, , max]) => { const v = ($('fc_' + k).value || '').trim(); body[k] = max === 'date' ? (v || null) : v; });
    if (!body.nombre_comercial) { st.textContent = '⚠ El nombre comercial no puede quedar vacío.'; return; }
    if (body.fecha_limite && !/^\d{4}-\d{2}-\d{2}$/.test(body.fecha_limite)) { st.textContent = '⚠ Fecha límite inválida.'; return; }
    btn.disabled = true;
    try { const r = await db('factura_config?id=eq.1', { method: 'PATCH', prefer: 'return=representation', body }); if (!r || !r[0]) throw new Error('No se pudo guardar (¿ejecutaste la migración v2?).'); fcfg = r[0]; A.toast('Datos de factura guardados ✔', 'ok'); renderFacturas(); }
    catch (err) { st.textContent = '⚠ ' + err.message; btn.disabled = false; }
  });
  $('fList').addEventListener('click', (e) => { const r = e.target.closest('[data-fid]'); if (r && e.target.closest('[data-fv]')) viewInvoice('id=eq.' + encodeURIComponent(r.dataset.fid)); });
  $('fReload').addEventListener('click', async () => { factLoaded = false; factErr = ''; renderFacturas(); });

  /* =========================================================
     CIERRE DE CAJA
     ========================================================= */
  let cajaDate = '', closings = [], closingsLoaded = false, closingsErr = '', closingsP = null, cajaM = null;
  let draft = { fondo: '0', contado: '', notas: '' };
  function loadClosings(force) {
    if (closingsP) return closingsP;
    if (closingsLoaded && !force) return Promise.resolve();
    closingsP = (async () => {
      closingsErr = '';
      try { closings = (await db('cierres_caja?select=*&order=fecha.desc&limit=500')) || []; closingsLoaded = true; }
      catch (e) { closingsErr = e.message; closingsLoaded = false; }
    })().finally(() => { closingsP = null; });
    return closingsP;
  }
  function closingMix(c) {
    const b = c.por_banco || {}, m = { n: c.ventas_n, total: Number(c.total_vendido), efectivo: { monto: Number(c.efectivo_ventas), n: c.efectivo_n }, transf: { monto: Number(c.transferencias_total), n: c.transferencias_n }, sin: { monto: Number(c.sin_dato_total), n: c.sin_dato_n }, bancos: {} };
    BANKS.forEach(k => { m.bancos[k] = { monto: Number((b[k] || {}).monto || 0), n: Number((b[k] || {}).n || 0) }; });
    return m;
  }
  function diffText(d) { return d > 0 ? ['Sobrante', 'up'] : d < 0 ? ['Faltante', 'down'] : ['Cuadra ✔', 'up']; }
  function renderCaja() {
    const d = cajaDate || (cajaDate = today()); $('cajaDate').value = d;
    const body = $('cajaBody'), list = $('cajaList');
    if (!gate(body)) { list.innerHTML = ''; return; }
    if (needV2(body)) { list.innerHTML = ''; return; }
    if (!closingsLoaded) {
      if (closingsErr) { body.innerHTML = `<p class="empty">${esc(closingsErr)}</p>`; list.innerHTML = ''; return; }
      body.innerHTML = '<p class="empty">Cargando cierres…</p>'; list.innerHTML = '';
      loadClosings().then(() => { if (S.current() === 'caja') renderCaja(); });
      return;
    }
    if (!fcfg && !factLoaded && !factErr) loadFacturas();           // para el nombre del negocio en el reporte
    cajaM = mix(S.getSales().filter(s => s.fecha === d && s.estado !== 'anulada'));
    const ex = closings.find(c => c.fecha === d);
    body.innerHTML = ex ? lockedHTML(ex, cajaM) : formHTML(d, cajaM);
    if (!ex) updateDiff();
    list.innerHTML = closings.length ? closings.map(c => { const [t, cls] = diffText(Number(c.diferencia)); return `<div class="frow" data-cid="${esc(c.id)}"><b class="frow__n">${fmtDate(c.fecha)}</b><span class="frow__c">Vendido ${money(c.total_vendido)}<small>Esperado ${money(c.efectivo_esperado)} · Contado ${money(c.efectivo_contado)}</small></span><span class="${cls}"><b>${t} ${Number(c.diferencia) ? money(Math.abs(c.diferencia)) : ''}</b></span><button type="button" class="btn sm" data-cv>Reporte</button></div>`; }).join('') : '<p class="empty">Todavía no hay cierres guardados.</p>';
  }
  function formHTML(d, m) {
    const future = d > today();
    return `<div class="box"><h3>Resumen del ${fmtDate(d)}</h3>${mixRows(m, 'all')}${m.n ? '' : '<p class="hint">No hay ventas registradas ese día.</p>'}</div>
      <div class="box" style="margin-top:14px"><h3>Conteo de efectivo</h3>
        <div class="grid2"><div class="field"><label for="cjFondo">Fondo inicial en caja (opcional)</label><input id="cjFondo" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(draft.fondo)}"></div>
          <div class="field"><label for="cjContado">Efectivo contado *</label><input id="cjContado" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${esc(draft.contado)}"></div></div>
        <div class="crow"><span>Efectivo esperado <small>(fondo + ventas en efectivo)</small></span><b id="cjEsp">—</b></div>
        <div class="crow crow--tot"><span id="cjDiffLbl">Diferencia</span><b id="cjDiff">—</b></div>
        <div class="field" style="margin-top:12px"><label for="cjNotas">Notas (opcional)</label><textarea id="cjNotas" rows="3" maxlength="500">${esc(draft.notas)}</textarea></div>
        <div class="status" id="cjStatus" role="status">${future ? '⚠ No se puede cerrar una fecha futura.' : ''}</div>
        <div class="row-btns"><button type="button" class="btn primary" id="cjClose"${future ? ' disabled' : ''}>Cerrar caja del ${fmtDate(d)}</button></div>
        <p class="hint">Cada fecha se cierra una sola vez. Al guardar, el cierre queda bloqueado (no se edita ni se borra desde el panel).</p></div>`;
  }
  function lockedHTML(ex, m) {
    const cm = closingMix(ex), [t, cls] = diffText(Number(ex.diferencia));
    const changed = r2(m.total) !== r2(ex.total_vendido) || m.n !== ex.ventas_n;
    return `<p class="notice notice--ok">🔒 <b>Caja cerrada</b> el ${esc(String(ex.created_at).slice(0, 10).split('-').reverse().join('/'))}${ex.cerrado_por ? ' por ' + esc(ex.cerrado_por) : ''}. No se puede cerrar dos veces la misma fecha.</p>
      ${changed ? `<p class="notice">⚠ Después del cierre cambió el registro de ventas de este día: ahora suman <b>${money(m.total)}</b> en ${num(m.n)} venta(s) y el cierre guardado dice <b>${money(ex.total_vendido)}</b> en ${num(ex.ventas_n)}.</p>` : ''}
      <div class="box"><h3>Resumen del ${fmtDate(ex.fecha)}</h3>${mixRows(cm, 'all')}</div>
      <div class="box" style="margin-top:14px"><h3>Efectivo</h3>
        <div class="crow"><span>Fondo inicial</span><b>${money(ex.fondo_inicial)}</b></div><div class="crow"><span>Efectivo esperado</span><b>${money(ex.efectivo_esperado)}</b></div><div class="crow"><span>Efectivo contado</span><b>${money(ex.efectivo_contado)}</b></div>
        <div class="crow crow--tot"><span>${t}</span><b class="${cls}">${Number(ex.diferencia) ? money(Math.abs(ex.diferencia)) : money(0)}</b></div>
        ${ex.notas ? `<p class="hint">Notas: ${esc(ex.notas)}</p>` : ''}
        <div class="row-btns"><button type="button" class="btn primary" data-cv-now>🖨 Reporte imprimible</button></div></div>`;
  }
  function updateDiff() {
    if (!$('cjEsp') || !cajaM) return;
    const fondo = Number($('cjFondo').value || 0), esp = r2((fondo >= 0 ? fondo : 0) + cajaM.efectivo.monto), raw = $('cjContado').value;
    $('cjEsp').textContent = money(esp);
    if (raw === '' || !(Number(raw) >= 0)) { $('cjDiff').textContent = '—'; $('cjDiff').className = ''; $('cjDiffLbl').textContent = 'Diferencia'; return; }
    const diff = r2(Number(raw) - esp), [t, cls] = diffText(diff);
    $('cjDiffLbl').textContent = t; $('cjDiff').textContent = diff ? money(Math.abs(diff)) : money(0); $('cjDiff').className = cls;
  }
  async function closeCash() {
    const st = $('cjStatus'), btn = $('cjClose'), d = cajaDate; st.textContent = '';
    if (d > today()) { st.textContent = '⚠ No se puede cerrar una fecha futura.'; return; }
    const fondo = Number($('cjFondo').value || 0), raw = $('cjContado').value;
    if (!(fondo >= 0)) { st.textContent = '⚠ El fondo inicial no puede ser negativo.'; return; }
    if (raw === '' || !(Number(raw) >= 0)) { st.textContent = '⚠ Escribe el efectivo contado (0 si no hay).'; return; }
    btn.disabled = true; st.textContent = 'Verificando…';
    try {
      await loadClosings(true);
      if (closings.some(c => c.fecha === d)) { renderCaja(); A.toast('Esa fecha ya estaba cerrada.', 'err'); return; }
      await S.loadSales(true);
      const m = mix(S.getSales().filter(s => s.fecha === d && s.estado !== 'anulada'));
      const ef = r2(m.efectivo.monto), tr = r2(m.transf.monto), sd = r2(m.sin.monto), total = r2(ef + tr + sd);
      const fi = r2(fondo), esp = r2(fi + ef), cont = r2(raw), diff = r2(cont - esp);
      if (!m.n && !confirm('No hay ventas registradas el ' + fmtDate(d) + '. ¿Cerrar la caja de todos modos?')) { st.textContent = ''; return; }
      if (!confirm(`¿Cerrar la caja del ${fmtDate(d)}?\n\nTotal vendido: ${money(total)}\nEfectivo esperado: ${money(esp)}\nEfectivo contado: ${money(cont)}\n${diff > 0 ? 'Sobrante' : diff < 0 ? 'Faltante' : 'Diferencia'}: ${money(Math.abs(diff))}\n\nUna vez cerrada NO se puede modificar.`)) { st.textContent = ''; return; }
      const por = {}; BANKS.forEach(b => { por[b] = { monto: r2(m.bancos[b].monto), n: m.bancos[b].n }; });
      await db('cierres_caja', { method: 'POST', prefer: 'return=representation', body: { fecha: d, ventas_n: m.n, efectivo_ventas: ef, efectivo_n: m.efectivo.n, transferencias_total: tr, transferencias_n: m.transf.n, por_banco: por, sin_dato_total: sd, sin_dato_n: m.sin.n, total_vendido: total, fondo_inicial: fi, efectivo_esperado: esp, efectivo_contado: cont, diferencia: diff, notas: $('cjNotas').value.trim() || null, cerrado_por: S.email() || null } });
      draft = { fondo: '0', contado: '', notas: '' };
      await loadClosings(true); A.toast('Caja cerrada ✔', 'ok'); renderCaja();
    } catch (e) { const s2 = $('cjStatus'); if (s2) s2.textContent = '⚠ ' + (/duplicate key|unique/i.test(e.message) ? 'Esa fecha ya tiene un cierre guardado.' : e.message); }
    finally { const b = $('cjClose'); if (b) b.disabled = false; }
  }
  $('cajaBody').addEventListener('input', (e) => { if (e.target.id === 'cjFondo') draft.fondo = e.target.value; else if (e.target.id === 'cjContado') draft.contado = e.target.value; else if (e.target.id === 'cjNotas') draft.notas = e.target.value; updateDiff(); });
  $('cajaBody').addEventListener('click', (e) => {
    if (e.target.closest('#cjClose')) closeCash();
    else if (e.target.closest('[data-cv-now]')) { const c = closings.find(x => x.fecha === cajaDate); if (c) showDoc(cierreHTML(c)); }
  });
  $('cajaList').addEventListener('click', (e) => { const r = e.target.closest('[data-cid]'); if (r && e.target.closest('[data-cv]')) { const c = closings.find(x => x.id === r.dataset.cid); if (c) showDoc(cierreHTML(c)); } });
  const setCaja = (d) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { cajaDate = d; renderCaja(); } };
  $('cajaPrev').addEventListener('click', () => setCaja(addDays(cajaDate || today(), -1)));
  $('cajaNext').addEventListener('click', () => setCaja(addDays(cajaDate || today(), 1)));
  $('cajaToday').addEventListener('click', () => setCaja(today()));
  $('cajaDate').addEventListener('change', (e) => setCaja(e.target.value));
  $('cajaReload').addEventListener('click', async () => { closingsLoaded = false; closingsErr = ''; await S.loadSales(true); S.refresh(); });

  /* =========================================================
     CLIENTES: ranking y frecuentes
     ========================================================= */
  const FREQ_MIN = 3, FREQ_DAYS = 180;
  function enrich(list) {
    const t = today();
    return list.map(c => { const recent = c.ventas.filter(s => daysBetween(s.fecha, t) <= FREQ_DAYS).length; return Object.assign({}, c, { ticket: c.compras ? c.total / c.compras : 0, dias: daysBetween(c.ultima, t), recent, freq: recent >= FREQ_MIN }); });
  }
  const ago = (d) => d === 0 ? 'hoy' : `hace ${d} día${d === 1 ? '' : 's'}`;
  const waBase = (tel) => 'https://wa.me/504' + String(tel).replace(/\D/g, '');
  function renderClients() {
    const q = norm($('cQ').value), qd = $('cQ').value.replace(/\D/g, ''), sort = $('cSort').value, onlyFreq = $('cFreq').checked;
    $('cRule').textContent = `Cliente frecuente ⭐ = ${FREQ_MIN} o más compras (sin anuladas) en los últimos ${FREQ_DAYS} días. El ticket promedio es el total comprado ÷ número de compras.`;
    if (!gate($('cList'))) { $('cSummary').innerHTML = ''; return; }
    let list = enrich(S.clientsFromSales()).filter(c => (!q || norm(c.nombre).includes(q) || (qd.length >= 3 && c.telefono.replace(/\D/g, '').includes(qd))) && (!onlyFreq || c.freq));
    const key = { total: (c) => c.total, compras: (c) => c.compras, ticket: (c) => c.ticket, ultima: (c) => -c.dias }[sort] || ((c) => c.total);
    list.sort((a, b) => key(b) - key(a) || b.total - a.total);
    const nf = list.filter(c => c.freq).length;
    $('cSummary').innerHTML = `<b>${num(list.length)}</b> cliente${list.length === 1 ? '' : 's'} · gastado en total <b>${money(list.reduce((s, c) => s + c.total, 0))}</b> · frecuentes <b>${num(nf)}</b>`;
    $('cList').innerHTML = list.map((c, i) => `
      <details class="sale"><summary><span class="rank">#${i + 1}</span>
        <span class="sale__c"><b>${esc(c.nombre)}${c.freq ? ' <span class="badge badge--star">⭐ Frecuente</span>' : ''}</b><small>${esc(c.telefono)} · última compra ${fmtDate(c.ultima)} (${ago(c.dias)})</small></span>
        <span class="sale__d">${num(c.compras)} compra${c.compras === 1 ? '' : 's'}</span><span class="sale__t">${money(c.total)}</span></summary>
        <div class="sale__b"><div class="stats"><span>Ticket promedio <b>${money(c.ticket)}</b></span><span>Compras en ${FREQ_DAYS} días <b>${num(c.recent)}</b></span></div>
          ${c.ventas.map(s => `<div class="hrow"><span>${fmtDate(s.fecha)}</span><span>${(s.venta_items || []).map(it => esc(it.producto_nombre) + ' ×' + it.cantidad).join(', ')}</span><b>${money(s.total)}</b></div>`).join('')}
          <a class="btn sm" href="${esc(waBase(c.telefono))}" target="_blank" rel="noopener">WhatsApp</a></div></details>`).join('') || '<p class="empty">Aún no hay clientes con estos filtros.</p>';
  }
  $('cSort').addEventListener('input', renderClients);
  $('cFreq').addEventListener('input', renderClients);

  /* =========================================================
     CLIENTES POTENCIALES
     ========================================================= */
  const AFIN = { 'Autos': ['Control Remoto', 'Rastras'], 'Control Remoto': ['Autos', 'Rastras'], 'Rastras': ['Autos', 'Control Remoto'], 'Motocicletas': ['Otros'], 'Otros': ['Motocicletas'] };
  function catalogIndex() {
    const byImg = new Map(), byName = new Map();
    prods().forEach(p => { if (p.imagen) byImg.set(p.imagen, p); byName.set(norm(p.nombre), p); });
    return { byImg, byName };
  }
  function itemGroup(i, idx) {
    if (GROUPS.includes(i.categoria)) return i.categoria;
    const p = idx.byImg.get(i.producto_imagen) || idx.byName.get(norm(i.producto_nombre));
    return p ? groupOf(p) : 'Otros';
  }
  function waLink(c, G, offer) {
    const names = offer.slice(0, 3).map(p => `${p.nombre} (${money(p.precio)})`), more = offer.length > 3 ? ` y ${offer.length - 3} más` : '';
    const text = `Hola ${String(c.nombre).split(' ')[0]}, te saludamos de CARLAND.1601. Llegaron ${G === 'Otros' ? 'productos nuevos' : 'nuevos modelos de ' + G}: ${names.join(', ')}${more}. ¿Te interesa que te reserve alguno?`;
    return waBase(c.telefono) + '?text=' + encodeURIComponent(text);
  }
  function renderPot() {
    const body = $('potBody'), crit = $('potCriteria');
    const inactive = clamp(parseInt($('potInactive').value, 10) || 60, 1, 3650), newDays = clamp(parseInt($('potNew').value, 10) || 45, 1, 3650);
    const all = prods(), withDate = all.filter(p => p.dateAdded && !isNaN(Date.parse(p.dateAdded))).length;
    crit.innerHTML = `<h3>Cómo se arma esta lista</h3><ol class="rules">
      <li><b>Cliente relacionado:</b> ya compró esa categoría o una afín. Afines: Autos ↔ Control Remoto ↔ Rastras; Motocicletas ↔ Otros (F1, Repisas y demás cuentan como "Otros").</li>
      <li><b>Entra a la lista si</b> lleva <b>${inactive} días o más sin comprar</b>, o es <b>frecuente</b> (${FREQ_MIN}+ compras en ${FREQ_DAYS} días).</li>
      <li><b>Qué se le ofrece:</b> productos <b>nuevos</b> de esa categoría (campo <code>dateAdded</code> con menos de ${newDays} días), con existencias y que <b>ese cliente aún no ha comprado</b>.</li>
      <li>Las ventas anuladas no cuentan. Solo <b>${num(withDate)} de ${num(all.length)}</b> productos tienen <code>dateAdded</code>; los demás no se consideran nuevos.</li></ol>`;
    if (!gate(body)) return;
    if (!all.length) { body.innerHTML = '<p class="empty">Cargando el catálogo…</p>'; return; }
    const idx = catalogIndex(), now = Date.now();
    const isNew = (p) => { const t = Date.parse(p.dateAdded); return !isNaN(t) && t <= now + 864e5 && now - t <= newDays * 864e5; };
    const avail = (p) => p.estado !== 'Agotado' && S.stockOf(p) !== 0;
    const newProds = all.filter(p => isNew(p) && avail(p));
    const info = enrich(S.clientsFromSales()).map(c => {
      const cats = {}, bought = new Set();
      c.ventas.forEach(s => (s.venta_items || []).forEach(it => { const g = itemGroup(it, idx); cats[g] = (cats[g] || 0) + it.cantidad; if (it.producto_imagen) bought.add(it.producto_imagen); bought.add(norm(it.producto_nombre)); }));
      return { c, cats, bought };
    });
    if (!info.length) { body.innerHTML = '<p class="empty">Aún no hay clientes con compras.</p>'; return; }
    body.innerHTML = GROUPS.map(G => {
      const offer = newProds.filter(p => groupOf(p) === G), rel = [G].concat(AFIN[G]);
      const rows = info.filter(x => rel.some(g => x.cats[g]) && (x.c.dias >= inactive || x.c.freq))
        .map(x => ({ x, off: offer.filter(p => !x.bought.has(p.imagen) && !x.bought.has(norm(p.nombre))) })).filter(r => r.off.length)
        .sort((a, b) => (b.x.c.freq - a.x.c.freq) || (b.x.c.total - a.x.c.total));
      const head = `<summary><b>${esc(G)}</b><span>${num(rows.length)} cliente${rows.length === 1 ? '' : 's'} · ${num(offer.length)} producto${offer.length === 1 ? '' : 's'} nuevo${offer.length === 1 ? '' : 's'}</span></summary>`;
      if (!offer.length) return `<details class="typeblock">${head}<p class="empty">No hay productos nuevos de ${esc(G)} en los últimos ${newDays} días, por eso no se sugiere ningún cliente.</p></details>`;
      return `<details class="typeblock"${rows.length ? ' open' : ''}>${head}
        <p class="hint">Nuevos: ${offer.map(p => esc(p.nombre) + ' (' + money(p.precio) + ')').join(' · ')}</p>
        ${rows.slice(0, 100).map(({ x, off }) => {
          const why = [x.c.dias >= inactive ? `Lleva ${x.c.dias} días sin comprar` : '', x.c.freq ? `Cliente frecuente (${x.c.recent} compras en ${FREQ_DAYS} días)` : ''].filter(Boolean).join(' · ');
          const bought = Object.keys(x.cats).map(g => `${g} ×${x.cats[g]}${g === G ? '' : ' (afín)'}`).join(', ');
          return `<div class="pot"><div class="pot__main"><b>${esc(x.c.nombre)}${x.c.freq ? ' <span class="badge badge--star">⭐ Frecuente</span>' : ''}</b>
            <small>${esc(x.c.telefono)} · última compra ${ago(x.c.dias)} · total ${money(x.c.total)}</small><small>Compró: ${esc(bought)}</small><small class="pot__why">${esc(why)}</small>
            <small>Ofrecer: ${off.slice(0, 3).map(p => esc(p.nombre)).join(', ')}${off.length > 3 ? ` y ${off.length - 3} más` : ''}</small></div>
            <a class="btn sm primary" href="${esc(waLink(x.c, G, off))}" target="_blank" rel="noopener">💬 WhatsApp</a></div>`;
        }).join('') || '<p class="empty">Ningún cliente cumple los criterios para esta categoría.</p>'}
        ${rows.length > 100 ? `<p class="hint">Se muestran los primeros 100 de ${rows.length}.</p>` : ''}</details>`;
    }).join('');
  }
  $('potInactive').addEventListener('input', renderPot);
  $('potNew').addEventListener('input', renderPot);
  $('potReload').addEventListener('click', async () => { await S.loadSales(true); await A.reloadProducts(); S.refresh(); });

  /* =========================================================
     EXPORTAR CSV (ventas filtradas del Historial)
     ========================================================= */
  function exportCsv(list) {
    if (!list.length) { A.toast('No hay ventas para exportar con esos filtros.', 'err'); return; }
    const H = ['Fecha', 'Cliente', 'Teléfono', 'Método de pago', 'Banco', 'Referencia', 'Total (L.)', 'Estado', 'Factura', 'Productos', 'Nota'];
    const cell = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = list.map(s => [s.fecha, s.cliente_nombre, s.cliente_telefono, payOf(s), s.banco || '', s.referencia_pago || '', Number(s.total).toFixed(2), s.estado, (invOf(s) || {}).numero_fmt || '', (s.venta_items || []).map(i => `${i.producto_nombre} x${i.cantidad} @${i.precio}`).join(' | '), s.nota || '']);
    const csv = '\ufeff' + [H].concat(rows).map(r => r.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `ventas-carland-${today()}.csv`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    A.toast(`CSV exportado (${list.length} ventas) ✔`, 'ok');
  }

  /* ---------- enlace con admin-panel.js ---------- */
  function render(pane) {
    if (pane === 'dashboard') renderDash();
    else if (pane === 'hoy') renderHoy();
    else if (pane === 'caja') renderCaja();
    else if (pane === 'facturas') renderFacturas();
    else if (pane === 'potenciales') renderPot();
  }
  window.CarlandExtra = { ready: true, render, renderClients, createInvoice, showInvoice, newInvoiceForSale, viewInvoiceBySale, exportCsv, showDoc, brandHTML };
  S.refresh();
  /* módulo de entregas y recordatorios (se carga solo; no hace falta tocar admin.html) */
  if (!window.CarlandEntrega) { const sc = document.createElement('script'); sc.src = 'admin-entregas.js?v=9'; document.body.appendChild(sc); }
})();
