/* =========================================================
   CARLAND 1601 — FUEGOS ARTIFICIALES (Año Nuevo)
   Canvas ligero: cohetes que suben y explotan. Se pausa cuando la
   pestaña está oculta y no corre con "movimiento reducido".
   Lo activa el <head> con la clase xmas-fuegos.
   ========================================================= */
(function () {
  'use strict';
  var html = document.documentElement;
  if (!html.classList.contains('xmas') || !html.classList.contains('xmas-fuegos')) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var cv = document.createElement('canvas');
  cv.className = 'xmas-fw'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  var rockets = [], sparks = [], running = false, last = 0, nextLaunch = 0;
  var small = window.innerWidth < 700;
  var MAXS = small ? 260 : 520;
  var COLORS = ['#ffd24d', '#ff5d73', '#5de0ff', '#a98bff', '#7dff9a', '#ff9f43', '#ffffff'];

  function resize() {
    W = window.innerWidth; H = window.innerHeight; small = W < 700; MAXS = small ? 260 : 520;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function launch() {
    var x = W * (0.12 + Math.random() * 0.76);
    rockets.push({ x: x, y: H + 6, vx: (Math.random() - .5) * 40, vy: -(H * (0.85 + Math.random() * 0.45)), ty: H * (0.14 + Math.random() * 0.32), c: COLORS[(Math.random() * COLORS.length) | 0] });
  }
  function boom(x, y, c) {
    var n = small ? 34 : 60, two = Math.random() < .35, c2 = COLORS[(Math.random() * COLORS.length) | 0];
    var sp0 = (small ? 110 : 150) + Math.random() * 70;
    for (var i = 0; i < n && sparks.length < MAXS; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * .1, sp = sp0 * (.55 + Math.random() * .45);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, dec: .55 + Math.random() * .5, c: (two && i % 2) ? c2 : c });
    }
  }
  function frame(t) {
    if (!running) return;
    var dt = Math.min(.05, (t - last) / 1000); last = t;
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    if (t > nextLaunch && rockets.length < 3) { launch(); nextLaunch = t + 900 + Math.random() * 1700; }
    var i, r, s;
    for (i = rockets.length - 1; i >= 0; i--) {
      r = rockets[i]; r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 90 * dt;
      ctx.fillStyle = r.c; ctx.globalAlpha = .9; ctx.fillRect(r.x - 1, r.y - 1, 2.4, 6);
      if (r.y <= r.ty || r.vy >= -40) { boom(r.x, r.y, r.c); rockets.splice(i, 1); }
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      s = sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 110 * dt; s.vx *= (1 - .6 * dt); s.life -= s.dec * dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, s.life); ctx.fillStyle = s.c; ctx.fillRect(s.x - 1.2, s.y - 1.2, 2.4, 2.4);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  function start() { if (running) return; running = true; last = performance.now(); nextLaunch = last + 400; requestAnimationFrame(frame); }
  function stop() { running = false; }
  resize(); start();
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 200); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  window.carlandFuegos = { boom: function () { boom(W / 2, H * .3, COLORS[0]); }, stop: stop, start: start };
})();
