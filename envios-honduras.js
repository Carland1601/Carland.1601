/* =========================================================
   CARLAND 1601 — ENVÍOS A TODA HONDURAS (ventana de consulta)
   Al tocar "Envíos a toda Honduras" el cliente busca su departamento
   y ciudad y ve el tiempo estimado de entrega y el costo (L. 100).
   Tiempos según las empresas de envío:
   · Cargo Expreso (su sitio oficial, servicio estándar): siguiente día hábil;
     Islas de la Bahía: segundo día hábil.
   · C807 Xpress (cobertura informada): cabeceras departamentales y principales
     municipios 24 horas; pueblos y aldeas más lejanas 48–72 horas.
   Solo LEE window.HONDURAS; no toca carrito, precios ni inventario.
   ========================================================= */
(function () {
  'use strict';
  var COSTO = 100;
  var FALLBACK_WA = '50489534880';

  var CABECERAS = {
    'Atlántida': 'La Ceiba', 'Choluteca': 'Choluteca', 'Colón': 'Trujillo', 'Comayagua': 'Comayagua', 'Copán': 'Santa Rosa de Copán',
    'Cortés': 'San Pedro Sula', 'El Paraíso': 'Yuscarán', 'Francisco Morazán': 'Distrito Central (Tegucigalpa y Comayagüela)',
    'Gracias a Dios': 'Puerto Lempira', 'Intibucá': 'La Esperanza', 'Islas de la Bahía': 'Roatán', 'La Paz': 'La Paz',
    'Lempira': 'Gracias', 'Ocotepeque': 'Ocotepeque', 'Olancho': 'Juticalpa', 'Santa Bárbara': 'Santa Bárbara', 'Valle': 'Nacaome', 'Yoro': 'Yoro'
  };
  var PRINCIPALES = ['Choloma', 'La Lima', 'Villanueva', 'Puerto Cortés', 'Omoa', 'Santa Cruz de Yojoa', 'Tela', 'El Progreso', 'Olanchito', 'Siguatepeque',
    'Danlí', 'Catacamas', 'Tocoa', 'San Lorenzo', 'Marcala', 'Valle de Ángeles', 'Santa Lucía', 'Sabanagrande', 'Talanga', 'Copán Ruinas', 'Quimistán',
    'Utila', 'Guanaja', 'Jesús de Otoro', 'Siguatepeque', 'San Pedro Sula'];

  function H() { return window.HONDURAS || {}; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  function g(n) { try { return (0, eval)(n); } catch (e) { return undefined; } }
  function wa() { return g('WHATSAPP_NUMBER') || FALLBACK_WA; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function tipo(dep, ciudad) {
    if (CABECERAS[dep] === ciudad) return 'cabecera';
    if (PRINCIPALES.indexOf(ciudad) >= 0) return 'principal';
    return 'otro';
  }
  function estimar(dep, ciudad) {
    var t = tipo(dep, ciudad), isla = dep === 'Islas de la Bahía';
    var cargo = isla ? 'Segundo día hábil' : 'Siguiente día hábil';
    var c807 = t === 'otro' ? '48 a 72 horas' : '24 horas';
    var resumen = isla ? '2 días hábiles' : (t === 'otro' ? '1 a 3 días hábiles' : '1 día hábil');
    var lugar = t === 'cabecera' ? 'cabecera departamental' : (t === 'principal' ? 'municipio principal' : 'municipio / zona rural');
    return { t: t, cargo: cargo, c807: c807, resumen: resumen, lugar: lugar, lejano: dep === 'Gracias a Dios' || isla };
  }

  var css = document.createElement('style');
  css.textContent = [
    '.eh{position:fixed;inset:0;z-index:100000;background:rgba(5,3,5,.86);display:flex;align-items:center;justify-content:center;padding:14px}',
    '.eh[hidden]{display:none}',
    '.eh__b{width:min(560px,100%);max-height:100%;overflow:auto;background:#181216;border:1px solid rgba(255,255,255,.12);border-radius:22px;padding:18px;color:#fff;font-family:Inter,system-ui,sans-serif;box-shadow:0 30px 80px rgba(0,0,0,.6)}',
    '.eh__h{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:4px}',
    '.eh__h h2{margin:0;font-family:"Rajdhani",Inter,sans-serif;font-size:26px;line-height:1.1}',
    '.eh__x{background:none;border:0;color:#fff;font-size:28px;cursor:pointer;line-height:1;padding:0 4px}',
    '.eh__sub{margin:0 0 12px;color:rgba(255,255,255,.65);font-size:13.5px}',
    '.eh__cost{display:flex;align-items:center;gap:10px;background:linear-gradient(135deg,rgba(201,87,95,.25),rgba(201,87,95,.08));border:1px solid rgba(201,87,95,.5);border-radius:14px;padding:10px 14px;margin-bottom:14px}',
    '.eh__cost b{font-family:"Rajdhani",Inter,sans-serif;font-size:30px;color:#ffd166;line-height:1}',
    '.eh__cost span{font-size:13px;color:rgba(255,255,255,.8)}',
    '.eh label{display:block;font-size:12px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:rgba(255,255,255,.6);margin:10px 0 5px}',
    '.eh input,.eh select{width:100%;box-sizing:border-box;padding:12px 13px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:#0f0b0e;color:#fff;font:inherit;font-size:15px}',
    '.eh input:focus,.eh select:focus{outline:none;border-color:#e0707a;box-shadow:0 0 0 3px rgba(224,112,122,.25)}',
    '.eh select:disabled{opacity:.5}',
    '.eh__sw{position:relative}',
    '.eh__list{position:absolute;left:0;right:0;top:100%;margin-top:4px;background:#0f0b0e;border:1px solid rgba(255,255,255,.18);border-radius:12px;max-height:230px;overflow:auto;z-index:3;box-shadow:0 14px 30px rgba(0,0,0,.5)}',
    '.eh__list[hidden]{display:none}',
    '.eh__it{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;background:none;border:0;color:#fff;padding:10px 13px;font:inherit;font-size:14px;cursor:pointer;border-bottom:1px solid rgba(255,255,255,.06)}',
    '.eh__it small{color:rgba(255,255,255,.55)}',
    '.eh__it:hover,.eh__it.on{background:rgba(224,112,122,.18)}',
    '.eh__res{margin-top:16px;border-radius:16px;border:1px solid rgba(255,255,255,.14);background:#120d10;padding:14px}',
    '.eh__res h3{margin:0 0 2px;font-size:17px}',
    '.eh__res .t{color:rgba(255,255,255,.55);font-size:12.5px;margin-bottom:10px}',
    '.eh__big{display:flex;gap:10px;align-items:center;background:rgba(37,211,102,.1);border:1px solid rgba(37,211,102,.4);border-radius:12px;padding:10px 12px;margin-bottom:10px}',
    '.eh__big b{font-family:"Rajdhani",Inter,sans-serif;font-size:26px;color:#7dffa8;line-height:1}',
    '.eh__big span{font-size:13px;color:rgba(255,255,255,.85)}',
    '.eh__car{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
    '.eh__car div{background:#1b1418;border-radius:12px;padding:10px;font-size:13px}',
    '.eh__car strong{display:block;font-size:12px;color:#e0707a;letter-spacing:.4px;text-transform:uppercase;margin-bottom:3px}',
    '.eh__car b{font-size:15px}',
    '.eh__warn{margin-top:10px;font-size:12.5px;color:#ffd166}',
    '.eh__note{margin:10px 0 0;font-size:12px;color:rgba(255,255,255,.55);line-height:1.45}',
    '.eh__go{display:block;margin-top:12px;text-align:center;padding:13px;border-radius:13px;background:linear-gradient(90deg,#25d366,#128c7e);color:#04210f;font-weight:800;text-decoration:none}',
    '.eh-trigger{cursor:pointer;text-decoration:underline dotted rgba(255,255,255,.45);text-underline-offset:3px}',
    '@media(max-width:480px){.eh__car{grid-template-columns:1fr}.eh__h h2{font-size:22px}}'
  ].join('');
  document.head.appendChild(css);

  var ov, dep, city, search, list, res, listItems = [], idx = -1;

  function build() {
    if (ov) return ov;
    ov = document.createElement('div'); ov.className = 'eh'; ov.hidden = true;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'ehT');
    ov.innerHTML =
      '<div class="eh__b"><div class="eh__h"><h2 id="ehT">🚚 Envíos a toda Honduras</h2><button class="eh__x" type="button" aria-label="Cerrar">×</button></div>' +
      '<p class="eh__sub">Busca tu departamento y ciudad y mira cuánto tarda en llegar tu pedido.</p>' +
      '<div class="eh__cost"><b>L. ' + COSTO + '</b><span>costo de envío a cualquier parte de Honduras</span></div>' +
      '<label for="ehQ">Buscar tu ciudad o departamento</label>' +
      '<div class="eh__sw"><input id="ehQ" type="search" autocomplete="off" placeholder="Ej: San Pedro Sula, Olancho, Roatán…" role="combobox" aria-expanded="false" aria-controls="ehL"><div class="eh__list" id="ehL" role="listbox" hidden></div></div>' +
      '<label for="ehD">Departamento</label><select id="ehD"><option value="">Elige tu departamento…</option></select>' +
      '<label for="ehC">Ciudad / municipio</label><select id="ehCi" disabled><option value="">Primero elige el departamento</option></select>' +
      '<div id="ehR"></div></div>';
    document.body.appendChild(ov);
    dep = ov.querySelector('#ehD'); city = ov.querySelector('#ehCi'); search = ov.querySelector('#ehQ'); list = ov.querySelector('#ehL'); res = ov.querySelector('#ehR');
    Object.keys(H()).sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (d) { var o = document.createElement('option'); o.value = d; o.textContent = d; dep.appendChild(o); });
    dep.addEventListener('change', function () { fillCities(dep.value); show(); });
    city.addEventListener('change', show);
    search.addEventListener('input', onType);
    search.addEventListener('focus', onType);
    search.addEventListener('keydown', onKey);
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('.eh__x')) return close();
      var it = e.target.closest('.eh__it'); if (it) pick(it.dataset.d, it.dataset.c);
      else if (!e.target.closest('.eh__sw')) hideList();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov && !ov.hidden) { e.stopPropagation(); close(); } }, true);
    return ov;
  }
  function fillCities(d) {
    city.innerHTML = '';
    var f = document.createElement('option'); f.value = ''; f.textContent = d ? 'Elige tu ciudad…' : 'Primero elige el departamento'; city.appendChild(f);
    ((H()[d]) || []).forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; city.appendChild(o); });
    city.disabled = !d;
  }
  function hideList() { list.hidden = true; search.setAttribute('aria-expanded', 'false'); idx = -1; }
  function onType() {
    var q = norm(search.value); if (q.length < 2) return hideList();
    var out = [], data = H();
    Object.keys(data).forEach(function (d) {
      if (norm(d).indexOf(q) >= 0) out.push({ d: d, c: CABECERAS[d], label: d, sub: 'Departamento · ' + CABECERAS[d] });
      data[d].forEach(function (c) { if (norm(c).indexOf(q) >= 0) out.push({ d: d, c: c, label: c, sub: d }); });
    });
    function rk(o) { var r = norm(o.label).indexOf(q) === 0 ? 0 : 2; if (CABECERAS[o.d] === o.c || PRINCIPALES.indexOf(o.c) >= 0) r -= 1; return r; }
    out.sort(function (a, b) { return rk(a) - rk(b) || a.label.localeCompare(b.label, 'es'); });
    listItems = out.slice(0, 25);
    list.innerHTML = listItems.length ? listItems.map(function (o) { return '<button type="button" class="eh__it" role="option" data-d="' + esc(o.d) + '" data-c="' + esc(o.c) + '"><span>' + esc(o.label) + '</span><small>' + esc(o.sub) + '</small></button>'; }).join('') : '<div class="eh__it"><span>Sin resultados</span></div>';
    list.hidden = false; search.setAttribute('aria-expanded', 'true'); idx = -1;
  }
  function onKey(e) {
    var its = list.querySelectorAll('button.eh__it'); if (list.hidden || !its.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + its.length) % its.length; its.forEach(function (b, i) { b.classList.toggle('on', i === idx); }); its[idx].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); var b = its[idx >= 0 ? idx : 0]; if (b) pick(b.dataset.d, b.dataset.c); }
  }
  function pick(d, c) { dep.value = d; fillCities(d); city.value = c; search.value = c; hideList(); show(); }

  function show() {
    var d = dep.value, c = city.value;
    if (!d || !c) { res.innerHTML = d ? '<p class="eh__note">Ahora elige tu ciudad o municipio.</p>' : ''; return; }
    var e = estimar(d, c);
    var msg = 'Hola, quiero hacer un pedido con envío a ' + c + ', ' + d + '.';
    res.innerHTML =
      '<div class="eh__res"><h3>📍 ' + esc(c) + ', ' + esc(d) + '</h3><div class="t">' + esc(e.lugar) + '</div>' +
      '<div class="eh__big"><b>' + esc(e.resumen) + '</b><span>tiempo estimado de entrega<br>Costo de envío: <strong>L. ' + COSTO + '</strong></span></div>' +
      '<div class="eh__car"><div><strong>Cargo Expreso</strong><b>' + esc(e.cargo) + '</b></div><div><strong>C807 Xpress</strong><b>' + esc(e.c807) + '</b></div></div>' +
      (e.lejano ? '<div class="eh__warn">⚠️ Es una zona más alejada: puede tardar un poco más. Te confirmamos por WhatsApp.</div>' : '') +
      '<p class="eh__note">El tiempo cuenta desde que despachamos tu pedido, después de confirmar tu pago, y es en días hábiles. Es un estimado según las empresas de envío; la fecha exacta te la confirmamos por WhatsApp.</p>' +
      '<a class="eh__go" target="_blank" rel="noopener" href="https://wa.me/' + wa() + '?text=' + encodeURIComponent(msg) + '">💬 Hacer mi pedido con envío a ' + esc(c) + '</a></div>';
  }

  function open() { build(); ov.hidden = false; document.documentElement.style.overflow = 'hidden'; setTimeout(function () { search.focus(); }, 50); }
  function close() { if (!ov) return; ov.hidden = true; hideList(); document.documentElement.style.overflow = ''; }

  var RX = /env[ií]os?\s+a\s+tod[oa]\s+honduras/i;
  var SEL = '.topbar__track span, .navbar__pill, .navbar__infoMobile span, .brandStatement__stats div, .hero [class*="badge"], .trust span';
  function mark() { document.querySelectorAll(SEL).forEach(function (el) { if (RX.test(el.textContent) && !el.classList.contains('eh-trigger')) { el.classList.add('eh-trigger'); el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); el.title = 'Ver tiempos y costo de envío'; } }); }
  document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('.eh-trigger'); if (t) { e.preventDefault(); open(); } });
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('eh-trigger')) { e.preventDefault(); open(); } });
  function init() { mark(); setTimeout(mark, 1200); }
  if (document.readyState === 'complete') init(); else window.addEventListener('load', init);
  window.carlandEnvios = { abrir: open, estimar: estimar };
})();
