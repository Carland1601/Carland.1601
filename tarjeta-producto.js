/* =========================================================
   CARLAND 1601 — TARJETA DE PRODUCTO PARA COMPARTIR
   En la ventana de cada producto: botón "Crear tarjeta". Dibuja una imagen
   (foto, nombre, precio y "Pídelo por WhatsApp") lista para WhatsApp,
   estados o Instagram: se puede compartir o descargar como PNG.
   Solo LEE el producto abierto; no toca carrito, precios ni inventario.
   ========================================================= */
(function () {
  'use strict';
  var FORMATS = { post: { w: 1080, h: 1350, t: 'Publicación' }, story: { w: 1080, h: 1920, t: 'Historia' }, sq: { w: 1080, h: 1080, t: 'Cuadrada' } };
  var cur = 'post', prod = null, cv = null;

  function g(n) { try { return (0, eval)(n); } catch (e) { return undefined; } }   // acceso a const/let globales de script.js
  function pretty(s) { var f = g('pretty'); return f ? f(s) : String(s || ''); }
  function money(n) { var f = g('money'); return f ? f(n) : 'L. ' + n; }
  function discount(p) { var f = g('discountInfo'); try { return f ? f(p) : null; } catch (e) { return null; } }
  function wa() { return g('WHATSAPP_NUMBER') || '50489534880'; }
  function fmtPhone() { var d = String(wa()).replace(/^504/, ''); return d.length === 8 ? '+504 ' + d.slice(0, 4) + '-' + d.slice(4) : '+' + wa(); }

  function loadImg(src) {
    return new Promise(function (res) {
      if (!src) return res(null);
      var i = new Image(); i.crossOrigin = 'anonymous';
      i.onload = function () { res(i); }; i.onerror = function () { res(null); };
      i.src = src;
    });
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function wrap(c, text, x, y, maxW, lh, maxLines) {
    var words = String(text).split(/\s+/), line = '', lines = [];
    words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
    lines.forEach(function (l, i) { c.fillText(l, x, y + i * lh); });
    return lines.length * lh;
  }

  function lines(c, text, maxW, maxLines) {
    var words = String(text).split(/\s+/), line = '', out = [];
    words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; });
    if (line) out.push(line);
    if (out.length > maxLines) { out = out.slice(0, maxLines); out[maxLines - 1] = out[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
    return out;
  }
  async function draw(p, fmt) {
    var F = FORMATS[fmt], W = F.w, H = F.h;
    var c = cv.getContext('2d'); cv.width = W; cv.height = H;
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { }
    var DISPLAY = '"Rajdhani","Arial Narrow",Arial,sans-serif', BODY = '"Inter",Arial,sans-serif';
    // fondo
    var bg = c.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1b1418'); bg.addColorStop(1, '#0d0a0c');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    var glow = c.createRadialGradient(W * .85, 0, 10, W * .85, 0, W * .9); glow.addColorStop(0, 'rgba(201,87,95,.35)'); glow.addColorStop(1, 'rgba(201,87,95,0)');
    c.fillStyle = glow; c.fillRect(0, 0, W, H);
    var pad = 64, story = fmt === 'story';
    // cabecera con logo
    var logo = await loadImg('assets/logo.png');
    var top = story ? 110 : 56;
    if (logo) { c.save(); rr(c, pad, top, 84, 84, 18); c.clip(); c.drawImage(logo, pad, top, 84, 84); c.restore(); }
    c.fillStyle = '#fff'; c.font = '700 46px ' + DISPLAY; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillText('CARLAND', pad + 104, top + 42); var cw = c.measureText('CARLAND ').width;
    c.fillStyle = '#e0707a'; c.fillText('1601', pad + 104 + cw, top + 42);
    c.fillStyle = 'rgba(255,255,255,.6)'; c.font = '500 24px ' + BODY; c.fillText('Miniaturas y vehículos de colección', pad + 104, top + 76);
    // layout de abajo hacia arriba (así nada se encima, sea cual sea el largo del nombre)
    var by = H - (story ? 250 : 190), bh = 92;
    var sub = [], bf = g('brandText'), brand = bf ? bf(p) : '';
    if (brand) sub.push(brand); if (p.escala) sub.push('Escala ' + p.escala);
    c.font = '700 54px ' + DISPLAY;
    var tl = lines(c, pretty(p.nombre), W - pad * 2, 2), LH = 60;
    var priceBase = by - 44, priceTop = priceBase - 70;
    var titleLast = priceTop - 30, titleFirst = titleLast - LH * (tl.length - 1);
    var metaBase = sub.length ? titleFirst - 64 : titleFirst - 20;
    var py = top + 120, ph = metaBase - (sub.length ? 46 : 20) - py, pw = W - pad * 2;
    // foto
    c.save(); rr(c, pad, py, pw, ph, 36); c.fillStyle = '#ffffff'; c.fill(); c.clip();
    var img = await loadImg(p.imagen || (p.imagenes && p.imagenes[0]));
    if (img) {
      var sc = Math.min((pw - 40) / img.width, (ph - 40) / img.height), iw = img.width * sc, ih = img.height * sc;
      c.drawImage(img, pad + (pw - iw) / 2, py + (ph - ih) / 2, iw, ih);
    }
    c.restore();
    var d = discount(p);
    if (d) {
      c.fillStyle = '#e0245e'; rr(c, pad + 24, py + 24, 150, 64, 32); c.fill();
      c.fillStyle = '#fff'; c.font = '800 36px ' + DISPLAY; c.textAlign = 'center'; c.fillText('-' + d.pct + '%', pad + 99, py + 68); c.textAlign = 'left';
    }
    var agot = String(p.estado || '').toLowerCase().indexOf('agot') >= 0;
    if (agot) { c.fillStyle = 'rgba(0,0,0,.75)'; rr(c, W - pad - 214, py + 24, 190, 60, 30); c.fill(); c.fillStyle = '#fff'; c.font = '700 28px ' + BODY; c.textAlign = 'center'; c.fillText('AGOTADO', W - pad - 119, py + 63); c.textAlign = 'left'; }
    // textos
    if (sub.length) { c.fillStyle = '#e0707a'; c.font = '700 28px ' + BODY; c.fillText(sub.join('  ·  ').toUpperCase(), pad, metaBase); }
    c.fillStyle = '#fff'; c.font = '700 54px ' + DISPLAY;
    tl.forEach(function (l, k) { c.fillText(l, pad, titleFirst + k * LH); });
    c.font = '700 96px ' + DISPLAY; c.fillStyle = '#ffd166'; var ptxt = money(p.precio); c.fillText(ptxt, pad, priceBase);
    if (d) { var pw2 = c.measureText(ptxt).width; c.font = '500 40px ' + BODY; c.fillStyle = 'rgba(255,255,255,.55)'; var ot = money(d.old); c.fillText(ot, pad + pw2 + 28, priceBase - 6); var ow = c.measureText(ot).width; c.fillRect(pad + pw2 + 28, priceBase - 20, ow, 3); }
    // botón de pedido
    var gr = c.createLinearGradient(pad, 0, W - pad, 0); gr.addColorStop(0, '#25d366'); gr.addColorStop(1, '#128c7e');
    c.fillStyle = gr; rr(c, pad, by, W - pad * 2, bh, 46); c.fill();
    c.fillStyle = '#fff'; c.font = '800 40px ' + BODY; c.textAlign = 'center';
    c.fillText('Pídelo por WhatsApp · ' + fmtPhone(), W / 2, by + 60);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '500 26px ' + BODY;
    c.fillText('Envíos a toda Honduras 🇭🇳 · @carland.1601', W / 2, by + bh + 46); c.textAlign = 'left';
  }

  function nombreArchivo(p) {
    return 'carland-' + String(p.nombre || 'producto').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) + '.png';
  }
  function blobOf() { return new Promise(function (r) { cv.toBlob(r, 'image/png'); }); }
  async function descargar() {
    var b = await blobOf(); if (!b) return;
    var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nombreArchivo(prod); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  async function compartir() {
    var b = await blobOf(); if (!b) return;
    var f = new File([b], nombreArchivo(prod), { type: 'image/png' });
    var url = (window.carlandCompartir && window.carlandCompartir.url) ? window.carlandCompartir.url(prod) : location.href;
    try {
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text: pretty(prod.nombre) + ' ' + money(prod.precio) + '\n' + url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    descargar();   // si el navegador no permite compartir archivos, se descarga
  }

  function overlay() {
    var o = document.getElementById('tpOv'); if (o) return o;
    var css = document.createElement('style');
    css.textContent = '.tp{position:fixed;inset:0;z-index:100000;background:rgba(5,3,5,.86);display:flex;align-items:center;justify-content:center;padding:14px}' +
      '.tp[hidden]{display:none}.tp__b{width:min(520px,100%);max-height:100%;overflow:auto;background:#181216;border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:16px;color:#fff;font-family:Inter,system-ui,sans-serif}' +
      '.tp__h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.tp__h b{font-size:18px}' +
      '.tp__x{background:none;border:0;color:#fff;font-size:26px;cursor:pointer;line-height:1}' +
      '.tp__f{display:flex;gap:6px;margin-bottom:10px}.tp__f button{flex:1;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:transparent;color:#fff;font-weight:700;cursor:pointer}' +
      '.tp__f button.on{background:linear-gradient(135deg,#c9575f,#e0707a);border-color:transparent}' +
      '.tp canvas{width:100%;height:auto;max-height:58vh;object-fit:contain;border-radius:14px;background:#000;display:block}' +
      '.tp__a{display:flex;gap:8px;margin-top:12px}.tp__a button{flex:1;padding:12px;border-radius:12px;border:0;font-weight:800;font-size:15px;cursor:pointer}' +
      '.tp__s{background:#25d366;color:#04210f}.tp__d{background:rgba(255,255,255,.1);color:#fff}.tp__n{margin:8px 0 0;font-size:12px;color:rgba(255,255,255,.6)}';
    document.head.appendChild(css);
    o = document.createElement('div'); o.id = 'tpOv'; o.className = 'tp'; o.hidden = true;
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Tarjeta para compartir');
    o.innerHTML = '<div class="tp__b"><div class="tp__h"><b>🖼️ Tarjeta para compartir</b><button class="tp__x" type="button" aria-label="Cerrar">×</button></div>' +
      '<div class="tp__f" id="tpF"></div><canvas id="tpCv"></canvas>' +
      '<div class="tp__a"><button class="tp__s" type="button" id="tpShare">Compartir</button><button class="tp__d" type="button" id="tpDl">⬇ Descargar</button></div>' +
      '<p class="tp__n">Publicación para Instagram/Facebook · Historia para estados y reels · Cuadrada para WhatsApp.</p></div>';
    document.body.appendChild(o);
    cv = o.querySelector('#tpCv');
    var fb = o.querySelector('#tpF');
    Object.keys(FORMATS).forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = FORMATS[k].t; fb.appendChild(b); });
    fb.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; cur = b.dataset.k; marcar(); draw(prod, cur); });
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('.tp__x')) cerrar(); });
    o.querySelector('#tpShare').addEventListener('click', compartir);
    o.querySelector('#tpDl').addEventListener('click', descargar);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !o.hidden) { e.stopPropagation(); cerrar(); } }, true);
    return o;
  }
  function marcar() { document.querySelectorAll('#tpF [data-k]').forEach(function (b) { b.classList.toggle('on', b.dataset.k === cur); }); }
  function cerrar() { var o = document.getElementById('tpOv'); if (o) o.hidden = true; }
  async function abrir(p) {
    if (!p) return; prod = p; var o = overlay(); o.hidden = false; marcar();
    var sh = o.querySelector('#tpShare'); sh.textContent = (navigator.canShare ? 'Compartir' : 'Compartir / descargar');
    await draw(p, cur);
  }

  function inyectar() {
    var box = document.querySelector('#productModal .product-modal__buy');
    if (!box || document.getElementById('cxCardBtn')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'cxCardBtn'; b.className = 'cx-share-btn cx-card-btn';
    b.innerHTML = '<span>🖼️ Crear tarjeta para compartir</span>';
    b.addEventListener('click', function () { abrir(typeof selectedProduct !== 'undefined' ? selectedProduct : null); });
    box.appendChild(b);
  }
  function init() { inyectar(); }
  if (document.readyState === 'complete') init(); else document.addEventListener('DOMContentLoaded', init);
  window.carlandTarjeta = { abrir: abrir };
})();
