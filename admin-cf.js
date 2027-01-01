/* =========================================================
   CARLAND 1601 — CONSUMIDOR FINAL (pestaña "Nueva venta")
   Botón "Consumidor final": rellena solo el nombre y el teléfono
   genéricos para que no tengas que pedirle datos al cliente.
   Si eliges "Con datos", los campos quedan normales.
   No cambia la base de datos: se guarda como un cliente más.
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready) return;
  const CF_NAME = 'Consumidor Final', CF_PHONE = '9999-9999';
  const $ = (id) => document.getElementById(id);
  const name = $('vName'), phone = $('vPhone');
  if (!name || !phone || $('cfSeg')) return;

  const css = document.createElement('style');
  css.textContent = `
  .cf{margin-bottom:12px}
  .cf label.cf__l{display:block;font-size:13px;font-weight:700;color:var(--muted);margin-bottom:6px}
  .cf .seg{display:flex;gap:6px;flex-wrap:wrap}
  .cf .seg button{flex:1 1 160px}
  .cf__hint{margin:8px 0 0;font-size:12.5px;color:var(--muted)}
  input.is-cf{opacity:.75;cursor:not-allowed}`;
  document.head.appendChild(css);

  const box = document.createElement('div'); box.className = 'cf';
  box.innerHTML = `<label class="cf__l">Cliente</label>
    <div class="seg" id="cfSeg" role="group" aria-label="Tipo de cliente">
      <button type="button" data-cf="0" class="on" aria-pressed="true">👤 Con datos</button>
      <button type="button" data-cf="1" aria-pressed="false">🧾 Consumidor final</button></div>
    <p class="cf__hint" id="cfHint">Escribe el nombre y teléfono del cliente para la factura.</p>`;
  const grid = name.closest('.grid2') || name.closest('.field').parentNode;
  grid.parentNode.insertBefore(box, grid);

  let cf = false, saved = { n: '', p: '' };
  function set(on) {
    if (on === cf) return;
    cf = on;
    if (on) { saved = { n: name.value, p: phone.value }; name.value = CF_NAME; phone.value = CF_PHONE; }
    else { name.value = saved.n; phone.value = saved.p; }
    [name, phone].forEach(i => { i.readOnly = on; i.classList.toggle('is-cf', on); });
    box.querySelectorAll('[data-cf]').forEach(b => { const a = (b.dataset.cf === '1') === on; b.classList.toggle('on', a); b.setAttribute('aria-pressed', String(a)); });
    $('cfHint').textContent = on ? 'Se registrará como «Consumidor Final». No se piden datos al cliente.' : 'Escribe el nombre y teléfono del cliente para la factura.';
    if (on) { try { name.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { } }
  }
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-cf]'); if (b) set(b.dataset.cf === '1'); });
  window.CarlandCF = { CF_NAME, CF_PHONE, isCF: (s) => !!s && s.cliente_telefono === CF_PHONE && /^consumidor final$/i.test(String(s.cliente_nombre || '').trim()),
    reset() { cf = true; set(false); name.value = ''; phone.value = ''; } };
})();
