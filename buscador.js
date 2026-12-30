/* =========================================================
   CARLAND 1601 — BUSCADOR INTELIGENTE (tienda)
   · Corrige errores de ortografía ("porche" → Porsche, "hotwels" → Hotwells).
   · Reconoce marcas, escalas (1:64, 1/64, "escala 64"), categorías y sinónimos
     (carro/auto, troca/camioneta, rastra/camión, rc/control remoto…).
   · Muestra sugerencias mientras escribe y productos parecidos si no hay coincidencia exacta.
   Se apoya en script.js (allProducts, info, pretty, thumbOf, money, openProductModal…).
   Si algo falla, la tienda vuelve a la búsqueda simple de siempre.
   ========================================================= */
(function () {
  'use strict';

  /* ---------- utilidades de texto ---------- */
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'y', 'o', 'para', 'con', 'en', 'por', 'marca', 'escala', 'tipo', 'modelo', 'quiero', 'busco', 'necesito', 'tienen', 'hay', 'que', 'mi', 'su', 'a']);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // clave fonética para español: junta b/v, c/s/z, h muda, ll/y, qu/k…
  function phon(w) {
    return w.replace(/ph/g, 'f').replace(/qu/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's')
      .replace(/ll/g, 'y').replace(/h/g, '').replace(/v/g, 'b').replace(/w/g, 'u').replace(/x/g, 'ks').replace(/ñ/g, 'n')
      .replace(/(.)\1+/g, '$1');
  }
  // distancia de edición con transposición (Damerau), con corte anticipado
  function dist(a, b, max) {
    if (a === b) return 0;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    let p2 = null, p1 = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) p1[j] = j;
    for (let i = 1; i <= la; i++) {
      const cur = new Array(lb + 1); cur[0] = i; let rowMin = i;
      for (let j = 1; j <= lb; j++) {
        const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + cost);
        if (p2 && i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) v = Math.min(v, p2[j - 2] + 1);
        cur[j] = v; if (v < rowMin) rowMin = v;
      }
      if (rowMin > max) return max + 1;
      p2 = p1; p1 = cur;
    }
    return p1[lb];
  }
  const limitFor = (len) => len <= 3 ? 0 : len <= 8 ? 1 : 2;

  /* ---------- sinónimos (todo en minúsculas y sin tildes) ---------- */
  const GROUPS = [
    ['carro', 'carros', 'auto', 'autos', 'coche', 'coches', 'carrito', 'carritos', 'vehiculo', 'vehiculos', 'automovil', 'automoviles', 'miniatura'],
    ['moto', 'motos', 'motocicleta', 'motocicletas', 'scooter', 'motogp'],
    ['camioneta', 'camionetas', 'pickup', 'pick', 'troca', 'trocas', '4x4', 'todoterreno', 'suv'],
    ['camion', 'camiones', 'trailer', 'rastra', 'rastras', 'cabezal', 'tracto', 'tractocamion'],
    ['tractor', 'tractores', 'agricola'],
    ['bus', 'buses', 'autobus', 'buseta', 'microbus', 'escolar'],
    ['avion', 'aviones', 'jet', 'avioneta'],
    ['barco', 'barcos', 'lancha', 'bote'],
    ['f1', 'formula', 'carreras', 'racing', 'deportivo', 'deportivos', 'superdeportivo'],
    ['lambo', 'lamborghini'],
    ['chevy', 'chevrolet'],
    ['mercedes', 'benz', 'mercedez'],
    ['vw', 'volkswagen', 'vocho', 'beetle', 'escarabajo'],
    ['mcqueen', 'rayo', 'cars'],
    ['regalo', 'regalos', 'detalle', 'obsequio'],
    ['navidad', 'navideno', 'navidenos', 'navidena', 'xmas', 'santa', 'grinch'],
    ['juguete', 'juguetes', 'jugar'],
    ['coleccion', 'coleccionable', 'coleccionables', 'coleccionista']
  ];
  const SYN = new Map();
  GROUPS.forEach(g => g.forEach(w => { const s = SYN.get(w) || new Set(); g.forEach(x => { if (x !== w) s.add(x); }); SYN.set(w, s); }));

  // frases que se reescriben antes de separar palabras
  function rewrite(q) {
    return q
      .replace(/hot\s*-?\s*w(?:h?ee?|e)l+s?/g, 'hotwells')
      .replace(/radio\s*control(?:ado)?|control\s*remoto|teledirigido|a\s*control/g, 'rc')
      .replace(/moto\s*gp/g, 'motogp')
      .replace(/mc\s*queen|mac\s*queen/g, 'mcqueen')
      .replace(/fo?rmula\s*(1|uno)/g, 'f1')
      .replace(/\b1\s*[:\/\-.]\s*(\d{1,3})\b/g, '1:$1')
      .replace(/\b(?:escala|esc)\s*(\d{1,3})\b/g, '1:$1');
  }

  /* ---------- índice del catálogo ---------- */
  let IDX = null, SIGN = '';
  function words(s) { return norm(s).replace(/[^a-z0-9:ñ]+/g, ' ').split(' ').filter(Boolean); }
  function build() {
    const list = (typeof allProducts !== 'undefined' && allProducts.length) ? allProducts : (typeof catalog !== 'undefined' ? catalog : []);
    const sign = list.length + '|' + (list[0] && list[0].imagen);
    if (IDX && sign === SIGN) return IDX;
    const vocab = new Map(), brands = new Map(), cats = new Map(), scales = new Map();
    const docs = new Map();
    list.forEach(p => {
      const inf = typeof info === 'function' ? info(p) : { name: norm(p.nombre), cat: p.categoria, rc: false, haystack: norm(p.nombre) };
      const nameW = words(typeof pretty === 'function' ? pretty(p.nombre) + ' ' + p.nombre : p.nombre);
      const brandRaw = (typeof brandText === 'function' ? brandText(p) : p.marca) || '';
      const brandW = words(brandRaw + ' ' + (norm(brandRaw) === 'hotwells' ? 'hotwells' : ''));
      const catW = words(inf.cat || p.categoria);
      const esca = String(p.escala || '').replace('/', ':').trim();
      const scaleW = esca ? [esca] : [];
      const all = new Set([...nameW, ...brandW, ...catW, ...scaleW, ...words(p.etiqueta)]);
      if (inf.rc) all.add('rc');
      all.forEach(w => { if (w.length >= 2 && !/^\d+$/.test(w)) vocab.set(w, (vocab.get(w) || 0) + 1); });
      if (brandRaw && norm(brandRaw) !== 'generic') { const k = norm(brandRaw); brands.set(k, { label: pretty ? pretty(brandRaw) : brandRaw, n: (brands.get(k) ? brands.get(k).n : 0) + 1 }); }
      if (inf.cat) { const k = norm(inf.cat); cats.set(k, { label: inf.cat, n: (cats.get(k) ? cats.get(k).n : 0) + 1 }); }
      if (esca) scales.set(esca, { label: esca, n: (scales.get(esca) ? scales.get(esca).n : 0) + 1 });
      docs.set(p, { all: [...all], name: new Set(nameW), ph: [...all].map(phon), hay: norm([p.nombre, brandRaw, inf.cat, esca].join(' ')), rc: inf.rc, esca });
    });
    // brand words también son vocabulario
    brands.forEach((v, k) => words(k).forEach(w => { if (!vocab.has(w)) vocab.set(w, 1); }));
    // denominadores de escala existentes ("64" → 1:64)
    const denoms = new Map(); scales.forEach((v, k) => { const m = k.match(/^1:(\d+)$/); if (m) denoms.set(m[1], k); });
    IDX = { list, vocab, vocabKeys: [...vocab.keys()], candidates: [...new Set([...vocab.keys(), ...SYN.keys()])], brands, cats, scales, denoms, docs };
    SIGN = sign; return IDX;
  }

  /* ---------- tokens de la consulta ---------- */
  function tokenize(q, ix) {
    const toks = [];
    rewrite(norm(q)).replace(/[^a-z0-9:ñ]+/g, ' ').split(' ').filter(Boolean).forEach(t => {
      if (STOP.has(t)) return;
      if (/^\d{2,3}$/.test(t) && ix.denoms.has(t)) { toks.push({ raw: t, scale: ix.denoms.get(t) }); return; }
      const m = t.match(/^1:(\d{1,3})$/); if (m) { toks.push({ raw: t, scale: '1:' + m[1] }); return; }
      toks.push({ raw: t });
    });
    return toks;
  }
  // mejor palabra del vocabulario para un token mal escrito
  function correct(t, ix) {
    if (t.scale || t.raw.length < 3 || ix.vocab.has(t.raw) || SYN.has(t.raw)) return null;
    if (ix.vocabKeys.some(w => w.startsWith(t.raw))) return null;           // posible palabra a medias
    const lim = Math.max(1, limitFor(t.raw.length)), pk = phon(t.raw);
    let best = null, bd = 99, bc = -1;
    for (const w of ix.candidates) {
      if (Math.abs(w.length - t.raw.length) > lim + 1) continue;
      let d = w[0] === t.raw[0] ? dist(t.raw, w, lim) : lim + 1;
      if (d > lim && phon(w) === pk) d = 1;
      else if (d > lim && pk.length > 4 && dist(pk, phon(w), 1) <= 1) d = lim;
      if (d <= lim) { const c = ix.vocab.get(w) || 0.5; if (d < bd || (d === bd && c > bc)) { best = w; bd = d; bc = c; } }
    }
    return best;
  }

  /* ---------- puntaje por producto ---------- */
  function scoreToken(tok, doc, alts) {
    if (tok.scale) return doc.esca === tok.scale ? 9 : 0;
    let best = 0;
    const tryWord = (t, weight) => {
      if (t === 'rc') { if (doc.rc) best = Math.max(best, 9 * weight); }
      const lim = limitFor(t.length), pt = phon(t);
      for (let i = 0; i < doc.all.length; i++) {
        const w = doc.all[i];
        let s = 0;
        if (w === t) s = 10;
        else if (t.length >= 2 && w.startsWith(t)) s = 7.5;
        else if (t.length >= 4 && w.length > t.length && w.indexOf(t) >= 0) s = 4.5;
        else if (t.length >= 4) {
          const d = w[0] === t[0] ? dist(t, w, lim) : lim + 1;
          if (d <= lim) s = 6 - d;
          else if (doc.ph[i] === pt) s = 5;
          else if (pt.length >= 5 && dist(pt, doc.ph[i], 1) <= 1) s = 4;
        }
        if (s) { if (doc.name.has(w)) s += 1; best = Math.max(best, s * weight); if (best >= 10 * weight) break; }
      }
    };
    alts.forEach(a => tryWord(a.w, a.k));
    return best;
  }

  function run(list, query) {
    const ix = build();
    const toks = tokenize(query, ix);
    if (!toks.length) return { list: list.slice(), corrected: [], similar: false, empty: true };
    const corrected = [];
    const altsOf = toks.map(t => {
      const alts = [{ w: t.raw, k: 1 }];
      const fix = correct(t, ix);
      if (fix) { alts.push({ w: fix, k: .95 }); corrected.push({ from: t.raw, to: fix }); }
      (SYN.get(t.raw) || []).forEach(s => alts.push({ w: s, k: .7 }));
      if (fix) (SYN.get(fix) || []).forEach(s => alts.push({ w: s, k: .6 }));
      return alts;
    });
    const rows = [];
    list.forEach((p, idx) => {
      const doc = ix.docs.get(p); if (!doc) return;
      let sum = 0, hit = 0;
      toks.forEach((t, i) => { const s = scoreToken(t, doc, altsOf[i]); if (s > 0) { hit++; sum += s; } });
      if (hit) rows.push({ p, idx, hit, sum, sold: typeof info === 'function' && info(p).sold ? 1 : 0 });
    });
    const full = rows.filter(r => r.hit === toks.length);
    const pick = full.length ? full : rows;
    pick.sort((a, b) => (b.hit - a.hit) || (b.sum - a.sum) || (a.sold - b.sold) || (a.idx - b.idx));
    return { list: pick.slice(0, 120).map(r => r.p), corrected, similar: !full.length && pick.length > 0, empty: false, tokens: toks.map(t => t.scale || t.raw) };
  }

  /* ---------- UI: nota de resultados ---------- */
  function note(res, raw) {
    const el = document.getElementById('searchNote'); if (!el) return;
    const q = String(raw || '').trim();
    if (!q) { el.hidden = true; el.innerHTML = ''; return; }
    let html = '';
    if (res && res.corrected && res.corrected.length) {
      const to = res.corrected.map(c => c.to).join(' ');
      html = `Mostrando resultados para <b>«${esc(to)}»</b> <span>(buscaste «${esc(q)}»)</span>`;
    } else if (res && res.similar) {
      html = `No hay una coincidencia exacta con <b>«${esc(q)}»</b>. Te mostramos productos parecidos.`;
    } else if (res && res.list && res.list.length) {
      html = `${res.list.length} resultado${res.list.length === 1 ? '' : 's'} para <b>«${esc(q)}»</b>`;
    }
    el.innerHTML = html ? `<span class="sn__txt">${html}</span><button type="button" class="sn__clear" data-clear-search>Limpiar búsqueda</button>` : '';
    el.hidden = !html;
  }

  /* ---------- UI: buscador de arriba ---------- */
  function init() {
    const input = document.getElementById('searchInput'), box = document.getElementById('topSearchBox'), dd = document.getElementById('searchSuggest');
    if (!input || !box || !dd) return;
    const RECENT = 'carland_recent_q';
    const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch (e) { return []; } };
    const saveRecent = (q) => { q = String(q || '').trim(); if (q.length < 2) return; try { localStorage.setItem(RECENT, JSON.stringify([q, ...recent().filter(x => x !== q)].slice(0, 5))); } catch (e) {} };
    let items = [], active = -1;

    const close = () => { dd.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
    function setQuery(q, go) {
      input.value = q; input.dispatchEvent(new Event('input', { bubbles: true }));
      if (go) { saveRecent(q); close(); if (typeof scrollToCatalog === 'function') scrollToCatalog(); }
    }
    function open(html) { dd.innerHTML = html; dd.hidden = !html; input.setAttribute('aria-expanded', html ? 'true' : 'false'); active = -1; items = [...dd.querySelectorAll('[data-s]')]; }

    function chipsHTML() {
      const ix = build();
      const top = (m, n) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, n);
      const rec = recent();
      return (rec.length ? `<div class="sg__label">Recientes</div><div class="sg__chips">${rec.map(r => `<button type="button" class="sg__chip" data-s data-q="${esc(r)}">🕘 ${esc(r)}</button>`).join('')}</div>` : '') +
        `<div class="sg__label">Búsquedas populares</div><div class="sg__chips">` +
        top(ix.brands, 4).map(b => `<button type="button" class="sg__chip" data-s data-q="${esc(b.label)}">🏷 ${esc(b.label)}</button>`).join('') +
        top(ix.scales, 3).map(b => `<button type="button" class="sg__chip" data-s data-q="${esc(b.label)}">📐 ${esc(b.label)}</button>`).join('') +
        top(ix.cats, 3).map(b => `<button type="button" class="sg__chip" data-s data-q="${esc(b.label)}">🚗 ${esc(b.label)}</button>`).join('') + `</div>`;
    }
    function suggestHTML(q) {
      const ix = build();
      const res = run(ix.list, q);
      const toks = tokenize(q, ix).map(t => t.raw);
      const last = toks[toks.length - 1] || '';
      // marcas, escalas y categorías que coinciden con lo escrito
      const ents = [];
      const test = (label, kind, icon, n) => { const k = norm(label); if (toks.some(t => t.length >= 2 && (k.startsWith(t) || (t.length >= 4 && (dist(t, k, limitFor(t.length)) <= limitFor(t.length) || phon(t) === phon(k)))))) ents.push({ label, kind, icon, n }); };
      ix.brands.forEach(b => test(b.label, 'Marca', '🏷', b.n)); ix.cats.forEach(c => test(c.label, 'Categoría', '🚗', c.n));
      tokenize(q, ix).forEach(t => { if (t.scale && ix.scales.has(t.scale)) ents.push({ label: t.scale, kind: 'Escala', icon: '📐', n: ix.scales.get(t.scale).n }); });
      const prods = res.list.slice(0, 5);
      let html = '';
      if (res.corrected.length) html += `<button type="button" class="sg__did" data-s data-q="${esc(res.corrected.map(c => c.to).join(' '))}">¿Quisiste decir <b>${esc(res.corrected.map(c => c.to).join(' '))}</b>?</button>`;
      if (ents.length) html += `<div class="sg__chips">${ents.slice(0, 4).map(e => `<button type="button" class="sg__chip" data-s data-q="${esc(e.label)}">${e.icon} ${esc(e.kind)}: <b>${esc(e.label)}</b> <small>${e.n}</small></button>`).join('')}</div>`;
      if (prods.length) {
        html += (res.similar ? `<div class="sg__label">Productos parecidos</div>` : `<div class="sg__label">Productos</div>`) +
          prods.map((p, i) => `<button type="button" class="sg__item" data-s data-p="${ix.list.indexOf(p)}"><img src="${esc(typeof thumbOf === 'function' ? thumbOf(p.imagen) : p.imagen)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${esc(p.imagen)}'"><span><b>${esc(typeof pretty === 'function' ? pretty(p.nombre) : p.nombre)}</b><small>${esc([typeof brandText === 'function' ? brandText(p) : p.marca, p.escala].filter(Boolean).join(' · '))}</small></span><em>${typeof money === 'function' ? money(p.precio) : p.precio}</em></button>`).join('') +
          `<button type="button" class="sg__all" data-s data-q="${esc(q)}" data-go="1">Ver los ${res.list.length} resultados →</button>`;
      } else {
        html += `<p class="sg__none">No encontramos «${esc(q)}». Prueba con una marca, escala (1:64) o tipo (moto, camioneta…).</p>` + chipsHTML();
      }
      return html;
    }
    function refresh() {
      const q = input.value.trim();
      try { open(q.length < 1 ? chipsHTML() : suggestHTML(q)); } catch (e) { close(); }
    }
    input.addEventListener('focus', refresh);
    input.addEventListener('input', () => { refresh(); box.classList.toggle('has-text', !!input.value); });
    document.addEventListener('click', (e) => { if (!e.target.closest('#topSearchBox')) close(); });
    dd.addEventListener('click', (e) => {
      const b = e.target.closest('[data-s]'); if (!b) return;
      if (b.dataset.p !== undefined) { const p = build().list[Number(b.dataset.p)]; saveRecent(input.value); close(); if (p && typeof openProductModal === 'function') openProductModal(p); return; }
      setQuery(b.dataset.q, true);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { close(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (dd.hidden) refresh(); if (!items.length) return; e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach((n, i) => n.classList.toggle('is-active', i === active)); items[active].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (active >= 0 && items[active]) items[active].click(); else { saveRecent(input.value); close(); input.blur(); if (typeof scrollToCatalog === 'function') scrollToCatalog(); }
      }
    });
    const go = document.getElementById('topSearchGo');
    if (go) go.addEventListener('click', () => { saveRecent(input.value); close(); if (typeof scrollToCatalog === 'function') scrollToCatalog(); });
    const clr = document.getElementById('topSearchClear');
    if (clr) clr.addEventListener('click', () => { setQuery('', false); input.focus(); });
    document.addEventListener('click', (e) => { if (e.target.closest('[data-clear-search]')) { setQuery('', false); } });

    // placeholder que va cambiando (solo si está vacío y sin foco); respeta "reducir movimiento"
    const ex = ['Ferrari 1:24…', 'camioneta roja…', 'moto de carreras…', 'Hotwells…', 'tractor…', 'regalo para un niño…'];
    let ei = 0; const base = 'Escribe aquí: ';
    input.placeholder = base + ex[0];
    if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      setInterval(() => { if (document.activeElement !== input && !input.value) { ei = (ei + 1) % ex.length; input.placeholder = base + ex[ei]; } }, 3200);
    }
  }

  window.CarlandBuscar = { run, note, suggestCorrection: (q) => { const ix = build(); return tokenize(q, ix).map(t => correct(t, ix)).filter(Boolean); }, ready: true };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
