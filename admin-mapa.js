/* =========================================================
   CARLAND 1601 — MAPA DE CALOR DE HONDURAS (Dashboard del panel)
   · Pinta los 18 departamentos según los pedidos / ventas / unidades con envío.
   · Filtros: año, mes, departamento y ciudad (municipio).
   · Datos reales: salen de las ventas guardadas en Supabase (campos de entrega).
   · Solo LEE información: no modifica ventas ni inventario.
   Requiere honduras-mapa.js (formas de los departamentos).
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready || !window.HN_MAPA) return;
  const host = document.getElementById('dashMapa');
  if (!host) return;
  const { esc, money, num } = S;
  const MAP = window.HN_MAPA, DEPS = MAP.dep;
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const byNorm = {}; DEPS.forEach(d => { byNorm[norm(d.name)] = d; });
  const SHORT = { 'Francisco Morazán': 'F. Morazán', 'Gracias a Dios': 'G. a Dios', 'Islas de la Bahía': 'Islas Bahía', 'Santa Bárbara': 'Sta. Bárbara' };
  const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const STOPS = ['#5a2d38', '#8f3a47', '#c9575f', '#f08a4b', '#ffd166'];
  const F = { year: '', month: '', dep: '', city: '', metric: 'pedidos' };
  let sel = '';                                   // departamento seleccionado (id)

  /* ---------- estilos ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .mp{margin-bottom:16px;padding:18px;border-radius:18px;background:linear-gradient(160deg,var(--surface),#1a161b);border:1px solid var(--line);box-shadow:0 10px 30px rgba(0,0,0,.25)}
  .mp__head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
  .mp__head h3{margin:0;font-family:var(--font-display);font-size:24px}
  .mp__head small{display:block;color:var(--muted);font-size:12.5px;font-weight:400;font-family:var(--font-body)}
  .mp__filters{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:14px}
  .mp__filters label{display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted)}
  .mp__filters select{min-height:40px;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:var(--surface2);color:var(--text);font:inherit;font-size:14px;text-transform:none;letter-spacing:0;font-weight:500}
  .mp__kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
  .mp__kpi{padding:12px 14px;border-radius:14px;background:var(--surface2);border:1px solid var(--line)}
  .mp__kpi span{display:block;font-size:11px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted)}
  .mp__kpi b{display:block;margin-top:2px;font-family:var(--font-display);font-size:24px;line-height:1.15;overflow-wrap:anywhere}
  .mp__kpi small{color:var(--muted);font-size:11.5px}
  .mp__body{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
  .mp__map{position:relative;min-width:0}
  .mp__map svg{display:block;width:100%;height:auto;max-height:560px}
  .mp__dep{stroke:#120f13;stroke-width:1.2;stroke-linejoin:round;cursor:pointer;transition:filter .15s,stroke .15s,stroke-width .15s;outline:none}
  .mp__dep:hover,.mp__dep:focus-visible{filter:brightness(1.25);stroke:#fff;stroke-width:2}
  .mp__dep.is-sel{stroke:#fff;stroke-width:2.6;filter:brightness(1.15)}
  .mp__lab{pointer-events:none;font-family:var(--font-body);font-weight:700;fill:#fff;paint-order:stroke;stroke:rgba(10,8,10,.85);stroke-width:3px;stroke-linejoin:round;text-anchor:middle}
  .mp--narrow .mp__lab--n{display:none}
  .mp__tip{position:absolute;z-index:5;pointer-events:none;padding:8px 11px;border-radius:10px;background:rgba(10,8,10,.94);border:1px solid var(--line);font-size:12.5px;line-height:1.4;white-space:nowrap;box-shadow:0 8px 24px rgba(0,0,0,.5)}
  .mp__tip b{display:block;font-size:13.5px}
  .mp__legend{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:12px;color:var(--muted)}
  .mp__legend i{flex:1;height:10px;border-radius:99px;background:linear-gradient(90deg,#5a2d38,#8f3a47,#c9575f,#f08a4b,#ffd166)}
  .mp__legend em{font-style:normal;color:var(--text);font-weight:700}
  .mp__side{display:flex;flex-direction:column;gap:14px;min-width:0}
  .mp__card{padding:13px 14px;border-radius:14px;background:var(--surface2);border:1px solid var(--line)}
  .mp__card h4{margin:0 0 8px;font-size:13px;font-weight:800;letter-spacing:.3px}
  .mp__rank{display:flex;flex-direction:column;gap:7px;max-height:300px;overflow:auto}
  .mp__row{display:grid;grid-template-columns:20px minmax(0,1fr) auto;gap:8px;align-items:center;padding:2px 0;background:none;color:inherit;text-align:left;font-size:13px;width:100%}
  .mp__row:hover .mp__nm,.mp__row.is-sel .mp__nm{color:#fff;text-decoration:underline}
  .mp__row i{font-style:normal;font-size:11px;color:var(--muted);text-align:right}
  .mp__nm{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .mp__bar{height:5px;margin-top:3px;border-radius:99px;background:#2a252b;overflow:hidden}
  .mp__bar span{display:block;height:100%;border-radius:99px}
  .mp__val{font-family:var(--font-mono);font-size:12.5px;font-weight:700}
  .mp__prod{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid var(--line);font-size:13px}
  .mp__prod:last-child{border:none}
  .mp__prod b{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .mp__prod span{white-space:nowrap;color:var(--muted)}
  .mp__zero{display:flex;flex-wrap:wrap;gap:5px}
  .mp__zero span{padding:3px 9px;border-radius:99px;background:#2a252b;border:1px solid var(--line);font-size:12px;color:var(--muted)}
  .mp__note{margin:12px 0 0;color:var(--muted);font-size:12px;line-height:1.5}
  .mp__empty{padding:22px 8px;text-align:center;color:var(--muted);line-height:1.6}
  @media(max-width:900px){.mp__body{grid-template-columns:1fr}.mp__filters{grid-template-columns:repeat(3,minmax(0,1fr))}.mp__kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:520px){.mp{padding:12px}.mp__filters{grid-template-columns:repeat(2,minmax(0,1fr))}.mp__kpi b{font-size:20px}}
  `;
  document.head.appendChild(css);

  /* ---------- datos ---------- */
  const depOf = (s) => byNorm[norm(s.entrega_departamento)] || null;
  function allZoned() {
    return (S.getSales() || []).filter(s => s.estado !== 'anulada').map(s => ({ s, d: depOf(s) }));
  }
  function filtered(rows) {
    return rows.filter(({ s, d }) => {
      if (!d) return false;
      const f = String(s.fecha || '');
      if (F.year && f.slice(0, 4) !== F.year) return false;
      if (F.month && f.slice(5, 7) !== F.month) return false;
      if (F.dep && d.id !== F.dep) return false;
      if (F.city && norm(s.entrega_ciudad) !== F.city) return false;
      return true;
    });
  }
  function units(s) { return (s.venta_items || []).reduce((a, i) => a + Number(i.cantidad || 0), 0); }
  const metricVal = (agg) => F.metric === 'ventas' ? agg.total : F.metric === 'unidades' ? agg.units : agg.n;
  const metricFmt = (v) => F.metric === 'ventas' ? money(v) : num(v);
  const metricLabel = () => F.metric === 'ventas' ? 'Ventas (L.)' : F.metric === 'unidades' ? 'Unidades' : 'Pedidos';
  function aggregate(rows) {
    const by = {}; DEPS.forEach(d => { by[d.id] = { n: 0, total: 0, units: 0, cities: {}, prods: {}, est: { pendiente: 0, enviado: 0, entregado: 0 } }; });
    rows.forEach(({ s, d }) => {
      const a = by[d.id]; a.n++; a.total += Number(s.total || 0); a.units += units(s);
      const c = String(s.entrega_ciudad || '').trim(); if (c) { const k = norm(c); (a.cities[k] = a.cities[k] || { name: c, n: 0, total: 0 }); a.cities[k].n++; a.cities[k].total += Number(s.total || 0); }
      if (s.entrega_estado && a.est[s.entrega_estado] !== undefined) a.est[s.entrega_estado]++;
      (s.venta_items || []).forEach(i => { const k = i.producto_nombre; (a.prods[k] = a.prods[k] || { name: k, q: 0, t: 0 }); a.prods[k].q += Number(i.cantidad || 0); a.prods[k].t += Number(i.subtotal || 0); });
    });
    return by;
  }
  function color(v, max) {
    if (!v || !max) return '#2a252b';
    const t = Math.pow(Math.min(1, v / max), .6) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(t)), f = t - i;
    const h = (c) => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), a = h(STOPS[i]), b = h(STOPS[i + 1]);
    return '#' + a.map((x, k) => Math.round(x + (b[k] - x) * f).toString(16).padStart(2, '0')).join('');
  }

  /* ---------- pintado ---------- */
  function filterBar(rows) {
    const years = [...new Set(rows.filter(r => r.d).map(r => String(r.s.fecha || '').slice(0, 4)).filter(Boolean))].sort().reverse();
    const cityRows = rows.filter(r => r.d && (!F.dep || r.d.id === F.dep));
    const cities = [...new Map(cityRows.map(r => [norm(r.s.entrega_ciudad), String(r.s.entrega_ciudad || '').trim()]).filter(([k]) => k)).entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
    const opt = (v, l, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;
    return `<div class="mp__filters">
      <label>Año<select data-f="year">${opt('', 'Todos', F.year)}${years.map(y => opt(y, y, F.year)).join('')}</select></label>
      <label>Mes<select data-f="month">${opt('', 'Todos', F.month)}${MONTHS.map((m, i) => opt(String(i + 1).padStart(2, '0'), m, F.month)).join('')}</select></label>
      <label>Departamento<select data-f="dep">${opt('', 'Todos', F.dep)}${DEPS.slice().sort((a, b) => a.name.localeCompare(b.name, 'es')).map(d => opt(d.id, d.name, F.dep)).join('')}</select></label>
      <label>Ciudad<select data-f="city">${opt('', 'Todas', F.city)}${cities.map(([k, n]) => opt(k, n, F.city)).join('')}</select></label>
      <label>Ver por<select data-f="metric">${opt('pedidos', 'Pedidos', F.metric)}${opt('ventas', 'Ventas (L.)', F.metric)}${opt('unidades', 'Unidades', F.metric)}</select></label>
    </div>`;
  }
  function render() {
    const all = allZoned();
    const rows = filtered(all);
    const unz = (S.getSales() || []).filter(s => s.estado !== 'anulada' && !depOf(s)).length;
    const by = aggregate(rows);
    const vals = DEPS.map(d => metricVal(by[d.id])), max = Math.max(0, ...vals);
    const tot = rows.reduce((a, r) => ({ n: a.n + 1, t: a.t + Number(r.s.total || 0), u: a.u + units(r.s) }), { n: 0, t: 0, u: 0 });
    const active = DEPS.filter(d => by[d.id].n > 0).length;
    const ranked = DEPS.map(d => ({ d, v: metricVal(by[d.id]), a: by[d.id] })).sort((x, y) => y.v - x.v);
    const leader = ranked[0] && ranked[0].v > 0 ? ranked[0].d.name : '—';
    const selDep = sel ? DEPS.find(d => d.id === sel) : null, A = selDep ? by[sel] : null;

    const svg = `<svg viewBox="${MAP.viewBox}" role="group" aria-label="Mapa de calor de Honduras por departamento">` +
      DEPS.map(d => `<path class="mp__dep${sel === d.id ? ' is-sel' : ''}" data-id="${d.id}" d="${d.path}" fill="${color(metricVal(by[d.id]), max)}" tabindex="0" role="button" aria-label="${esc(d.name)}: ${esc(metricFmt(metricVal(by[d.id])))} ${esc(metricLabel())}"/>`).join('') +
      DEPS.map(d => { const v = metricVal(by[d.id]); const sm = d.id === 'islas-de-la-bahia'; return `<text class="mp__lab mp__lab--n" x="${d.cx}" y="${d.cy - (v ? 2 : -4)}" font-size="${sm ? 9 : 11}">${esc(SHORT[d.name] || d.name)}</text>` + (v ? `<text class="mp__lab" x="${d.cx}" y="${d.cy + 13}" font-size="13">${esc(F.metric === 'ventas' ? 'L.' + Math.round(v).toLocaleString('es-HN') : num(v))}</text>` : ''); }).join('') + `</svg>`;

    let side;
    if (!rows.length) {
      side = `<div class="mp__card"><div class="mp__empty">${all.length ? 'No hay pedidos con esos filtros.' : 'Aún no hay ventas con departamento de entrega.<br>Al registrar una venta con <b>envío</b>, elige el departamento y la ciudad: el mapa se irá coloreando solo.'}</div></div>`;
    } else {
      const prodsAll = {}; rows.forEach(({ s }) => (s.venta_items || []).forEach(i => { (prodsAll[i.producto_nombre] = prodsAll[i.producto_nombre] || { name: i.producto_nombre, q: 0 }).q += Number(i.cantidad || 0); }));
      const prods = Object.values(A ? A.prods : prodsAll).sort((a, b) => b.q - a.q).slice(0, 8);
      const cityAgg = {}; if (A) Object.assign(cityAgg, A.cities); else DEPS.forEach(d => Object.entries(by[d.id].cities).forEach(([k, c]) => { (cityAgg[k] = cityAgg[k] || { name: c.name, n: 0, total: 0 }); cityAgg[k].n += c.n; cityAgg[k].total += c.total; }));
      const cities = Object.values(cityAgg).sort((a, b) => b.n - a.n).slice(0, 6);
      const zero = DEPS.filter(d => !by[d.id].n).map(d => d.name);
      side = `
      ${A ? `<div class="mp__card"><h4>📍 ${esc(selDep.name)} <button type="button" class="btn sm" data-clear style="float:right">Ver todo</button></h4>
        <div class="mp__kpis" style="grid-template-columns:repeat(2,minmax(0,1fr));margin:0">
          <div class="mp__kpi"><span>Pedidos</span><b>${num(A.n)}</b><small>${tot.n ? Math.round(A.n / tot.n * 100) : 0}% del total</small></div>
          <div class="mp__kpi"><span>Ventas</span><b>${money(A.total)}</b><small>${A.n ? 'Promedio ' + money(A.total / A.n) : ''}</small></div></div>
        <p class="mp__note" style="margin-top:8px">Entregas: ${A.est.entregado} entregadas · ${A.est.enviado} enviadas · ${A.est.pendiente} pendientes</p></div>` : ''}
      <div class="mp__card"><h4>🏆 Ranking de departamentos · ${esc(metricLabel())}</h4><div class="mp__rank">${ranked.filter(r => r.v > 0).map((r, i) => `
        <button type="button" class="mp__row${sel === r.d.id ? ' is-sel' : ''}" data-id="${r.d.id}"><i>${i + 1}</i><span><span class="mp__nm">${esc(r.d.name)}</span><div class="mp__bar"><span style="width:${Math.max(3, Math.round(r.v / max * 100))}%;background:${color(r.v, max)}"></span></div></span><span class="mp__val">${esc(metricFmt(r.v))}</span></button>`).join('')}</div></div>
      <div class="mp__card"><h4>📦 Productos más enviados${A ? ' a ' + esc(selDep.name) : ''}</h4>${prods.length ? prods.map(p => `<div class="mp__prod"><b>${esc(p.name)}</b><span>${num(p.q)} u.</span></div>`).join('') : '<p class="mp__note">Sin productos.</p>'}</div>
      <div class="mp__card"><h4>🏙 Ciudades principales${A ? ' · ' + esc(selDep.name) : ''}</h4>${cities.length ? cities.map(c => `<div class="mp__prod"><b>${esc(c.name)}</b><span>${num(c.n)} pedido${c.n === 1 ? '' : 's'} · ${money(c.total)}</span></div>`).join('') : '<p class="mp__note">Sin ciudades registradas.</p>'}</div>
      ${!A && zero.length ? `<div class="mp__card"><h4>🌱 Sin pedidos todavía (${zero.length})</h4><div class="mp__zero">${zero.map(z => `<span>${esc(z)}</span>`).join('')}</div></div>` : ''}`;
    }

    host.innerHTML = `<section class="mp" aria-label="Mapa de pedidos de Honduras">
      <div class="mp__head"><h3>🗺 Mapa de pedidos de Honduras<small>Dónde se reciben más pedidos y envíos</small></h3><button class="btn sm" type="button" data-reload>↻ Actualizar</button></div>
      ${filterBar(all)}
      <div class="mp__kpis">
        <div class="mp__kpi"><span>Pedidos con zona</span><b>${num(tot.n)}</b><small>${unz ? num(unz) + ' sin departamento (recojo/otros)' : 'Todos con departamento'}</small></div>
        <div class="mp__kpi"><span>Ventas</span><b>${money(tot.t)}</b><small>${tot.n ? 'Ticket prom. ' + money(tot.t / tot.n) : '—'}</small></div>
        <div class="mp__kpi"><span>Unidades enviadas</span><b>${num(tot.u)}</b><small>Piezas en esos pedidos</small></div>
        <div class="mp__kpi"><span>Zonas activas</span><b>${active} <small>de 18</small></b><small>Líder: ${esc(leader)}</small></div>
      </div>
      <div class="mp__body">
        <div class="mp__map" id="mpMap">${svg}<div class="mp__tip" id="mpTip" hidden></div>
          <div class="mp__legend"><span>0</span><i></i><span><em>${esc(metricFmt(max))}</em> (máx.)</span></div></div>
        <div class="mp__side">${side}</div>
      </div>
      <p class="mp__note">Toca o haz clic en un departamento para ver su detalle. Solo cuenta ventas no anuladas con departamento de entrega. Mapa: © @svg-maps/honduras (CC BY 4.0).</p>
    </section>`;
    wire(by, max);
    narrow();
  }

  /* ---------- interacción ---------- */
  function wire(by, max) {
    const map = document.getElementById('mpMap'), tip = document.getElementById('mpTip');
    const show = (el, ev) => {
      const d = DEPS.find(x => x.id === el.dataset.id), a = by[d.id], r = map.getBoundingClientRect();
      tip.innerHTML = `<b>${esc(d.name)}</b>${num(a.n)} pedido${a.n === 1 ? '' : 's'} · ${money(a.total)}<br>${num(a.units)} unidades`;
      tip.hidden = false;
      const x = (ev && ev.clientX != null ? ev.clientX : r.left + r.width / 2) - r.left, y = (ev && ev.clientY != null ? ev.clientY : r.top + 40) - r.top;
      tip.style.left = Math.min(Math.max(4, x + 12), r.width - tip.offsetWidth - 4) + 'px'; tip.style.top = Math.max(4, y - tip.offsetHeight - 10) + 'px';
    };
    map.querySelectorAll('.mp__dep').forEach(p => {
      p.addEventListener('mousemove', (e) => show(p, e)); p.addEventListener('mouseleave', () => { tip.hidden = true; });
      p.addEventListener('focus', () => show(p)); p.addEventListener('blur', () => { tip.hidden = true; });
      p.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p.dataset.id); } });
    });
  }
  function pick(id) { sel = sel === id ? '' : id; render(); }
  host.addEventListener('click', (e) => {
    const dep = e.target.closest('.mp__dep, .mp__row'); if (dep && dep.dataset.id) { pick(dep.dataset.id); return; }
    if (e.target.closest('[data-clear]')) { sel = ''; render(); return; }
    if (e.target.closest('[data-reload]')) { S.loadSales(true).then(render); }
  });
  host.addEventListener('change', (e) => {
    const k = e.target.dataset && e.target.dataset.f; if (!k) return;
    F[k] = e.target.value;
    if (k === 'dep') { F.city = ''; sel = F.dep || ''; }
    render();
  });
  function narrow() { const m = host.querySelector('.mp'), mp = document.getElementById('mpMap'); if (m && mp) m.classList.toggle('mp--narrow', mp.getBoundingClientRect().width < 470); }
  window.addEventListener('resize', narrow);

  async function refresh() { try { await S.loadSales(); } catch (e) {} render(); }
  document.addEventListener('carland:pane', (e) => { if (e.detail === 'dashboard') setTimeout(refresh, 60); });
  window.CarlandMapa = { ready: true, render: refresh };
  if (S.current && S.current() === 'dashboard') refresh();
})();
