/* =========================================================
   CARLAND 1601 — VISITAS y HERRAMIENTAS (panel admin)
   · 👁 Visitas: qué productos abre más la gente (requiere migración v10).
   · 🧰 Herramientas: tema de temporada (tema.js) y respaldo descargable.
   Se carga DESPUÉS de admin-resenas.js.
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready) return;
  const A = S.A, { db, esc } = S;
  const vPane = document.querySelector('[data-pane="visitas"]');
  const hPane = document.querySelector('[data-pane="herramientas"]');
  if (!vPane || !hPane) return;
  const $ = (id) => document.getElementById(id);
  const toast = (m, t) => { try { A.toast(m, t || 'ok'); } catch (e) { alert(m); } };

  const css = document.createElement('style');
  css.textContent = `
  .hv-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}
  .hv-head h2{margin:0;font-family:var(--font-display);font-size:26px}
  .hv-chips{display:flex;gap:6px;flex-wrap:wrap}
  .hv-chip{padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--text);font-weight:700;font-size:13px;cursor:pointer}
  .hv-chip.on{background:var(--grad);border-color:transparent;color:#fff}
  .hv-t{width:100%;border-collapse:collapse;margin-top:10px}
  .hv-t th,.hv-t td{padding:9px 8px;text-align:left;border-bottom:1px solid var(--line-soft,var(--line));font-size:14px}
  .hv-t th{color:var(--muted);font-size:12px;font-weight:700}
  .hv-t td.n{font-family:var(--font-mono);text-align:right}.hv-t th.n{text-align:right}
  .hv-bar{height:6px;border-radius:99px;background:var(--grad);min-width:2px}
  .hv-card{padding:16px;margin-bottom:14px;background:var(--surface);border:1px solid var(--line);border-radius:14px}
  .hv-card h3{margin:0 0 6px}.hv-card p{margin:0 0 10px;color:var(--muted);font-size:13.5px;line-height:1.5}
  .hv-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  `;
  document.head.appendChild(css);

  /* ---------- 👁 Visitas ---------- */
  let days = 7;
  vPane.innerHTML = `<div class="hv-head"><h2>👁 Visitas por producto</h2><div class="hv-chips" id="hvChips"></div></div>
    <p style="color:var(--muted);font-size:13px;margin:0 0 6px">Cada vez que alguien abre un producto en la tienda cuenta como una visita (una por persona y por sesión). "Vendidas" son las unidades de ventas no anuladas en el mismo período. Mucha visita y pocas ventas = revisa precio, foto o descripción.</p>
    <div id="hvBody"></div>`;
  const chips = () => { $('hvChips').innerHTML = [[7, '7 días'], [30, '30 días'], [90, '90 días']].map(([d, l]) => `<button class="hv-chip ${days === d ? 'on' : ''}" data-d="${d}">${l}</button>`).join(''); };
  async function loadVisits() {
    chips(); $('hvBody').innerHTML = '<p style="color:var(--muted)">Cargando…</p>';
    try {
      const since = new Date(Date.now() - days * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' });
      const rows = await db(`visitas_producto?select=producto_key,producto_nombre,vistas&dia=gte.${since}&limit=20000`) || [];
      await S.loadSales(); const cut = Date.now() - days * 864e5, sold = {};
      (S.getSales() || []).filter(s => s.estado !== 'anulada' && new Date(s.fecha).getTime() >= cut)
        .forEach(s => (s.venta_items || []).forEach(i => { sold[i.producto_nombre] = (sold[i.producto_nombre] || 0) + Number(i.cantidad || 0); }));
      const by = {};
      rows.forEach(r => { const o = by[r.producto_key] || (by[r.producto_key] = { n: r.producto_nombre, v: 0 }); o.v += r.vistas; });
      const list = Object.values(by).sort((a, b) => b.v - a.v).slice(0, 50);
      if (!list.length) { $('hvBody').innerHTML = '<p style="color:var(--muted)">Todavía no hay visitas registradas en este período. (Si es la primera vez, corre supabase-migracion-v10-visitas-seguimiento.sql.)</p>'; return; }
      const max = list[0].v;
      $('hvBody').innerHTML = `<table class="hv-t"><thead><tr><th>#</th><th>Producto</th><th class="n">Visitas</th><th class="n">Vendidas</th><th style="width:22%"></th></tr></thead><tbody>${list.map((o, i) =>
        `<tr><td>${i + 1}</td><td>${esc(o.n)}</td><td class="n">${o.v}</td><td class="n">${sold[o.n] || 0}</td><td><div class="hv-bar" style="width:${Math.max(2, Math.round(o.v / max * 100))}%"></div></td></tr>`).join('')}</tbody></table>`;
    } catch (e) {
      $('hvBody').innerHTML = `<div class="notice">${esc(/migraci|does not exist|schema cache|visitas/i.test(e.message) ? 'Falta ejecutar supabase-migracion-v10-visitas-seguimiento.sql en Supabase (SQL Editor).' : e.message)}</div>`;
    }
  }
  vPane.addEventListener('click', (e) => { const b = e.target.closest('.hv-chip'); if (b) { days = Number(b.dataset.d); loadVisits(); } });

  /* ---------- 🧰 Herramientas ---------- */
  hPane.innerHTML = `
    <div class="hv-head"><h2>🧰 Herramientas</h2></div>
    <div class="hv-card"><h3>🎉 Tema de temporada</h3>
      <p>Controla los personajes, la nieve y las luces de la tienda (hoy: Reyes Magos). <b>Automático</b> se activa solo del 20 de noviembre al 7 de enero.</p>
      <div class="hv-row"><select id="tmModo"><option value="auto">Automático (por fechas)</option><option value="on">Siempre encendido</option><option value="off">Apagado</option></select>
      <button class="btn primary" id="tmSave">Guardar tema</button><span id="tmMsg" style="color:var(--muted);font-size:13px"></span></div></div>
    <div class="hv-card"><h3>💾 Respaldo</h3>
      <p>Descarga un archivo con tus productos, ventas, clientes y reseñas. Guárdalo en tu computadora o en Google Drive de vez en cuando.</p>
      <div class="hv-row"><button class="btn primary" id="bkGo">⬇ Descargar respaldo</button><span id="bkMsg" style="color:var(--muted);font-size:13px"></span></div></div>`;

  async function loadTema() {
    try {
      const r = await fetch('./tema.js?t=' + Date.now(), { cache: 'no-store' }); const t = await r.text();
      const m = t.match(/CARLAND_TEMA\s*=\s*"(auto|on|off)"/); if (m) $('tmModo').value = m[1];
    } catch (e) {}
  }
  $('tmSave').addEventListener('click', async () => {
    const btn = $('tmSave'), msg = $('tmMsg'), modo = $('tmModo').value;
    if (!A.hasToken()) return toast('Primero conecta GitHub (⚙ Conexión).', 'err');
    btn.disabled = true; msg.textContent = 'Guardando…';
    try {
      let sha; try { sha = (await A.api('tema.js')).sha; } catch (e) { if (e.status !== 404) throw e; }
      const content = `/* Tema de temporada. Lo cambia el panel admin (🧰 Herramientas).\n   "auto" = por fechas (20 nov – 7 ene) · "on" = siempre encendido · "off" = apagado */\nwindow.CARLAND_TEMA = "${modo}";\n`;
      const body = { message: 'Tema de temporada: ' + modo, content: A.utf8ToB64(content) };
      if (sha) body.sha = sha;
      await A.api('tema.js', { method: 'PUT', body: JSON.stringify(body) });
      msg.textContent = 'Guardado ✔ (tarda 1–2 min en verse en la tienda)'; toast('Tema guardado ✔');
    } catch (e) { msg.textContent = ''; toast(e.message, 'err'); }
    finally { btn.disabled = false; }
  });

  $('bkGo').addEventListener('click', async () => {
    const btn = $('bkGo'), msg = $('bkMsg'); btn.disabled = true; msg.textContent = 'Preparando…';
    try {
      const out = { generado: new Date().toISOString(), version: 1 };
      try { await A.ensureProducts(); out.productos = A.products; } catch (e) { out.productos = []; }
      try { await S.loadSales(true); out.ventas = S.getSales() || []; } catch (e) { out.ventas = []; }
      try { out.resenas = await db('resenas?select=*&order=id.asc&limit=5000') || []; } catch (e) { out.resenas = []; }
      const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' });
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `carland-respaldo-${day}.json`;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      msg.textContent = `Listo: ${out.productos.length} productos, ${out.ventas.length} ventas, ${out.resenas.length} reseñas.`;
    } catch (e) { msg.textContent = ''; toast(e.message, 'err'); }
    finally { btn.disabled = false; }
  });

  document.addEventListener('carland:pane', (e) => { if (e.detail === 'visitas') loadVisits(); if (e.detail === 'herramientas') loadTema(); });
})();
