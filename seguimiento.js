/* =========================================================
   CARLAND 1601 — SEGUIMIENTO DE PEDIDO (tienda)
   Se activa con  ?pedido=CÓDIGO  (el enlace se lo mandas al cliente por WhatsApp).
   Muestra primer nombre, productos y estado. Nada de teléfono ni dirección.
   ========================================================= */
(function () {
  'use strict';
  var CFG = window.CARLAND_DB || {};
  var code = '';
  try { code = new URLSearchParams(location.search).get('pedido') || ''; } catch (e) {}
  code = code.replace(/[^a-zA-Z0-9]/g, '');
  if (!code || !CFG.url || !CFG.anonKey) return;
  var BASE = String(CFG.url).replace(/\/+$/, '');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fecha(iso) { try { return new Date(iso).toLocaleDateString('es-HN', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }

  var box = document.createElement('div');
  box.className = 'sg-overlay'; box.id = 'sgOverlay';
  box.innerHTML = '<div class="sg-card" role="dialog" aria-modal="true" aria-label="Seguimiento de tu pedido"><button type="button" class="sg-close" aria-label="Cerrar">×</button><div class="sg-body"><p class="sg-load">Buscando tu pedido…</p></div></div>';
  function close() {
    if (box.parentNode) box.parentNode.removeChild(box);
    try { var u = new URL(location.href); u.searchParams.delete('pedido'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
  }
  box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('.sg-close')) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  function mount() { document.body.appendChild(box); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  function paint(d) {
    var body = box.querySelector('.sg-body');
    if (!d) { body.innerHTML = '<h2>No encontramos ese pedido</h2><p class="sg-note">Revisa que el enlace esté completo o escríbenos por WhatsApp y con gusto te ayudamos.</p>'; return; }
    var steps = d.tipo === 'tienda' ? ['Pedido recibido', 'Listo para recoger', 'Entregado'] : ['Pedido recibido', 'Enviado', 'Entregado'];
    if (d.tipo === 'ninguna') steps = ['Pedido recibido', 'En preparación', 'Entregado'];
    var paso = Number(d.paso) || 1, items = Array.isArray(d.items) ? d.items : [];
    body.innerHTML =
      '<p class="sg-hi">Hola' + (d.nombre ? ' ' + esc(d.nombre) : '') + ' 👋</p>' +
      '<h2>' + esc(d.estado) + '</h2>' +
      '<ol class="sg-steps">' + steps.map(function (t, i) { return '<li class="' + (i + 1 < paso ? 'done' : (i + 1 === paso ? 'now' : '')) + '"><i>' + (i + 1 <= paso && paso === 3 || i + 1 < paso ? '✓' : (i + 1)) + '</i><span>' + esc(t) + '</span></li>'; }).join('') + '</ol>' +
      '<div class="sg-items"><b>Tu pedido · ' + esc(fecha(d.fecha)) + '</b>' + items.map(function (i) { return '<div>' + esc(i.cantidad) + ' × ' + esc(i.nombre) + '</div>'; }).join('') + '</div>' +
      '<p class="sg-note">¿Dudas? Escríbenos por WhatsApp y te ayudamos. 💛</p>';
  }
  fetch(BASE + '/rest/v1/rpc/estado_pedido', {
    method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + CFG.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_codigo: code })
  }).then(function (r) { return r.ok ? r.json() : null; }).then(paint).catch(function () { paint(null); });
})();
