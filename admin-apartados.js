/* =========================================================
   CARLAND 1601 — APARTADOS (módulo nuevo)
   · Registro de apartados con abono inicial y descuento de inventario
   · Tabla de apartados con tiempo transcurrido
   · Abonos (historial), completar y cancelar (devuelve inventario)
   Los apartados NO son ventas: viven en sus propias tablas de Supabase
   (apartados, apartado_abonos) y no entran en las estadísticas de ventas.
   El inventario se descuenta/devuelve en productos.js con la misma
   conexión de GitHub que ya usa el admin. Se carga DESPUÉS de admin-extra.js.
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready) return;
  const pane = document.querySelector('[data-pane="apartados"]');
  if (!pane) return;
  const { db, esc, money, num, norm, stockOf, phoneNorm, groupOf, prods } = S;
  const A = S.A;
  const BANKS = S.BANKS || ['BAC', 'OCCIDENTE', 'BAMPAIS', 'ATLÁNTIDA'];
  const $ = (id) => document.getElementById(id);
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const sameP = (a, b) => a && b && a.nombre === b.nombre && (a.imagen === b.imagen || (a.imagenes || []).includes(b.imagen) || (b.imagenes || []).includes(a.imagen));
  const ESTADOS = { activo: 'ACTIVO', completado: 'COMPLETADO', cancelado: 'CANCELADO' };

  /* ---------- estilos propios (prefijo apt-, usan las variables del admin) ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .apt-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px}
  .apt-head h2{margin:0;font-family:var(--font-display);font-size:26px;font-weight:700}
  .apt-head .apt-btns{display:flex;gap:8px;flex-wrap:wrap}
  .apt-note{margin:0 0 14px;font-size:13px;line-height:1.5;color:var(--muted);max-width:75ch}
  .apt-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
  .apt-kpi{padding:12px 14px;background:var(--surface);border:1px solid var(--line);border-radius:14px;min-width:0}
  .apt-kpi span{display:block;font-size:12px;font-weight:600;color:var(--muted)}
  .apt-kpi strong{display:block;margin-top:2px;font-family:var(--font-mono);font-size:19px;color:var(--text);overflow-wrap:anywhere}
  .apt-kpi small{display:block;margin-top:2px;font-size:11.5px;color:var(--muted)}
  .apt-kpi--hero{background:var(--grad);border-color:transparent}
  .apt-kpi--hero span,.apt-kpi--hero small{color:rgba(255,255,255,.85)} .apt-kpi--hero strong{color:#fff}
  .apt-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:12px}
  .apt-chips{display:flex;flex-wrap:wrap;gap:6px}
  .apt-chip{min-height:36px;padding:6px 13px;border-radius:999px;background:var(--surface);border:1px solid var(--line);font-size:13px;font-weight:700;color:var(--muted)}
  .apt-chip b{margin-left:4px;color:var(--text)}
  .apt-chip.on{background:var(--grad);border-color:transparent;color:#fff} .apt-chip.on b{color:#fff}
  .apt-bar input[type=search]{flex:1;min-width:200px}
  .apt-tablewrap{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:16px}
  .apt-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
  .apt-tbl th{padding:11px 12px;text-align:left;font-size:11.5px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted);background:var(--surface2);border-bottom:1px solid var(--line);white-space:nowrap}
  .apt-tbl td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:middle}
  .apt-tbl tbody tr{cursor:pointer;transition:background .15s}
  .apt-tbl tbody tr:hover,.apt-tbl tbody tr:focus-visible{background:var(--surface2)}
  .apt-tbl tbody tr:last-child td{border-bottom:none}
  .apt-tbl .r{text-align:right;white-space:nowrap;font-family:var(--font-mono)}
  .apt-tbl small{display:block;font-size:12px;color:var(--muted)}
  .apt-tbl .apt-saldo{font-weight:700;color:var(--soft)} .apt-tbl .apt-saldo.zero{color:var(--ok-soft)}
  .apt-prod{display:flex;align-items:center;gap:10px;min-width:190px}
  .apt-prod span{min-width:0}
  .apt-img{flex:none;width:52px;height:52px;object-fit:contain;padding:3px;background:var(--plate);border-radius:10px}
  .apt-img--lg{width:88px;height:88px}
  .apt-badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.3px;border:1px solid var(--line);background:var(--surface2);white-space:nowrap}
  .apt-badge--activo{color:var(--warn);border-color:rgba(224,162,58,.4);background:rgba(224,162,58,.1)}
  .apt-badge--completado{color:var(--ok-soft);border-color:rgba(123,224,163,.4);background:rgba(123,224,163,.1)}
  .apt-badge--cancelado{color:var(--bad);border-color:rgba(255,122,122,.4);background:rgba(255,122,122,.08)}
  .apt-badge--stock{color:var(--bad);border-color:rgba(255,122,122,.4);background:rgba(255,122,122,.08);margin-top:4px}
  .apt-empty{padding:26px 14px;text-align:center;font-size:14px;color:var(--muted)}
  /* panel lateral */
  .apt-modal{position:fixed;inset:0;z-index:55;display:none;justify-content:flex-end;background:rgba(8,6,9,.72);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
  .apt-modal.open{display:flex}
  .apt-drawer{width:min(580px,100%);height:100vh;height:100dvh;overflow-y:auto;overscroll-behavior:contain;background:var(--surface);border-left:1px solid var(--line);box-shadow:-24px 0 60px rgba(0,0,0,.5);animation:drawerIn 300ms var(--ease)}
  .apt-dh{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:18px 20px 10px}
  .apt-dh h2{margin:0;font-family:var(--font-display);font-size:26px;font-weight:700}
  .apt-x{min-width:40px;min-height:40px;border-radius:12px;background:var(--surface2);border:1px solid var(--line);font-size:16px}
  .apt-x:hover{border-color:var(--soft)}
  .apt-db{padding:0 20px 24px}
  .apt-sec{margin:16px 0 8px;font-family:var(--font-display);font-size:18px;font-weight:700}
  .apt-who{display:flex;gap:14px;align-items:center;margin-bottom:12px}
  .apt-who b{display:block;font-size:16px} .apt-who small{display:block;font-size:12.5px;color:var(--muted);line-height:1.5}
  .apt-money{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px}
  .apt-money div{padding:10px 12px;background:var(--surface2);border:1px solid var(--line);border-radius:12px;min-width:0}
  .apt-money span{display:block;font-size:11.5px;font-weight:600;color:var(--muted)}
  .apt-money strong{display:block;font-family:var(--font-mono);font-size:16px;overflow-wrap:anywhere}
  .apt-money .pend strong{color:var(--soft)} .apt-money .pend.zero strong{color:var(--ok-soft)}
  .apt-prog{height:8px;border-radius:99px;background:var(--surface3);overflow:hidden;margin-bottom:6px}
  .apt-prog i{display:block;height:100%;background:var(--grad);border-radius:99px}
  .apt-alert{margin:12px 0;padding:11px 13px;border-radius:12px;font-size:13px;line-height:1.5;background:rgba(255,122,122,.08);border:1px solid rgba(255,122,122,.35)}
  .apt-alert .btn{margin-top:8px}
  .apt-abonos{display:flex;flex-direction:column;gap:6px}
  .apt-ab{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:9px 12px;background:var(--surface2);border:1px solid var(--line);border-radius:12px;font-size:13px}
  .apt-ab b{font-family:var(--font-mono);color:var(--ok-soft);text-align:right}
  .apt-ab small{color:var(--muted);font-size:12px} .apt-ab small:nth-of-type(2){text-align:right}
  .apt-ab__act{grid-column:1/-1;margin-top:6px} .apt-ab__act .btn{min-height:36px}
  /* aviso de cancelación de apartado (se ve dentro del visor de documentos de las facturas) */
  .doc-no--aviso h2{font-size:17px;line-height:1.2;max-width:250px;margin-left:auto}
  .doc-aviso-meta{display:grid;grid-template-columns:1fr 1fr;gap:2px 16px;margin:14px 0}
  .doc-aviso-meta p{font-size:14px;color:#1a1416}
  .doc-prod{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px;color:#1a1416}
  .doc-prod img{width:64px;height:64px;object-fit:contain;border:1px solid #e4dcde;border-radius:6px;background:#fff;padding:2px}
  .doc-prod b{display:block;font-size:14px;line-height:1.3;overflow-wrap:anywhere} .doc-prod small{display:block;font-size:12px;color:#6a5f64}
  .doc-prod strong{font-family:var(--font-mono);font-size:14px;white-space:nowrap}
  .doc-sum{margin-top:14px;border:1px solid #ddd;border-radius:6px;overflow:hidden}
  .doc-sum div{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:9px 12px;border-bottom:1px solid #eee;font-size:14px;color:#1a1416}
  .doc-sum div:last-child{border-bottom:none}
  .doc-sum b{font-family:var(--font-mono);font-size:15px}
  .doc-sum .doc-sum--abono{background:#f3eeef;font-weight:700} .doc-sum .doc-sum--abono b{font-size:20px;color:#b4505a}
  .doc-sum .doc-sum--saldo{background:#1a1416;color:#fff} .doc-sum .doc-sum--saldo span,.doc-sum .doc-sum--saldo b{color:#fff} .doc-sum .doc-sum--saldo b{font-size:22px}
  .doc-sum--abono,.doc-sum--saldo{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  @media(max-width:560px){.doc-aviso-meta{grid-template-columns:1fr}.doc-no--aviso h2{max-width:none}}
  .apt-abform{display:grid;grid-template-columns:1fr 1fr;gap:0 12px;margin-top:6px}
  .apt-abform .full{grid-column:1/-1}
  .apt-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
  .apt-actions .btn{flex:1;min-width:150px;min-height:44px}
  .apt-done{margin-top:14px;padding:11px 13px;border-radius:12px;font-size:13px;background:var(--surface2);border:1px solid var(--line)}
  .apt-pick{max-height:230px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-top:8px;padding-right:2px}
  .apt-pk{display:grid;grid-template-columns:48px minmax(0,1fr);gap:10px;align-items:center;padding:7px 9px;text-align:left;background:var(--surface2);border:1px solid var(--line);border-radius:12px;width:100%}
  .apt-pk:hover{border-color:var(--soft)}
  .apt-pk img{width:48px;height:48px;object-fit:contain;padding:2px;background:var(--plate);border-radius:8px}
  .apt-pk b{display:block;font-size:13.5px;line-height:1.3} .apt-pk small{color:var(--muted);font-size:12px}
  .apt-sel{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 11px;background:var(--surface2);border:1px solid var(--soft);border-radius:12px}
  .apt-sel img{width:64px;height:64px;object-fit:contain;padding:3px;background:var(--plate);border-radius:10px}
  .apt-sel b{display:block;font-size:14px;line-height:1.3} .apt-sel small{color:var(--muted);font-size:12px}
  .apt-calc{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:11px 13px;margin-bottom:14px;background:var(--surface2);border:1px solid var(--line);border-radius:12px}
  .apt-calc strong{font-family:var(--font-mono);font-size:18px;color:var(--soft)}
  .apt-sticky{position:sticky;bottom:0;z-index:2;display:flex;gap:10px;margin:10px -20px 0;padding:14px 20px calc(14px + env(safe-area-inset-bottom,0px));background:var(--surface);border-top:1px solid var(--line);box-shadow:0 -10px 22px rgba(0,0,0,.3)}
  .apt-sticky .btn{flex:1;min-height:46px}
  @media(max-width:760px){
    .apt-kpis{grid-template-columns:1fr 1fr}
    .apt-tablewrap{background:none;border:none;overflow:visible}
    .apt-tbl,.apt-tbl tbody{display:block}
    .apt-tbl thead{display:none}
    .apt-tbl tr{display:grid;grid-template-columns:1fr 1fr;gap:2px 12px;margin-bottom:10px;padding:12px;background:var(--surface);border:1px solid var(--line);border-radius:14px}
    .apt-tbl td{display:block;padding:4px 0;border:none}
    .apt-tbl td::before{content:attr(data-l);display:block;font-size:10.5px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted)}
    .apt-tbl td.full{grid-column:1/-1}
    .apt-tbl .r{text-align:left}
    .apt-modal{justify-content:stretch} .apt-drawer{border-left:none}
    .apt-abform{grid-template-columns:1fr}
  }`;
  document.head.appendChild(css);

  /* ---------- estructura de la pestaña ---------- */
  pane.innerHTML = `
    <div class="apt-head"><h2>Apartados</h2>
      <div class="apt-btns"><button type="button" class="btn sm" id="aptReload">↻ Actualizar</button><button type="button" class="btn sm primary" id="aptNew">+ Nuevo apartado</button></div></div>
    <p class="apt-note">Productos reservados por clientes que pagan por abonos. Las unidades se descuentan del inventario al apartar. Mientras estén abiertos <b>no cuentan como venta</b>. Al <b>completar</b> un apartado, lo abonado se registra como venta con la fecha de hoy (una por cada forma de pago usada) y entra al Historial, Caja y Dashboard.</p>
    <div class="apt-kpis" id="aptKpis"></div>
    <p class="apt-note" id="aptToday"></p>
    <div class="apt-bar"><div class="apt-chips" id="aptChips"></div><input id="aptQ" type="search" placeholder="Buscar cliente, teléfono o producto…"></div>
    <div id="aptList"></div>`;
  const modal = document.createElement('div');
  modal.className = 'apt-modal'; modal.id = 'aptModal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
  modal.innerHTML = '<div class="apt-drawer" id="aptDrawer"></div>';
  document.body.appendChild(modal);
  const drawer = $('aptDrawer');

  /* ---------- forma de pago de los abonos (Efectivo / Transferencia + banco) ---------- */
  const METODOS = ['Efectivo', 'Transferencia'];
  const payTxt = (b) => b.metodo_pago ? b.metodo_pago + (b.banco ? ' · ' + b.banco : '') : 'Sin dato';
  const payFields = (pre, label) => `<div class="field"><label for="${pre}Met">${label}</label><select id="${pre}Met"><option value="">Elige…</option>${METODOS.map(m => `<option>${m}</option>`).join('')}</select></div>
        <div class="field" id="${pre}BankW" style="display:none"><label for="${pre}Bank">Banco *</label><select id="${pre}Bank"><option value="">Elige…</option>${BANKS.map(b => `<option>${esc(b)}</option>`).join('')}</select></div>`;
  function readPay(pre) {                                       // devuelve { metodo, banco } o lanza un error claro
    const metodo = $(pre + 'Met').value, banco = $(pre + 'Bank').value;
    if (!METODOS.includes(metodo)) throw new Error('Elige la forma de pago del abono (Efectivo o Transferencia).');
    if (metodo === 'Transferencia' && !BANKS.includes(banco)) throw new Error('Elige el banco de la transferencia.');
    return { metodo, banco: metodo === 'Transferencia' ? banco : null };
  }
  const hnDay = (iso) => { const t = Date.parse(iso); return isNaN(t) ? '' : new Date(t - 6 * 3600e3).toISOString().slice(0, 10); };

  /* ---------- fechas (hora de Honduras, UTC-6) ---------- */
  function fmtDT(iso) {
    const t = Date.parse(iso); if (isNaN(t)) return '';
    const d = new Date(t - 6 * 3600e3);
    const p = (n) => String(n).padStart(2, '0');
    let h = d.getUTCHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
    return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${h}:${p(d.getUTCMinutes())} ${ap}`;
  }
  function ago(iso) {
    const t = Date.parse(iso); if (isNaN(t)) return '';
    const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    const mi = Math.floor(s / 60), h = Math.floor(s / 3600), d = Math.floor(s / 86400);
    if (s < 60) return 'hace unos segundos';
    if (h < 1) return `hace ${mi} minuto${mi === 1 ? '' : 's'}`;
    if (d < 1) return `hace ${h} hora${h === 1 ? '' : 's'}`;
    if (d < 30) return `hace ${d} día${d === 1 ? '' : 's'}`;
    const mo = Math.max(1, Math.floor(d / 30.4375));
    return `hace ${mo} mes${mo === 1 ? '' : 'es'}`;
  }
  const agoSpan = (iso) => `<span data-ago="${esc(iso)}">${esc(ago(iso))}</span>`;

  /* ---------- datos ---------- */
  let items = [], loaded = false, error = '', needMig = false, filter = 'activo', query = '';
  let avisoByAbono = {}, avisosOk = false;                       // avisos de pago ya generados (uno por abono)
  let openId = null, mode = null, busy = false;       // mode: 'new' | 'detail' | null

  async function load() {
    error = ''; needMig = false;
    if (!S.configured) { error = 'Conecta Supabase para usar los apartados.'; loaded = false; return; }
    try {
      let all = [], off = 0;
      for (let i = 0; i < 50; i++) {
        const page = await db(`apartados?select=*,apartado_abonos(*)&order=fecha_apartado.desc&limit=1000&offset=${off}`);
        all = all.concat(page || []);
        if (!page || page.length < 1000) break;
        off += 1000;
      }
      items = all; loaded = true;
      try {
        const av = await db('apartado_avisos?select=*&order=numero.asc&limit=1000');
        avisoByAbono = {}; (av || []).forEach(v => { avisoByAbono[v.abono_id] = v; }); avisosOk = true;
      } catch (_) { avisoByAbono = {}; avisosOk = false; }
    } catch (e) {
      loaded = false; items = [];
      if (/apartado|migraci|schema cache|could not find|does not exist/i.test(e.message) && !/Sesi|Inicia/i.test(e.message)) needMig = true;
      error = e.message;
    }
  }
  const byId = (id) => items.find(x => x.id === id);
  const abonosOf = (a) => (a.apartado_abonos || []).slice().sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)));

  /* ---------- inventario (productos.js vía GitHub, mismo método que las ventas) ---------- */
  function setStockOn(p, n) {                                   // misma regla que el resto del admin
    p.stock = n;
    if (n === 0) { p.estado = 'Agotado'; if (!p.fechaAgotado) p.fechaAgotado = A.isoHonduras(); }
    else { p.estado = 'Disponible'; delete p.fechaAgotado; }
  }
  async function changeStock(prod, delta, msg) {                // delta < 0 descuenta, delta > 0 devuelve
    const next = await A.commitChange(list => {
      const k = list.findIndex(x => sameP(x, prod));
      if (k < 0) { const e = new Error(`"${prod.nombre}" ya no existe en el catálogo.`); e.missing = true; throw e; }
      const cur = stockOf(list[k]);
      if (cur === null) {
        if (delta < 0) throw new Error(`"${prod.nombre}" no tiene existencias registradas.`);
        return list;
      }
      if (delta < 0 && cur < -delta) throw new Error(`Solo quedan ${cur} de "${prod.nombre}".`);
      setStockOn(list[k], cur + delta);
      return list;
    }, msg);
    A.setProducts(next);
  }
  const prodOf = (a) => ({ nombre: a.producto_nombre, imagen: a.producto_imagen });

  /* Descuenta el inventario UNA sola vez: primero se reclama el candado en la base de datos
     (solo el primero que lo pide recibe true) y luego se descuenta. Si falla, se suelta. */
  async function applyDeduct(a) {
    const got = await db('rpc/apartado_reclamar_descuento', { method: 'POST', body: { p_id: a.id } });
    if (got !== true) throw new Error('El inventario de este apartado ya fue descontado (o el apartado ya no está activo). No se descontó otra vez.');
    try {
      await changeStock(prodOf(a), -a.cantidad, `Admin: apartado (${a.cantidad} × ${a.producto_nombre})`);
    } catch (e) {
      await db('rpc/apartado_liberar_descuento', { method: 'POST', body: { p_id: a.id } }).catch(() => {});
      throw e;
    }
  }

  /* =========================================================
     LISTA (tabla)
     ========================================================= */
  function filtered() {
    const q = norm(query), qd = query.replace(/\D/g, '');
    return items.filter(a => (filter === 'all' || a.estado === filter) &&
      (!q || norm(a.cliente_nombre).includes(q) || norm(a.producto_nombre).includes(q) || (qd.length >= 3 && a.cliente_telefono.replace(/\D/g, '').includes(qd))));
  }
  const stockBadge = (a) => (a.estado === 'activo' && !a.stock_descontado) ? '<span class="apt-badge apt-badge--stock">Inventario sin descontar</span>' : '';
  function renderKpis() {
    const act = items.filter(a => a.estado === 'activo');
    const saldo = act.reduce((s, a) => s + Number(a.saldo), 0), abon = act.reduce((s, a) => s + Number(a.total_abonado), 0);
    const k = (l, v, sub, cls) => `<div class="apt-kpi ${cls || ''}"><span>${esc(l)}</span><strong>${v}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
    $('aptKpis').innerHTML = loaded
      ? k('Saldo por cobrar', money(saldo), 'En apartados activos', 'apt-kpi--hero') + k('Apartados activos', num(act.length), `${num(act.reduce((s, a) => s + a.cantidad, 0))} unidades reservadas`) +
        k('Abonado (activos)', money(abon), 'Se vuelve venta al completar') + k('Completados', num(items.filter(a => a.estado === 'completado').length), `${num(items.filter(a => a.estado === 'cancelado').length)} cancelado${items.filter(a => a.estado === 'cancelado').length === 1 ? '' : 's'}`)
      : '';
    const hoy = hnDay(new Date().toISOString()), by = {}; let tot = 0;
    items.forEach(a => (a.apartado_abonos || []).forEach(b => { if (hnDay(b.fecha) === hoy) { const m = b.metodo_pago || 'Sin dato'; by[m] = r2((by[m] || 0) + Number(b.monto)); tot = r2(tot + Number(b.monto)); } }));
    $('aptToday').innerHTML = !loaded ? '' : tot > 0
      ? `Abonos recibidos hoy: <b>${money(tot)}</b> · ${[...METODOS, 'Sin dato'].filter(m => by[m]).map(m => `${m} ${money(by[m])}`).join(' · ')}`
      : 'Hoy no se han recibido abonos.';
  }
  function renderChips() {
    const c = (k) => k === 'all' ? items.length : items.filter(a => a.estado === k).length;
    $('aptChips').innerHTML = [['activo', 'Activos'], ['completado', 'Completados'], ['cancelado', 'Cancelados'], ['all', 'Todos']]
      .map(([k, l]) => `<button type="button" class="apt-chip${filter === k ? ' on' : ''}" data-f="${k}">${l}<b>${loaded ? c(k) : 0}</b></button>`).join('');
  }
  function renderList() {
    renderKpis(); renderChips();
    const host = $('aptList');
    if (needMig) { host.innerHTML = '<p class="apt-empty">Falta ejecutar <b>supabase-migracion-v3-apartados.sql</b> en Supabase (SQL Editor &gt; New query &gt; pegar todo &gt; Run). Después pulsa ↻ Actualizar.</p>'; return; }
    if (error) { host.innerHTML = `<p class="apt-empty">⚠ ${esc(error)}</p>`; return; }
    if (!loaded) { host.innerHTML = '<p class="apt-empty">Cargando apartados…</p>'; return; }
    const list = filtered();
    if (!list.length) { host.innerHTML = `<p class="apt-empty">${items.length ? 'No hay apartados con ese filtro.' : 'Aún no hay apartados. Pulsa “+ Nuevo apartado” para registrar el primero.'}</p>`; return; }
    host.innerHTML = `<div class="apt-tablewrap"><table class="apt-tbl"><thead><tr><th>Cliente</th><th>Producto</th><th>Fecha</th><th>Hace</th><th class="r">Precio total</th><th class="r">Abonado</th><th class="r">Saldo</th><th>Estado</th></tr></thead><tbody>${list.map(a => `
      <tr data-id="${esc(a.id)}" tabindex="0" role="button" aria-label="Abrir apartado de ${esc(a.cliente_nombre)}">
        <td data-l="Cliente" class="full"><b>${esc(a.cliente_nombre)}</b><small>${esc(a.cliente_telefono)}</small></td>
        <td data-l="Producto" class="full"><div class="apt-prod"><img class="apt-img" src="${esc(a.producto_imagen || '')}" alt="" loading="lazy" onerror="this.style.opacity=.25"><span><b>${esc(a.producto_nombre)}</b><small>${num(a.cantidad)} unidad${a.cantidad === 1 ? '' : 'es'}</small></span></div></td>
        <td data-l="Fecha">${esc(fmtDT(a.fecha_apartado))}</td>
        <td data-l="Hace">${agoSpan(a.fecha_apartado)}</td>
        <td data-l="Precio total" class="r">${money(a.precio_total)}</td>
        <td data-l="Abonado" class="r">${money(a.total_abonado)}</td>
        <td data-l="Saldo" class="r"><span class="apt-saldo${Number(a.saldo) === 0 ? ' zero' : ''}">${money(a.saldo)}</span></td>
        <td data-l="Estado"><span class="apt-badge apt-badge--${a.estado}">${ESTADOS[a.estado] || esc(a.estado)}</span>${stockBadge(a)}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  /* =========================================================
     DETALLE (abonos, completar, cancelar)
     ========================================================= */
  function renderDetail() {
    const a = byId(openId);
    if (!a) { closeModal(); return; }
    const pct = Math.min(100, Math.round(Number(a.total_abonado) / Number(a.precio_total) * 100));
    const abonos = abonosOf(a), saldo = Number(a.saldo), activo = a.estado === 'activo';
    const wa = 'https://wa.me/504' + a.cliente_telefono.replace(/\D/g, '');
    let h = `<div class="apt-dh"><h2>Apartado <span class="apt-badge apt-badge--${a.estado}" style="vertical-align:4px">${ESTADOS[a.estado]}</span></h2><button type="button" class="apt-x" data-act="close" aria-label="Cerrar">✕</button></div><div class="apt-db">
      <div class="apt-who"><img class="apt-img apt-img--lg" src="${esc(a.producto_imagen || '')}" alt="" onerror="this.style.opacity=.25">
        <div><b>${esc(a.producto_nombre)}</b><small>${num(a.cantidad)} unidad${a.cantidad === 1 ? '' : 'es'}</small><small>👤 ${esc(a.cliente_nombre)} · ${esc(a.cliente_telefono)}</small>
        <small>${a.numero ? esc(aptNo(a.numero)) + ' · ' : ''}Apartado: ${esc(fmtDT(a.fecha_apartado))} · ${agoSpan(a.fecha_apartado)}</small>${a.nota ? `<small>Nota: ${esc(a.nota)}</small>` : ''}</div></div>
      <div class="apt-money"><div><span>Precio total</span><strong>${money(a.precio_total)}</strong></div><div><span>Total abonado</span><strong>${money(a.total_abonado)}</strong></div><div class="pend${saldo === 0 ? ' zero' : ''}"><span>Saldo pendiente</span><strong>${money(saldo)}</strong></div></div>
      <div class="apt-prog" aria-label="${pct}% pagado"><i style="width:${pct}%"></i></div><p class="hint" style="margin:0">${pct}% pagado</p>`;
    if (activo && !a.stock_descontado) h += `<div class="apt-alert">⚠ <b>El inventario de este apartado aún no se descuenta</b> (falló la conexión con GitHub al registrarlo). Pulsa el botón para descontar las ${num(a.cantidad)} unidad${a.cantidad === 1 ? '' : 'es'}; solo se descontará una vez.<br><button type="button" class="btn sm primary" data-act="retry">Reintentar descuento</button></div>`;
    h += `<h3 class="apt-sec">Historial de abonos</h3><div class="apt-abonos">${abonos.length ? abonos.map(b => `<div class="apt-ab"><span>${esc(fmtDT(b.fecha))}</span><b>+ ${money(b.monto)}</b><small>${esc(payTxt(b))}${b.nota ? ' · ' + esc(b.nota) : ''}</small><small>Saldo: ${money(b.saldo_despues)}</small>${avisoBtn(a, b)}</div>`).join('') : '<p class="hint" style="margin:0">Aún no hay abonos registrados.</p>'}</div>`;
    if (activo && saldo > 0) {
      h += `<h3 class="apt-sec">Registrar abono</h3><div class="apt-abform">
        <div class="field"><label for="aptAbMonto">Monto del abono (L.) *</label><input id="aptAbMonto" type="number" inputmode="decimal" min="0.01" max="${saldo}" step="0.01" placeholder="Máx. ${saldo}"></div>
        <div class="field"><label for="aptAbNota">Nota (opcional)</label><input id="aptAbNota" maxlength="200" autocomplete="off" placeholder="Ej.: abono de la quincena"></div>
        ${payFields('aptAb', 'Forma de pago *')}
        <div class="full" style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-act="full">Pagar saldo completo</button><button type="button" class="btn primary" data-act="abono" style="flex:1">Registrar abono</button></div></div>
        <div class="status" id="aptDStatus"></div>`;
    } else h += '<div class="status" id="aptDStatus"></div>';
    if (activo) {
      h += `${saldo === 0 ? '<div class="apt-done">✅ El cliente ya pagó todo. Ya puedes marcar el apartado como <b>COMPLETADO</b>.</div>' : ''}
        <div class="apt-actions"><button type="button" class="btn primary" data-act="complete" ${saldo > 0 || !a.stock_descontado ? 'disabled' : ''} title="${saldo > 0 ? 'Disponible cuando el saldo llegue a L. 0' : ''}">✔ Marcar COMPLETADO</button><button type="button" class="btn danger" data-act="cancel">Cancelar apartado</button></div>
        ${saldo > 0 ? '<p class="hint" style="margin-top:8px">“Marcar COMPLETADO” se activa cuando el saldo pendiente llega a L. 0. Al cancelar, las unidades vuelven al inventario.</p>' : ''}`;
    } else if (a.estado === 'completado') {
      h += `<div class="apt-done">✅ Completado el ${esc(fmtDT(a.fecha_cierre))}. Las unidades salieron del inventario al apartar. Este apartado no se contó como venta.</div>`;
    } else {
      h += `<div class="apt-done">✖ Cancelado el ${esc(fmtDT(a.fecha_cierre))}. ${a.stock_devuelto ? 'Las unidades se devolvieron al inventario (una sola vez).' : 'Nunca se descontó inventario, así que no hubo nada que devolver.'}</div>`;
    }
    h += '</div>';
    drawer.innerHTML = h;
  }
  const dStatus = (t) => { const s = $('aptDStatus'); if (s) s.textContent = t || ''; };
  function openDetail(id) { openId = id; mode = 'detail'; renderDetail(); modal.classList.add('open'); drawer.scrollTop = 0; }
  function closeModal() { modal.classList.remove('open'); mode = null; openId = null; clearInterval(whenTimer); }
  async function refreshAll(keepOpen) { await load(); renderList(); if (keepOpen && mode === 'detail') renderDetail(); }

  async function guarded(fn) {
    if (busy) return; busy = true;
    try { await fn(); } catch (e) { dStatus('⚠ ' + e.message); A.toast(e.message, 'err'); }
    finally { busy = false; }
  }
  function addAbono() {
    return guarded(async () => {
      const a = byId(openId); if (!a) return;
      const monto = r2($('aptAbMonto').value), nota = $('aptAbNota').value.trim();
      if (!(monto > 0)) throw new Error('Escribe un monto mayor que cero.');
      if (monto > Number(a.saldo)) throw new Error(`El abono no puede ser mayor que el saldo pendiente (${money(a.saldo)}).`);
      const pay = readPay('aptAb');
      dStatus('Guardando abono…');
      await db('rpc/apartado_abonar', { method: 'POST', body: { p_id: a.id, p_monto: monto, p_nota: nota || null, p_metodo: pay.metodo, p_banco: pay.banco } });
      await refreshAll(true);
      const n = byId(openId);
      A.toast(n && Number(n.saldo) === 0 ? 'Abono registrado ✔ El saldo quedó en L. 0: ya puedes marcarlo COMPLETADO.' : 'Abono registrado ✔ Saldo actualizado.', 'ok');
    });
  }
  function retryDeduct() {
    return guarded(async () => {
      const a = byId(openId); if (!a) return;
      if (!A.hasToken()) throw new Error('Conecta GitHub (⚙ Conexión) primero.');
      dStatus('Descontando inventario…');
      await applyDeduct(a);
      await refreshAll(true); A.toast('Inventario descontado ✔', 'ok');
    });
  }
  function complete() {
    return guarded(async () => {
      const a = byId(openId); if (!a) return;
      const por = {}; abonosOf(a).forEach(b => { const k = payTxt(b); por[k] = Math.round(((por[k] || 0) + Number(b.monto)) * 100) / 100; });
      const desglose = Object.keys(por).map(k => `   • ${k}: ${money(por[k])}`).join('\n');
      if (!confirm(`¿Marcar como COMPLETADO el apartado de ${a.cliente_nombre}?\n\nSe registrará como VENTA con la fecha de HOY:\n${desglose}\nTotal: ${money(a.precio_total)}\n\nYa no se podrá cancelar ni abonar.`)) return;
      dStatus('Completando y registrando la venta…');
      await db('rpc/apartado_completar', { method: 'POST', body: { p_id: a.id } });
      try { await S.loadSales(true); S.refresh(); } catch (_) {}                 // "Hoy", Caja e Historial se actualizan al instante
      await refreshAll(true); A.toast('Apartado COMPLETADO ✔ · venta registrada con la fecha de hoy', 'ok');
    });
  }
  function cancelApt() {
    return guarded(async () => {
      const a = byId(openId); if (!a) return;
      if (!A.hasToken() && a.stock_descontado) throw new Error('Conecta GitHub (⚙ Conexión) para devolver las unidades al inventario.');
      if (!confirm(`¿Cancelar el apartado de ${a.cliente_nombre}?\n\n${a.stock_descontado ? `Se devolverán ${a.cantidad} unidad${a.cantidad === 1 ? '' : 'es'} de "${a.producto_nombre}" al inventario.\n` : ''}Los abonos (${money(a.total_abonado)}) quedan en el historial; la devolución del dinero al cliente la haces tú.`)) return;
      dStatus('Cancelando…');
      const r = await db('rpc/apartado_cancelar', { method: 'POST', body: { p_id: a.id } });
      const c = Array.isArray(r) ? r[0] : r;
      let msg = 'Apartado cancelado ✔';
      if (c && c.stock_devuelto) {                              // el servidor concede la devolución UNA sola vez
        try { await changeStock(prodOf(a), +a.cantidad, `Admin: apartado cancelado (se devuelve ${a.cantidad} × ${a.producto_nombre})`); msg += ' Unidades devueltas al inventario.'; }
        catch (e) {
          if (e.missing && confirm(`${e.message}\n\n¿Dejar el apartado cancelado de todos modos (no hay dónde devolver las unidades)?`)) msg += ' (el producto ya no existe: no se devolvieron unidades).';
          else { await db('rpc/apartado_revertir_cancelacion', { method: 'POST', body: { p_id: a.id } }).catch(() => {}); await refreshAll(true); throw new Error('No se pudo devolver el inventario, así que el apartado NO se canceló. ' + e.message); }
        }
      }
      await refreshAll(true); A.toast(msg, 'ok');
    });
  }

  /* =========================================================
     AVISO DE CANCELACIÓN DE APARTADO (comprobante informativo de abono)
     · NO es factura ni venta: no toca ventas, facturas, inventario ni abonos.
     · Se genera solo cuando tú pulsas el botón; queda guardado con los valores
       y la fecha de ESE abono (copia fija en la tabla apartado_avisos).
     · Reutiliza el visor/diseño de facturas (CarlandExtra.showDoc / brandHTML).
     ========================================================= */
  const pad = (n, w) => String(n).padStart(w, '0');
  const aptNo = (n) => 'AP-' + pad(n, 4);
  const avNo = (n) => 'AV-' + pad(n, 4);
  function avisoBtn(a, b) {
    const v = avisoByAbono[b.id];
    if (!v && a.estado === 'cancelado') return '';                // un apartado cancelado ya no emite avisos nuevos
    return `<div class="apt-ab__act"><button type="button" class="btn sm" data-act="aviso" data-abono="${esc(b.id)}">${v ? '🧾 Ver aviso ' + esc(avNo(v.numero)) : '🧾 Generar aviso de pago'}</button></div>`;
  }
  /* Visor del documento: usa el de las facturas si está disponible; si el navegador aún tiene
     una versión vieja de admin-extra.js, usa este equivalente (mismas clases y mismo diseño). */
  function brandOf(e) {
    const X = window.CarlandExtra; if (X && X.brandHTML) return X.brandHTML(e);
    const li = (t) => t ? `<p>${esc(t)}</p>` : '';
    return `<div class="doc-brand"><img src="assets/logo.png" alt="" onerror="this.style.display='none'"><div><h1>${esc(e.nombre_comercial || 'CARLAND.1601')}</h1>${li(e.razon_social)}${e.rtn ? `<p>RTN: ${esc(e.rtn)}</p>` : ''}${li(e.direccion)}${li([e.telefono, e.correo].filter(Boolean).join(' · '))}</div></div>`;
  }
  function showDocSafe(html) {
    const X = window.CarlandExtra; if (X && X.showDoc) { X.showDoc(html); return; }
    let el = $('docModal');
    if (!el) {
      el = document.createElement('div'); el.id = 'docModal'; el.className = 'docmodal'; el.hidden = true;
      el.innerHTML = '<div class="doc-bar"><button type="button" class="btn primary" data-print>🖨 Imprimir / Guardar PDF</button><button type="button" class="btn" data-close>Cerrar</button></div><div class="doc-scroll"><div class="doc-sheet" id="docSheet"></div></div>';
      document.body.appendChild(el);
      const close = () => { el.hidden = true; document.body.classList.remove('print-doc'); const g = $('authGate'); if (!g || g.hidden) document.body.classList.remove('is-locked'); };
      el.addEventListener('click', (ev) => { if (ev.target.closest('[data-close]')) close(); else if (ev.target.closest('[data-print]')) window.print(); });
      document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !el.hidden) close(); });
    }
    $('docSheet').innerHTML = html; el.hidden = false;
    document.body.classList.add('print-doc', 'is-locked'); el.querySelector('.doc-scroll').scrollTop = 0;
  }
  function avisoHTML(v) {
    const d = v.datos || {}, e = d.emisor || {};
    const saldo = Number(d.saldo) || 0;
    return `<div class="inv-doc">
      <div class="doc-head">${brandOf(e)}
        <div class="doc-no doc-no--aviso"><h2>AVISO DE CANCELACIÓN DE APARTADO</h2><p class="doc-num">N.º ${esc(avNo(v.numero))}</p><p>Fecha del abono: ${esc(fmtDT(d.abono_fecha))}</p></div></div>
      <div class="doc-aviso-meta">
        <p><b>Cliente:</b> ${esc(d.cliente_nombre)}</p><p><b>Código del apartado:</b> ${d.apartado_numero ? esc(aptNo(d.apartado_numero)) : '—'}</p>
        <p><b>Teléfono:</b> ${esc(d.cliente_telefono)}</p><p><b>Fecha del apartado:</b> ${d.apartado_fecha ? esc(fmtDT(d.apartado_fecha)) : '—'}</p>
      </div>
      <div class="doc-items"><div class="doc-row doc-th" style="grid-template-columns:minmax(0,1fr) 110px"><span>Producto apartado</span><span>Precio total</span></div>
        <div class="doc-prod">${d.producto_imagen ? `<img src="${esc(d.producto_imagen)}" alt="" onerror="this.style.visibility='hidden'">` : '<span></span>'}
          <div><b>${esc(d.producto_nombre)}</b><small>Cantidad: ${num(d.cantidad)} unidad${Number(d.cantidad) === 1 ? '' : 'es'}</small></div><strong>${money(d.precio_total)}</strong></div></div>
      <div class="doc-sum">
        <div><span>Precio total del producto</span><b>${money(d.precio_total)}</b></div>
        <div class="doc-sum--abono"><span>Abono realizado en esta ocasión</span><b>${money(d.abono_monto)}</b></div>
        <div><span>Total acumulado de abonos</span><b>${money(d.total_abonado)}</b></div>
        <div class="doc-sum--saldo"><span>Saldo restante por pagar</span><b>${money(saldo)}</b></div>
      </div>
      ${d.abono_metodo ? `<p class="doc-pay"><b>Forma de pago:</b> ${esc(d.abono_metodo)}${d.abono_banco ? ' · ' + esc(d.abono_banco) : ''}</p>` : ''}
      ${d.abono_nota ? `<p class="doc-pay"><b>Concepto:</b> ${esc(d.abono_nota)}</p>` : ''}
      ${saldo === 0 ? '<p class="doc-pay"><b>El apartado quedó pagado en su totalidad con este abono.</b></p>' : ''}
      ${e.pie ? `<p class="doc-foot">${esc(e.pie)}</p>` : ''}
      <p class="doc-note">Comprobante informativo de abono a un apartado. No es una factura de venta: la venta se concreta al pagar el saldo total. Aviso generado el ${esc(fmtDT(v.created_at))}.</p>
      <div class="doc-sign"><div>Recibido por</div><div>Cliente</div></div></div>`;
  }
  function avisoDe(abonoId) {
    return guarded(async () => {
      let v = avisoByAbono[abonoId];
      if (!v) {
        const a = byId(openId), b = a && abonosOf(a).find(x => x.id === abonoId);
        if (!b) return;
        if (!confirm(`¿Generar el aviso de pago de este abono (${money(b.monto)}, ${fmtDT(b.fecha)})?\n\nQuedará guardado con estos valores y no cambia ventas, inventario ni abonos.`)) return;
        dStatus('Generando aviso…');
        try {
          const r = await db('rpc/apartado_generar_aviso', { method: 'POST', body: { p_abono_id: abonoId } });
          v = Array.isArray(r) ? r[0] : r;
        } catch (e) {
          if (/apartado_generar_aviso|apartado_avisos|schema cache|could not find|does not exist/i.test(e.message)) throw new Error('Falta ejecutar supabase-migracion-v4-avisos-apartados.sql en Supabase (SQL Editor > New query > pegar todo > Run).');
          throw e;
        }
        if (!v || !v.id) throw new Error('No se pudo generar el aviso.');
        avisoByAbono[abonoId] = v; avisosOk = true;
        dStatus(''); if (mode === 'detail') renderDetail();
        A.toast('Aviso generado ✔', 'ok');
      }
      showDocSafe(avisoHTML(v));
    });
  }

  /* =========================================================
     NUEVO APARTADO
     ========================================================= */
  let sel = null, totalTouched = false, whenTimer = null;
  function openNew() {
    sel = null; totalTouched = false; mode = 'new'; openId = null;
    drawer.innerHTML = `<div class="apt-dh"><h2>Nuevo apartado</h2><button type="button" class="apt-x" data-act="close" aria-label="Cerrar">✕</button></div>
      <form class="apt-db" id="aptForm" novalidate>
        <div class="grid2">
          <div class="field"><label for="aptFName">Nombre del cliente *</label><input id="aptFName" maxlength="80" autocomplete="off" placeholder="Ej.: Juan Pérez"></div>
          <div class="field"><label for="aptFPhone">Teléfono *</label><input id="aptFPhone" type="tel" inputmode="tel" maxlength="20" autocomplete="off" placeholder="9999-9999"></div>
        </div>
        <div class="field"><label>Producto apartado * <span class="hint">(del inventario, solo con existencias)</span></label>
          <div id="aptFSel"></div>
          <div id="aptFFind"><input id="aptFSearch" type="search" placeholder="Buscar producto…" autocomplete="off"><div class="apt-pick" id="aptFPick"></div></div></div>
        <div class="grid2">
          <div class="field"><label for="aptFQty">Cantidad de unidades *</label><input id="aptFQty" type="number" inputmode="numeric" min="1" step="1" value="1"><span class="hint" id="aptFQtyHint"></span></div>
          <div class="field"><label for="aptFTotal">Precio total del producto (L.) *</label><input id="aptFTotal" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0"><span class="hint">Se calcula solo (precio × cantidad); puedes cambiarlo.</span></div>
          <div class="field"><label for="aptFPaid">Cantidad abonada (L.)</label><input id="aptFPaid" type="number" inputmode="decimal" min="0" step="0.01" value="0"></div>
          ${payFields('aptF', 'Forma de pago del abono *')}
          <div class="field"><label>Fecha y hora del apartado</label><input id="aptFWhen" readonly tabindex="-1"><span class="hint">Se registra automáticamente (hora de Honduras).</span></div>
        </div>
        <div class="apt-calc"><span>Saldo pendiente por pagar</span><strong id="aptFBal">L. 0</strong></div>
        <div class="field"><label for="aptFNote">Nota (opcional)</label><input id="aptFNote" maxlength="200" autocomplete="off" placeholder="Ej.: lo recoge el sábado"></div>
        <div class="status" id="aptFStatus" role="status"></div>
        <div class="apt-sticky"><button type="button" class="btn" data-act="close">Cancelar</button><button type="submit" class="btn primary" id="aptFSave">Registrar apartado</button></div>
      </form>`;
    modal.classList.add('open'); drawer.scrollTop = 0;
    tickWhen(); clearInterval(whenTimer); whenTimer = setInterval(tickWhen, 20000);
    renderSel(); renderPick();
    if (!prods().length) A.ensureProducts().then(() => { if (mode === 'new') renderPick(); });
    setTimeout(() => { const f = $('aptFName'); if (f) f.focus(); }, 60);
  }
  const tickWhen = () => { const w = $('aptFWhen'); if (w) w.value = fmtDT(new Date().toISOString()); };
  function pickable() {
    const q = norm(($('aptFSearch') || {}).value || '');
    return prods().filter(p => p.estado !== 'Agotado' && (stockOf(p) || 0) > 0 && (!q || norm([p.nombre, p.marca, p.categoria].join(' ')).includes(q)));
  }
  function renderPick() {
    const host = $('aptFPick'); if (!host) return;
    if (!prods().length) { host.innerHTML = '<p class="hint">Cargando el catálogo…</p>'; return; }
    const list = pickable();
    host.innerHTML = list.slice(0, 40).map(p => `<button type="button" class="apt-pk" data-i="${prods().indexOf(p)}"><img src="${esc(p.imagen)}" alt="" loading="lazy" onerror="this.style.opacity=.25"><span><b>${esc(p.nombre)}</b><small>${money(p.precio)} · ${num(stockOf(p))} disponible${stockOf(p) === 1 ? '' : 's'}</small></span></button>`).join('')
      || '<p class="hint">No hay productos con existencias que coincidan.</p>';
  }
  function renderSel() {
    const box = $('aptFSel'), find = $('aptFFind'); if (!box) return;
    find.hidden = !!sel;
    box.innerHTML = sel ? `<div class="apt-sel"><img src="${esc(sel.imagen)}" alt="" onerror="this.style.opacity=.25"><span><b>${esc(sel.nombre)}</b><small>${money(sel.precio)} c/u · ${num(stockOf(sel))} disponible${stockOf(sel) === 1 ? '' : 's'}</small></span><button type="button" class="btn sm" data-act="unpick">Cambiar</button></div>` : '';
    $('aptFQtyHint').textContent = sel ? `Máximo: ${num(stockOf(sel))}` : '';
    recalc();
  }
  function recalc() {
    const q = Math.floor(Number(($('aptFQty') || {}).value) || 0);
    if (sel && !totalTouched) $('aptFTotal').value = q > 0 ? r2((Number(sel.precio) || 0) * q) : '';
    const tot = r2($('aptFTotal') ? $('aptFTotal').value : 0), paid = r2($('aptFPaid') ? $('aptFPaid').value : 0);
    const bal = $('aptFBal'); if (bal) bal.textContent = money(Math.max(0, tot - paid));
  }
  async function submitNew() {
    if (busy) return;
    const st = $('aptFStatus'), save = $('aptFSave'); st.textContent = '';
    const nombre = $('aptFName').value.trim().replace(/\s+/g, ' '), tel = phoneNorm($('aptFPhone').value);
    const q = Number($('aptFQty').value), total = r2($('aptFTotal').value), paid = r2($('aptFPaid').value || 0);
    if (nombre.length < 2) { st.textContent = '⚠ Escribe el nombre del cliente.'; return; }
    if (!tel) { st.textContent = '⚠ Teléfono inválido (8 dígitos, ej.: 9999-9999).'; return; }
    if (!sel) { st.textContent = '⚠ Elige el producto del inventario.'; return; }
    if (!Number.isInteger(q) || q < 1) { st.textContent = '⚠ La cantidad debe ser un número entero de 1 o más.'; return; }
    const avail = stockOf(sel);
    if (avail === null || q > avail) { st.textContent = `⚠ No hay existencias suficientes: solo hay ${avail || 0} disponible${avail === 1 ? '' : 's'}.`; return; }
    if (!(total > 0)) { st.textContent = '⚠ Escribe el precio total.'; return; }
    if (paid < 0) { st.textContent = '⚠ El abono no puede ser negativo.'; return; }
    if (paid > total) { st.textContent = '⚠ El abono no puede ser mayor que el precio total.'; return; }
    let pay = { metodo: null, banco: null };
    if (paid > 0) { try { pay = readPay('aptF'); } catch (e) { st.textContent = '⚠ ' + e.message; return; } }
    if (!A.hasToken()) { st.textContent = '⚠ Para descontar inventario conecta GitHub (⚙ Conexión).'; return; }
    busy = true; save.disabled = true;
    try {
      st.textContent = 'Verificando existencias…';
      const fresh = (await A.fetchProducts()).list, f = fresh.find(x => sameP(x, sel));
      if (!f) throw new Error(`"${sel.nombre}" ya no existe en el catálogo.`);
      const n = stockOf(f);
      if (n === null || n < q) throw new Error(`No hay existencias suficientes: solo ${n || 0} de "${sel.nombre}".`);
      st.textContent = 'Guardando apartado…';
      const r = await db('rpc/crear_apartado', { method: 'POST', body: { p_cliente_nombre: nombre, p_cliente_telefono: tel, p_producto_nombre: sel.nombre, p_producto_imagen: sel.imagen, p_categoria: groupOf(sel), p_cantidad: q, p_precio_total: total, p_abono: paid, p_nota: $('aptFNote').value.trim() || null, p_metodo: pay.metodo, p_banco: pay.banco } });
      const a = Array.isArray(r) ? r[0] : r;
      let warn = '';
      st.textContent = 'Descontando inventario…';
      try { await applyDeduct(a); } catch (e) { warn = 'El apartado se guardó, pero NO se pudo descontar el inventario (' + e.message + '). Ábrelo y pulsa “Reintentar descuento”.'; }
      busy = false;
      await refreshAll(false);
      filter = 'activo'; renderList();
      closeModal();
      A.toast(warn || 'Apartado registrado ✔ Inventario descontado.', warn ? 'err' : 'ok');
      if (warn && a) openDetail(a.id);
    } catch (e) { st.textContent = '⚠ ' + e.message; }
    finally { busy = false; if (save) save.disabled = false; }
  }

  /* ---------- eventos ---------- */
  $('aptNew').addEventListener('click', openNew);
  $('aptReload').addEventListener('click', async () => { $('aptList').innerHTML = '<p class="apt-empty">Cargando apartados…</p>'; await A.reloadProducts(); await refreshAll(false); });
  $('aptChips').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; renderList(); } });
  $('aptQ').addEventListener('input', (e) => { query = e.target.value; renderList(); });
  $('aptList').addEventListener('click', (e) => { const r = e.target.closest('tr[data-id]'); if (r) openDetail(r.dataset.id); });
  $('aptList').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-id]')) { e.preventDefault(); openDetail(e.target.dataset.id); } });
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) closeModal(); });
  drawer.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (b) {
      const act = b.dataset.act;
      if (act === 'close') closeModal();
      else if (act === 'unpick') { sel = null; totalTouched = false; $('aptFTotal').value = ''; renderSel(); renderPick(); }
      else if (act === 'full') { const a = byId(openId); if (a) $('aptAbMonto').value = Number(a.saldo); }
      else if (act === 'abono') addAbono();
      else if (act === 'retry') retryDeduct();
      else if (act === 'complete') complete();
      else if (act === 'cancel') cancelApt();
      else if (act === 'aviso') avisoDe(b.dataset.abono);
      return;
    }
    const pk = e.target.closest('.apt-pk');
    if (pk) { const p = prods()[+pk.dataset.i]; if (p) { sel = p; totalTouched = false; $('aptFQty').value = 1; renderSel(); } }
  });
  drawer.addEventListener('input', (e) => {
    if (e.target.id === 'aptFSearch') renderPick();
    else if (e.target.id === 'aptFTotal') { totalTouched = true; recalc(); }
    else if (e.target.id === 'aptFQty') {
      if (sel) { const max = stockOf(sel); if (max !== null && Number(e.target.value) > max) { e.target.value = max; A.toast(`Solo hay ${max} disponible${max === 1 ? '' : 's'}.`, 'err'); } }
      recalc();
    } else if (e.target.id === 'aptFPaid') recalc();
  });
  drawer.addEventListener('change', (e) => {                      // el banco solo aparece si la forma de pago es Transferencia
    const m = /^(aptAb|aptF)Met$/.exec(e.target.id);
    if (m && $(m[1] + 'BankW')) $(m[1] + 'BankW').style.display = e.target.value === 'Transferencia' ? '' : 'none';
  });
  drawer.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'aptForm') submitNew(); });
  drawer.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'aptAbMonto') { e.preventDefault(); addAbono(); } });

  /* "Hace cuánto" se actualiza solo cada minuto sin volver a dibujar nada */
  setInterval(() => { if (!pane.hidden || modal.classList.contains('open')) document.querySelectorAll('[data-ago]').forEach(el => { el.textContent = ago(el.dataset.ago); }); }, 30000);

  /* Se carga cada vez que se abre la pestaña (datos frescos) */
  document.addEventListener('carland:pane', async (e) => {
    if (e.detail !== 'apartados') return;
    renderList();
    await A.ensureProducts();
    await load(); renderList();
  });
  /* Si cambia el catálogo (p. ej. tras descontar), refresca el selector abierto */
  document.addEventListener('carland:products', () => { if (mode === 'new') { if (sel) { const f = prods().find(x => sameP(x, sel)); if (f) sel = f; } renderPick(); } });
  window.CarlandApartados = { ready: true, reload: () => refreshAll(true) };
})();
