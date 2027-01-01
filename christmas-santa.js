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

  /* ---------- Santa ---------- */
  var SANTA_SVG =
'<svg viewBox="0 0 420 170" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
' <g class="sparks">' +
'  <path class="spark" d="M20 78 l3 -9 3 9 9 3 -9 3 -3 9 -3 -9 -9 -3z" fill="#ffd34d"/>' +
'  <path class="spark" d="M-6 104 l2 -6 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2z" fill="#fff7d0"/>' +
'  <path class="spark" d="M44 118 l2 -6 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2z" fill="#ffd34d"/>' +
'  <path class="spark" d="M-30 86 l2 -6 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2z" fill="#ffffff"/>' +
' </g>' +
' <g class="bob">' +
/* riendas */
'  <path d="M236 70 Q290 52 330 62" stroke="#b9892e" stroke-width="2" fill="none"/>' +
'  <path d="M236 76 Q300 70 372 80" stroke="#b9892e" stroke-width="2" fill="none"/>' +
/* reno trasero */
'  <g transform="translate(300 54)">' +
'   <path class="leg-a" d="M18 38 l-3 28 6 0 3 -26z" fill="#6b4226"/><path class="leg-b" d="M52 38 l3 28 -6 0 -3 -26z" fill="#6b4226"/>' +
'   <ellipse cx="38" cy="30" rx="30" ry="15" fill="#8b5a33"/>' +
'   <path d="M62 24 l16 -14 12 4 -2 14 -22 10z" fill="#8b5a33"/><circle cx="84" cy="12" r="2" fill="#1b1b1b"/>' +
'   <path d="M80 6 l-4 -12 M80 6 l8 -9 M76 -6 l-6 -2" stroke="#d9c7a1" stroke-width="3" stroke-linecap="round" fill="none"/>' +
'  </g>' +
/* reno líder (nariz roja) */
'  <g transform="translate(346 66)">' +
'   <path class="leg-b" d="M18 38 l-3 28 6 0 3 -26z" fill="#6b4226"/><path class="leg-a" d="M52 38 l3 28 -6 0 -3 -26z" fill="#6b4226"/>' +
'   <ellipse cx="38" cy="30" rx="30" ry="15" fill="#9a6538"/>' +
'   <path d="M62 24 l16 -14 12 4 -2 14 -22 10z" fill="#9a6538"/><circle cx="84" cy="12" r="2" fill="#1b1b1b"/>' +
'   <circle class="nose" cx="94" cy="20" r="4.5" fill="#ff3b4a"/>' +
'   <path d="M80 6 l-4 -12 M80 6 l8 -9 M76 -6 l-6 -2" stroke="#d9c7a1" stroke-width="3" stroke-linecap="round" fill="none"/>' +
'  </g>' +
/* trineo */
'  <g transform="translate(110 58)">' +
'   <path d="M0 70 q-10 0 -8 -12 M0 70 h126 q14 0 10 -14" stroke="#e5b84a" stroke-width="5" stroke-linecap="round" fill="none"/>' +
'   <path d="M18 70 v-10 M54 70 v-10 M96 70 v-10" stroke="#e5b84a" stroke-width="4"/>' +
'   <path d="M4 22 Q4 58 28 58 H112 Q132 58 132 36 Q112 44 96 36 L10 22z" fill="#c9202f"/>' +
'   <path d="M4 22 Q-2 12 8 8 Q12 18 20 22z" fill="#a31826"/>' +
'   <path d="M8 40 H122" stroke="#ffd34d" stroke-width="3" opacity=".9"/>' +
/* saco de regalos */
'   <path d="M20 24 Q6 -12 44 -8 Q68 -4 62 24z" fill="#a2552b"/><path d="M34 -8 q10 -8 18 0" stroke="#7a3d1b" stroke-width="3" fill="none"/>' +
'   <rect x="30" y="2" width="12" height="12" rx="2" fill="#4dd37a" transform="rotate(-12 36 8)"/><rect x="44" y="-2" width="11" height="11" rx="2" fill="#6fb3ff" transform="rotate(10 50 4)"/>' +
/* Santa */
'   <g transform="translate(84 -6)">' +
'    <path d="M2 34 Q0 8 22 4 Q44 8 42 34z" fill="#d62839"/>' +
'    <rect x="2" y="26" width="40" height="7" fill="#fff"/>' +
'    <circle cx="22" cy="-6" r="19" fill="#f6c9a3"/>' +
'    <path d="M5 -8 Q22 -26 40 -8 L40 -17 Q22 -42 5 -17z" fill="#d62839"/>' +
'    <path d="M2 -9 Q22 -20 42 -9 q4 8 -2 10 Q22 -12 4 1 q-6 -2 -2 -10z" fill="#fff"/>' +
'    <circle cx="44" cy="-34" r="6.5" fill="#fff"/>' +
'    <path d="M8 2 Q22 38 36 2 Q36 18 22 26 Q8 18 8 2z" fill="#fff"/>' +
'    <circle cx="17" cy="-6" r="1.8" fill="#222"/><circle cx="29" cy="-6" r="1.8" fill="#222"/>' +
'    <circle cx="22" cy="0" r="3.2" fill="#e9967a"/>' +
'    <path d="M38 22 q16 4 20 -8" stroke="#d62839" stroke-width="8" stroke-linecap="round" fill="none"/>' +
'    <circle cx="60" cy="12" r="5" fill="#fff"/>' +
'   </g>' +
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
