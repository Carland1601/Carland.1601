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
  .hv-chart{display:flex;align-items:flex-end;gap:3px;height:130px;padding-top:6px;overflow-x:auto}
  .hv-col{position:relative;flex:1 0 12px;max-width:38px;height:100%;display:flex;align-items:flex-end;justify-content:center;gap:1px}
  .hv-col i{display:block;width:45%;min-height:1px;border-radius:3px 3px 0 0}
  .hv-col i.a,.hv-leg span.a{background:#c9575f}.hv-col i.b,.hv-leg span.b{background:#f0b34b}
  .hv-col span{position:absolute;bottom:-16px;font-size:9px;color:var(--muted)}
  .hv-chart{padding-bottom:18px}
  .hv-leg{display:flex;gap:10px;align-items:center;font-size:12px;color:var(--muted);margin-top:8px}.hv-leg span{display:inline-block;width:12px;height:12px;border-radius:3px}
  `;
  document.head.appendChild(css);

  /* ---------- 👁 Visitas ---------- */
  let days = 7, sortBy = 'v', qText = '', last = null;
  vPane.innerHTML = `<div class="hv-head"><h2>👁 Visitas</h2><div class="hv-chips" id="hvChips"></div></div>
    <p style="color:var(--muted);font-size:13px;margin:0 0 6px">Una visita = una persona por sesión. <b>Tienda</b> cuenta a quien entra a la página; <b>productos</b> cuenta cada vez que alguien abre un producto. Mucha visita y pocas ventas = revisa precio, foto o descripción.</p>
    <div id="hvKpis"></div><div id="hvBody"></div>`;
  const PERIODS = [[1, 'Hoy'], [7, '7 días'], [30, '30 días'], [90, '90 días'], [0, 'Todo']];
  const chips = () => { $('hvChips').innerHTML = PERIODS.map(([d, l]) => `<button class="hv-chip ${days === d ? 'on' : ''}" data-d="${d}">${l}</button>`).join(''); };
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' });
  const dayAgo = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' });
  async function fetchAll(path) {   // Supabase entrega máx. 1000 filas por llamada: se pide por páginas
    let out = [], off = 0;
    for (;;) {
      const r = await db(`${path}&limit=1000&offset=${off}`) || [];
      out = out.concat(r); if (r.length < 1000 || off > 300000) break; off += 1000;
    }
    return out;
  }
  const nf = (n) => Number(n || 0).toLocaleString('es-HN');
  async function loadVisits() {
    chips(); $('hvBody').innerHTML = '<p style="color:var(--muted)">Cargando…</p>'; $('hvKpis').innerHTML = '';
    const since = days === 1 ? today() : (days > 1 ? dayAgo(days - 1) : '');
    const f = since ? `&dia=gte.${since}` : '';
    let prodRows = [], pageRows = [], pageErr = '', prodErr = '';
    try { prodRows = await fetchAll(`visitas_producto?select=dia,producto_key,producto_nombre,vistas${f}&order=dia.asc,producto_key.asc`); }
    catch (e) { prodErr = e.message || String(e); }
    try { pageRows = await fetchAll(`visitas_pagina?select=dia,vistas${f}&order=dia.asc`); }
    catch (e) { pageErr = e.message || String(e); }
    try { await S.loadSales(); } catch (e) { }
    const cut = since ? new Date(since + 'T00:00:00-06:00').getTime() : 0, sold = {};
    (S.getSales() || []).filter(s => s.estado !== 'anulada' && new Date(String(s.fecha).slice(0, 10) + 'T12:00:00-06:00').getTime() >= cut)
      .forEach(s => (s.venta_items || []).forEach(i => { sold[i.producto_nombre] = (sold[i.producto_nombre] || 0) + Number(i.cantidad || 0); }));
    // productos: todos los del catálogo (aunque tengan 0 visitas) + los que tuvieron visitas
    const by = {}, perDay = {};
    (S.prods() || []).forEach(p => { by[p.imagen] = { k: p.imagen, n: p.nombre, v: 0 }; });
    prodRows.forEach(r => { const o = by[r.producto_key] || (by[r.producto_key] = { k: r.producto_key, n: r.producto_nombre, v: 0 }); o.v += r.vistas; perDay[r.dia] = (perDay[r.dia] || 0) + r.vistas; });
    const list = Object.values(by);
    last = { list, sold, pageRows, perDay, pageErr, prodErr, since };
    drawVisits();
  }
  function drawVisits() {
    const { list, sold, pageRows, perDay, pageErr, prodErr, since } = last;
    const totalProd = list.reduce((a, o) => a + o.v, 0), seen = list.filter(o => o.v > 0).length;
    const pv = {}; pageRows.forEach(r => { pv[r.dia] = r.vistas; });
    const totalPage = pageRows.reduce((a, r) => a + r.vistas, 0);
    const firstDay = since || [...pageRows.map(r => r.dia), ...Object.keys(perDay)].sort()[0] || today();
    const nDays = Math.max(1, Math.round((new Date(today()) - new Date(firstDay)) / 864e5) + 1);
    const kpi = (l, v, s) => `<div class="kpi"><span>${l}</span><strong>${v}</strong>${s ? `<small style="color:var(--muted)">${s}</small>` : ''}</div>`;
    $('hvKpis').innerHTML = `<div class="kpis">${pageErr ? kpi('Visitas a la tienda', '—', 'Falta la migración v11') : kpi('Visitas a la tienda', nf(totalPage), `${nf(Math.round(totalPage / nDays))} por día · hoy ${nf(pv[today()] || 0)}`)}
      ${kpi('Productos abiertos', nf(totalProd), prodErr ? 'Falta la migración v10' : `${nf(Math.round(totalProd / nDays))} por día`)}
      ${kpi('Productos vistos', `${seen} / ${list.length}`, `${list.length - seen} sin ninguna visita`)}</div>`;
    // gráfica diaria (máx. 90 días)
    const dayList = []; const end = new Date(today() + 'T12:00:00Z'); const span = Math.min(nDays, 90);
    for (let k = span - 1; k >= 0; k--) { const d = new Date(end - k * 864e5).toISOString().slice(0, 10); dayList.push(d); }
    const mx = Math.max(1, ...dayList.map(d => Math.max(pv[d] || 0, perDay[d] || 0)));
    const chart = `<div class="hv-card"><h3>Por día <small style="color:var(--muted);font-weight:400">(${span} ${span === 1 ? 'día' : 'días'}${nDays > 90 ? ', los últimos 90' : ''})</small></h3>
      <div class="hv-chart">${dayList.map(d => `<div class="hv-col" title="${d}: ${pv[d] || 0} a la tienda · ${perDay[d] || 0} productos abiertos"><i class="a" style="height:${Math.round((pv[d] || 0) / mx * 100)}%"></i><i class="b" style="height:${Math.round((perDay[d] || 0) / mx * 100)}%"></i><span>${d.slice(8)}</span></div>`).join('')}</div>
      <div class="hv-leg"><span class="a"></span> Visitas a la tienda <span class="b"></span> Productos abiertos</div></div>`;
    // tabla completa
    const q = qText.trim().toLowerCase();
    let rows = list.filter(o => !q || String(o.n).toLowerCase().includes(q));
    const sorters = { v: (a, b) => b.v - a.v, z: (a, b) => a.v - b.v, s: (a, b) => (sold[b.n] || 0) - (sold[a.n] || 0), n: (a, b) => String(a.n).localeCompare(String(b.n), 'es') };
    rows.sort(sorters[sortBy] || sorters.v);
    if (sortBy === 'z') rows = rows.slice().sort((a, b) => a.v - b.v || String(a.n).localeCompare(String(b.n), 'es'));
    const max = Math.max(1, ...list.map(o => o.v));
    const table = `<div class="hv-card"><h3>Visitas por producto <small style="color:var(--muted);font-weight:400">(${rows.length} de ${list.length})</small></h3>
      <div class="hv-row" style="margin-bottom:6px"><input id="hvQ" placeholder="Buscar producto…" value="${esc(qText)}" style="flex:1;min-width:160px">
      <select id="hvSort"><option value="v">Más vistos</option><option value="z">Menos vistos</option><option value="s">Más vendidos</option><option value="n">A–Z</option></select></div>
      <div style="overflow-x:auto"><table class="hv-t"><thead><tr><th>#</th><th>Producto</th><th class="n">Visitas</th><th class="n">Vendidas</th><th class="n">Conv.</th><th style="width:20%"></th></tr></thead><tbody>${rows.map((o, i) => {
        const s = sold[o.n] || 0, cv = o.v ? Math.round(s / o.v * 100) + '%' : '—';
        return `<tr><td>${i + 1}</td><td>${esc(o.n)}</td><td class="n">${nf(o.v)}</td><td class="n">${s}</td><td class="n">${cv}</td><td><div class="hv-bar" style="width:${o.v ? Math.max(2, Math.round(o.v / max * 100)) : 0}%"></div></td></tr>`; }).join('') || '<tr><td colspan="6" style="color:var(--muted)">Sin resultados.</td></tr>'}</tbody></table></div></div>`;
    const notes = [pageErr ? 'Para contar las visitas a la tienda falta ejecutar <b>supabase-migracion-v11-visitas-pagina.sql</b> en Supabase (SQL Editor).' : '', prodErr ? 'Para contar visitas por producto falta ejecutar <b>supabase-migracion-v10-visitas-seguimiento.sql</b>.' : ''].filter(Boolean);
    $('hvBody').innerHTML = (notes.length ? `<div class="notice">${notes.join('<br>')}</div>` : '') + chart + table;
    const sel = $('hvSort'); sel.value = sortBy;
    sel.onchange = () => { sortBy = sel.value; drawVisits(); };
    const inp = $('hvQ'); inp.oninput = () => { qText = inp.value; const pos = inp.selectionStart; drawVisits(); const n = $('hvQ'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } };
  }
  vPane.addEventListener('click', (e) => { const b = e.target.closest('.hv-chip'); if (b) { days = Number(b.dataset.d); loadVisits(); } });

  /* ---------- 🧰 Herramientas ---------- */
  hPane.innerHTML = `
    <div class="hv-head"><h2>🧰 Herramientas</h2></div>
    <div class="hv-card"><h3>🎉 Tema de temporada</h3>
      <p>Controla los personajes, la nieve y las luces de la tienda (Navidad con Santa y nieve del 20 nov al 25 dic; Año Nuevo con Santa y fuegos artificiales del 26 al 31 dic; Reyes Magos del 1 al 7 ene). <b>Automático</b> sigue esas fechas solo.</p>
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
