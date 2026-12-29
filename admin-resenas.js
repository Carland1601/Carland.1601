/* =========================================================
   CARLAND 1601 — RESEÑAS (panel admin)
   · Lista por estado: pendientes / aprobadas / rechazadas.
   · Aprobar, rechazar, borrar, marcar "Compra verificada".
   · Ver el teléfono privado del cliente (para comprobar su compra).
   · Agregar una reseña manual (solo comentarios REALES de clientes,
     con su permiso), con fotos.
   Requiere supabase-migracion-v9-resenas.sql. Se carga DESPUÉS de admin-apartados.js.
   ========================================================= */
(function () {
  'use strict';
  const S = window.CarlandSales;
  if (!S || !S.ready) return;
  const pane = document.querySelector('[data-pane="resenas"]');
  if (!pane) return;
  const { db, esc, prods } = S;
  const CFG = window.CARLAND_DB || {};
  const BASE = String(CFG.url || '').replace(/\/+$/, '');
  const $ = (id) => document.getElementById(id);
  const toastFn = (m) => { try { (S.A && S.A.toast ? S.A.toast : alert)(m); } catch (e) { alert(m); } };
  let rows = [], filter = 'pendiente', manualPhotos = [], err = '';

  const css = document.createElement('style');
  css.textContent = `
  .rs-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}
  .rs-head h2{margin:0;font-family:var(--font-display);font-size:26px}
  .rs-chips{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 14px}
  .rs-chip{padding:7px 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--text);font-weight:700;font-size:13px;cursor:pointer}
  .rs-chip.on{background:var(--grad);border-color:transparent;color:#fff}
  .rs-card{padding:14px;margin-bottom:10px;background:var(--surface);border:1px solid var(--line);border-radius:14px}
  .rs-top{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;justify-content:space-between}
  .rs-st{color:#f5b73b;letter-spacing:2px}
  .rs-meta{font-size:12.5px;color:var(--muted)}
  .rs-card p{margin:8px 0;line-height:1.5;overflow-wrap:anywhere}
  .rs-ph{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}
  .rs-ph a img{width:84px;height:84px;object-fit:cover;border-radius:10px;border:1px solid var(--line);display:block}
  .rs-act{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
  .rs-form{padding:14px;margin-bottom:14px;background:var(--surface);border:1px solid var(--line);border-radius:14px}
  .rs-form[hidden]{display:none}
  .rs-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  @media(max-width:640px){.rs-grid{grid-template-columns:1fr}}
  .rs-pv{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
  .rs-pv img{width:64px;height:64px;object-fit:cover;border-radius:8px}
  `;
  document.head.appendChild(css);

  pane.innerHTML = `
    <div class="rs-head"><h2>⭐ Reseñas de clientes</h2><button class="btn" id="rsNew">+ Agregar reseña manual</button></div>
    <p class="apt-note" style="color:var(--muted);font-size:13px;margin:0 0 6px">Las reseñas que envían los clientes llegan aquí como <b>pendientes</b>. Solo se muestran en la tienda cuando las apruebas. Agrega manualmente únicamente comentarios reales de clientes (con su permiso).</p>
    <div class="rs-form" id="rsForm" hidden>
      <div class="rs-grid">
        <div class="field"><label>Producto</label><input id="rsProd" list="rsProdList" placeholder="Escribe el nombre del producto"><datalist id="rsProdList"></datalist></div>
        <div class="field"><label>Nombre del cliente</label><input id="rsNom" maxlength="60"></div>
        <div class="field"><label>Ciudad</label><input id="rsCiu" maxlength="60" placeholder="Ej. Copán"></div>
        <div class="field"><label>Estrellas</label><select id="rsEst"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></div>
      </div>
      <div class="field"><label>Comentario (tal como lo escribió el cliente)</label><textarea id="rsCom" rows="3" maxlength="800"></textarea></div>
      <div class="field"><label>Fotos (hasta 3)</label><input type="file" id="rsFiles" accept="image/*" multiple></div>
      <div class="rs-pv" id="rsPv"></div>
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input type="checkbox" id="rsVer"> Compra verificada</label>
      <button class="btn primary" id="rsSave">Publicar reseña</button> <span id="rsMsg" class="rs-meta"></span>
    </div>
    <div class="rs-chips" id="rsChips"></div>
    <div id="rsList"></div>`;

  const dt = (iso) => { try { return new Date(iso).toLocaleString('es-HN', { timeZone: 'America/Tegucigalpa', dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

  function chips() {
    const c = { pendiente: 0, aprobada: 0, rechazada: 0 };
    rows.forEach(r => { c[r.estado] = (c[r.estado] || 0) + 1; });
    $('rsChips').innerHTML = [['pendiente', 'Pendientes'], ['aprobada', 'Aprobadas'], ['rechazada', 'Rechazadas']]
      .map(([k, l]) => `<button class="rs-chip ${filter === k ? 'on' : ''}" data-f="${k}">${l} (${c[k] || 0})</button>`).join('');
    const badge = $('rsBadge'); if (badge) { badge.textContent = c.pendiente || 0; badge.hidden = !c.pendiente; }
  }
  function list() {
    chips();
    if (err) { $('rsList').innerHTML = `<div class="notice">${esc(err)}</div>`; return; }
    const items = rows.filter(r => r.estado === filter);
    if (!items.length) { $('rsList').innerHTML = `<p class="rs-meta">No hay reseñas en esta lista.</p>`; return; }
    $('rsList').innerHTML = items.map(r => `
      <div class="rs-card" data-id="${r.id}">
        <div class="rs-top"><div><b>${esc(r.nombre)}</b>${r.ciudad ? ' · ' + esc(r.ciudad) : ''} <span class="rs-st">${stars(r.estrellas)}</span>${r.verificada ? ' <span class="tag">✔ Verificada</span>' : ''}${r.origen === 'admin' ? ' <span class="tag">Manual</span>' : ''}</div><div class="rs-meta">${esc(dt(r.created_at))}</div></div>
        <div class="rs-meta">Producto: <b>${esc(r.producto_nombre)}</b>${r.telefono ? ' · Tel: ' + esc(r.telefono) : ''}</div>
        <p>${esc(r.comentario)}</p>
        ${(r.fotos || []).length ? `<div class="rs-ph">${r.fotos.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join('')}</div>` : ''}
        <div class="rs-act">
          ${r.estado !== 'aprobada' ? '<button class="btn sm primary" data-a="ok">✔ Aprobar</button>' : ''}
          ${r.estado !== 'rechazada' ? '<button class="btn sm" data-a="no">✖ Rechazar</button>' : ''}
          <button class="btn sm" data-a="ver">${r.verificada ? 'Quitar verificada' : '✔ Marcar compra verificada'}</button>
          ${r.estado === 'aprobada' ? '<button class="btn sm" data-a="img">🖼 Crear imagen para redes</button>' : ''}
          <button class="btn sm" data-a="del">🗑 Borrar</button>
        </div>
      </div>`).join('');
  }
  async function load() {
    err = '';
    try { rows = await db('resenas?select=*&order=created_at.desc&limit=1000') || []; }
    catch (e) { rows = []; err = /migraci/i.test(e.message) || /resenas/i.test(e.message) ? 'Falta ejecutar supabase-migracion-v9-resenas.sql en Supabase (SQL Editor).' : e.message; }
    list();
  }
  async function patch(id, body) { await db(`resenas?id=eq.${id}`, { method: 'PATCH', body, prefer: 'return=minimal' }); }
  async function delPhotos(urls) {
    let s = null; try { s = JSON.parse(localStorage.getItem('carland_sb_session')); } catch (e) {}
    if (!s) return;
    for (const u of urls || []) {
      const path = String(u).split('/storage/v1/object/public/resenas/')[1];
      if (path) await fetch(`${BASE}/storage/v1/object/resenas/${path}`, { method: 'DELETE', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + s.access_token } }).catch(() => {});
    }
  }

  pane.addEventListener('click', async (e) => {
    const chip = e.target.closest('.rs-chip');
    if (chip) { filter = chip.dataset.f; list(); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.closest('.rs-card').dataset.id, r = rows.find(x => String(x.id) === id); if (!r) return;
    b.disabled = true;
    try {
      if (b.dataset.a === 'ok') { await patch(id, { estado: 'aprobada' }); r.estado = 'aprobada'; }
      else if (b.dataset.a === 'no') { await patch(id, { estado: 'rechazada' }); r.estado = 'rechazada'; }
      else if (b.dataset.a === 'ver') { await patch(id, { verificada: !r.verificada }); r.verificada = !r.verificada; }
      else if (b.dataset.a === 'img') { await makeImage(r); }
      else if (b.dataset.a === 'del') {
        if (!confirm('¿Borrar esta reseña y sus fotos? No se puede deshacer.')) { b.disabled = false; return; }
        await db(`resenas?id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' });
        await delPhotos(r.fotos); rows = rows.filter(x => x !== r);
      }
      list();
    } catch (x) { toastFn(x.message); b.disabled = false; }
  });

  /* ---------- imagen para redes (1080×1350, se descarga como PNG) ---------- */
  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/), lines = []; let line = '';
    words.forEach(w => { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line); return lines;
  }
  function loadImg(u) { return new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = u; }); }
  async function makeImage(r) {
    const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#1b1620'); g.addColorStop(1, '#0e0c10');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#f5b73b'; x.fillRect(0, 0, W, 10);
    x.textAlign = 'center'; x.fillStyle = '#f3ecee'; x.font = '800 44px system-ui, sans-serif'; x.fillText('CARLAND 1601', W / 2, 96);
    x.fillStyle = '#a99fa4'; x.font = '500 28px system-ui, sans-serif'; x.fillText('Lo que dicen nuestros clientes', W / 2, 142);
    let y = 230;
    const photo = (r.fotos || []).length ? await loadImg(r.fotos[0]) : null;
    if (!photo) y = 420;
    if (photo) {
      const s = 420, px = (W - s) / 2; x.save(); x.beginPath(); x.roundRect(px, y - 40, s, s, 28); x.clip();
      const k = Math.max(s / photo.width, s / photo.height), w = photo.width * k, h = photo.height * k;
      x.drawImage(photo, px + (s - w) / 2, y - 40 + (s - h) / 2, w, h); x.restore(); y += s + 30;
    }
    x.fillStyle = '#f5b73b'; x.font = '700 78px system-ui, sans-serif'; x.fillText('★'.repeat(r.estrellas) + '☆'.repeat(5 - r.estrellas), W / 2, y + 40); y += 120;
    x.fillStyle = '#f3ecee'; const size = photo ? 38 : 46; x.font = `500 ${size}px system-ui, sans-serif`;
    let lines = wrap(x, '“' + r.comentario + '”', 880); const maxLines = photo ? 6 : 10;
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…”'; }
    lines.forEach((l, i) => x.fillText(l, W / 2, y + i * (size + 16))); y += lines.length * (size + 16) + 30;
    x.fillStyle = '#ffffff'; x.font = '800 36px system-ui, sans-serif'; x.fillText(r.nombre + (r.ciudad ? ' · ' + r.ciudad : ''), W / 2, y);
    if (r.verificada) { x.fillStyle = '#6fd19a'; x.font = '700 28px system-ui, sans-serif'; x.fillText('✔ Compra verificada', W / 2, y + 48); }
    x.fillStyle = '#a99fa4'; x.font = '500 28px system-ui, sans-serif'; x.fillText(r.producto_nombre, W / 2, H - 120);
    x.fillStyle = '#f5b73b'; x.font = '700 30px system-ui, sans-serif'; x.fillText('carland1601.github.io/Carland.1601', W / 2, H - 70);
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    if (!blob) throw new Error('No se pudo crear la imagen (la foto del cliente no permitió dibujarla).');
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `resena-${r.id}.png`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  /* ---------- reseña manual ---------- */
  $('rsNew').addEventListener('click', () => {
    const f = $('rsForm'); f.hidden = !f.hidden;
    const seen = new Set();
    $('rsProdList').innerHTML = prods().filter(p => p.nombre && !seen.has(p.nombre) && seen.add(p.nombre)).map(p => `<option value="${esc(p.nombre)}">`).join('');
  });
  function compress(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, 1000 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); c.toBlob(b => b ? res({ blob: b, url: URL.createObjectURL(b) }) : rej(new Error('Foto inválida')), 'image/jpeg', 0.8);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la foto')); };
      img.src = url;
    });
  }
  $('rsFiles').addEventListener('change', async (e) => {
    for (const f of [...e.target.files]) { if (manualPhotos.length >= 3) break; try { manualPhotos.push(await compress(f)); } catch (x) { toastFn(x.message); } }
    e.target.value = '';
    $('rsPv').innerHTML = manualPhotos.map(p => `<img src="${p.url}" alt="">`).join('');
  });
  $('rsSave').addEventListener('click', async () => {
    const name = $('rsProd').value.trim(), p = prods().find(x => x.nombre === name);
    const nom = $('rsNom').value.trim(), com = $('rsCom').value.trim();
    if (!p) return toastFn('Elige un producto de la lista.');
    if (nom.length < 2 || com.length < 5) return toastFn('Falta el nombre o el comentario.');
    const btn = $('rsSave'); btn.disabled = true; $('rsMsg').textContent = 'Guardando…';
    try {
      await db('resenas?select=id&limit=1');                       // asegura sesión vigente
      let s = null; try { s = JSON.parse(localStorage.getItem('carland_sb_session')); } catch (e) {}
      const urls = [];
      for (const f of manualPhotos) {
        const path = `admin/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const r = await fetch(`${BASE}/storage/v1/object/resenas/${path}`, { method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'image/jpeg' }, body: f.blob });
        if (!r.ok) throw new Error('No se pudo subir una foto');
        urls.push(`${BASE}/storage/v1/object/public/resenas/${path}`);
      }
      await db('resenas', { method: 'POST', prefer: 'return=minimal', body: {
        producto_key: p.imagen, producto_nombre: p.nombre, nombre: nom, ciudad: $('rsCiu').value.trim() || null,
        estrellas: Number($('rsEst').value), comentario: com, fotos: urls, estado: 'aprobada', verificada: $('rsVer').checked, origen: 'admin' } });
      ['rsProd', 'rsNom', 'rsCiu', 'rsCom'].forEach(i => { $(i).value = ''; });
      manualPhotos = []; $('rsPv').innerHTML = ''; $('rsVer').checked = false; $('rsMsg').textContent = 'Publicada ✔';
      filter = 'aprobada'; await load();
    } catch (x) { $('rsMsg').textContent = ''; toastFn(x.message); }
    finally { btn.disabled = false; }
  });

  document.addEventListener('carland:pane', (e) => { if (e.detail === 'resenas') load(); });
  window.CarlandResenasAdmin = { ready: true, reload: load };
})();
