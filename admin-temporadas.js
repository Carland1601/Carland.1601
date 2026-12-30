/* =========================================================
   CARLAND 1601 — 📅 TEMPORADAS (panel admin)
   Calendario comercial de Honduras: fechas, cuenta regresiva,
   temporadas activas y ventas reales por temporada.
   Solo lee las ventas existentes (no requiere SQL).
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready) return;
  const { esc, money } = S;
  const tabs = document.querySelector('.tabs, [role="tablist"]');
  const main = document.querySelector('[data-pane="herramientas"]');
  if (!tabs || !main) return;

  // ---- pestaña + panel ----
  if (!document.querySelector('[data-pane="temporadas"]')) {
    const pane = document.createElement('div'); pane.setAttribute('data-pane', 'temporadas'); pane.hidden = true;
    main.parentNode.insertBefore(pane, main);
  }
  if (!document.querySelector('.tab[data-tab="temporadas"]')) {
    const ref = document.querySelector('.tab[data-tab="visitas"]');
    const b = document.createElement('button');
    b.className = 'tab'; b.setAttribute('role', 'tab'); b.setAttribute('data-tab', 'temporadas'); b.setAttribute('aria-selected', 'false');
    b.textContent = '📅 Temporadas';
    ref ? ref.parentNode.insertBefore(b, ref) : tabs.appendChild(b);
  }
  const pane = document.querySelector('[data-pane="temporadas"]');

  // ---- fechas ----
  const D = (y, m, d) => new Date(y, m - 1, d);
  const iso = (dt) => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  const addDays = (dt, n) => { const x = new Date(dt); x.setDate(x.getDate() + n); return x; };
  const today0 = () => { const n = new Date(); return D(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
  const dayDiff = (a, b) => Math.round((b - a) / 86400000);
  function easter(y) { // Pascua (calendario gregoriano)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
    return D(y, mo, da);
  }
  const nthWeekday = (y, m, wd, n) => { const f = D(y, m, 1); return D(y, m, 1 + ((wd - f.getDay() + 7) % 7) + (n - 1) * 7); };

  const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const MES3 = MES.map(m => m.slice(0, 3));
  const fmt = (dt) => dt.getDate() + ' ' + MES3[dt.getMonth()].toLowerCase();

  // Cada temporada: {id, nombre, icono, color, ini, fin, fecha (día clave), aprox}
  function seasons(y) {
    const L = [];
    const add = (id, nombre, icono, color, fecha, ini, fin, aprox) => L.push({ id, nombre, icono, color, fecha, ini, fin: fin || fecha, aprox: !!aprox });
    // Año Nuevo y Reyes de este año (Navidad del año anterior se arma aparte)
    add('anio', 'Año Nuevo', '🎆', '#a78bfa', D(y, 1, 1), D(y - 1, 12, 26), D(y, 1, 1));
    add('reyes', 'Reyes Magos', '👑', '#f5b942', D(y, 1, 6), D(y, 1, 2), D(y, 1, 6));
    add('valentin', 'San Valentín', '💘', '#ff6fa3', D(y, 2, 14), D(y, 2, 4), D(y, 2, 14));
    add('padre', 'Día del Padre', '👔', '#4f9cf5', D(y, 3, 19), D(y, 3, 9), D(y, 3, 19));
    const pas = easter(y), ramos = addDays(pas, -7);
    add('semsanta', 'Semana Santa', '✝️', '#9a7bd1', pas, ramos, pas);
    const madre = nthWeekday(y, 5, 0, 2);
    add('madre', 'Día de la Madre', '🌸', '#f472b6', madre, addDays(madre, -12), madre);
    add('estudiante', 'Día del Estudiante', '🎒', '#34c0a5', D(y, 6, 11), D(y, 6, 4), D(y, 6, 11));
    add('nino', 'Día del Niño', '🧒', '#38bdf8', D(y, 9, 10), D(y, 8, 27), D(y, 9, 10));
    add('indep', 'Independencia', '🇭🇳', '#3b82f6', D(y, 9, 15), D(y, 9, 11), D(y, 9, 15));
    const wed = nthWeekday(y, 10, 3, 1);
    add('morazan', 'Semana Morazánica', '🎖️', '#60a5fa', addDays(wed, 2), addDays(wed, -5), addDays(wed, 2), true);
    add('halloween', 'Halloween', '🎃', '#fb923c', D(y, 10, 31), D(y, 10, 17), D(y, 10, 31));
    const bf = addDays(nthWeekday(y, 11, 4, 4), 1);
    add('bf', 'Black Friday', '🛍️', '#e5e7eb', bf, addDays(bf, -3), bf);
    const cm = addDays(bf, 3);
    add('cyber', 'Cyber Monday', '💻', '#22d3ee', cm, addDays(bf, 1), cm);
    add('navidad', 'Navidad', '🎄', '#d94452', D(y, 12, 25), D(y, 11, 20), D(y, 12, 25));
    return L;
  }
  const NOMBRE_BASE = (s) => s.id.replace('-prev', '');

  // ---- estado ----
  let year = new Date().getFullYear();
  let sales = [];
  const okSale = (v) => v && v.estado !== 'anulada';
  const inRange = (v, a, b) => { const f = String(v.fecha || '').slice(0, 10); return f >= iso(a) && f <= iso(b); };

  function stats(s) {
    let ventas = 0, pedidos = 0, unidades = 0; const prod = new Map();
    sales.filter(okSale).filter(v => inRange(v, s.ini, s.fin)).forEach(v => {
      pedidos++; ventas += Number(v.total) || 0;
      (v.venta_items || []).forEach(it => {
        const q = Number(it.cantidad) || 0; unidades += q;
        prod.set(it.producto_nombre, (prod.get(it.producto_nombre) || 0) + q);
      });
    });
    const top = [...prod.entries()].sort((a, b) => b[1] - a[1])[0];
    return { ventas, pedidos, unidades, top: top ? top[0] + ' (' + top[1] + ' u.)' : '—' };
  }

  const css = document.createElement('style');
  css.textContent = `
  .tp-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}
  .tp-head h2{margin:0;font-family:var(--font-display);font-size:26px}
  .tp-head p{margin:2px 0 0;color:var(--muted);font-size:13px}
  .tp-ctl{display:flex;gap:6px;align-items:center}
  .tp-ctl button{padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--text);font-weight:700;cursor:pointer}
  .tp-ctl b{font-family:var(--font-display);font-size:22px;min-width:56px;text-align:center}
  .tp-now{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:14px}
  .tp-hero{position:relative;padding:16px;border-radius:16px;border:1px solid var(--line);background:linear-gradient(135deg,var(--surface),var(--surface2));overflow:hidden}
  .tp-hero:before{content:"";position:absolute;inset:0 auto 0 0;width:5px;background:var(--c,#c9575f)}
  .tp-hero .ic{font-size:30px}
  .tp-hero h3{margin:4px 0 2px;font-family:var(--font-display);font-size:22px}
  .tp-hero small{color:var(--muted)}
  .tp-hero .cd{margin-top:8px;font-family:var(--font-display);font-size:30px;line-height:1}
  .tp-hero .cd span{font-size:13px;color:var(--muted);font-family:var(--font-body);margin-left:4px}
  .tp-live{display:inline-block;padding:2px 9px;border-radius:99px;background:var(--ok,#22c55e);color:#04210f;font-size:11px;font-weight:800;margin-left:6px;vertical-align:middle}
  .tp-bar{height:6px;border-radius:99px;background:var(--surface3,#333);margin-top:10px;overflow:hidden}.tp-bar i{display:block;height:100%;background:var(--c,#c9575f)}
  .tp-tl{padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--surface);margin-bottom:14px;overflow-x:auto}
  .tp-tl h3{margin:0 0 10px;font-family:var(--font-display);font-size:18px}
  .tp-grid{position:relative;min-width:640px}
  .tp-months{display:grid;grid-template-columns:repeat(12,1fr);font-size:11px;color:var(--muted);font-weight:700;border-bottom:1px solid var(--line);padding-bottom:4px}
  .tp-months span{border-left:1px solid var(--line);padding-left:4px}
  .tp-rows{position:relative;padding-top:6px}
  .tp-row{position:relative;height:24px;margin-bottom:3px}
  .tp-seg{position:absolute;top:2px;height:20px;border-radius:7px;background:var(--c);color:#111;font-size:11px;font-weight:800;padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:20px;opacity:.92}
  .tp-seg.past{opacity:.45}
  .tp-today{position:absolute;top:0;bottom:0;width:2px;background:#fff;opacity:.8;z-index:2}
  .tp-today:after{content:"Hoy";position:absolute;top:-16px;left:-9px;font-size:10px;font-weight:800;color:#fff}
  .tp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px}
  .tp-card{padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--surface);border-top:4px solid var(--c)}
  .tp-card.active{box-shadow:0 0 0 2px var(--c)}
  .tp-card h4{margin:0;font-family:var(--font-display);font-size:19px}
  .tp-card .dt{color:var(--muted);font-size:12.5px;margin:2px 0 8px}
  .tp-card .st{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;text-align:center;margin-top:8px}
  .tp-card .st div{background:var(--surface2);border-radius:10px;padding:7px 4px}
  .tp-card .st b{display:block;font-family:var(--font-mono);font-size:14px}
  .tp-card .st small{font-size:10.5px;color:var(--muted)}
  .tp-card .top{margin-top:8px;font-size:12.5px;color:var(--muted)}
  .tp-pill{font-size:11px;font-weight:800;padding:2px 9px;border-radius:99px;background:var(--surface3,#333);color:var(--text)}
  .tp-note{margin-top:12px;color:var(--muted);font-size:12px}
  @media(max-width:600px){.tp-head h2{font-size:22px}}`;
  document.head.appendChild(css);

  function cdText(s, now) {
    const f = s.fecha; const d = dayDiff(now, f);
    if (now >= s.ini && now <= s.fin) return { live: true, big: d === 0 ? '¡Hoy!' : d, unit: d === 0 ? '' : (d === 1 ? 'día para la fecha' : 'días para la fecha') };
    if (d > 0) return { live: false, big: dayDiff(now, s.ini) > 0 ? dayDiff(now, s.ini) : d, unit: dayDiff(now, s.ini) > 0 ? 'días para que inicie' : 'días' };
    return { live: false, big: Math.abs(d), unit: 'días desde la fecha' };
  }

  function render() {
    const now = today0();
    // temporadas de este año (sin la Navidad previa duplicada visualmente: se muestra como segmento al inicio)
    const list = seasons(year).sort((a, b) => a.ini - b.ini);
    // para "activas / próximas" usamos el año actual y el siguiente
    const all = [...seasons(now.getFullYear() - 1), ...seasons(now.getFullYear()), ...seasons(now.getFullYear() + 1)];
    const seen = new Set(); const pool = all.filter(s => { const k = s.id.replace('-prev', '') + iso(s.fecha); if (seen.has(k)) return false; seen.add(k); return true; });
    const active = pool.filter(s => now >= s.ini && now <= s.fin);
    const next = pool.filter(s => s.ini > now).sort((a, b) => a.ini - b.ini).slice(0, 3);

    const hero = (s, live) => {
      const c = cdText(s, now);
      const pct = live ? Math.min(100, Math.max(0, (dayDiff(s.ini, now) / Math.max(1, dayDiff(s.ini, s.fin))) * 100)) : 0;
      return `<div class="tp-hero" style="--c:${s.color}"><div class="ic">${s.icono}</div>
        <h3>${esc(s.nombre)}${live ? '<span class="tp-live">ACTIVA</span>' : ''}</h3>
        <small>${fmt(s.ini)} → ${fmt(s.fecha)} ${s.fecha.getFullYear()}${s.aprox ? ' · aprox.' : ''}</small>
        <div class="cd">${c.big}<span>${c.unit}</span></div>
        ${live ? `<div class="tp-bar"><i style="width:${pct}%"></i></div>` : ''}</div>`;
    };
    const nowHtml = (active.length ? active.map(s => hero(s, true)).join('') : `<div class="tp-hero" style="--c:#6b7280"><div class="ic">🗓️</div><h3>Sin temporada activa</h3><small>Buen momento para preparar inventario y fotos.</small></div>`)
      + next.map(s => hero(s, false)).join('');

    // línea de tiempo del año
    const y0 = D(year, 1, 1), total = dayDiff(y0, D(year + 1, 1, 1));
    const rows = [];
    list.forEach(s => {
      const a = s.ini < y0 ? y0 : s.ini, b = s.fin >= D(year + 1, 1, 1) ? D(year, 12, 31) : s.fin;
      if (b < y0) return;
      const left = dayDiff(y0, a) / total * 100, w = Math.max(1.4, (dayDiff(a, b) + 1) / total * 100);
      rows.push({ s, left, w });
    });
    // reparto en filas sin solaparse
    const lanes = [];
    rows.forEach(r => { let i = lanes.findIndex(l => l <= r.left + 0.01); if (i < 0) { i = lanes.length; lanes.push(0); } r.lane = i; lanes[i] = r.left + r.w + 0.3; });
    const todayLeft = now.getFullYear() === year ? dayDiff(y0, now) / total * 100 : null;
    const tl = `<div class="tp-grid"><div class="tp-months">${MES3.map(m => `<span>${m}</span>`).join('')}</div>
      <div class="tp-rows" style="height:${lanes.length * 27 + 8}px">
        ${rows.map(r => `<div class="tp-seg ${r.s.fin < now ? 'past' : ''}" title="${esc(r.s.nombre)} · ${fmt(r.s.ini)} → ${fmt(r.s.fin)}" style="--c:${r.s.color};left:${r.left}%;width:${r.w}%;top:${r.lane * 27 + 8}px">${r.s.icono} ${r.w > 6 ? esc(r.s.nombre) : ''}</div>`).join('')}
        ${todayLeft != null ? `<div class="tp-today" style="left:${todayLeft}%"></div>` : ''}
      </div></div>`;

    // tarjetas con estadísticas
    const cards = list.map(s => {
      const st = stats(s); const live = now >= s.ini && now <= s.fin;
      const d = dayDiff(now, s.fecha);
      const when = live ? 'Activa ahora' : d > 0 ? `Faltan ${d} d` : `Hace ${Math.abs(d)} d`;
      return `<div class="tp-card ${live ? 'active' : ''}" style="--c:${s.color}">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:6px"><h4>${s.icono} ${esc(s.nombre)}</h4><span class="tp-pill">${when}</span></div>
        <div class="dt">Campaña ${fmt(s.ini)} → ${fmt(s.fin)} · fecha: ${fmt(s.fecha)} ${s.fecha.getFullYear()}${s.aprox ? ' (aprox.)' : ''}</div>
        <div class="st"><div><b>${money(st.ventas)}</b><small>Ventas</small></div><div><b>${st.pedidos}</b><small>Pedidos</small></div><div><b>${st.unidades}</b><small>Unidades</small></div></div>
        <div class="top">🏆 Más vendido: ${esc(st.top)}</div></div>`;
    }).join('');

    pane.innerHTML = `
      <div class="tp-head"><div><h2>📅 Temporadas</h2><p>Calendario comercial de Honduras con tus ventas reales de cada campaña.</p></div>
        <div class="tp-ctl"><button data-y="-1" aria-label="Año anterior">‹</button><b>${year}</b><button data-y="1" aria-label="Año siguiente">›</button><button data-y="0">Hoy</button></div></div>
      <div class="tp-now">${nowHtml}</div>
      <div class="tp-tl"><h3>Línea de tiempo ${year}</h3>${tl}</div>
      <div class="tp-list">${cards}</div>
      <p class="tp-note">Las campañas son ventanas de preparación y no se solapan. Semana Santa depende de la Pascua; la Semana Morazánica es aproximada (primer miércoles–viernes de octubre). Las estadísticas usan ventas no anuladas según su fecha.</p>`;
    pane.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { const v = +b.dataset.y; year = v === 0 ? new Date().getFullYear() : year + v; render(); });
  }

  async function load() {
    try { await S.loadSales(); sales = S.getSales() || []; } catch (e) { sales = []; }
    render();
  }
  document.addEventListener('carland:pane', (e) => { if (e.detail === 'temporadas') load(); });
  window.CarlandTemporadas = { render, seasons };
})();
