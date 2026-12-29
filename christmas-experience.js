/* =========================================================
   CARLAND 1601 — EXPERIENCIA NAVIDEÑA (christmas-experience.js)
   Dos personajes nuevos, independientes del Santa del trineo:
     · Santa promocional: camina desde abajo, saluda, abre su saco y lanza
       una tarjeta con un producto real del catálogo (COMPRAR AHORA / DESCARTAR).
     · Duende travieso: asoma por una esquina, señala un producto real que ya
       está visible en el catálogo, lo destaca un rato y se esconde.
   Reglas: nunca los dos a la vez, nada intercepta clics (salvo la tarjeta de
   Santa), sin librerías, y todo se desmonta del DOM al terminar.
   No modifica carrito, inventario, precios, filtros, WhatsApp ni Supabase:
   solo LEE window.PRODUCTOS y llama a las funciones públicas existentes
   (buyNowWhatsApp / openProductModal) cuando el cliente pulsa COMPRAR AHORA.
   Desactivar: ?navidad=off en la URL, o quitar christmas-experience.js/.css.
   Pruebas desde la consola:  carlandXmasExperience.santa()
                              carlandXmasExperience.duende()
                              carlandXmasExperience.stop()
   ========================================================= */
(function () {
  'use strict';

  var html = document.documentElement;
  if (!html.classList.contains('xmas')) return;             // mismo interruptor que christmas.js
  if (window.carlandXmasExperience) return;                 // evita doble carga
  if (typeof Element.prototype.animate !== 'function') return;

  /* ---------- Ajustes (milisegundos) ---------- */
  var CFG = {
    santaFirst: [22000, 38000],      // 1.ª aparición de Santa
    santaEvery: [150000, 270000],    // luego, cada 2.5–4.5 min
    elfFirst:   [60000, 90000],
    elfEvery:   [110000, 200000],
    retry:      [6000, 12000],       // si en ese momento no se puede, reintenta
    minGap:     45000,               // pausa mínima entre un personaje y el siguiente
    promoMinPrice: 100,              // no se promocionan artículos de menos de L. 100 (baterías, envoltorio…)
    autoCloseMs: 30000,              // la tarjeta se cierra sola si nadie la toca
    recentMax: 16                    // cuántos productos recordar para no repetir
  };

  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mq && mq.matches); }
  if (reduced()) return;                                    // como el Santa original: sin movimiento no hay personajes

  /* ---------- Utilidades ---------- */
  function rand(r) { return r[0] + Math.random() * (r[1] - r[0]); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function fmt(n) {                                         // mismo formato que el sitio: L. 1,150
    if (typeof money === 'function') return money(n);
    return 'L. ' + Number(n || 0).toLocaleString('es-HN');
  }
  function key(p) { return p.imagen + '|' + p.nombre; }     // misma clave que productKey() del sitio
  function mk(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }

  /* ---------- Catálogo (solo lectura) ---------- */
  function catalog() { return Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS : []; }
  function findProduct(img, name) {
    var l = catalog();
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].imagen === img && l[i].nombre === name) return l[i];
    return null;
  }
  function available(p) {                                   // mismo criterio que el sitio (estado Agotado) + existencias
    if (!p || !p.nombre || !p.imagen || p.estado === 'Agotado') return false;
    var st = p.stock;
    if (st !== undefined && st !== null && st !== '' && Number(st) <= 0) return false;
    return Number(p.precio) > 0;
  }
  function isGift(p) { var n = norm(p.nombre); return n.indexOf('papel') > -1 && n.indexOf('regalo') > -1; } // el sitio lo trata aparte
  function promoOk(p) { return available(p) && !isGift(p) && Number(p.precio) >= CFG.promoMinPrice; }
  function isAuto(p) { var c = norm(p.categoria); return c === 'autos' || c === 'auto'; }
  function isNovel(p) {                                     // misma definición que "Novedades" del sitio
    var e = norm(p.etiqueta);
    if (e === 'novedad' || e === 'novedades') return true;
    var t = Date.parse(p.dateAdded);
    return !isNaN(t) && Date.now() - t < 21 * 864e5;
  }
  function discount(p) {                                    // solo descuento REAL (precioAnterior mayor al precio)
    var o = Number(p.precioAnterior), c = Number(p.precio);
    return o > 0 && c > 0 && o > c ? { old: o, pct: Math.round((1 - c / o) * 100) } : null;
  }
  function weight(p) { return 1 + (isAuto(p) ? 3 : 0) + (isNovel(p) ? 2 : 0) + (discount(p) ? 1 : 0); }

  /* ---------- Memoria de productos mostrados (evita repeticiones) ---------- */
  var SKEY = 'cx_vistos', recent = [];
  try { var r0 = JSON.parse(sessionStorage.getItem(SKEY)); if (Array.isArray(r0)) recent = r0; } catch (e) {}
  function seen(k) { return recent.indexOf(k) > -1; }
  function remember(k) {
    recent = recent.filter(function (x) { return x !== k; }); recent.push(k);
    while (recent.length > CFG.recentMax) recent.shift();
    try { sessionStorage.setItem(SKEY, JSON.stringify(recent)); } catch (e) {}
  }

  function loadImage(src, ms) {
    return new Promise(function (res) {
      var im = new Image(), done = false;
      function fin(v) { if (!done) { done = true; clearTimeout(t); res(v); } }
      var t = setTimeout(function () { fin(false); }, ms || 6000);
      im.onload = function () { fin(true); }; im.onerror = function () { fin(false); };
      im.src = src;
    });
  }

  async function pickPromo() {
    var pool = catalog().filter(promoOk);
    var fresh = pool.filter(function (p) { return !seen(key(p)); });
    if (fresh.length >= 3) pool = fresh;
    for (var n = 0; n < 5 && pool.length; n++) {
      var total = 0, i;
      for (i = 0; i < pool.length; i++) total += weight(pool[i]);
      var x = Math.random() * total, p = pool[pool.length - 1];
      for (i = 0; i < pool.length; i++) { x -= weight(pool[i]); if (x <= 0) { p = pool[i]; break; } }
      pool = pool.filter(function (q) { return q !== p; });
      if (await loadImage(p.imagen)) return p;               // solo con foto que realmente cargue
    }
    return null;
  }

  /* ---------- Estado global: un solo personaje a la vez ---------- */
  var active = null, lastEnd = 0, stopped = false, timers = { santa: null, elf: null };

  function modalOpen() { return !!document.querySelector('.product-modal.active, .cart-modal.active, .checkout-modal.active'); }
  function typing() {
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function blocker(manual) {
    if (stopped || active) return 'busy';
    if (reduced() || document.hidden) return 'hidden';
    if (modalOpen()) return 'modal';
    if (manual) return '';
    if (typing()) return 'typing';
    if (Date.now() - lastEnd < CFG.minGap) return 'gap';
    if (document.querySelector('.xmas-santa.is-flying')) return 'sleigh';   // solo lectura: no coincidir con el trineo
    return '';
  }

  function schedule(kind, first) {
    clearTimeout(timers[kind]); timers[kind] = null;
    if (stopped) return;
    timers[kind] = setTimeout(function () { fire(kind); }, rand(first ? CFG[kind + 'First'] : CFG[kind + 'Every']));
  }
  function fire(kind) {
    timers[kind] = null;
    if (blocker(false)) { timers[kind] = setTimeout(function () { fire(kind); }, rand(CFG.retry)); return; }
    (kind === 'santa' ? runSanta(false) : runElf(false)).then(function (ok) {
      if (!ok && !timers[kind] && !active) timers[kind] = setTimeout(function () { fire(kind); }, rand(CFG.retry));
    });
  }

  /* ---------- Sesión de un personaje ---------- */
  function begin(kind) {
    if (active) return null;
    var s = { kind: kind, dead: false, timers: [], res: [], anims: [], cleanups: [], layer: null };
    active = s;
    s.watch = setInterval(function () { if (modalOpen() || reduced()) kill(s); }, 350);   // si se abre carrito/producto/pedido, se va
    function onVis() { if (document.hidden) kill(s); }
    document.addEventListener('visibilitychange', onVis);
    s.cleanups.push(function () { document.removeEventListener('visibilitychange', onVis); clearInterval(s.watch); });
    return s;
  }
  function kill(s, quiet) {
    if (!s || s.dead) return;
    s.dead = true;
    s.timers.forEach(clearTimeout);
    s.res.forEach(function (r) { r(false); });
    s.anims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    s.cleanups.forEach(function (f) { try { f(); } catch (e) {} });
    if (s.raf) cancelAnimationFrame(s.raf);
    if (s.layer && s.layer.parentNode) s.layer.parentNode.removeChild(s.layer);
    if (active === s) { active = null; lastEnd = Date.now(); }
    if (!quiet) schedule(s.kind, false);
  }
  function sleep(s, ms) {
    return new Promise(function (res) { s.res.push(res); s.timers.push(setTimeout(function () { res(!s.dead); }, ms)); });
  }
  function anim(s, el, frames, opts) {
    if (s.dead) return Promise.resolve(false);
    var a = el.animate(frames, opts); s.anims.push(a);
    return a.finished.then(function () { return !s.dead; }, function () { return false; });
  }
  function say(bubble, html) {
    bubble.classList.remove('is-on'); void bubble.offsetWidth;
    bubble.innerHTML = html; bubble.classList.add('is-on');
  }

  /* =========================================================
     ARTE (SVG con degradados + capas: aspecto 3D sin librerías)
     ========================================================= */
  var KING_TPL = [
    '<svg class="cx-santa-svg" viewBox="0 0 240 400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<defs>',
    '<linearGradient id="cxScoat" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{c1}"/><stop offset=".42" stop-color="{c2}"/><stop offset="1" stop-color="{c3}"/></linearGradient>',
    '<linearGradient id="cxSshade" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="{c4}" stop-opacity="0"/><stop offset="1" stop-color="{c4}" stop-opacity=".5"/></linearGradient>',
    '<radialGradient id="cxSfur" cx=".4" cy=".32" r=".8"><stop offset="0" stop-color="#fff2a6"/><stop offset="1" stop-color="#e2a92a"/></radialGradient>',
    '<radialGradient id="cxSbeard" cx=".42" cy=".3" r=".85"><stop offset="0" stop-color="{b0}"/><stop offset=".7" stop-color="{b1}"/><stop offset="1" stop-color="{b2}"/></radialGradient>',
    '<radialGradient id="cxSskin" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="{k0}"/><stop offset=".6" stop-color="{k1}"/><stop offset="1" stop-color="{k2}"/></radialGradient>',
    '<linearGradient id="cxShat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f04a59"/><stop offset=".5" stop-color="#c61a2f"/><stop offset="1" stop-color="#780a1a"/></linearGradient>',
    '<linearGradient id="cxSbelt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34343c"/><stop offset=".5" stop-color="#15151a"/><stop offset="1" stop-color="#08080b"/></linearGradient>',
    '<linearGradient id="cxSgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2a6"/><stop offset=".5" stop-color="#f1b92f"/><stop offset="1" stop-color="#b3770e"/></linearGradient>',
    '<linearGradient id="cxSboot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#55403a"/><stop offset="1" stop-color="#140e0c"/></linearGradient>',
    '<linearGradient id="cxSsack" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a6bf0"/><stop offset=".6" stop-color="#5f2fb8"/><stop offset="1" stop-color="#34177a"/></linearGradient>',
    '<radialGradient id="cxSglow"><stop offset="0" stop-color="#fff7c4" stop-opacity=".95"/><stop offset="1" stop-color="#ffd34d" stop-opacity="0"/></radialGradient>',
    '<linearGradient id="cxSbeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff2a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd34d" stop-opacity="0"/></linearGradient>',
    '<radialGradient id="cxSglove" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="{k0}"/><stop offset="1" stop-color="{k2}"/></radialGradient>',
    '</defs>',
    '<ellipse class="cx-shadow" cx="120" cy="388" rx="84" ry="10" fill="#000" opacity=".38"/>',
    '<g class="cx-fig">',
    /* piernas y botas */
    '<g class="cx-leg cx-leg-l"><path d="M92 296H118L117 336H93Z" fill="{c2}"/><rect x="88" y="326" width="34" height="17" rx="8.5" fill="url(#cxSfur)"/>',
    '<path d="M90 341H120V370Q121 380 110 383H80Q72 383 75 375Q86 372 90 360Z" fill="url(#cxSboot)"/><path d="M74 381H121" stroke="#090606" stroke-width="5" stroke-linecap="round"/>',
    '<path d="M96 346H112" stroke="#fff" stroke-opacity=".14" stroke-width="3" stroke-linecap="round"/></g>',
    '<g class="cx-leg cx-leg-r"><path d="M148 296H122L123 336H147Z" fill="{c3}"/><rect x="118" y="326" width="34" height="17" rx="8.5" fill="url(#cxSfur)"/>',
    '<path d="M150 341H120V370Q119 380 130 383H160Q168 383 165 375Q154 372 150 360Z" fill="url(#cxSboot)"/><path d="M119 381H166" stroke="#090606" stroke-width="5" stroke-linecap="round"/>',
    '<path d="M128 346H144" stroke="#fff" stroke-opacity=".1" stroke-width="3" stroke-linecap="round"/></g>',
    /* abrigo */
    '<path d="M80 158C68 190 62 240 58 298H182C178 240 172 190 160 158C148 146 92 146 80 158Z" fill="url(#cxScoat)"/>',
    '<path d="M80 158C68 190 62 240 58 298H182C178 240 172 190 160 158C148 146 92 146 80 158Z" fill="url(#cxSshade)"/>',
    '<ellipse cx="92" cy="190" rx="12" ry="34" fill="#fff" opacity=".13" transform="rotate(10 92 190)"/>',
    '<rect x="113" y="150" width="14" height="142" rx="7" fill="url(#cxSfur)"/>',
    '<rect x="52" y="286" width="136" height="24" rx="12" fill="url(#cxSfur)"/>',
    '<rect x="60" y="232" width="120" height="24" fill="url(#cxSbelt)"/><path d="M62 236H178" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>',
    '<rect x="103" y="226" width="34" height="36" rx="6" fill="url(#cxSgold)"/><rect x="111" y="234" width="18" height="20" rx="3" fill="#2a1a08"/><rect x="106" y="229" width="14" height="5" rx="2.5" fill="#fff" opacity=".55"/>',
    '<ellipse cx="120" cy="154" rx="43" ry="13" fill="url(#cxSfur)"/>',
    /* brazo izquierdo (con el saco colgando de la mano) */
    '<g class="cx-arm cx-arm-l">',
    '<g class="cx-sack">',
    '<ellipse class="cx-glow" cx="52" cy="262" rx="50" ry="22" fill="url(#cxSglow)"/>',
    '<path class="cx-beam" d="M26 262L-8 130H112L78 262Z" fill="url(#cxSbeam)"/>',
    '<path d="M28 268C2 298-2 338 18 360C34 374 72 374 88 360C108 338 104 298 76 268C64 260 40 260 28 268Z" fill="url(#cxSsack)"/>',
    '<ellipse cx="42" cy="312" rx="10" ry="26" fill="#fff" opacity=".12" transform="rotate(14 42 312)"/>',
    '<ellipse class="cx-mouth" cx="52" cy="266" rx="25" ry="8" fill="#1a0a3a"/>',
    '<path class="cx-mouthrim" d="M27 266Q52 254 77 266" stroke="#ffd34d" stroke-width="5" fill="none" stroke-linecap="round"/>',
    '<path class="cx-tie" d="M36 264Q52 254 68 264Q62 274 42 274Z" fill="#ffd34d"/>',
    '<path class="cx-tie" d="M34 268Q52 278 70 268" stroke="#ffd34d" stroke-width="4.5" fill="none" stroke-linecap="round"/>',
    '</g>',
    '<path d="M88 174L62 238" stroke="{c2}" stroke-width="26" stroke-linecap="round"/>',
    '<path d="M82 172L58 232" stroke="{c0}" stroke-opacity=".3" stroke-width="7" stroke-linecap="round"/>',
    '<path d="M64 232L60 243" stroke="#f1c040" stroke-width="30" stroke-linecap="round"/>',
    '<circle cx="56" cy="256" r="12.5" fill="url(#cxSglove)"/>',
    '</g>',
    /* brazo derecho (saluda) */
    '<g class="cx-arm cx-arm-r">',
    '<path d="M152 174L180 238" stroke="{c3}" stroke-width="26" stroke-linecap="round"/>',
    '<path d="M158 172L184 232" stroke="{c0}" stroke-opacity=".22" stroke-width="6" stroke-linecap="round"/>',
    '<path d="M178 232L182 243" stroke="#f1c040" stroke-width="30" stroke-linecap="round"/>',
    '<circle cx="184" cy="256" r="12.5" fill="url(#cxSglove)"/>',
    '</g>',
    /* cabeza */
    '<g class="cx-head">',
    '<ellipse cx="83" cy="118" rx="6.5" ry="9.5" fill="{k1}"/><ellipse cx="157" cy="118" rx="6.5" ry="9.5" fill="{k2}"/>',
    '<circle cx="120" cy="114" r="37" fill="url(#cxSskin)"/>',
    '<ellipse cx="106" cy="96" rx="16" ry="9" fill="#fff" opacity=".16" transform="rotate(-18 106 96)"/>',
    '<circle cx="96" cy="128" r="8.5" fill="#ff7f8f" opacity=".42"/><circle cx="144" cy="128" r="8.5" fill="#ff7f8f" opacity=".42"/>',
    '<g class="cx-eye"><ellipse cx="105" cy="114" rx="3.7" ry="4.8" fill="#2b1a14"/><circle cx="106.3" cy="112.3" r="1.4" fill="#fff"/></g>',
    '<g class="cx-eye"><ellipse cx="135" cy="114" rx="3.7" ry="4.8" fill="#2b1a14"/><circle cx="136.3" cy="112.3" r="1.4" fill="#fff"/></g>',
    '<path d="M95 104Q105 98 115 103" stroke="{b1}" stroke-width="5.5" stroke-linecap="round" fill="none"/>',
    '<path d="M125 103Q135 98 145 104" stroke="{b1}" stroke-width="5.5" stroke-linecap="round" fill="none"/>',
    '<ellipse cx="120" cy="126" rx="8" ry="6.8" fill="{k2}"/><ellipse cx="117.5" cy="123.5" rx="2.6" ry="1.8" fill="#fff" opacity=".5"/>',
    '<path d="M80 118C74 158 92 206 120 214C148 206 166 158 160 118C152 140 140 148 120 148C100 148 88 140 80 118Z" fill="url(#cxSbeard)"/>',
    '<path d="M96 170C100 184 108 194 120 198" stroke="{b2}" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>',
    '<path d="M144 170C140 184 132 194 120 198" stroke="{b2}" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>',
    '<path d="M110 152Q120 166 130 152Q120 156 110 152Z" fill="{c3}"/>',
    '<path d="M120 130C108 122 90 128 88 140C96 148 112 146 120 138C128 146 144 148 152 140C150 128 132 122 120 130Z" fill="url(#cxSbeard)"/>',
    '<path d="M82 92C80 72 92 66 120 66C148 66 160 72 158 92C148 80 92 80 82 92Z" fill="{hr}"/>',
    '<path d="M84 80L88 38L103 58L111 28L120 54L129 28L137 58L152 38L156 80Z" fill="url(#cxSgold)" stroke="#9a6209" stroke-width="2.5" stroke-linejoin="round"/>',
    '<rect x="82" y="72" width="76" height="14" rx="5" fill="url(#cxSgold)" stroke="#9a6209" stroke-width="2.5"/>',
    '<circle cx="120" cy="79" r="4.5" fill="#e0245e"/><circle cx="102" cy="79" r="3.2" fill="#3aa0ff"/><circle cx="138" cy="79" r="3.2" fill="#3fd18a"/>',
    '<circle cx="88" cy="38" r="4" fill="#fff7c4"/><circle cx="111" cy="28" r="4" fill="#fff7c4"/><circle cx="129" cy="28" r="4" fill="#fff7c4"/><circle cx="152" cy="38" r="4" fill="#fff7c4"/>',
    '</g>',
    '</g>',
    '</svg>'
  ].join('');

  var KINGS = [
    { name: 'Melchor',  c: ['#c9a2ff', '#8a4fd8', '#5b2aa6', '#3a1a7a', '#1d0a45'], k: ['#ffe3cd', '#f4b695', '#d98a6c'], b: ['#ffffff', '#eef0f5', '#c3cfde'], hr: '#eef0f5' },
    { name: 'Gaspar',   c: ['#8ec2ff', '#2f7fe0', '#1c4f9e', '#12336b', '#08183a'], k: ['#fbd8b8', '#eab58c', '#c98a62'], b: ['#d8a868', '#a87438', '#6e4620'], hr: '#7a4e24' },
    { name: 'Baltasar', c: ['#8ef0b8', '#2fa86a', '#1b6f45', '#0f4a2d', '#06231a'], k: ['#b97a52', '#8d5a3a', '#5a3520'], b: ['#4a4a52', '#1f1f24', '#0a0a0d'], hr: '#1b1b20' }
  ];
  function kingSVG(k) {
    var m = { c0: k.c[0], c1: k.c[1], c2: k.c[2], c3: k.c[3], c4: k.c[4], k0: k.k[0], k1: k.k[1], k2: k.k[2], b0: k.b[0], b1: k.b[1], b2: k.b[2], hr: k.hr };
    return KING_TPL.replace(/\{(c[0-4]|k[0-2]|b[0-2]|hr)\}/g, function (_, n) { return m[n]; }).replace('class="cx-santa-svg"', 'class="cx-santa-svg cx-king-svg"');
  }

  var ELF_SVG = [
    '<svg class="cx-elf-svg" viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<defs>',
    '<radialGradient id="cxEskin" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#d8f7ff"/><stop offset=".55" stop-color="#72cff3"/><stop offset="1" stop-color="#2f8cc6"/></radialGradient>',
    '<linearGradient id="cxEhat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a475ff"/><stop offset="1" stop-color="#4222a8"/></linearGradient>',
    '<linearGradient id="cxEtun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb862"/><stop offset="1" stop-color="#e0621a"/></linearGradient>',
    '<radialGradient id="cxEglove" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff0a8"/><stop offset="1" stop-color="#eba91f"/></radialGradient>',
    '<linearGradient id="cxEgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2a6"/><stop offset=".55" stop-color="#f1b92f"/><stop offset="1" stop-color="#b3770e"/></linearGradient>',
    '</defs>',
    '<path d="M26 200C26 156 50 142 80 142C110 142 134 156 134 200Z" fill="url(#cxEtun)"/>',
    '<path d="M40 176C48 160 60 152 80 152" stroke="#fff" stroke-opacity=".22" stroke-width="6" fill="none" stroke-linecap="round"/>',
    '<path d="M96 168L104 198L121 193L112 164Z" fill="#fff1c9"/>',
    '<path d="M44 148Q80 174 116 148L113 164Q80 190 47 164Z" fill="#fff1c9"/><path d="M46 157Q80 183 114 157" stroke="#7c4dff" stroke-width="4.5" fill="none"/>',
    '<circle cx="36" cy="191" r="11" fill="url(#cxEglove)"/><circle cx="29" cy="183" r="4.5" fill="url(#cxEglove)"/><circle cx="37" cy="180" r="4.5" fill="url(#cxEglove)"/><circle cx="45" cy="183" r="4.5" fill="url(#cxEglove)"/>',
    '<g class="cx-earm">',
    '<path d="M112 156H146" stroke="#ee7a24" stroke-width="20" stroke-linecap="round"/><path d="M112 150H144" stroke="#ffd0a0" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/>',
    '<circle cx="152" cy="156" r="11" fill="url(#cxEglove)"/><rect x="156" y="152" width="25" height="8" rx="4" fill="url(#cxEglove)"/>',
    '<circle class="cx-tip" cx="181" cy="156" r="2" fill="none"/>',
    '</g>',
    '<circle class="cx-shoulder" cx="112" cy="156" r="1" fill="none"/>',
    '<g class="cx-ehead">',
    '<path d="M38 100Q12 94 2 64Q28 68 42 86Z" fill="#5cbfea"/><path d="M31 93Q16 87 10 72Q24 76 33 87Z" fill="#ff9fc0" opacity=".7"/>',
    '<path d="M122 100Q148 94 158 64Q132 68 118 86Z" fill="#4eb2e0"/><path d="M129 93Q144 87 150 72Q136 76 127 87Z" fill="#ff9fc0" opacity=".7"/>',
    '<ellipse cx="80" cy="106" rx="46" ry="40" fill="url(#cxEskin)"/>',
    '<ellipse cx="62" cy="84" rx="18" ry="8" fill="#fff" opacity=".22" transform="rotate(-14 62 84)"/>',
    '<circle cx="47" cy="120" r="7" fill="#ff8fb0" opacity=".5"/><circle cx="113" cy="120" r="7" fill="#ff8fb0" opacity=".5"/>',
    '<g class="cx-eblink"><ellipse cx="62" cy="104" rx="11" ry="12.5" fill="#fff"/><g class="cx-pupil"><circle cx="62" cy="106" r="6" fill="#3a1a7a"/><circle cx="64.2" cy="103" r="2" fill="#fff"/></g></g>',
    '<g class="cx-eblink"><ellipse cx="98" cy="104" rx="11" ry="12.5" fill="#fff"/><g class="cx-pupil"><circle cx="98" cy="106" r="6" fill="#3a1a7a"/><circle cx="100.2" cy="103" r="2" fill="#fff"/></g></g>',
    '<path d="M49 88Q61 78 74 86" stroke="#2a1668" stroke-width="4.5" stroke-linecap="round" fill="none"/>',
    '<path d="M86 85Q98 83 111 91" stroke="#2a1668" stroke-width="4.5" stroke-linecap="round" fill="none"/>',
    '<ellipse cx="80" cy="115" rx="4.6" ry="3.8" fill="#a9e3f8"/>',
    '<path d="M55 121Q80 150 105 121Q80 131 55 121Z" fill="#5a1450"/><path d="M60 122Q80 132 100 122L97 127Q80 137 63 127Z" fill="#fff"/>',
    '<path d="M54 119Q51 123 54 127" stroke="#2f8cc6" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M106 119Q109 123 106 127" stroke="#2f8cc6" stroke-width="2" fill="none" stroke-linecap="round"/>',
    '<circle cx="68" cy="124" r="1" fill="#2f8cc6" opacity=".6"/>',
    '<path d="M34 78C34 44 56 18 84 12C108 7 126 16 134 32C122 28 108 32 104 44C112 50 124 62 126 78Z" fill="url(#cxEhat)"/>',
    '<path d="M34 78C34 44 56 18 84 12C100 9 114 12 124 20C96 20 58 40 52 78Z" fill="#fff" opacity=".15"/>',
    '<path d="M31 80Q80 96 129 80L128 68Q80 84 32 68Z" fill="url(#cxEgold)"/>',
    '<g class="cx-bell"><circle cx="136" cy="38" r="7.5" fill="url(#cxEgold)"/><path d="M130 40H142" stroke="#8a5608" stroke-width="1.6"/><circle cx="136" cy="43" r="1.5" fill="#6a3f05"/></g>',
    '</g>',
    '<!--fin-->',
    '</svg>'
  ].join('');

  /* =========================================================
     REY MAGO PROMOCIONAL
     ========================================================= */
  function cardHTML(p, who) {
    var d = discount(p), lab = (typeof labelInfo === 'function') ? labelInfo(p) : null;
    var esc1 = String(p.escala == null ? '' : p.escala).trim();
    var st = Number(p.stock);
    var meta = '';
    if (esc1 && esc1 !== '-') meta += '<span class="cx-pill">Escala ' + esc(esc1) + '</span>';
    if (Number.isFinite(st) && st === 1) meta += '<span class="cx-pill cx-pill--stock">¡Última unidad!</span>';
    else if (Number.isFinite(st) && st > 1) meta += '<span class="cx-pill cx-pill--stock">' + st + ' disponibles</span>';
    return '<article class="cx-card" role="dialog" aria-modal="false" aria-labelledby="cxPromoName" aria-describedby="cxPromoPrice">' +
      '<div class="cx-card__ribbon"><span>👑 REY ' + esc(String(who || 'MAGO').toUpperCase()) + ' RECOMIENDA</span>' + (lab ? '<em class="cx-card__chip">' + esc(lab.text) + '</em>' : '') + '</div>' +
      '<div class="cx-card__photo"><img src="' + esc(p.imagen) + '" alt="' + esc(p.nombre) + '" decoding="async"></div>' +
      '<div class="cx-card__body">' +
        '<h3 class="cx-card__name" id="cxPromoName">' + esc(p.nombre) + '</h3>' +
        (meta ? '<div class="cx-card__meta">' + meta + '</div>' : '') +
        '<div class="cx-card__price" id="cxPromoPrice"><strong>' + fmt(p.precio) + '</strong>' +
          (d ? '<s>' + fmt(d.old) + '</s><em>-' + d.pct + '%</em>' : '') + '</div>' +
        '<div class="cx-card__actions">' +
          '<button type="button" class="cx-btn cx-btn--buy">🛒 COMPRAR AHORA</button>' +
          '<button type="button" class="cx-btn cx-btn--skip">DESCARTAR</button>' +
        '</div>' +
      '</div></article>';
  }

  function burst(layer, x, y) {
    var n = window.innerWidth < 640 ? 14 : 24, cols = ['#ffd34d', '#ff4d5a', '#4dd37a', '#6fb3ff', '#fff7d0'];
    var frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, dist = 70 + Math.random() * 150, sp = mk('i', 'cx-spark');
      sp.style.left = x + 'px'; sp.style.top = y + 'px';
      sp.style.setProperty('--dx', Math.round(Math.cos(a) * dist) + 'px');
      sp.style.setProperty('--dy', Math.round(Math.sin(a) * dist - 30) + 'px');
      sp.style.setProperty('--r', Math.round(Math.random() * 540 - 270) + 'deg');
      sp.style.setProperty('--c', cols[i % cols.length]);
      sp.style.setProperty('--t', Math.round(700 + Math.random() * 500) + 'ms');
      sp.addEventListener('animationend', function () { if (this.parentNode) this.parentNode.removeChild(this); });
      frag.appendChild(sp);
    }
    layer.appendChild(frag);
  }

  function center(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

  async function runSanta(manual) {
    if (blocker(!!manual)) return false;
    var s = begin('santa'); if (!s) return false;
    try {
      var p = await pickPromo();
      if (s.dead) return false;
      if (!p) { kill(s, true); return false; }
      remember(key(p));
      await santaScene(s, p);
      return true;
    } catch (e) { kill(s); return false; }
  }

  async function santaScene(s, p) {
    var king = KINGS[Math.floor(Math.random() * KINGS.length)];
    var layer = mk('div', 'cx-layer cx-layer--santa');
    layer.innerHTML =
      '<div class="cx-vignette"></div>' +
      '<div class="cx-santa-rig" aria-hidden="true"><div class="cx-bubble"></div><div class="cx-santa-3d">' + kingSVG(king) + '</div></div>' +
      '<div class="cx-card-wrap">' + cardHTML(p, king.name) + '</div>';
    document.body.appendChild(layer); s.layer = layer;
    var rig = layer.querySelector('.cx-santa-rig'), bubble = layer.querySelector('.cx-bubble'),
        card = layer.querySelector('.cx-card'), wrap = layer.querySelector('.cx-card-wrap');
    s.card = card; s.rig = rig; s.bubble = bubble;

    card.querySelector('.cx-btn--buy').addEventListener('click', function () { santaBuy(s, p); });
    card.querySelector('.cx-btn--skip').addEventListener('click', function () { santaExit(s); });
    function onKey(e) { if (e.key === 'Escape') santaExit(s); }
    document.addEventListener('keydown', onKey);
    s.cleanups.push(function () { document.removeEventListener('keydown', onKey); });
    // si la persona está leyendo (cursor encima o foco dentro) no se cierra sola
    function arm() { clearTimeout(s.auto); s.auto = setTimeout(function () { santaExit(s); }, CFG.autoCloseMs); s.timers.push(s.auto); }
    card.addEventListener('pointerenter', function () { clearTimeout(s.auto); });
    card.addEventListener('pointerleave', function () { if (s.ready) arm(); });
    card.addEventListener('focusin', function () { clearTimeout(s.auto); });
    s.arm = arm;

    /* 1 · Camina desde abajo */
    layer.classList.add('is-walking');
    var ok = await anim(s, rig, [
      { transform: 'translateY(112%) scale(.6)', opacity: 0, offset: 0 },
      { opacity: 1, offset: .16 },
      { transform: 'translateY(0) scale(1)', opacity: 1, offset: 1 }
    ], { duration: 2700, easing: 'cubic-bezier(.3,.6,.35,1)', fill: 'forwards' });
    if (!ok) return;
    rig.style.opacity = '1'; rig.style.transform = 'none';

    /* 2 · Saluda */
    layer.classList.remove('is-walking'); layer.classList.add('is-waving');
    say(bubble, '¡Soy el Rey ' + king.name + '! ¡Feliz Día de Reyes!');
    if (!await sleep(s, 2300)) return;

    /* 3 · Abre el saco */
    layer.classList.remove('is-waving'); layer.classList.add('is-opening');
    say(bubble, '¡Mira el regalo que traigo para ti!');
    if (!await sleep(s, 1250)) return;

    /* 4 · Lanza la promoción al centro de la pantalla */
    var mouth = layer.querySelector('.cx-mouth').getBoundingClientRect(), mc = center(mouth);
    var cr = card.getBoundingClientRect(), cc = center(cr);
    var dx = mc.x - cc.x, dy = mc.y - cc.y;
    layer.classList.add('is-launched');
    bubble.classList.remove('is-on');
    var fly = card.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.1) rotate(-16deg)', opacity: 0, offset: 0 },
      { opacity: 1, offset: .14 },
      { transform: 'translate(' + dx * .4 + 'px,' + (dy * .4 - 110) + 'px) scale(.72) rotate(9deg)', offset: .55 },
      { transform: 'translate(0,0) scale(1.05) rotate(-1.5deg)', offset: .86 },
      { transform: 'none', opacity: 1, offset: 1 }
    ], { duration: 1050, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'both' });
    s.anims.push(fly);
    window.setTimeout(function () { if (!s.dead) burst(layer, cc.x, cc.y); }, 780);
    ok = await fly.finished.then(function () { return !s.dead; }, function () { return false; });
    if (!ok) return;
    card.classList.add('is-ready'); fly.cancel();            // la tarjeta queda fija y con los botones activos
    s.ready = true; arm();
    layer.classList.add('is-waving');                        // el Rey sigue saludando mientras tanto
    window.setTimeout(function () { if (!s.dead && !s.closing) layer.classList.remove('is-waving'); }, 2000);
  }

  function santaBuy(s, p) {
    if (s.dead || s.closing) return;
    var fresh = findProduct(p.imagen, p.nombre);              // el catálogo pudo actualizarse mientras tanto
    kill(s);
    if (!fresh || !available(fresh)) {
      if (typeof showToast === 'function') showToast('Ese producto ya no está disponible.', { type: 'warn' });
      return;
    }
    if (typeof buyNowWhatsApp === 'function') buyNowWhatsApp(fresh);     // = botón "Comprar" del catálogo: carrito + datos + recibo + WhatsApp
    else if (typeof openProductModal === 'function') openProductModal(fresh);
  }

  async function santaExit(s) {
    if (s.dead || s.closing) return;
    s.closing = true; clearTimeout(s.auto);
    var layer = s.layer, card = s.card, rig = s.rig;
    if (s.ready) {
      card.classList.remove('is-ready');
      var mc = center(layer.querySelector('.cx-mouth').getBoundingClientRect()), cc = center(card.getBoundingClientRect());
      anim(s, card, [
        { transform: 'none', opacity: 1 },
        { transform: 'translate(' + (mc.x - cc.x) + 'px,' + (mc.y - cc.y) + 'px) scale(.1) rotate(12deg)', opacity: 0 }
      ], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.45)', fill: 'forwards' });
    } else { card.style.display = 'none'; }
    layer.classList.remove('is-launched');
    await sleep(s, 450);
    layer.classList.remove('is-opening'); layer.classList.add('is-waving');
    say(s.bubble, '¡Feliz Día de Reyes desde Carland! 👑');
    if (!await sleep(s, 1700)) return;
    s.bubble.classList.remove('is-on');
    layer.classList.remove('is-waving'); layer.classList.add('is-walking');
    await anim(s, rig, [
      { transform: 'translateY(0) scale(1)', opacity: 1 },
      { transform: 'translateY(112%) scale(.6)', opacity: 0 }
    ], { duration: 1500, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' });
    kill(s);
  }

  /* =========================================================
     DUENDE TRAVIESO
     ========================================================= */
  function navBottom() {
    var n = document.getElementById('navbar');
    return n ? Math.max(0, n.getBoundingClientRect().bottom) : 0;
  }
  function elfSize() { return Math.round(Math.min(136, Math.max(96, window.innerWidth * 0.2))); }

  // Tarjetas del catálogo que ya están a la vista (no las de carruseles, que se mueven solas)
  function visibleTargets() {
    var navB = navBottom(), vh = window.innerHeight, vw = window.innerWidth, out = [];
    var nodes = document.querySelectorAll('#productsGrid > .product, #ofertasPreview > .product');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.classList.contains('is-soldout')) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 90 || r.height < 120) continue;
      if (r.top < navB + 12 || r.bottom > vh - 12 || r.left < 0 || r.right > vw) continue;
      var rv = el.closest('.reveal');
      if (rv && parseFloat(getComputedStyle(rv).opacity) < .95) continue;         // sección que aún no aparece
      var im = el.querySelector('img');
      if (!im) continue;
      var prod = findProduct(im.getAttribute('data-full') || im.getAttribute('src'), im.getAttribute('alt'));
      if (!prod || !available(prod) || isGift(prod)) continue;
      var c = center(r), k = key(prod);
      var cand = { el: el, prod: prod, rect: r, key: k, cx: c.x, cy: c.y };
      for (var side = 0; side < 2; side++) {                                        // esquina opuesta; sin tapar la tarjeta elegida
        var sd = (c.x < vw / 2) === (side === 0) ? 'r' : 'l', w = elfSize(), h = w * 1.25 * .8;
        var ex = sd === 'l' ? -6 : vw + 6 - w;
        var hit = !(r.right < ex - 6 || r.left > ex + w + 6 || r.bottom < vh - h - 6);
        if (!hit) { cand.side = sd; break; }
      }
      if (cand.side) out.push(cand);
    }
    return out;
  }

  async function runElf(manual) {
    if (blocker(!!manual)) return false;
    var list = visibleTargets();
    var fresh = list.filter(function (t) { return !seen(t.key); });
    if (fresh.length) list = fresh;
    if (!list.length) return false;
    var tgt = list[Math.floor(Math.random() * list.length)];
    var s = begin('elf'); if (!s) return false;
    try { remember(tgt.key); await elfScene(s, tgt); return true; }
    catch (e) { kill(s); return false; }
  }

  async function elfScene(s, tgt) {
    var vw = window.innerWidth, vh = window.innerHeight, side = tgt.side;
    var layer = mk('div', 'cx-layer cx-layer--elf');
    layer.innerHTML =
      '<svg class="cx-aim" aria-hidden="true"><defs><marker id="cxDot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7"><circle cx="5" cy="5" r="4.2" fill="#ffd34d"/></marker></defs>' +
      '<path class="cx-aim__line" marker-end="url(#cxDot)"/><rect class="cx-aim__glow" rx="20"/><rect class="cx-aim__ring" rx="19"/></svg>' +
      '<div class="cx-elf cx-elf--' + side + '" aria-hidden="true"><div class="cx-bubble"></div><div class="cx-elf-flip">' + ELF_SVG + '</div></div>';
    document.body.appendChild(layer); s.layer = layer;
    var elf = layer.querySelector('.cx-elf'), bubble = layer.querySelector('.cx-bubble'),
        aim = layer.querySelector('.cx-aim'), line = layer.querySelector('.cx-aim__line'),
        glow = layer.querySelector('.cx-aim__glow'), ring = layer.querySelector('.cx-aim__ring'),
        arm = layer.querySelector('.cx-earm'), tip = layer.querySelector('.cx-tip'),
        shoulder = layer.querySelector('.cx-shoulder'), pupils = layer.querySelectorAll('.cx-pupil'),
        head = layer.querySelector('.cx-ehead');
    elf.style.width = elfSize() + 'px';

    // Si la persona hace clic o usa el teclado, el duende se retira sin estorbar
    function onInteract() { elfLeave(s, true); }
    document.addEventListener('click', onInteract, true);
    document.addEventListener('keydown', onInteract, true);
    s.cleanups.push(function () { document.removeEventListener('click', onInteract, true); document.removeEventListener('keydown', onInteract, true); });
    s.parts = { elf: elf, bubble: bubble, aim: aim, arm: arm };

    var flip = side === 'r';
    function wave() {
      s.armAnim = arm.animate([{ transform: 'rotate(-104deg)' }, { transform: 'rotate(-56deg)' }],
        { duration: 340, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
      s.anims.push(s.armAnim);
    }

    /* 1 · Asoma */
    var ok = await anim(s, elf, [
      { transform: 'translateY(108%)', opacity: 0, offset: 0 },
      { opacity: 1, offset: .2 },
      { transform: 'translateY(-7%)', offset: .72 },
      { transform: 'translateY(0)', opacity: 1, offset: 1 }
    ], { duration: 650, easing: 'ease-out', fill: 'forwards' });
    if (!ok) return;
    elf.style.opacity = '1'; elf.style.transform = 'none';

    /* 2 · Saluda */
    say(bubble, '¡Psst! ¡Hola! ⭐');
    wave();
    if (!await sleep(s, 1500)) return;

    /* 3 · Señala el producto real y lo destaca */
    var name = tgt.prod.nombre;
    say(bubble, '¡Psst! ¡Mira este! 👀<small>' + esc(name) + ' · ' + fmt(tgt.prod.precio) + '</small>');
    s.armAnim.cancel();
    function geom() {
      var r = tgt.el.getBoundingClientRect();
      var sh = center(shoulder.getBoundingClientRect()), t = center(r);
      var px = Math.min(Math.max(sh.x, r.left), r.right), py = Math.min(Math.max(sh.y, r.top), r.bottom);   // punto del borde más cercano
      return { r: r, sh: sh, t: t, px: px, py: py };
    }
    var g = geom();
    var theta = Math.atan2(g.py - g.sh.y, g.px - g.sh.x) * 180 / Math.PI;
    var rot = flip ? 180 - theta : theta;
    rot = ((rot + 180) % 360 + 360) % 360 - 180;
    s.armAnim = arm.animate([{ transform: 'rotate(-80deg)' }, { transform: 'rotate(' + rot + 'deg)' }],
      { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'forwards' });
    s.anims.push(s.armAnim);
    var hc = center(head.getBoundingClientRect()), vx = g.t.x - hc.x, vy = g.t.y - hc.y, vl = Math.hypot(vx, vy) || 1;
    for (var i = 0; i < pupils.length; i++) pupils[i].style.transform = 'translate(' + ((flip ? -1 : 1) * vx / vl * 3.4).toFixed(1) + 'px,' + (vy / vl * 3.4).toFixed(1) + 'px)';

    function tick() {                                           // el anillo y el trazo siguen a la tarjeta (scroll, imágenes que cargan…)
      if (s.dead) return;
      if (!tgt.el.isConnected) { elfLeave(s, true); return; }
      var q = geom();
      if (q.r.top < navBottom() - 6 || q.r.bottom > window.innerHeight + 16) { elfLeave(s, true); return; }   // salió de la zona segura
      var f = center(tip.getBoundingClientRect());
      var mx = (f.x + q.px) / 2 + (f.y - q.py) * .16, my = (f.y + q.py) / 2 - Math.abs(q.px - f.x) * .1 - 18;
      line.setAttribute('d', 'M' + f.x.toFixed(1) + ' ' + f.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + q.px.toFixed(1) + ' ' + q.py.toFixed(1));
      [glow, ring].forEach(function (e) {
        e.setAttribute('x', (q.r.left - 5).toFixed(1)); e.setAttribute('y', (q.r.top - 5).toFixed(1));
        e.setAttribute('width', (q.r.width + 10).toFixed(1)); e.setAttribute('height', (q.r.height + 10).toFixed(1));
      });
      s.raf = requestAnimationFrame(tick);
    }
    if (!await sleep(s, 450)) return;
    tick(); aim.classList.add('is-on');
    if (!await sleep(s, 5200)) return;

    /* 4 · Se despide y se esconde */
    await elfLeave(s, false);
  }

  async function elfLeave(s, quick) {
    if (s.dead || s.leaving) return;
    s.leaving = true;
    var p = s.parts; if (!p) { kill(s); return; }
    if (s.raf) cancelAnimationFrame(s.raf);
    p.aim.classList.remove('is-on');
    if (!quick) {
      say(p.bubble, '¡Hasta luego! 🎁');
      if (s.armAnim) s.armAnim.cancel();
      s.armAnim = p.arm.animate([{ transform: 'rotate(-104deg)' }, { transform: 'rotate(-56deg)' }],
        { duration: 340, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
      s.anims.push(s.armAnim);
      if (!await sleep(s, 1200)) return;
    }
    p.bubble.classList.remove('is-on');
    await anim(s, p.elf, [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(112%)', opacity: 0 }],
      { duration: quick ? 260 : 520, easing: 'ease-in', fill: 'forwards' });
    kill(s);
  }

  /* =========================================================
     ARRANQUE Y API DE PRUEBAS
     ========================================================= */
  function stopAll() {
    stopped = true;
    clearTimeout(timers.santa); clearTimeout(timers.elf);
    if (active) kill(active, true);
  }
  if (mq) {
    var onMotion = function () { if (reduced()) stopAll(); };
    if (mq.addEventListener) mq.addEventListener('change', onMotion); else if (mq.addListener) mq.addListener(onMotion);
  }

  window.carlandXmasExperience = {
    santa: function () { return runSanta(true); },
    duende: function () { return runElf(true); },
    stop: stopAll
  };

  function boot() { schedule('santa', true); schedule('elf', true); }
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
})();
