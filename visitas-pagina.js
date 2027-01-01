/* =========================================================
   CARLAND 1601 — VISITAS A LA PÁGINA (tienda)
   Suma 1 visita por persona y por sesión (pestaña). No guarda datos
   personales. No cuenta cuando tú has iniciado sesión en el panel
   desde ese mismo navegador. Si Supabase falla, la tienda sigue igual.
   ========================================================= */
(function () {
  'use strict';
  try {
    var CFG = window.CARLAND_DB || {};
    if (!CFG.url || !CFG.anonKey) return;
    if (navigator.webdriver) return;
    if (localStorage.getItem('carland_sb_session')) return;   // el dueño no cuenta
    if (sessionStorage.getItem('cl_pv')) return;
    sessionStorage.setItem('cl_pv', '1');
    fetch(String(CFG.url).replace(/\/+$/, '') + '/rest/v1/rpc/registrar_visita_pagina', {
      method: 'POST',
      headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + CFG.anonKey, 'Content-Type': 'application/json' },
      body: '{}', keepalive: true
    }).catch(function () {});
  } catch (e) {}
})();
