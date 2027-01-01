/* =========================================================
   CARLAND 1601 — EDICIÓN NAVIDAD 2026
   Nieve (canvas), Santa volando (SVG + Web Animations), luces y destellos.
   Sin librerías. Ligero: pausa cuando la pestaña está oculta.
   Desactivar: ?navidad=off en la URL, o quitar christmas.css / christmas.js.
   ========================================================= */
(function () {
  'use strict';
  if (!document.documentElement.classList.contains('xmas')) return;     // lo activa el script del <head>
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var body = document.body;

  /* ---------- Luces ---------- */
  function makeLights(extraClass) {
    var d = document.createElement('div');
    d.className = 'xmas-lights' + (extraClass ? ' ' + extraClass : '');
    d.setAttribute('aria-hidden', 'true');
    var frag = document.createDocumentFragment();
    for (var i = 0; i < 90; i++) frag.appendChild(document.createElement('i'));
    d.appendChild(frag);
    return d;
  }
  var top = document.querySelector('.xmas-lights');
  if (top) { var n = makeLights().children; while (n.length) top.appendChild(n[0]); }
  var footerInner = document.querySelector('.footer');
  if (footerInner) {
    var drift = document.createElement('div'); drift.className = 'xmas-drift'; drift.setAttribute('aria-hidden', 'true');
    footerInner.insertBefore(drift, footerInner.firstChild);
    var fl = makeLights('xmas-lights--footer'); footerInner.insertBefore(fl, footerInner.firstChild);
  }
  document.querySelectorAll('#beneficios, .cta-final').forEach(function (s) {
    var dr = document.createElement('div'); dr.className = 'xmas-drift'; dr.setAttribute('aria-hidden', 'true'); s.insertBefore(dr, s.firstChild);
  });

  /* ---------- Estrellas en el hero (lejos del texto central y de la foto flotante) ---------- */
  var hero = document.getElementById('heroCarousel');
  if (hero) {
    var spots = [[4, 14, 16, 3.2, 0], [9, 62, 11, 2.6, -1], [14, 30, 9, 3.6, -2], [22, 82, 12, 2.9, -.6], [6, 85, 10, 3.1, -1.7], [30, 8, 9, 2.7, -2.4], [3, 40, 8, 3.4, -.9]];
    spots.forEach(function (s, i) {
      var st = document.createElement('span');
      st.className = 'xmas-star'; st.setAttribute('aria-hidden', 'true'); st.textContent = i % 3 === 0 ? '✦' : '✧';
      st.style.cssText = 'top:' + s[0] + '%;left:' + (i % 2 ? 100 - s[1] : s[1]) + '%;font-size:' + s[2] + 'px;--d:' + s[3] + 's;--dl:' + s[4] + 's';
      if (i % 2) st.style.left = 'auto', st.style.right = (s[1] % 20 + 2) + '%';
      hero.appendChild(st);
    });
  }

  if (reduce) return;                                                     // sin nieve ni Santa con movimiento reducido

  /* ---------- Nieve ---------- */
  var canvas = document.createElement('canvas');
  canvas.className = 'xmas-snow'; canvas.setAttribute('aria-hidden', 'true');
  body.appendChild(canvas);
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, dpr = 1, flakes = [], sprites = [], running = false, last = 0;

  function sprite(r) {                                                    // copo precalculado: un solo drawImage por copo
    var s = Math.ceil(r * 2 + 4), c = document.createElement('canvas');
    c.width = c.height = s * 2;
    var g = c.getContext('2d'); g.scale(2, 2);
    var grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, r);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(.55, 'rgba(255,255,255,.85)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(s / 2, s / 2, r, 0, 6.2832); g.fill();
    return { c: c, s: s };
  }
  function spawn(initial) {
    var t = Math.random(), size = t < .6 ? 0 : t < .92 ? 1 : 2;           // pequeños, medianos y algunos grandes
    var r = [1.7, 2.9, 4.6][size] + Math.random() * .6;
    return {
      x: Math.random() * W, y: initial ? Math.random() * H : -10 - Math.random() * 40,
      sp: [28, 42, 58][size] * (.75 + Math.random() * .6),                // px por segundo
      sw: 14 + Math.random() * 22, ph: Math.random() * 6.28, fq: .4 + Math.random() * .7,
      a: [.55, .75, .9][size] * (.7 + Math.random() * .3), sp_i: size, r: r
    };
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, W < 700 ? 1.5 : 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = Math.max(26, Math.min(95, Math.round(W * H / 17000)));      // pocos copos en celular
    while (flakes.length < want) flakes.push(spawn(true));
    if (flakes.length > want) flakes.length = want;
    flakes.forEach(function (f) { if (f.x > W) f.x = Math.random() * W; });
  }
  [1.7, 2.9, 4.6].forEach(function (r, i) { sprites[i] = sprite(r + .3); });

  function frame(now) {
    if (!running) return;
    var dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    ctx.clearRect(0, 0, W, H);
    var t = now / 1000;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.sp * dt;
      var x = f.x + Math.sin(t * f.fq + f.ph) * f.sw;
      if (f.y > H + 12) { flakes[i] = f = spawn(false); x = f.x; }
      var sp = sprites[f.sp_i], k = f.r / ([1.7, 2.9, 4.6][f.sp_i] + .3) * 1.3;
      ctx.globalAlpha = f.a;
      ctx.drawImage(sp.c, x - sp.s * k / 2, f.y - sp.s * k / 2, sp.s * k, sp.s * k);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  function start() { if (running || document.documentElement.classList.contains('xmas-nosnow')) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; }
  resize(); start();
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 200); });
  document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });

  /* ---------- Reyes Magos ---------- */
var SANTA_SVG =
'<svg viewBox="0 0 440 190" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
' <g class="sparks">' +
'  <path class="spark" d="M20 78 l3 -9 3 9 9 3 -9 3 -3 9 -3 -9 -9 -3z" fill="#ffd34d"/>' +
'  <path class="spark" d="M-6 104 l2 -6 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2z" fill="#fff7d0"/>' +
'  <path class="spark" d="M44 118 l2 -6 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2z" fill="#ffd34d"/>' +
'  <path class="spark" d="M-30 86 l2 -6 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2z" fill="#ffffff"/>' +
' </g>' +
' <g class="bob">' +
/* estrella guía */
'  <g class="nose" transform="translate(412 30)"><path d="M0 -22 L5 -6 L22 -4 L9 6 L14 22 L0 12 L-14 22 L-9 6 L-22 -4 L-5 -6z" fill="#ffe27a" stroke="#f1b92f" stroke-width="1.5"/><path d="M0 -60 L3 -22 L0 -14 L-3 -22z" fill="#fff7c4" opacity=".7" transform="rotate(200)"/></g>' +
/* los tres Reyes Magos: Melchor, Gaspar y Baltasar */
'  <g transform="translate(8 62)">' +
'   <path class="leg-b" d="M16 40 l-2 30 6 0 2 -28z" fill="#a8743f"/><path class="leg-a" d="M30 42 l-2 28 6 0 2 -28z" fill="#bf8a4d"/>' +
'   <path class="leg-a" d="M50 42 l2 28 6 0 -2 -28z" fill="#a8743f"/><path class="leg-b" d="M62 40 l3 30 6 0 -3 -30z" fill="#bf8a4d"/>' +
'   <path d="M10 34 q-10 6 -8 22" stroke="#8a5a2b" stroke-width="3" fill="none" stroke-linecap="round"/>' +
'   <ellipse cx="40" cy="36" rx="32" ry="15" fill="#d19a58"/>' +
'   <ellipse cx="40" cy="30" rx="26" ry="8" fill="#e8b878" opacity=".55"/>' +
'   <path d="M62 30 Q76 24 78 6 L90 4 Q92 14 86 22 Q82 34 70 44z" fill="#d19a58"/>' +
'   <ellipse cx="90" cy="5" rx="11" ry="6.5" fill="#d9a766"/><circle cx="93" cy="3" r="1.6" fill="#2a1a0c"/>' +
'   <path d="M66 4 l3 -7 3 7z" fill="#b8884a"/>' +
'   <rect x="22" y="18" width="38" height="10" rx="3" fill="#5b2aa6"/><path d="M22 23H60" stroke="#ffd34d" stroke-width="2"/>' +
'   <path d="M24 20 Q40 -2 56 20z" fill="#e0ad6a"/>' +
'   <path d="M30 18 Q32 -8 42 -10 Q52 -8 52 18z" fill="#8a4fd8"/>' +
'   <path d="M36 -2 Q42 4 48 -2" stroke="#ffd34d" stroke-width="2.5" fill="none"/>' +
'   <path d="M52 6 q12 -2 14 -12" stroke="#8a4fd8" stroke-width="6" stroke-linecap="round" fill="none"/><rect x="62" y="-22" width="12" height="11" rx="2" fill="#ffd34d" transform="rotate(10 68 -16)"/>' +
'   <circle cx="42" cy="-20" r="8.5" fill="#f6c9a3"/>' +
'   <path d="M34 -18 Q42 6 50 -18 Q48 -8 42 -4 Q36 -8 34 -18z" fill="#f3f3f7"/>' +
'   <circle cx="39" cy="-22" r="1.2" fill="#222"/><circle cx="46" cy="-22" r="1.2" fill="#222"/>' +
'   <path d="M33 -26 Q34 -40 42 -34 Q50 -40 51 -26z" fill="#f3f3f7"/>' +
'   <path d="M33 -27 L34 -38 L38 -33 L42 -41 L46 -33 L50 -38 L51 -27z" fill="#ffd34d" stroke="#b3770e" stroke-width=".8"/><circle cx="42" cy="-30" r="1.6" fill="#e0245e"/><circle cx="37" cy="-29" r="1" fill="#3aa0ff"/><circle cx="47" cy="-29" r="1" fill="#3fd18a"/>' +
'  </g>' +
'  <g transform="translate(138 62)">' +
'   <path class="leg-b" d="M16 40 l-2 30 6 0 2 -28z" fill="#a8743f"/><path class="leg-a" d="M30 42 l-2 28 6 0 2 -28z" fill="#bf8a4d"/>' +
'   <path class="leg-a" d="M50 42 l2 28 6 0 -2 -28z" fill="#a8743f"/><path class="leg-b" d="M62 40 l3 30 6 0 -3 -30z" fill="#bf8a4d"/>' +
'   <path d="M10 34 q-10 6 -8 22" stroke="#8a5a2b" stroke-width="3" fill="none" stroke-linecap="round"/>' +
'   <ellipse cx="40" cy="36" rx="32" ry="15" fill="#d19a58"/>' +
'   <ellipse cx="40" cy="30" rx="26" ry="8" fill="#e8b878" opacity=".55"/>' +
'   <path d="M62 30 Q76 24 78 6 L90 4 Q92 14 86 22 Q82 34 70 44z" fill="#d19a58"/>' +
'   <ellipse cx="90" cy="5" rx="11" ry="6.5" fill="#d9a766"/><circle cx="93" cy="3" r="1.6" fill="#2a1a0c"/>' +
'   <path d="M66 4 l3 -7 3 7z" fill="#b8884a"/>' +
'   <rect x="22" y="18" width="38" height="10" rx="3" fill="#1c4f9e"/><path d="M22 23H60" stroke="#ffd34d" stroke-width="2"/>' +
'   <path d="M24 20 Q40 -2 56 20z" fill="#e0ad6a"/>' +
'   <path d="M30 18 Q32 -8 42 -10 Q52 -8 52 18z" fill="#2f7fe0"/>' +
'   <path d="M36 -2 Q42 4 48 -2" stroke="#ffd34d" stroke-width="2.5" fill="none"/>' +
'   <path d="M52 6 q12 -2 14 -12" stroke="#2f7fe0" stroke-width="6" stroke-linecap="round" fill="none"/><rect x="62" y="-22" width="12" height="11" rx="2" fill="#ffd34d" transform="rotate(10 68 -16)"/>' +
'   <circle cx="42" cy="-20" r="8.5" fill="#eab58c"/>' +
'   <path d="M34 -18 Q42 6 50 -18 Q48 -8 42 -4 Q36 -8 34 -18z" fill="#a87438"/>' +
'   <circle cx="39" cy="-22" r="1.2" fill="#222"/><circle cx="46" cy="-22" r="1.2" fill="#222"/>' +
'   <path d="M33 -26 Q34 -40 42 -34 Q50 -40 51 -26z" fill="#6e4620"/>' +
'   <path d="M33 -27 L34 -38 L38 -33 L42 -41 L46 -33 L50 -38 L51 -27z" fill="#ffd34d" stroke="#b3770e" stroke-width=".8"/><circle cx="42" cy="-30" r="1.6" fill="#e0245e"/><circle cx="37" cy="-29" r="1" fill="#3aa0ff"/><circle cx="47" cy="-29" r="1" fill="#3fd18a"/>' +
'  </g>' +
'  <g transform="translate(268 62)">' +
'   <path class="leg-b" d="M16 40 l-2 30 6 0 2 -28z" fill="#a8743f"/><path class="leg-a" d="M30 42 l-2 28 6 0 2 -28z" fill="#bf8a4d"/>' +
'   <path class="leg-a" d="M50 42 l2 28 6 0 -2 -28z" fill="#a8743f"/><path class="leg-b" d="M62 40 l3 30 6 0 -3 -30z" fill="#bf8a4d"/>' +
'   <path d="M10 34 q-10 6 -8 22" stroke="#8a5a2b" stroke-width="3" fill="none" stroke-linecap="round"/>' +
'   <ellipse cx="40" cy="36" rx="32" ry="15" fill="#d19a58"/>' +
'   <ellipse cx="40" cy="30" rx="26" ry="8" fill="#e8b878" opacity=".55"/>' +
'   <path d="M62 30 Q76 24 78 6 L90 4 Q92 14 86 22 Q82 34 70 44z" fill="#d19a58"/>' +
'   <ellipse cx="90" cy="5" rx="11" ry="6.5" fill="#d9a766"/><circle cx="93" cy="3" r="1.6" fill="#2a1a0c"/>' +
'   <path d="M66 4 l3 -7 3 7z" fill="#b8884a"/>' +
'   <rect x="22" y="18" width="38" height="10" rx="3" fill="#1b6f45"/><path d="M22 23H60" stroke="#ffd34d" stroke-width="2"/>' +
'   <path d="M24 20 Q40 -2 56 20z" fill="#e0ad6a"/>' +
'   <path d="M30 18 Q32 -8 42 -10 Q52 -8 52 18z" fill="#2fa86a"/>' +
'   <path d="M36 -2 Q42 4 48 -2" stroke="#ffd34d" stroke-width="2.5" fill="none"/>' +
'   <path d="M52 6 q12 -2 14 -12" stroke="#2fa86a" stroke-width="6" stroke-linecap="round" fill="none"/><rect x="62" y="-22" width="12" height="11" rx="2" fill="#ffd34d" transform="rotate(10 68 -16)"/>' +
'   <circle cx="42" cy="-20" r="8.5" fill="#8d5a3a"/>' +
'   <path d="M34 -18 Q42 6 50 -18 Q48 -8 42 -4 Q36 -8 34 -18z" fill="#1c1c20"/>' +
'   <circle cx="39" cy="-22" r="1.2" fill="#222"/><circle cx="46" cy="-22" r="1.2" fill="#222"/>' +
'   <path d="M33 -26 Q34 -40 42 -34 Q50 -40 51 -26z" fill="#1c1c20"/>' +
'   <path d="M33 -27 L34 -38 L38 -33 L42 -41 L46 -33 L50 -38 L51 -27z" fill="#ffd34d" stroke="#b3770e" stroke-width=".8"/><circle cx="42" cy="-30" r="1.6" fill="#e0245e"/><circle cx="37" cy="-29" r="1" fill="#3aa0ff"/><circle cx="47" cy="-29" r="1" fill="#3fd18a"/>' +
'  </g>' +
' </g>' +
'</svg>';

  var santa = document.createElement('div');
  santa.className = 'xmas-santa'; santa.setAttribute('aria-hidden', 'true');
  santa.innerHTML = '<div class="flip">' + SANTA_SVG + '</div>';
  body.appendChild(santa);
  var flip = santa.firstChild, flights = 0, flying = false, timer = null;

  function launchSanta() {
    if (flying || document.hidden) return false;
    flying = true;
    var vw = window.innerWidth, vh = window.innerHeight;
    var w = Math.round(Math.max(190, Math.min(330, vw * (vw < 600 ? .5 : .24))));
    santa.style.width = w + 'px';
    var dir = flights % 2 === 0 ? 1 : -1;                                    // alterna: izquierda→derecha, derecha→izquierda
    flights++;
    flip.style.transform = dir === 1 ? 'none' : 'scaleX(-1)';
    var y = Math.round(vh * (.14 + Math.random() * .2));
    var from = dir === 1 ? -w - 40 : vw + 40, to = dir === 1 ? vw + 40 : -w - 40;
    var dur = Math.max(7000, (vw + w * 2) / (vw < 600 ? .085 : .125));
    santa.classList.add('is-flying');
    var arc = [0, .25, .5, .75, 1].map(function (p, i) {
      return { transform: 'translate3d(' + Math.round(from + (to - from) * p) + 'px,' + Math.round(y + Math.sin(p * Math.PI * 2) * 22 - p * 18) + 'px,0) rotate(' + (dir * (i % 2 ? -2 : 2)) + 'deg)', offset: p };
    });
    var anim = santa.animate(arc, { duration: dur, easing: 'linear', fill: 'forwards' });
    var done = function () { santa.classList.remove('is-flying'); flying = false; anim.cancel(); scheduleNext(); };
    anim.onfinish = done; anim.oncancel = function () { /* ya manejado */ };
    return true;
  }
  function scheduleNext(first) {
    clearTimeout(timer);
    var delay = first ? 7000 : 60000 + Math.random() * 60000;               // 1ª vez a los 7 s; luego cada 1–2 minutos
    timer = setTimeout(function () { if (!launchSanta()) scheduleNext(); }, delay);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !flying && !timer) scheduleNext(); });
  if (document.readyState === 'complete') scheduleNext(true); else window.addEventListener('load', function () { scheduleNext(true); });

  // Utilidad para pruebas / uso manual desde la consola: carlandXmas.santa()
  window.carlandXmas = { santa: launchSanta, stopSnow: stop, startSnow: start };
})();
