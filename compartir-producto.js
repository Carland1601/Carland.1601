/* =========================================================
   CARLAND.1601 — Compartir producto por WhatsApp
   - Agrega un botón "Compartir por WhatsApp" en la ventana de cada producto.
   - Genera un enlace  https://tu-sitio/?p=<id-del-producto>  que, al abrirse,
     muestra directamente ese producto.
   No modifica carrito, precios, inventario, filtros ni compras: solo LEE
   window.PRODUCTOS y usa las funciones existentes openProductModal / showToast / money.
   ========================================================= */
(function () {
  'use strict';

  var PARAM = 'p';

  function lista() { return Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS : []; }

  // id corto y estable: nombre del archivo de la foto sin extensión (p. ej. "hilux-cab-sencilla-mxl0ace8")
  function slug(p) {
    var img = String((p && p.imagen) || '').split('?')[0].split('/').pop().replace(/\.[a-z0-9]+$/i, '');
    if (img) return img.toLowerCase();
    return String((p && p.nombre) || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function buscar(id) {
    id = String(id || '').toLowerCase();
    if (!id) return null;
    return lista().find(function (p) { return slug(p) === id; }) || null;
  }
  function urlDe(p) {
    return location.origin + location.pathname + '?' + PARAM + '=' + encodeURIComponent(slug(p));
  }
  function precio(p) {
    try { return typeof money === 'function' ? money(p.precio) : 'L. ' + p.precio; } catch (e) { return 'L. ' + p.precio; }
  }
  function aviso(txt) {
    try { if (typeof showToast === 'function') { showToast(txt, { type: 'warn', ms: 5000 }); return; } } catch (e) {}
  }

  function textoWhatsApp(p) {
    var esc = p.escala ? ' (escala ' + p.escala + ')' : '';
    return '🚗 *' + p.nombre + '*' + esc + '\n' +
           '💰 ' + precio(p) + '\n' +
           'Míralo en CARLAND.1601 👇\n' + urlDe(p);
  }
  function compartir(p) {
    if (!p) return;
    window.open('https://wa.me/?text=' + encodeURIComponent(textoWhatsApp(p)), '_blank', 'noopener');
  }

  // El producto que muestra la ventana ahora mismo (se busca por su foto, igual que el carrito)
  function productoAbierto() {
    var img = document.getElementById('productModalImg');
    var nom = document.getElementById('productModalName');
    if (!img || !nom) return null;
    var src = img.getAttribute('src') || '', name = nom.textContent;
    return lista().find(function (p) { return p.imagen === src && p.nombre === name; }) ||
           lista().find(function (p) { return p.nombre === name; }) || null;
  }

  /* ---------- botón dentro de la ventana de producto ---------- */
  function inyectarBoton() {
    var box = document.querySelector('#productModal .product-modal__buy');
    if (!box || document.getElementById('cxShareBtn')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'cxShareBtn';
    b.className = 'cx-share-btn';
    b.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347"/></svg>' +
      '<span>Compartir por WhatsApp</span>';
    b.addEventListener('click', function () { compartir(productoAbierto()); });
    box.appendChild(b);
  }

  /* ---------- abrir el producto del enlace ---------- */
  function abrirDesdeEnlace() {
    var id;
    try { id = new URLSearchParams(location.search).get(PARAM); } catch (e) { return; }
    if (!id) return;
    var p = buscar(id);
    // quita ?p= de la barra para que recargar no vuelva a abrirlo (conserva otros parámetros)
    try {
      var u = new URL(location.href); u.searchParams.delete(PARAM);
      history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
    } catch (e) {}
    if (p && typeof openProductModal === 'function') {
      try { openProductModal(p); } catch (e) {}
    } else {
      aviso('Ese producto ya no está disponible en el catálogo.');
    }
  }

  function init() {
    inyectarBoton();
    abrirDesdeEnlace();
  }
  // Se ejecuta DESPUÉS del arranque de script.js (que crea la ventana de producto en DOMContentLoaded)
  if (document.readyState === 'complete') init();
  else document.addEventListener('DOMContentLoaded', init);

  window.carlandCompartir = { url: function (p) { return urlDe(p); }, abrir: abrirDesdeEnlace };
})();
