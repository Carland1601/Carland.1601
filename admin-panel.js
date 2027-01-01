/* =========================================================
   CARLAND 1601 — PANEL DE VENTAS E INVENTARIO
   Dashboard, ventas, historial, clientes, inventario y analítica.
   v2: método de pago, factura, ventas diarias (los módulos nuevos están en admin-extra.js).
   · Existencias y precios: productos.js (vía la conexión de GitHub del admin).
   · Ventas y clientes: Supabase (REST directo, sin librerías), protegido con
     contraseña (Supabase Auth) y reglas de seguridad RLS.
   Todo se calcula con datos reales; nada está simulado.
   ========================================================= */
(function () {
  'use strict';
  const A = window.CarlandAdmin;
  if (!A) return;
  const $ = (id) => document.getElementById(id);
  const esc = A.esc;
  const money = (n) => 'L. ' + Number(n || 0).toLocaleString('es-HN', { maximumFractionDigits: 2 });
  const num = (n) => Number(n || 0).toLocaleString('es-HN');
  const CFG = window.CARLAND_DB || {};
  const CONFIGURED = !!(CFG.url && CFG.anonKey);
  // Normaliza: solo origen (https://xxxx.supabase.co), sin /rest/v1, sin barra final ni espacios
  const BASE = (function(){
    var u = String(CFG.url || '').trim().replace(/^["']|["']$/g, '');
    try { return new URL(u).origin; } catch(e) { return u.replace(/\/+$/, ''); }
  })();
  if (CFG.anonKey) CFG.anonKey = String(CFG.anonKey).trim();

  /* ---------- clasificación de productos (igual que la tienda) ---------- */
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  const CAT = { autos: 'Autos', auto: 'Autos', carro: 'Autos', carros: 'Autos', f1: 'Autos', toyota: 'Autos', camioneta: 'Autos', camionetas: 'Autos', deportivos: 'Autos', clasicos: 'Autos', pickup: 'Autos', jeep: 'Autos', suv: 'Autos',
    'autos rc': 'Control Remoto', 'control remoto': 'Control Remoto', rc: 'Control Remoto', 'radio control': 'Control Remoto', 'a control remoto': 'Control Remoto',
    motos: 'Motocicletas', moto: 'Motocicletas', motocicletas: 'Motocicletas', motocicleta: 'Motocicletas',
    rastras: 'Rastras', rastra: 'Rastras', cabezal: 'Rastras', cabezales: 'Rastras', trailer: 'Rastras', trailers: 'Rastras', tractocamion: 'Rastras', tractocamiones: 'Rastras', camion: 'Rastras', camiones: 'Rastras', mula: 'Rastras', mulas: 'Rastras' };
  // Misma clasificación que la tienda: solo Autos, Control Remoto, Motocicletas, Rastras y Otros
  function typeOf(p) {
    const k = norm(p.categoria), name = norm(p.nombre);
    if (CAT[k] === 'Control Remoto' || /(^|[^a-z0-9])rc([^a-z0-9]|$)|control remoto|radio control/.test(name)) return 'Control Remoto';
    if (CAT[k] === 'Rastras' || /rastra|cabezal|trailer|tractocami|(^|[^a-z0-9])mulas?([^a-z0-9]|$)/.test(name)) return 'Rastras';
    return CAT[k] || 'Otros';
  }
  window.CarlandCat = { typeOf: typeOf };
  const BANKS = ['BAC', 'OCCIDENTE', 'BAMPAIS', 'ATLÁNTIDA'];
  const GROUPS = ['Autos', 'Control Remoto', 'Motocicletas', 'Rastras', 'Otros'];
  function groupOf(p) { const t = typeOf(p); return GROUPS.includes(t) ? t : 'Otros'; }   // F1, Repisas, Maquinaria… => Otros
  const payOf = (s) => s.metodo_pago || 'Sin dato';
  const invOf = (s) => { const f = s.facturas; return Array.isArray(f) ? (f[0] || null) : (f || null); };
  /* existencias reales: número o null (sin control) */
  function stockOf(p) {
    if (!p) return null;
    if (p.estado === 'Agotado') return 0;
    if (p.stock === undefined || p.stock === null || p.stock === '') return null;
    const n = Number(p.stock);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }
  function level(n) {
    if (n === null) return { key: 'nodata', label: 'Sin dato', cls: 'nodata' };
    if (n === 0) return { key: 'out', label: 'Agotado', cls: 'out' };
    if (n <= 3) return { key: 'crit', label: 'Stock crítico', cls: 'crit' };
    if (n <= 5) return { key: 'low', label: 'Stock bajo', cls: 'low' };
    return { key: 'ok', label: 'Stock normal', cls: 'ok' };
  }
  const prods = () => (Array.isArray(A.products) ? A.products : []);
  const tracked = () => prods().filter(p => stockOf(p) !== null);
  const sameP = (a, b) => a && b && a.nombre === b.nombre && (a.imagen === b.imagen || (a.imagenes || []).includes(b.imagen) || (b.imagenes || []).includes(a.imagen));
  function setStockOn(p, n) {                                   // misma regla que el formulario del admin
    p.stock = n;
    if (n === 0) { p.estado = 'Agotado'; if (!p.fechaAgotado) p.fechaAgotado = A.isoHonduras(); }
    else { p.estado = 'Disponible'; delete p.fechaAgotado; }
  }
  function phoneNorm(v) {
    let d = String(v || '').replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('504')) d = d.slice(3);
    return /^[2389]\d{7}$/.test(d) ? d.slice(0, 4) + '-' + d.slice(4) : null;
  }
  const today = () => A.isoHonduras().slice(0, 10);
  function addDays(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function fmtDate(d) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; }
  const imgTag = (src, cls) => `<img class="${cls || 'pimg'}" src="${esc(src)}" alt="" loading="lazy" onerror="this.style.opacity=.25">`;

  /* =========================================================
     SESIÓN (Supabase Auth, correo + contraseña)
     ========================================================= */
  const SKEY = 'carland_sb_session';
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SKEY)); } catch (e) {}
  function saveSession(s) { session = s; try { s ? localStorage.setItem(SKEY, JSON.stringify(s)) : localStorage.removeItem(SKEY); } catch (e) {} }
  function toSession(j) {
    return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (Number(j.expires_in) || 3600), email: (j.user && j.user.email) || (session && session.email) || '' };
  }
  async function authCall(grant, body) {
    const r = await fetch(`${BASE}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: CFG.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = j.error_description || j.msg || j.message || '';
      throw new Error(/invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : (m || 'No se pudo iniciar sesión (' + r.status + ').'));
    }
    return toSession(j);
  }
  async function refresh() {
    if (!session || !session.refresh_token) throw new Error('Sesión vencida');
    saveSession(await authCall('refresh_token', { refresh_token: session.refresh_token }));
  }
  async function db(path, o) {
    o = o || {};
    if (!CONFIGURED) throw new Error('Falta configurar Supabase.');
    if (!session) throw new Error('Inicia sesión.');
    if (session.expires_at - 30 < Date.now() / 1000) { try { await refresh(); } catch (e) { showGate('Tu sesión venció. Entra de nuevo.'); throw new Error('Sesión vencida'); } }
    const go = () => fetch(`${BASE}/rest/v1/${path}`, {
      method: o.method || 'GET',
      headers: Object.assign({ apikey: CFG.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, o.prefer ? { Prefer: o.prefer } : {}),
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined
    });
    let r = await go();
    if (r.status === 401) { try { await refresh(); r = await go(); } catch (e) { showGate('Tu sesión venció. Entra de nuevo.'); throw new Error('Sesión vencida'); } }
    if (!r.ok) {
      let m = ''; try { const j = await r.json(); m = j.message || j.hint || ''; } catch (e) {}
      if (/schema cache|could not find|does not exist/i.test(m)) m = 'Falta ejecutar la migración en Supabase (SQL Editor): primero supabase-schema.sql (si es la primera vez) y luego supabase-migracion-v2.sql. Detalle: ' + m;
      throw new Error(m || 'Error de base de datos (' + r.status + ').');
    }
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }

  function showGate(msg) {
    const g = $('authGate'); if (!g) return;
    g.hidden = false; document.body.classList.add('is-locked');
    $('authMsg').textContent = msg || '';
    setTimeout(() => { const f = $('authEmail'); if (f) f.focus(); }, 60);
  }
  function hideGate() { $('authGate').hidden = true; document.body.classList.remove('is-locked'); $('authPass').value = ''; }
  function updateWho() {
    const b = $('btnLogout'); if (!b) return;
    b.hidden = !(CONFIGURED && session);
    $('whoEmail').textContent = session && session.email ? session.email : '';
  }

  /* =========================================================
     DATOS: ventas (con sus productos)
     ========================================================= */
  let sales = [], salesLoaded = false, salesError = '', v2 = true;   // v2 = false => falta supabase-migracion-v2.sql
  async function fetchAllSales(sel) {
    let all = [], off = 0;
    for (let i = 0; i < 50; i++) {
      const page = await db(`ventas?select=${sel}&order=fecha.desc,created_at.desc&limit=1000&offset=${off}`);
      all = all.concat(page || []);
      if (!page || page.length < 1000) break;
      off += 1000;
    }
    return all;
  }
  async function loadSales(force) {
    if (!CONFIGURED || !session) return;
    if (salesLoaded && !force) return;
    salesError = '';
    try {
      try { sales = await fetchAllSales('*,venta_items(*),facturas(id,numero_fmt,estado)'); v2 = true; }
      catch (e) {
        if (!/migraci/i.test(e.message)) throw e;                 // solo si falta la migración v2
        sales = await fetchAllSales('*,venta_items(*)'); v2 = false;
      }
      salesLoaded = true;
    } catch (e) { salesError = e.message; sales = []; salesLoaded = false; }
  }
  const okSales = () => sales.filter(s => s.estado !== 'anulada');
  function clientsFromSales() {
    const m = new Map();
    okSales().slice().reverse().forEach(s => {                   // de la más antigua a la más reciente
      const k = s.cliente_telefono;
      let c = m.get(k);
      if (!c) { c = { nombre: s.cliente_nombre, telefono: k, compras: 0, total: 0, ultima: '', ventas: [] }; m.set(k, c); }
      c.nombre = s.cliente_nombre; c.compras++; c.total += Number(s.total); c.ultima = s.fecha; c.ventas.unshift(s);
    });
    return [...m.values()].sort((a, b) => b.total - a.total);
  }

  /* =========================================================
     GRÁFICOS (SVG / CSS, sin librerías)
     ========================================================= */
  function hbars(rows, fmt) {
    const max = Math.max(1, ...rows.map(r => r.value));
    return `<div class="hb">${rows.map(r => `
      <div class="hb__row"><div class="hb__lab" title="${esc(r.label)}">${esc(r.label)}</div>
        <div class="hb__bar"><span style="width:${Math.max(r.value ? 3 : 0, r.value / max * 100)}%;${r.color ? 'background:' + r.color : ''}"></span></div>
        <div class="hb__val">${fmt ? fmt(r.value) : num(r.value)}</div></div>`).join('')}</div>`;
  }
  function donut(parts) {
    const total = parts.reduce((s, p) => s + p.value, 0);
    if (!total) return '<p class="empty">Sin datos.</p>';
    let acc = 0; const R = 15.9155;
    const segs = parts.filter(p => p.value > 0).map(p => {
      const pct = p.value / total * 100;
      const s = `<circle r="${R}" cx="21" cy="21" fill="transparent" stroke="${p.color}" stroke-width="6" stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${25 - acc}"></circle>`;
      acc += pct; return s;
    }).join('');
    return `<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="Distribución">${segs}<text x="21" y="20.5" text-anchor="middle" class="d-n">${num(total)}</text><text x="21" y="26" text-anchor="middle" class="d-t">productos</text></svg>
      <ul>${parts.map(p => `<li><i style="background:${p.color}"></i>${esc(p.label)} <b>${num(p.value)}</b></li>`).join('')}</ul></div>`;
  }
  function vbars(rows, fmt) {
    const max = Math.max(1, ...rows.map(r => r.value));
    return `<div class="vb">${rows.map(r => `<div class="vb__col" title="${esc(r.label)}: ${fmt ? fmt(r.value) : r.value}"><div class="vb__bar"><span style="height:${Math.max(r.value ? 4 : 0, r.value / max * 100)}%"></span></div><small>${esc(r.short || r.label)}</small></div>`).join('')}</div>`;
  }
  const COLORS = { out: '#ff6b6b', crit: '#ff9a4d', low: '#e0c14a', ok: '#4ccd86', nodata: '#7d7479' };
  const TYPE_COLORS = ['#e07a80', '#c9575f', '#ff9a4d', '#e0c14a', '#7bb8ff', '#b68cff', '#4ccd86', '#9aa0a6'];

  /* =========================================================
     DASHBOARD
     ========================================================= */
  function inventoryStats() {
    const list = prods();
    let units = 0, value = 0, out = 0, crit = 0, low = 0, ok = 0, nodata = 0;
    list.forEach(p => {
      const n = stockOf(p), L = level(n);
      if (L.key === 'out') out++; else if (L.key === 'crit') crit++; else if (L.key === 'low') low++; else if (L.key === 'ok') ok++; else nodata++;
      if (n) { units += n; value += n * Number(p.precio || 0); }
    });
    return { count: list.length, units, value, out, crit, low, ok, nodata };
  }
  function card(label, value, sub, cls) { return `<div class="kpi ${cls || ''}"><span>${esc(label)}</span><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`; }
  function renderDashboard() {
    const st = inventoryStats(), ss = okSales();
    const totalSales = ss.reduce((s, x) => s + Number(x.total), 0);
    const clientsN = new Set(ss.map(s => s.cliente_telefono)).size;
    const noSales = !CONFIGURED ? 'Conecta Supabase' : (salesError ? 'Error' : '');
    const m = today().slice(0, 7);
    const monthSales = ss.filter(s => (s.fecha || '').startsWith(m)).reduce((s, x) => s + Number(x.total), 0);
    $('dashKpis').innerHTML =
      card('Ventas totales', noSales ? `<em>${noSales}</em>` : money(totalSales), noSales ? '' : `${num(ss.length)} venta${ss.length === 1 ? '' : 's'} · este mes ${money(monthSales)}`, 'kpi--hero') +
      card('Unidades en bodega', num(st.units), st.nodata ? `${num(st.nodata)} producto${st.nodata === 1 ? '' : 's'} sin existencias registradas` : 'Todos con existencias registradas') +
      card('Valor del inventario', money(st.value), 'Precio × existencias de lo disponible') +
      card('Productos registrados', num(st.count), `${num(st.ok + st.low + st.crit + st.nodata)} disponibles`) +
      card('Clientes', noSales ? `<em>${noSales}</em>` : num(clientsN), noSales ? '' : 'Con al menos una compra') +
      card('Agotados', num(st.out), 'Sin unidades', st.out ? 'kpi--bad' : '') +
      card('Stock crítico (1–3)', num(st.crit), 'Reponer pronto', st.crit ? 'kpi--warn' : '') +
      card('Stock bajo (4–5)', num(st.low), 'Vigilar', st.low ? 'kpi--low' : '');
    // ventas últimos 14 días
    const days = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - 6 * 3600e3 - i * 864e5).toISOString().slice(0, 10); days.push(d); }
    const byDay = {}; ss.forEach(s => { byDay[s.fecha] = (byDay[s.fecha] || 0) + Number(s.total); });
    $('dashSalesChart').innerHTML = CONFIGURED && session && !salesError
      ? vbars(days.map(d => ({ label: fmtDate(d), short: d.slice(8), value: byDay[d] || 0 })), money) + `<p class="hint">Ventas por día · últimos 14 días</p>`
      : `<p class="empty">${esc(salesError || 'Conecta Supabase para ver las ventas.')}</p>`;
    // más vendidos
    const sold = {};
    ss.forEach(s => (s.venta_items || []).forEach(i => { const k = i.producto_nombre + '|' + i.producto_imagen; (sold[k] = sold[k] || { n: i.producto_nombre, img: i.producto_imagen, q: 0, t: 0 }); sold[k].q += i.cantidad; sold[k].t += Number(i.subtotal); }));
    const top = Object.values(sold).sort((a, b) => b.q - a.q).slice(0, 6);
    $('dashTop').innerHTML = top.length ? top.map(t => `<div class="mini">${imgTag(t.img)}<div><b>${esc(t.n)}</b><small>${num(t.q)} vendidas · ${money(t.t)}</small></div></div>`).join('') : '<p class="empty">Aún no hay ventas registradas.</p>';
    // alertas
    const alerts = prods().map(p => ({ p, n: stockOf(p) })).filter(x => x.n !== null && x.n <= 5).sort((a, b) => a.n - b.n).slice(0, 8);
    $('dashAlerts').innerHTML = alerts.length ? alerts.map(({ p, n }) => { const L = level(n); return `<div class="mini">${imgTag(p.imagen)}<div><b>${esc(p.nombre)}</b><small>${money(p.precio)}</small></div><span class="badge badge--${L.cls}">${n === 0 ? 'Agotado' : n + ' u.'}</span></div>`; }).join('') : '<p class="empty">Todo el inventario con existencias suficientes.</p>';
  }

  /* =========================================================
     INVENTARIO DE BODEGA
     ========================================================= */
  let invFilter = 'all', invQ = '';
  function renderInventory() {
    const st = inventoryStats();
    const chips = [['all', 'Todos', st.count], ['out', 'Agotado', st.out], ['crit', 'Crítico', st.crit], ['low', 'Bajo', st.low], ['ok', 'Normal', st.ok], ['nodata', 'Sin dato', st.nodata]];
    $('invChips').innerHTML = chips.map(([k, l, n]) => `<button type="button" class="chip${invFilter === k ? ' on' : ''}" data-f="${k}">${l} <b>${n}</b></button>`).join('');
    let rows = prods().map(p => ({ p, n: stockOf(p) }));
    if (invFilter !== 'all') rows = rows.filter(r => level(r.n).key === invFilter);
    if (invQ) rows = rows.filter(r => norm([r.p.nombre, r.p.marca, r.p.categoria].join(' ')).includes(invQ));
    rows.sort((a, b) => ((a.n === null ? 1e9 : a.n) - (b.n === null ? 1e9 : b.n)) || String(a.p.nombre).localeCompare(String(b.p.nombre)));
    $('invCount').textContent = `${rows.length} producto${rows.length === 1 ? '' : 's'} · ordenados de menos a más existencias (los que no tienen existencias registradas, al final)`;
    $('invList').innerHTML = rows.map(({ p, n }) => {
      const L = level(n), i = prods().indexOf(p);
      return `<div class="inv" data-i="${i}">
        ${imgTag(p.imagen)}
        <div class="inv__info"><b>${esc(p.nombre)}</b><small>${esc(typeOf(p))} · ${money(p.precio)}${n ? ' · valor ' + money(n * Number(p.precio || 0)) : ''}</small></div>
        <div class="inv__stock"><strong>${n === null ? '—' : num(n)}</strong><span class="badge badge--${L.cls}">${L.label}</span></div>
        <div class="inv__ctl"><input type="number" min="0" step="1" inputmode="numeric" placeholder="Cant." aria-label="Cantidad"><button class="btn sm" data-add>+ Entrada</button><button class="btn sm" data-set>Fijar</button></div>
      </div>`;
    }).join('') || '<p class="empty">No hay productos en este filtro.</p>';
    // valor de bodega
    const det = tracked().map(p => ({ p, n: stockOf(p) })).filter(x => x.n > 0).map(x => ({ ...x, v: x.n * Number(x.p.precio || 0) })).sort((a, b) => b.v - a.v);
    $('wh').innerHTML = `
      <div class="wh__tot"><div><span>Total de unidades</span><strong>${num(st.units)}</strong></div><div><span>Valor total de bodega</span><strong>${money(st.value)}</strong></div></div>
      <details class="wh__det"><summary>Ver el detalle (${det.length} producto${det.length === 1 ? '' : 's'})</summary>
        <table class="tbl"><thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Subtotal</th></tr></thead><tbody>
        ${det.map(d => `<tr><td>${esc(d.p.nombre)}</td><td>${num(d.n)}</td><td>${money(d.p.precio)}</td><td><b>${money(d.v)}</b></td></tr>`).join('')}
        </tbody><tfoot><tr><td>Total</td><td>${num(st.units)}</td><td></td><td><b>${money(st.value)}</b></td></tr></tfoot></table></details>`;
    $('invNoData').hidden = !st.nodata;
    $('invNoData').textContent = st.nodata ? `${st.nodata} producto${st.nodata === 1 ? '' : 's'} no tiene${st.nodata === 1 ? '' : 'n'} existencias registradas y no se cuentan en las unidades ni en el valor de bodega. Escribe la cantidad y pulsa "Fijar" (o edita el producto) para incluirlos.` : '';
  }
  async function changeStock(i, mode, qty) {
    const p = prods()[i]; if (!p) return;
    if (!A.hasToken()) { A.toast('Primero configura la conexión con GitHub (⚙ Conexión).', 'err'); return; }
    if (!Number.isInteger(qty) || qty < 0 || (mode === 'add' && qty < 1)) { A.toast('Escribe una cantidad entera válida.', 'err'); return; }
    try {
      const next = await A.commitChange(list => {
        const k = list.findIndex(x => sameP(x, p)); if (k < 0) throw new Error('Ese producto ya no existe. Recarga la lista.');
        const cur = stockOf(list[k]) || 0;
        setStockOn(list[k], mode === 'add' ? cur + qty : qty);
        return list;
      }, (mode === 'add' ? 'Admin: entrada de mercancía ' : 'Admin: existencias ') + p.nombre);
      A.setProducts(next);
      A.toast(mode === 'add' ? 'Entrada registrada ✔' : 'Existencias actualizadas ✔', 'ok');
    } catch (e) { A.toast(e.message, 'err'); }
  }

  /* =========================================================
     ANALÍTICA
     ========================================================= */
  function renderAnalytics() {
    const groups = {};
    prods().forEach(p => { const t = typeOf(p); (groups[t] = groups[t] || []).push(p); });
    const order = ['Autos', 'Motocicletas', 'Rastras', 'Control Remoto'];
    const types = Object.keys(groups).sort((a, b) => { const x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || a.localeCompare(b); });
    const unitsBy = t => groups[t].reduce((s, p) => s + (stockOf(p) || 0), 0);
    const avail = t => groups[t].filter(p => (stockOf(p) === null ? p.estado !== 'Agotado' : stockOf(p) > 0)).length;
    $('anUnits').innerHTML = hbars(types.map((t, i) => ({ label: t, value: unitsBy(t), color: TYPE_COLORS[i % TYPE_COLORS.length] })));
    $('anModels').innerHTML = hbars(types.map((t, i) => ({ label: t, value: avail(t), color: TYPE_COLORS[i % TYPE_COLORS.length] })), n => num(n) + ' mod.');
    const st = inventoryStats();
    $('anStatus').innerHTML = donut([{ label: 'Agotado', value: st.out, color: COLORS.out }, { label: 'Crítico (1–3)', value: st.crit, color: COLORS.crit }, { label: 'Bajo (4–5)', value: st.low, color: COLORS.low }, { label: 'Normal (>5)', value: st.ok, color: COLORS.ok }, { label: 'Sin dato', value: st.nodata, color: COLORS.nodata }]);
    $('anTypes').innerHTML = types.map(t => {
      const list = groups[t].slice().sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
      return `<details class="typeblock" ${t === types[0] ? 'open' : ''}><summary><b>${esc(t)}</b><span>${num(list.length)} modelos · ${num(unitsBy(t))} unidades</span></summary>
        <div class="pgrid">${list.map(p => { const n = stockOf(p), L = level(n); return `<div class="pcard">${imgTag(p.imagen, 'pcard__img')}<div class="pcard__b"><b>${esc(p.nombre)}</b><span>${money(p.precio)}</span><span class="badge badge--${L.cls}">${n === null ? 'Sin dato' : (n === 0 ? 'Agotado' : num(n) + ' en existencia')}</span></div></div>`; }).join('')}</div></details>`;
    }).join('') || '<p class="empty">No hay productos cargados.</p>';
  }

  /* =========================================================
     REGISTRAR VENTA
     ========================================================= */
  let lines = [];
  let payMethod = null;
  function renderPay() {
    document.querySelectorAll('#vPaySeg [data-pay]').forEach(b => { const on = b.dataset.pay === payMethod; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    $('vTransfer').hidden = payMethod !== 'Transferencia';
  }
  function resetPay() { payMethod = null; $('vBank').value = ''; $('vRef').value = ''; $('vInvoice').checked = false; renderPay(); }
  function renderPicker() {
    const q = norm($('vSearch').value);
    const list = prods().filter(p => p.estado !== 'Agotado' && stockOf(p) !== 0 && (!q || norm([p.nombre, p.marca, p.categoria].join(' ')).includes(q))).slice(0, 40);
    $('vPick').innerHTML = list.map(p => { const n = stockOf(p); return `<button type="button" class="pick" data-i="${prods().indexOf(p)}">${imgTag(p.imagen)}<span><b>${esc(p.nombre)}</b><small>${money(p.precio)} · ${n === null ? 'sin control' : num(n) + ' disp.'}</small></span></button>`; }).join('') || '<p class="empty">Sin resultados.</p>';
  }
  function addLine(i) {
    const p = prods()[i]; if (!p) return;
    const ex = lines.find(l => sameP(l.p, p));
    const n = stockOf(p);
    if (ex) { if (ex.max !== null && ex.q >= ex.max) { A.toast('No hay más unidades disponibles de ese producto.', 'err'); return; } ex.q++; }
    else lines.push({ p, price: Number(p.precio) || 0, q: 1, max: n });
    renderLines();
  }
  const lineTotal = () => lines.reduce((s, l) => s + l.price * l.q, 0);
  function renderLines() {
    $('vLines').innerHTML = lines.length ? lines.map((l, k) => `
      <div class="line" data-k="${k}">${imgTag(l.p.imagen)}
        <div class="line__n"><b>${esc(l.p.nombre)}</b><small>${l.max === null ? 'Sin control de existencias (no se descuenta)' : 'Disponibles: ' + num(l.max)}</small></div>
        <label class="line__f">Precio<input type="number" min="0" step="1" value="${l.price}" data-price></label>
        <div class="line__q"><button type="button" data-dec aria-label="Menos">−</button><input type="number" min="1" step="1" value="${l.q}" data-q aria-label="Cantidad"><button type="button" data-inc aria-label="Más">+</button></div>
        <div class="line__s">${money(l.price * l.q)}</div>
        <button type="button" class="btn danger sm" data-rm aria-label="Quitar">✕</button>
      </div>`).join('') : '<p class="empty">Agrega productos desde la lista "Agregar productos".</p>';
    $('vTotal').textContent = money(lineTotal());
    $('vUnits').textContent = num(lines.reduce((s, l) => s + l.q, 0)) + ' unidades';
  }
  function setBusy(b, t) { $('vConfirm').disabled = b; $('vStatus').textContent = t || ''; }
  async function confirmSale() {
    const st = $('vStatus'); st.textContent = '';
    const nombre = $('vName').value.trim().replace(/\s+/g, ' ');
    const tel = phoneNorm($('vPhone').value);
    const fecha = $('vDate').value;
    if (nombre.split(' ').filter(w => w.length >= 2).length < 1) { st.textContent = '⚠ Escribe el nombre del cliente.'; return; }
    if (!tel) { st.textContent = '⚠ Teléfono inválido (8 dígitos, ej.: 9999-9999).'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { st.textContent = '⚠ Elige la fecha de venta.'; return; }
    if (!lines.length) { st.textContent = '⚠ Agrega al menos un producto.'; return; }
    if (payMethod !== 'Efectivo' && payMethod !== 'Transferencia') { st.textContent = '⚠ Elige el método de pago (Efectivo o Transferencia).'; return; }
    let banco = null, refPago = null;
    if (payMethod === 'Transferencia') {
      banco = $('vBank').value;
      if (!BANKS.includes(banco)) { st.textContent = '⚠ Elige el banco de la transferencia.'; return; }
      refPago = $('vRef').value.trim().replace(/\s+/g, ' ').slice(0, 40) || null;
      if (refPago && !/^[\w\-./ #]+$/.test(refPago)) { st.textContent = '⚠ La referencia solo puede llevar letras, números y - . / #'; return; }
      if (refPago && sales.some(x => x.estado !== 'anulada' && x.banco === banco && x.referencia_pago === refPago) && !confirm('Ya existe una venta con la referencia "' + refPago + '" en ' + banco + '.\n¿Registrar de todos modos?')) return;
    }
    const wantInvoice = $('vInvoice').checked;
    const ent = window.CarlandEntrega ? window.CarlandEntrega.read() : null;      // entrega informativa (no toca precios ni total)
    if (ent && ent.error) { st.textContent = '⚠ ' + ent.error; return; }
    for (const l of lines) {
      if (!(l.q >= 1) || !Number.isInteger(l.q)) { st.textContent = '⚠ Revisa las cantidades.'; return; }
      if (!(l.price >= 0)) { st.textContent = '⚠ Revisa los precios.'; return; }
    }
    const trackedLines = lines.filter(l => l.max !== null);
    if (trackedLines.length && !A.hasToken()) { st.textContent = '⚠ Para descontar inventario conecta GitHub (⚙ Conexión).'; return; }
    setBusy(true, 'Verificando existencias…');
    let saleId = null;
    try {
      // 1) existencias frescas desde el catálogo real
      if (trackedLines.length) {
        const fresh = (await A.fetchProducts()).list;
        for (const l of trackedLines) {
          const f = fresh.find(x => sameP(x, l.p)); const n = f ? stockOf(f) : null;
          if (!f) throw new Error(`"${l.p.nombre}" ya no existe en el catálogo.`);
          if (n !== null && n < l.q) throw new Error(`Solo quedan ${n} de "${l.p.nombre}".`);
        }
      }
      // 2) cliente + venta + productos
      setBusy(true, 'Guardando venta…');
      const total = Math.round(lineTotal() * 100) / 100;
      const cl = await db('clientes?on_conflict=telefono', { method: 'POST', prefer: 'resolution=merge-duplicates,return=representation', body: { nombre, telefono: tel } });
      const clienteId = cl && cl[0] ? cl[0].id : null;
      const v = await db('ventas', { method: 'POST', prefer: 'return=representation', body: { cliente_id: clienteId, cliente_nombre: nombre, cliente_telefono: tel, fecha, total, nota: $('vNote').value.trim() || null, metodo_pago: payMethod, banco, referencia_pago: refPago, stock_aplicado: !trackedLines.length, ...(ent || {}) } });
      saleId = v[0].id;
      try {
        await db('venta_items', { method: 'POST', body: lines.map(l => ({ venta_id: saleId, producto_nombre: l.p.nombre, producto_imagen: l.p.imagen, precio: l.price, cantidad: l.q, subtotal: Math.round(l.price * l.q * 100) / 100, descontado: l.max !== null, categoria: groupOf(l.p) })) });
      } catch (e) { await db(`ventas?id=eq.${saleId}`, { method: 'DELETE' }).catch(() => {}); throw e; }
      // 3) descontar inventario
      let warn = '';
      if (trackedLines.length) {
        setBusy(true, 'Descontando inventario…');
        try {
          await deductStock(trackedLines.map(l => ({ p: l.p, q: l.q })));
          await db(`ventas?id=eq.${saleId}`, { method: 'PATCH', body: { stock_aplicado: true } });
        } catch (e) { warn = 'La venta se guardó, pero NO se pudo descontar el inventario (' + e.message + '). Pulsa "Reintentar descuento" en el Historial.'; }
      }
      // 4) factura (opcional)
      let invoice = null;
      if (wantInvoice) {
        setBusy(true, 'Generando factura…');
        try {
          if (!window.CarlandExtra) throw new Error('módulo de facturas no cargado');
          invoice = await window.CarlandExtra.createInvoice(saleId);
        } catch (e) { warn += (warn ? ' ' : '') + 'La venta se guardó, pero la factura NO se generó (' + e.message + '). Puedes generarla desde el Historial.'; }
      }
      lines = []; $('vName').value = ''; $('vPhone').value = ''; if (window.CarlandCF) window.CarlandCF.reset(); $('vNote').value = ''; $('vDate').value = today();
      resetPay(); renderLines(); renderPicker();
      if (window.CarlandEntrega) { window.CarlandEntrega.reset(); window.CarlandEntrega.reload(); }
      await loadSales(true);
      A.toast(warn || ('Venta registrada ✔' + (invoice ? ' Factura ' + invoice.numero_fmt : ' Inventario actualizado')), warn ? 'err' : 'ok');
      $('vStatus').textContent = warn ? '⚠ ' + warn : '';
      if (invoice) window.CarlandExtra.showInvoice(invoice);
    } catch (e) { st.textContent = '⚠ ' + e.message; }
    finally { $('vConfirm').disabled = false; if (!$('vStatus').textContent.startsWith('⚠')) $('vStatus').textContent = ''; }
  }
  async function deductStock(items, sign) {
    sign = sign || -1;
    const next = await A.commitChange(list => {
      items.forEach(({ p, q }) => {
        const k = list.findIndex(x => sameP(x, p));
        if (k < 0) throw new Error(`"${p.nombre}" ya no existe en el catálogo.`);
        const cur = stockOf(list[k]);
        if (cur === null) return;
        if (sign < 0 && cur < q) throw new Error(`Solo quedan ${cur} de "${p.nombre}".`);
        setStockOn(list[k], cur + sign * q);
      });
      return list;
    }, sign < 0 ? 'Admin: venta (descuento de inventario)' : 'Admin: venta anulada (se devuelve inventario)');
    A.setProducts(next);
  }

  /* =========================================================
     HISTORIAL
     ========================================================= */
  function historyFiltered() {
    const q = norm($('hQ').value), qd = $('hQ').value.replace(/\D/g, ''), from = $('hFrom').value, to = $('hTo').value;
    const m = $('hPay').value, b = $('hBank').value, e = $('hState').value;
    return sales.filter(s =>
      (!q || norm(s.cliente_nombre).includes(q) || (qd.length >= 3 && s.cliente_telefono.replace(/\D/g, '').includes(qd))) &&
      (!from || s.fecha >= from) && (!to || s.fecha <= to) &&
      (!m || payOf(s) === m) && (!b || s.banco === b) && (!e || s.estado === e));
  }
  /* Mensaje de WhatsApp para pedir la reseña (con enlace directo a cada producto) */
  const contactTel = (s) => (window.CarlandCF && window.CarlandCF.isCF(s)) ? (s.entrega_telefono || '') : (s.cliente_telefono || '');
  function reviewLink(s) {
    const digits = String(contactTel(s)).replace(/\D/g, '');
    if (digits.length < 8) return '';
    const phone = digits.length === 8 ? '504' + digits : digits;
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    const slug = (img) => String(img || '').split('?')[0].split('/').pop().replace(/\.[a-z0-9]+$/i, '').toLowerCase();
    const seen = new Set(), lines = [];
    (s.venta_items || []).forEach(i => {
      const sl = slug(i.producto_imagen); if (!sl || seen.has(sl)) return; seen.add(sl);
      lines.push('• ' + i.producto_nombre + ': ' + base + '?p=' + encodeURIComponent(sl));
    });
    const first = String(s.cliente_nombre || '').trim().split(/\s+/)[0];
    const txt = 'Hola' + (first ? ' ' + first : '') + ' 👋 ¡Gracias por tu compra en Carland 1601! 🚗\n\n' +
      '¿Nos regalas una reseña con foto de tu carrito? Nos ayuda muchísimo 💛\n' +
      'Abre el enlace, baja hasta "Reseñas de clientes" y toca "Escribir una reseña":\n\n' + lines.join('\n') + '\n\n¡Gracias!';
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(txt);
  }
  function trackLink(s) {
    const digits = String(contactTel(s)).replace(/\D/g, '');
    if (digits.length < 8 || !s.seguimiento_codigo) return '';
    const phone = digits.length === 8 ? '504' + digits : digits;
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    const first = String(s.cliente_nombre || '').trim().split(/\s+/)[0];
    const txt = 'Hola' + (first ? ' ' + first : '') + ' 👋 Puedes ver en qué va tu pedido de Carland 1601 aquí:\n' + base + '?pedido=' + s.seguimiento_codigo + '\n\n¡Gracias por tu compra! 🚗';
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(txt);
  }
  function saleCardHTML(s) {
    const items = s.venta_items || [], void_ = s.estado === 'anulada', f = invOf(s);
    const pay = s.metodo_pago ? s.metodo_pago + (s.banco ? ' · ' + s.banco : '') : 'Sin dato de pago';
    const invBtn = !v2 ? '' : (f ? '<button class="btn sm" data-fview>Ver / imprimir factura</button>' : (!void_ ? '<button class="btn sm" data-fnew>Generar factura</button>' : ''));
    return `<details class="sale${void_ ? ' sale--void' : ''}" data-id="${esc(s.id)}"><summary>
      <span class="sale__d">${fmtDate(s.fecha)}</span><span class="sale__c"><b>${esc(s.cliente_nombre)}</b><small>${esc(s.cliente_telefono)} · ${esc(pay)}</small></span>
      <span class="sale__t">${money(s.total)}</span>
      ${void_ ? '<span class="badge badge--out">Anulada</span>' : (s.stock_aplicado ? '' : '<span class="badge badge--low">Stock pendiente</span>')}${f ? `<span class="badge badge--ok">Fact. ${esc(f.numero_fmt)}</span>` : ''}</summary>
      <div class="sale__b">${items.map(i => `<div class="mini">${imgTag(i.producto_imagen)}<div><b>${esc(i.producto_nombre)}</b><small>${num(i.cantidad)} × ${money(i.precio)} = <b>${money(i.subtotal)}</b></small></div></div>`).join('')}
        ${s.referencia_pago ? `<p class="hint">Referencia de transferencia: ${esc(s.referencia_pago)}</p>` : ''}
        ${s.nota ? `<p class="hint">Nota: ${esc(s.nota)}</p>` : ''}
        ${window.CarlandEntrega ? window.CarlandEntrega.cardHTML(s) : ''}
        <div class="sale__act">${!void_ && !s.stock_aplicado && items.some(i => i.descontado) ? '<button class="btn sm primary" data-retry>Reintentar descuento</button>' : ''}${invBtn}${!void_ && trackLink(s) ? `<a class="btn sm" href="${trackLink(s)}" target="_blank" rel="noopener">📦 Enviar seguimiento</a>` : ''}${!void_ && reviewLink(s) ? `<a class="btn sm" href="${reviewLink(s)}" target="_blank" rel="noopener">⭐ Pedir reseña</a>` : ''}${!void_ ? '<button class="btn sm danger" data-void>Anular venta</button>' : ''}</div></div></details>`;
  }
  function renderHistory() {
    const list = historyFiltered(), ok = list.filter(s => s.estado !== 'anulada');
    const sum = (arr) => arr.reduce((t, x) => t + Number(x.total), 0);
    const ef = ok.filter(s => s.metodo_pago === 'Efectivo'), tr = ok.filter(s => s.metodo_pago === 'Transferencia'), sd = ok.filter(s => !s.metodo_pago);
    $('hSummary').innerHTML = `<b>${num(list.length)}</b> venta${list.length === 1 ? '' : 's'} · total <b>${money(sum(ok))}</b> · Efectivo <b>${money(sum(ef))}</b> · Transferencia <b>${money(sum(tr))}</b>${sd.length ? ` · Sin dato <b>${money(sum(sd))}</b>` : ''}`;
    $('hList').innerHTML = salesError ? `<p class="empty">${esc(salesError)}</p>` : (list.map(saleCardHTML).join('') || '<p class="empty">No hay ventas con esos filtros.</p>');
  }
  function findSale(id) { return sales.find(s => s.id === id); }
  function itemsOf(s) { return (s.venta_items || []).filter(i => i.descontado).map(i => ({ p: { nombre: i.producto_nombre, imagen: i.producto_imagen }, q: i.cantidad })); }
  async function retryDeduct(id) {
    const s = findSale(id); if (!s) return;
    if (!A.hasToken()) { A.toast('Conecta GitHub (⚙ Conexión) primero.', 'err'); return; }
    try { await deductStock(itemsOf(s)); await db(`ventas?id=eq.${id}`, { method: 'PATCH', body: { stock_aplicado: true } }); await loadSales(true); renderAll(); A.toast('Inventario descontado ✔', 'ok'); }
    catch (e) { A.toast(e.message, 'err'); }
  }
  async function voidSale(id) {
    const s = findSale(id); if (!s) return;
    if (!confirm(`¿Anular la venta de ${s.cliente_nombre} por ${money(s.total)}?\n\nSe devolverán las unidades al inventario y dejará de contarse en las estadísticas.${invOf(s) ? '\nSu factura ' + invOf(s).numero_fmt + ' quedará ANULADA (el número no se reutiliza).' : ''}`)) return;
    try {
      if (s.stock_aplicado && itemsOf(s).length) {
        if (!A.hasToken()) { A.toast('Conecta GitHub (⚙ Conexión) para devolver el inventario.', 'err'); return; }
        await deductStock(itemsOf(s), +1);
      }
      await db(`ventas?id=eq.${id}`, { method: 'PATCH', body: { estado: 'anulada' } });
      await loadSales(true); renderAll(); A.toast('Venta anulada ✔', 'ok');
    } catch (e) { A.toast(e.message, 'err'); }
  }

  /* =========================================================
     CLIENTES
     ========================================================= */
  function renderClients() {
    if (window.CarlandExtra && window.CarlandExtra.renderClients) return window.CarlandExtra.renderClients();
    const q = norm($('cQ').value), qd = $('cQ').value.replace(/\D/g, '');
    const all = clientsFromSales();
    const list = all.filter(c => !q || norm(c.nombre).includes(q) || (qd.length >= 3 && c.telefono.replace(/\D/g, '').includes(qd)));
    $('cSummary').innerHTML = `<b>${num(list.length)}</b> cliente${list.length === 1 ? '' : 's'} · gastado en total <b>${money(list.reduce((s, c) => s + c.total, 0))}</b>`;
    $('cList').innerHTML = salesError ? `<p class="empty">${esc(salesError)}</p>` : (list.map(c => `
      <details class="sale"><summary><span class="sale__c"><b>${esc(c.nombre)}</b><small>${esc(c.telefono)}</small></span>
        <span class="sale__d">${num(c.compras)} compra${c.compras === 1 ? '' : 's'}</span><span class="sale__t">${money(c.total)}</span></summary>
        <div class="sale__b">${c.ventas.map(s => `<div class="hrow"><span>${fmtDate(s.fecha)}</span><span>${(s.venta_items || []).map(i => esc(i.producto_nombre) + ' ×' + i.cantidad).join(', ')}</span><b>${money(s.total)}</b></div>`).join('')}
        <a class="btn sm" href="https://wa.me/504${c.telefono.replace(/\D/g, '')}" target="_blank" rel="noopener">WhatsApp</a></div></details>`).join('') || '<p class="empty">Aún no hay clientes con compras.</p>');
  }

  /* =========================================================
     NAVEGACIÓN / RENDER
     ========================================================= */
  let current = 'dashboard';
  const PANES = ['dashboard', 'hoy', 'ventas', 'historial', 'caja', 'facturas', 'clientes', 'potenciales', 'inventario', 'analitica'];
  const NEEDS_SALES = ['dashboard', 'hoy', 'historial', 'caja', 'facturas', 'clientes', 'potenciales'];
  function setupNotice() {
    const n = $('dbNotice');
    if (!n) return;
    if (!CONFIGURED) { n.hidden = false; n.innerHTML = '<b>Ventas y clientes: falta conectar Supabase.</b> Sigue la guía LEEME-VENTAS.md (5 minutos): crea el proyecto, ejecuta supabase-schema.sql y pega tu URL y tu llave pública en supabase-config.js. El inventario y la analítica ya funcionan con tus productos reales.'; }
    else if (salesError) { n.hidden = false; n.textContent = '⚠ ' + salesError; }
    else if (!v2) { n.hidden = false; n.innerHTML = '<b>Falta ejecutar supabase-migracion-v2.sql</b> en Supabase (SQL Editor). Mientras tanto no se pueden guardar métodos de pago, facturas ni cierres de caja.'; }
    else n.hidden = true;
  }
  function renderAll() {
    setupNotice();
    if (current === 'dashboard') renderDashboard();
    if (current === 'ventas') { renderPicker(); renderLines(); }
    if (current === 'historial') renderHistory();
    if (current === 'clientes') renderClients();
    if (current === 'inventario') renderInventory();
    if (current === 'analitica') renderAnalytics();
    if (current === 'hoy' && !window.CarlandExtra) $('hoyList').innerHTML = '<p class="empty">⚠ No se cargó admin-extra.js. Sube ese archivo (con ese nombre exacto) junto a admin.html.</p>';
    if (window.CarlandExtra) window.CarlandExtra.render(current);
  }
  async function activate(which) {
    if (!PANES.includes(which)) return;
    current = which; syncVDate();
    renderAll();
    if (NEEDS_SALES.includes(which) && CONFIGURED && session && !salesLoaded) { await loadSales(); if (current === which) renderAll(); }
    if (!prods().length) { await A.ensureProducts(); if (current === which) renderAll(); }
  }
  document.addEventListener('carland:pane', (e) => activate(e.detail));
  document.addEventListener('carland:products', () => { if (PANES.includes(current)) renderAll(); });

  /* ---------- eventos ---------- */
  $('invChips').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { invFilter = b.dataset.f; renderInventory(); } });
  $('invQ').addEventListener('input', (e) => { invQ = norm(e.target.value); renderInventory(); });
  $('invList').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const row = b.closest('.inv'), i = +row.dataset.i, v = row.querySelector('input').value;
    if (v === '') { A.toast('Escribe la cantidad.', 'err'); return; }
    if (b.hasAttribute('data-add')) changeStock(i, 'add', Number(v)); else if (b.hasAttribute('data-set')) changeStock(i, 'set', Number(v));
  });
  $('vSearch').addEventListener('input', renderPicker);
  $('vPick').addEventListener('click', (e) => { const b = e.target.closest('.pick'); if (b) addLine(+b.dataset.i); });
  $('vLines').addEventListener('click', (e) => {
    const row = e.target.closest('.line'); if (!row) return; const l = lines[+row.dataset.k]; if (!l) return;
    if (e.target.closest('[data-rm]')) { lines.splice(+row.dataset.k, 1); renderLines(); }
    else if (e.target.closest('[data-inc]')) { if (l.max !== null && l.q >= l.max) A.toast('No hay más unidades disponibles.', 'err'); else { l.q++; renderLines(); } }
    else if (e.target.closest('[data-dec]')) { if (l.q > 1) { l.q--; renderLines(); } }
  });
  $('vLines').addEventListener('change', (e) => {
    const row = e.target.closest('.line'); if (!row) return; const l = lines[+row.dataset.k];
    if (e.target.hasAttribute('data-q')) { let q = Math.floor(Number(e.target.value)); if (!(q >= 1)) q = 1; if (l.max !== null && q > l.max) { q = l.max; A.toast('Solo hay ' + l.max + ' disponibles.', 'err'); } l.q = q; }
    if (e.target.hasAttribute('data-price')) { const p = Number(e.target.value); l.price = p >= 0 ? p : l.price; }
    renderLines();
  });
  $('vConfirm').addEventListener('click', confirmSale);
  $('vDate').value = today();
  let vAuto = today();                                          // la "Fecha de venta" avanza sola al cambiar el día (Honduras), salvo que la hayas cambiado a mano
  function syncVDate() { const t = today(); if (t !== vAuto) { if ($('vDate').value === vAuto) $('vDate').value = t; vAuto = t; } }
  setInterval(syncVDate, 30000);
  ['hQ', 'hFrom', 'hTo', 'hPay', 'hBank', 'hState'].forEach(id => $(id).addEventListener('input', renderHistory));
  $('hQuick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-range]'); if (!b) return; const r = b.dataset.range, t = today();
    $('hTo').value = r === 'all' ? '' : t;
    $('hFrom').value = r === 'all' ? '' : (r === 'today' ? t : addDays(t, -(Number(r) - 1)));
    renderHistory();
  });
  $('hCsv').addEventListener('click', () => { if (window.CarlandExtra) window.CarlandExtra.exportCsv(historyFiltered()); });
  $('vPaySeg').addEventListener('click', (e) => { const b = e.target.closest('[data-pay]'); if (!b) return; payMethod = b.dataset.pay; renderPay(); });
  $('hReload').addEventListener('click', async () => { await loadSales(true); renderAll(); });
  function saleActionHandler(e) {
    const d = e.target.closest('.sale'); if (!d) return;
    const X = window.CarlandExtra;
    if (e.target.closest('[data-void]')) voidSale(d.dataset.id);
    else if (e.target.closest('[data-retry]')) retryDeduct(d.dataset.id);
    else if (e.target.closest('[data-fview]') && X) X.viewInvoiceBySale(d.dataset.id);
    else if (e.target.closest('[data-fnew]') && X) X.newInvoiceForSale(d.dataset.id);
  }
  $('hList').addEventListener('click', saleActionHandler);
  $('cQ').addEventListener('input', renderClients);
  $('cReload').addEventListener('click', async () => { await loadSales(true); renderAll(); });
  $('dashReload').addEventListener('click', async () => { await loadSales(true); await A.reloadProducts(); renderAll(); });

  /* ---------- acceso con contraseña ---------- */
  if (CONFIGURED) {
    $('authForm').addEventListener('submit', async (e) => {
      e.preventDefault(); $('authMsg').textContent = ''; $('authBtn').disabled = true;
      try {
        saveSession(await authCall('password', { email: $('authEmail').value.trim(), password: $('authPass').value }));
        hideGate(); updateWho(); salesLoaded = false; A.start(); activate(current);
      } catch (err) { $('authMsg').textContent = '⚠ ' + err.message; }
      finally { $('authBtn').disabled = false; }
    });
    $('btnLogout').addEventListener('click', () => {
      if (session) fetch(`${BASE}/auth/v1/logout`, { method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + session.access_token } }).catch(() => {});
      saveSession(null); sales = []; salesLoaded = false; updateWho(); showGate('Sesión cerrada.');
    });
    if (!session) showGate(''); else { updateWho(); }
  }
  if (!CONFIGURED || session) activate('dashboard');
  window.CarlandSales = {
    ready: true, A, db, esc, money, num, fmtDate, today, addDays, norm, imgTag, hbars, stockOf, level, typeOf, groupOf, payOf, invOf, phoneNorm,
    BANKS, GROUPS, prods, okSales, clientsFromSales, loadSales, saleCardHTML, saleActionHandler,
    getSales: () => sales, getError: () => salesError, isLoaded: () => salesLoaded, isV2: () => v2,
    configured: CONFIGURED, email: () => (session && session.email) || '', current: () => current, refresh: renderAll
  };
  if (window.CarlandExtra && window.CarlandExtra.ready) renderAll();
})();
