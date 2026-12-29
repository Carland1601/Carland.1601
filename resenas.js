/* =========================================================
   CARLAND 1601 — RESEÑAS REALES (tienda)
   · Muestra las reseñas APROBADAS (vista pública, sin teléfono).
   · Promedio de estrellas en las tarjetas y en la ventana del producto.
   · Formulario para que el cliente deje su reseña con hasta 3 fotos.
     Queda "pendiente" hasta que el admin la aprueba.
   Si Supabase no está configurado o falla, la tienda funciona igual.
   ========================================================= */
(function () {
  'use strict';
  const CFG = window.CARLAND_DB || {};
  if (!CFG.url || !CFG.anonKey) return;
  const BASE = String(CFG.url).replace(/\/+$/, '');
  const H = { apikey: CFG.anonKey, Authorization: 'Bearer ' + CFG.anonKey };
  const MAX_FOTOS = 3;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const photos = (p) => [...new Set([p && p.imagen, ...(p && Array.isArray(p.imagenes) ? p.imagenes : [])].filter(Boolean))];
  let all = [], loaded = false, current = null;

  /* ---------- datos ---------- */
  function forProduct(p) {
    const keys = new Set(photos(p));
    return all.filter(r => keys.has(r.producto_key));
  }
  function summary(list) {
    if (!list.length) return null;
    const avg = list.reduce((a, r) => a + r.estrellas, 0) / list.length;
    return { avg, n: list.length };
  }
  const starsTxt = (n) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
  function miniHTML(p) {
    const s = summary(forProduct(p));
    return s ? `<span class="rv-star">★</span> <b>${s.avg.toFixed(1)}</b> <span class="rv-n">(${s.n})</span>` : '';
  }
  function fillMinis(root) {
    (root || document).querySelectorAll('.rv-mini[data-rv]').forEach(el => {
      const keys = new Set(el.dataset.rv.split('|'));
      const list = all.filter(r => keys.has(r.producto_key));
      const s = summary(list);
      el.innerHTML = s ? `<span class="rv-star">★</span> <b>${s.avg.toFixed(1)}</b> <span class="rv-n">(${s.n})</span>` : '';
    });
  }
  async function load() {
    try {
      const r = await fetch(`${BASE}/rest/v1/resenas_publicas?select=*&order=created_at.desc&limit=2000`, { headers: H });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); all = Array.isArray(j) ? j : []; loaded = true;
      fillMinis();
      if (current) render(current);
    } catch (e) { loaded = false; }
  }

  /* ---------- sección dentro de la ventana del producto ---------- */
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString('es-HN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; }
  }
  function render(p) {
    current = p;
    const box = document.getElementById('pmReviews');
    if (!box) return;
    const list = forProduct(p), s = summary(list);
    const sum = box.querySelector('.rv-summary');
    sum.innerHTML = s
      ? `<span class="rv-big">${s.avg.toFixed(1)}</span><span class="rv-stars" aria-label="${s.avg.toFixed(1)} de 5">${starsTxt(s.avg)}</span><span class="rv-n">${s.n} ${s.n === 1 ? 'reseña' : 'reseñas'}</span>`
      : `<span class="rv-n">Aún no hay reseñas. ¿Ya lo tienes? ¡Sé el primero en opinar!</span>`;
    const ul = box.querySelector('.rv-list');
    ul.innerHTML = list.slice(0, 20).map(r => `
      <article class="rv-item">
        <header><b>${esc(r.nombre)}</b>${r.ciudad ? ` <span class="rv-city">· ${esc(r.ciudad)}</span>` : ''}
          ${r.verificada ? '<span class="rv-ver">✔ Compra verificada</span>' : ''}</header>
        <div class="rv-row"><span class="rv-stars">${starsTxt(r.estrellas)}</span><span class="rv-date">${esc(fmtDate(r.created_at))}</span></div>
        <p>${esc(r.comentario)}</p>
        ${(r.fotos && r.fotos.length) ? `<div class="rv-photos">${r.fotos.map(u => `<button type="button" class="rv-ph" data-src="${esc(u)}"><img src="${esc(u)}" alt="Foto de ${esc(r.nombre)}" loading="lazy"></button>`).join('')}</div>` : ''}
      </article>`).join('');
    // el formulario se reinicia al cambiar de producto
    resetForm(box);
  }

  function ensureSection() {
    if (document.getElementById('pmReviews')) return;
    const sim = document.getElementById('pmSimilar');
    if (!sim) return;
    const sec = document.createElement('section');
    sec.className = 'pm-reviews'; sec.id = 'pmReviews';
    sec.innerHTML = `
      <h3>Reseñas de clientes</h3>
      <div class="rv-summary"></div>
      <div class="rv-list"></div>
      <button type="button" class="rv-write">✍️ Escribir una reseña</button>
      <form class="rv-form" hidden novalidate>
        <p class="rv-hint">Cuéntanos de tu compra. Tu reseña se publica después de que la revisemos.</p>
        <div class="rv-pick" role="radiogroup" aria-label="Estrellas">
          ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="rv-pickstar" data-n="${n}" aria-label="${n} estrella${n > 1 ? 's' : ''}">★</button>`).join('')}
        </div>
        <input class="rv-in" name="nombre" maxlength="60" placeholder="Tu nombre" autocomplete="given-name">
        <input class="rv-in" name="ciudad" maxlength="60" placeholder="Ciudad (opcional)">
        <textarea class="rv-in" name="comentario" maxlength="800" rows="4" placeholder="¿Qué te pareció? Cuéntanos cómo llegó y cómo se ve."></textarea>
        <input class="rv-in" name="telefono" maxlength="20" inputmode="tel" placeholder="Tu WhatsApp (opcional, no se publica; sirve para verificar tu compra)">
        <input class="rv-hp" name="web" tabindex="-1" autocomplete="off" aria-hidden="true">
        <label class="rv-file">📷 Agregar fotos (hasta ${MAX_FOTOS})<input type="file" accept="image/*" multiple hidden></label>
        <div class="rv-prev"></div>
        <div class="rv-msg" role="status"></div>
        <div class="rv-actions"><button type="submit" class="rv-send">Enviar reseña</button><button type="button" class="rv-cancel">Cancelar</button></div>
      </form>`;
    sim.parentNode.insertBefore(sec, sim);
    wire(sec);
  }

  /* ---------- formulario ---------- */
  let fotos = [], stars = 0, sending = false;
  function resetForm(box) {
    const f = box.querySelector('.rv-form');
    f.reset(); fotos = []; stars = 0; sending = false;
    f.hidden = true; box.querySelector('.rv-write').hidden = false;
    box.querySelector('.rv-msg').textContent = ''; box.querySelector('.rv-msg').className = 'rv-msg';
    paintStars(box); paintPrev(box);
  }
  function paintStars(box) { box.querySelectorAll('.rv-pickstar').forEach(b => b.classList.toggle('on', Number(b.dataset.n) <= stars)); }
  function paintPrev(box) {
    const el = box.querySelector('.rv-prev');
    el.innerHTML = fotos.map((f, i) => `<div class="rv-pv"><img src="${f.url}" alt=""><button type="button" data-del="${i}" aria-label="Quitar foto">×</button></div>`).join('');
    box.querySelector('.rv-file').style.display = fotos.length >= MAX_FOTOS ? 'none' : '';
  }
  function compress(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const max = 1000, s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? res({ blob: b, url: URL.createObjectURL(b) }) : rej(new Error('No se pudo preparar la foto')), 'image/jpeg', 0.8);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la foto')); };
      img.src = url;
    });
  }
  function say(box, txt, ok) { const m = box.querySelector('.rv-msg'); m.textContent = txt; m.className = 'rv-msg ' + (ok ? 'ok' : 'err'); }
  async function upload(blob) {
    const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.jpg`;
    const path = `cliente/${new Date().getFullYear()}/${name}`;
    const r = await fetch(`${BASE}/storage/v1/object/resenas/${path}`, { method: 'POST', headers: { ...H, 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: blob });
    if (!r.ok) throw new Error('No se pudo subir una foto');
    return `${BASE}/storage/v1/object/public/resenas/${path}`;
  }
  function wire(box) {
    const form = box.querySelector('.rv-form');
    box.querySelector('.rv-write').addEventListener('click', () => { form.hidden = false; box.querySelector('.rv-write').hidden = true; form.querySelector('[name=nombre]').focus(); });
    box.querySelector('.rv-cancel').addEventListener('click', () => resetForm(box));
    box.querySelector('.rv-pick').addEventListener('click', (e) => { const b = e.target.closest('.rv-pickstar'); if (b) { stars = Number(b.dataset.n); paintStars(box); } });
    box.querySelector('input[type=file]').addEventListener('change', async (e) => {
      const files = [...e.target.files]; e.target.value = '';
      for (const file of files) {
        if (fotos.length >= MAX_FOTOS) break;
        if (!/^image\//.test(file.type)) continue;
        try { fotos.push(await compress(file)); } catch (err) { say(box, err.message, false); }
      }
      paintPrev(box);
    });
    box.querySelector('.rv-prev').addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) { fotos.splice(Number(b.dataset.del), 1); paintPrev(box); } });
    box.querySelector('.rv-list').addEventListener('click', (e) => { const b = e.target.closest('.rv-ph'); if (b) openLight(b.dataset.src); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending || !current) return;
      const v = (n) => form.elements[n].value.trim();
      if (!stars) return say(box, 'Elige cuántas estrellas le das.', false);
      if (v('nombre').length < 2) return say(box, 'Escribe tu nombre.', false);
      if (v('comentario').length < 10) return say(box, 'Cuéntanos un poco más (mínimo 10 letras).', false);
      sending = true; const btn = form.querySelector('.rv-send'); btn.disabled = true;
      try {
        say(box, fotos.length ? 'Subiendo fotos…' : 'Enviando…', true);
        const urls = [];
        for (const f of fotos) urls.push(await upload(f.blob));
        say(box, 'Enviando…', true);
        const r = await fetch(`${BASE}/rest/v1/rpc/enviar_resena`, {
          method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            p_producto_key: current.imagen, p_producto_nombre: current.nombre, p_nombre: v('nombre'), p_ciudad: v('ciudad'),
            p_estrellas: stars, p_comentario: v('comentario'), p_fotos: urls, p_telefono: v('telefono'), p_web: v('web')
          })
        });
        if (!r.ok) {
          let m = 'No se pudo enviar. Intenta de nuevo.';
          try { const j = await r.json(); if (j && j.message && !/function|permission|schema/i.test(j.message)) m = j.message; } catch (x) {}
          throw new Error(m);
        }
        form.hidden = true;
        say(box, '¡Gracias! 💛 Recibimos tu reseña. Aparecerá aquí cuando la revisemos.', true);
        fotos = []; stars = 0; form.reset(); paintStars(box); paintPrev(box);
      } catch (err) { say(box, err.message || 'No se pudo enviar.', false); }
      finally { sending = false; btn.disabled = false; }
    });
  }

  /* ---------- foto grande ---------- */
  function openLight(src) {
    let l = document.getElementById('rvLight');
    if (!l) {
      l = document.createElement('div'); l.id = 'rvLight'; l.className = 'rv-light'; l.hidden = true;
      l.innerHTML = '<button type="button" class="rv-light__close" aria-label="Cerrar">×</button><img alt="">';
      l.addEventListener('click', (e) => { if (e.target === l || e.target.closest('.rv-light__close')) l.hidden = true; });
      document.body.appendChild(l);
    }
    l.querySelector('img').src = src; l.hidden = false;
  }

  /* ---------- visitas por producto (una por producto y por sesión) ---------- */
  function vista(p) {
    try {
      const k = 'cl_v_' + p.imagen;
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, '1');
      fetch(`${BASE}/rest/v1/rpc/registrar_vista`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: p.imagen, p_nombre: p.nombre }), keepalive: true }).catch(() => {});
    } catch (e) {}
  }

  window.CarlandResenas = {
    ready: true,
    mini: (p) => `<div class="rv-mini" data-rv="${esc(photos(p).join('|'))}">${miniHTML(p)}</div>`,
    show(p) { ensureSection(); render(p); vista(p); },
    reload: load
  };
  load();
})();
