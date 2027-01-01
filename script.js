/* =========================================================
   CARLAND 1601 — SCRIPT v7
   Base: v6 (carrito, checkout, recibo, WhatsApp) + mejoras:
   catálogo normalizado, carrito moderno, novedades en doble fila,
   carruseles de descubrimiento, hero desde el catálogo / envios.json,
   actualización automática del catálogo y PWA.
   ========================================================= */

const WHATSAPP_NUMBER = "50489534880";
const SHIPPING_COST = 100;        // envío nacional a domicilio
const GIFT_PRICE = 35;            // papel de regalo (si no existe en el catálogo)
const MAX_QTY = 99;
const FREE_SHIPPING_MIN = 0;      // 0 = sin promoción. Pon un monto (ej. 1500) SOLO si existe una promoción real de envío gratis
const CATALOG_REFRESH_MS = 5 * 60 * 1000;
const HERO_AUTOPLAY_MS = 5000;
const CAROUSEL_AUTOPLAY_MS = 3800;
const ENVIOS_URL = 'envios.json';
const CATEGORY_ORDER = ["Todos", "Autos", "Control Remoto", "Motocicletas", "Rastras", "Otros", "Novedades", "Ofertas"];

/* ---------- utilidades ---------- */
const $ = (id) => document.getElementById(id);
function money(n) { return `L. ${Number(n || 0).toLocaleString('es-HN')}`; }
function escapeHTML(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function normText(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
// Formato uniforme sin editar archivos: cada foto lleva detrás una copia difuminada de sí misma (ver style.css)
document.addEventListener('load', (e) => {
  const img = e.target;
  if (img.tagName === 'IMG' && img.parentElement && img.parentElement.matches('.product__imageInner, .novCard__img, #pmTrack .pm-slide')) {
    img.parentElement.style.setProperty('--foto', `url(${JSON.stringify(img.src)})`);
  }
}, true);
// Solo cambia cómo se MUESTRAN nombre y marca; los datos guardados no se tocan
function pretty(s) { return String(s == null ? '' : s).replace(/\bhot[\s-]?w(?:hee|e|ee)l+s\b/gi, 'Hot Wheels'); }
function brandText(p) { return normText(p.marca) === 'generic' ? '' : pretty(p.marca); }
// Miniatura para las tarjetas; si todavía no existe, se usa la foto original
function thumbOf(src) { return String(src).replace(/^assets\/productos\//, 'assets/miniaturas/'); }
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName === 'IMG' && img.dataset.full && img.getAttribute('src') !== img.dataset.full) img.src = img.dataset.full;
}, true);
const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function productKey(p) { return `${p.imagen}|${p.nombre}`; }
// Fotos de un producto: la portada (imagen) primero y hasta 8 en total
const MAX_PHOTOS = 8;
function photosOf(p) {
  return [...new Set([p && p.imagen, ...(p && Array.isArray(p.imagenes) ? p.imagenes : [])].filter(Boolean))].slice(0, MAX_PHOTOS);
}
// Mismo producto aunque se haya cambiado la foto de portada
function sameProduct(a, b) {
  return a.nombre === b.nombre && (a.imagen === b.imagen || photosOf(a).includes(b.imagen) || photosOf(b).includes(a.imagen));
}

/* =========================================================
   CATÁLOGO: normalización (sin tocar productos.js)
   ========================================================= */
// Categorías que se muestran en la web. Todo lo demás se acomoda en una de ellas
// (por el nombre de la categoría y, si hace falta, por el nombre del producto).
const CAT_ALIASES = {
  'autos': 'Autos', 'auto': 'Autos', 'carro': 'Autos', 'carros': 'Autos', 'f1': 'Autos', 'toyota': 'Autos', 'camioneta': 'Autos', 'camionetas': 'Autos',
  'deportivos': 'Autos', 'clasicos': 'Autos', 'pickup': 'Autos', 'jeep': 'Autos', 'suv': 'Autos',
  'autos rc': 'Control Remoto', 'control remoto': 'Control Remoto', 'rc': 'Control Remoto', 'radio control': 'Control Remoto', 'a control remoto': 'Control Remoto',
  'motos': 'Motocicletas', 'moto': 'Motocicletas', 'motocicletas': 'Motocicletas', 'motocicleta': 'Motocicletas',
  'rastras': 'Rastras', 'rastra': 'Rastras', 'cabezal': 'Rastras', 'cabezales': 'Rastras', 'trailer': 'Rastras', 'trailers': 'Rastras',
  'tractocamion': 'Rastras', 'tractocamiones': 'Rastras', 'camion': 'Rastras', 'camiones': 'Rastras', 'mula': 'Rastras', 'mulas': 'Rastras'
};
const RX_RC = /(^|[^a-z0-9])rc([^a-z0-9]|$)|control remoto|radio control/;
const RX_RASTRA = /rastra|cabezal|trailer|tractocami|(^|[^a-z0-9])mula(s)?([^a-z0-9]|$)/;
function canonCategory(raw, name) {
  const k = normText(raw), n = normText(name);
  if (CAT_ALIASES[k] === 'Control Remoto' || RX_RC.test(n)) return 'Control Remoto';
  if (CAT_ALIASES[k] === 'Rastras' || RX_RASTRA.test(n)) return 'Rastras';
  if (CAT_ALIASES[k]) return CAT_ALIASES[k];
  return 'Otros';   // pistas, repisas, juegos, accesorios y cualquier categoría fuera de la lista
}

// Descuento SOLO si el producto trae un precioAnterior real y mayor al precio actual
function discountInfo(p) {
  const old = Number(p && p.precioAnterior), cur = Number(p && p.precio);
  if (old > 0 && cur > 0 && old > cur) return { old, pct: Math.round((1 - cur / old) * 100) };
  return null;
}
function labelInfo(p) {
  const raw = ((p && p.etiqueta) || '').toString().trim();
  if (!raw) return null;
  const e = raw.toLowerCase();
  if (['nuevo', 'novedad', 'novedades'].includes(e)) return { text: 'NUEVO', cls: 'new' };
  if (['oferta', 'ofertas'].includes(e)) return { text: 'OFERTA', cls: 'sale' };
  if (e.includes('vendido')) return { text: 'MÁS VENDIDO', cls: 'best' };
  if (e.includes('precio especial')) return { text: 'PRECIO ESPECIAL', cls: 'special' };
  return { text: raw.toUpperCase(), cls: '' };
}

const RECENT_DAYS = 21;
const _info = new WeakMap();
function info(p) {
  let i = _info.get(p);
  if (i) return i;
  const cat = canonCategory(p.categoria, p.nombre);
  const name = normText(p.nombre);
  const et = normText(p.etiqueta);
  const rc = cat === 'Control Remoto';
  const t = p.dateAdded ? Date.parse(p.dateAdded) : NaN;
  i = {
    cat, rc, name,
    haystack: normText([p.nombre, pretty(p.nombre), pretty(p.marca), p.marca, String(p.escala || '').replace('/', ':'), p.categoria, cat].join(' ')),
    sold: p.estado === 'Agotado',
    disc: discountInfo(p),
    sale: ['oferta', 'ofertas'].includes(et) || !!discountInfo(p),
    novel: ['novedad', 'novedades'].includes(et) || (!isNaN(t) && Date.now() - t < RECENT_DAYS * 864e5),
    ts: isNaN(t) ? null : t
  };
  _info.set(p, i);
  return i;
}
function inStock(list) { return list.filter(p => !info(p).sold); }

// Orden por recencia: primero los que tienen dateAdded (más nuevo primero); luego el orden del archivo (el admin agrega arriba)
function recencyRank(list) {
  return list.map((p, i) => ({ p, i, t: info(p).ts }))
    .sort((a, b) => (a.t !== null && b.t !== null) ? (b.t - a.t || a.i - b.i) : (a.t !== null ? -1 : (b.t !== null ? 1 : a.i - b.i)))
    .map(x => x.p);
}

let favorites = [];
try { favorites = JSON.parse(localStorage.getItem('carland_favs')) || []; } catch (e) {}
if (!Array.isArray(favorites)) favorites = [];
const isFav = (p) => photosOf(p).some(src => favorites.includes(src));
function toggleFav(p) {
  favorites = isFav(p) ? favorites.filter(src => !photosOf(p).includes(src)) : [...favorites, p.imagen];
  try { localStorage.setItem('carland_favs', JSON.stringify(favorites)); } catch (e) {}
  document.querySelectorAll('[data-fav]').forEach(b => {
    if (b.dataset.fav !== p.imagen) return;
    b.textContent = isFav(p) ? '♥' : '♡';
    b.setAttribute('aria-pressed', isFav(p));
  });
  if (currentCategory === 'Favoritos') filterAndRenderProducts();
}
let currentSort = '';

function matchesCategory(p, cat) {
  if (cat === 'Todos') return true;
  if (cat === 'Favoritos') return isFav(p);
  const i = info(p);
  if (cat === 'Ofertas') return i.sale;
  if (cat === 'Novedades') return i.novel;
  if (cat === 'Control Remoto') return i.rc;
  return i.cat === cat;
}

/* =========================================================
   ESTADO
   ========================================================= */
let catalog = [];          // todos los productos (orden estable por sesión)
let allProducts = [];
let currentCategory = "Todos";
let currentSearch = "";
let renderedProducts = [];
let cart = [];
try { cart = JSON.parse(localStorage.getItem('carland_cart')) || []; } catch (e) { cart = []; }
if (!Array.isArray(cart)) cart = [];
let selectedProduct = null;
let currentHeroSlide = 0;
let heroAutoplayInterval = null;
let heroSlideCount = 0;
let enviosPhotos = [];

const grid = $("productsGrid");
const emptyMessage = $("emptyMessage");
const searchInput = $("searchInput");
const filtersContainer = $("categoryFilters");
const cartToggle = $("cartToggle");
const cartBadge = $("cartBadge");
const cartModal = $("cartModal");
const cartOverlay = $("cartOverlay");
const cartClose = $("cartClose");
const cartItemsContainer = $("cartItems");
const cartEmptyMsg = $("cartEmpty");
const cartCheckout = $("cartCheckout");
const cartClear = $("cartClear");
const cartSubtotal = $("cartSubtotal");
const cartTotal = $("cartTotal");
const heroTrack = $("heroTrack");
const heroDots = $("heroDots");
const heroPrevBtn = $("heroPrev");
const heroNextBtn = $("heroNext");
const navWhatsapp = $("navWhatsapp");
const navToggle = $("navToggle");
const navInfoMobile = $("navInfoMobile");

function loadCatalog() {
  if (typeof window.PRODUCTOS === 'undefined' || !Array.isArray(window.PRODUCTOS)) window.PRODUCTOS = [];
  const valid = window.PRODUCTOS.filter(p => p && p.nombre && p.imagen);
  // Orden aleatorio por visita; en actualizaciones en vivo se conserva el orden y lo nuevo va arriba
  if (!catalog.length) { catalog = shuffleArray(valid); return; }
  const byKey = new Map(valid.map(p => [productKey(p), p]));
  const kept = [];
  catalog.forEach(old => { const n = byKey.get(productKey(old)); if (n) { kept.push(n); byKey.delete(productKey(old)); } });
  catalog = [...byKey.values(), ...kept];
}

/* =========================================================
   TOASTS
   ========================================================= */
function showToast(msg, opts) {
  const host = $('toastHost');
  if (!host) return;
  opts = opts || {};
  const el = document.createElement('div');
  el.className = 'toast-msg' + (opts.type ? ' toast-msg--' + opts.type : '');
  el.setAttribute('role', 'status');
  const span = document.createElement('span');
  span.textContent = msg;
  el.appendChild(span);
  if (opts.action) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = opts.action.label;
    b.addEventListener('click', () => { opts.action.run(); el.remove(); });
    el.appendChild(b);
  }
  while (host.children.length >= 3) host.firstElementChild.remove();
  host.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, opts.ms || 3200);
}

/* =========================================================
   DINERO, ETIQUETAS Y DESCUENTOS (tarjetas)
   ========================================================= */
function badgesHTML(p) {
  const l = labelInfo(p), d = discountInfo(p);
  return (l ? `<span class="product__label product__label--${l.cls}">${escapeHTML(l.text)}</span>` : '') +
         (d ? `<span class="product__discount">-${d.pct}%</span>` : '');
}
function priceHTML(p) {
  const d = discountInfo(p);
  return `<div class="product__price">${money(p.precio)}${d ? ` <s class="product__oldPrice">${money(d.old)}</s>` : ''}</div>`;
}

/* =========================================================
   HERO (carrusel principal)
   Imágenes: Envíos = envios.json (admin). Resto = fotos reales del catálogo.
   ========================================================= */
const HERO_SLIDES = [
  { variant: "a", icon: "🚚", eyebrow: "Cobertura nacional", title: "Así recibes tus pedidos", text: "Llega hasta la puerta de tu casa en todo Honduras. Pagas por depósito o transferencia.", filterCategory: "Todos", source: "envios" },
  { variant: "b", icon: "🏎️", eyebrow: "Colección Premium", title: "Cars & McQueen", text: "Toda la colección de personajes de Cars: Rayo McQueen, Mack, Sally y más.", filterCategory: "Autos", match: p => /mcqueen|\bmack\b|filmore|chiks|cruz ramires|\bcars\b/.test(info(p).name) || normText(p.marca) === 'mcqueen' },
  { variant: "c", icon: "🚙", eyebrow: "Colección", title: "Toyota Trucks", text: "Tacoma, Tundra, Hilux, Prado y toda la línea Toyota lista para coleccionar.", filterCategory: "Autos", match: p => /toyota|tacoma|tundra|hilux|prado|land cruiser|lc300|lx570|22r/.test(info(p).name) },
  { variant: "d", icon: "🚛", eyebrow: "Colección", title: "Rastras & Camiones", text: "Cabezales, pipas, rastras y camiones especiales de carga.", filterCategory: "Rastras", match: p => info(p).cat === 'Rastras' },
  { variant: "e", icon: "💥", eyebrow: "Por tiempo limitado", title: "Ofertas de la semana", text: "Precios especiales en modelos seleccionados. No duran mucho.", filterCategory: "Ofertas", match: p => info(p).sale },
  { variant: "f", icon: "⭐", eyebrow: "Recién llegados", title: "Nuevos ingresos", text: "Las últimas piezas que se sumaron al catálogo.", filterCategory: "Novedades", match: p => info(p).novel },
  { variant: "g", icon: "🔥", eyebrow: "Lo más pedido", title: "Más vendidos", text: "Las piezas que más se llevan nuestros clientes.", filterCategory: "Todos", match: p => normText(p.etiqueta).includes('vendido') }
];

const imageCheckCache = {};
function testImage(src) {
  if (!(src in imageCheckCache)) {
    imageCheckCache[src] = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = src;
    });
  }
  return imageCheckCache[src];
}
async function pickWorkingImage(candidates) {
  for (const src of shuffleArray(candidates).slice(0, 4)) {
    if (await testImage(src)) return src;
  }
  return null;
}

async function loadEnvios() {
  try {
    const r = await fetch(`${ENVIOS_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return [];
    const j = await r.json();
    const list = Array.isArray(j) ? j : (j && Array.isArray(j.fotos) ? j.fotos : []);
    return list.filter(f => f && f.imagen && f.activo !== false);
  } catch (e) { return []; }
}

async function buildHeroData() {
  const pool = catalog;
  const data = [];
  for (const slide of HERO_SLIDES) {
    if (slide.source === 'envios') {
      if (!enviosPhotos.length) continue;
      data.push({ slide, image: enviosPhotos[0].imagen, photos: enviosPhotos });
      continue;
    }
    let items = inStock(pool.filter(slide.match));
    if (slide.variant === 'f' || slide.variant === 'e') items = recencyRank(items);
    if (!items.length) continue;                         // sin productos reales → no hay slide
    const top = slide.variant === 'f' ? items.slice(0, 8) : items;
    const image = await pickWorkingImage(top.map(p => p.imagen));
    if (image) data.push({ slide, image });
  }
  return data;
}

async function renderHeroSlides() {
  const data = await buildHeroData();
  heroTrack.innerHTML = '';
  heroDots.innerHTML = '';
  heroSlideCount = data.length;
  currentHeroSlide = 0;
  heroTrack.style.transform = 'translateX(0)';
  data.forEach(({ slide, image, photos }, index) => {
    const el = document.createElement('div');
    el.className = `hero__slide hero__slide--${slide.variant}`;
    el.setAttribute('aria-hidden', index !== 0);
    el.innerHTML = `
      <div class="hero__bgImage" style="background-image: linear-gradient(135deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 100%), url('${escapeHTML(image)}')"></div>
      <div class="hero__floatingImage">
        <img src="${escapeHTML(image)}" alt="${escapeHTML(slide.title)}" width="200" height="200">
        ${photos ? '<span class="hero__photoCaption" hidden></span>' : ''}
      </div>
      <div class="hero__content">
        <span class="hero__eyebrow">${escapeHTML(slide.eyebrow)}</span>
        <h1 class="hero__title">${escapeHTML(slide.title)}</h1>
        <p class="hero__text">${escapeHTML(slide.text)}</p>
        <div class="hero__actions">
          <button type="button" class="hero__cta">${slide.icon} Explorar</button>
        </div>
      </div>`;
    el.querySelector('.hero__cta').addEventListener('click', () => { filterByCategory(slide.filterCategory); scrollToCatalog(); });
    if (photos) setupEnviosSlide(el, photos);
    heroTrack.appendChild(el);
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `hero__dot ${index === 0 ? 'active' : ''}`;
    dot.setAttribute('aria-label', `Ir a slide ${index + 1}`);
    heroDots.appendChild(dot);
  });
  const multiple = heroSlideCount > 1;
  heroPrevBtn.hidden = heroNextBtn.hidden = heroDots.hidden = !multiple;
  if (!heroSlideCount) { $('heroCarousel').hidden = true; return; }
  $('heroCarousel').hidden = false;
  if (multiple) startHeroAutoplay();
}

// En la slide de Envíos rotan las fotografías administradas desde el panel (con su texto)
function setupEnviosSlide(slideEl, photos) {
  const bg = slideEl.querySelector('.hero__bgImage');
  const img = slideEl.querySelector('.hero__floatingImage img');
  const cap = slideEl.querySelector('.hero__photoCaption');
  let i = 0;
  const show = () => {
    const f = photos[i];
    img.src = f.imagen;
    bg.style.backgroundImage = `linear-gradient(135deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 100%), url('${f.imagen.replace(/'/g, "%27")}')`;
    if (f.texto) { cap.textContent = f.texto; cap.hidden = false; } else cap.hidden = true;
  };
  show();
  if (photos.length > 1) {
    setInterval(() => {
      if (document.hidden || slideEl.getAttribute('aria-hidden') === 'true') return;
      i = (i + 1) % photos.length; show();
    }, 3200);
  }
}

function updateHeroCarousel() {
  const slides = document.querySelectorAll('.hero__slide');
  const dots = document.querySelectorAll('.hero__dot');
  slides.forEach((slide, index) => {
    slide.setAttribute('aria-hidden', index !== currentHeroSlide);
    slide.classList.toggle('active', index === currentHeroSlide);
  });
  dots.forEach((dot, index) => dot.classList.toggle('active', index === currentHeroSlide));
  heroTrack.style.transform = `translateX(${-currentHeroSlide * 100}%)`;
  resetHeroAutoplay();
}
function nextSlide() { if (!heroSlideCount) return; currentHeroSlide = (currentHeroSlide + 1) % heroSlideCount; updateHeroCarousel(); }
function prevSlide() { if (!heroSlideCount) return; currentHeroSlide = (currentHeroSlide - 1 + heroSlideCount) % heroSlideCount; updateHeroCarousel(); }
let heroVisible = true;
function startHeroAutoplay() {
  clearInterval(heroAutoplayInterval);
  if (reduceMotion) return;
  heroAutoplayInterval = setInterval(() => { if (heroVisible && !document.hidden) nextSlide(); }, HERO_AUTOPLAY_MS);
}
function resetHeroAutoplay() { if (heroSlideCount > 1) startHeroAutoplay(); }

function initHeroCarousel() {
  heroPrevBtn.addEventListener('click', prevSlide);
  heroNextBtn.addEventListener('click', nextSlide);
  heroDots.addEventListener('click', (e) => {
    if (e.target.classList.contains('hero__dot')) {
      currentHeroSlide = Array.from(heroDots.children).indexOf(e.target);
      updateHeroCarousel();
    }
  });
  // gestos táctiles
  const hero = $('heroCarousel');
  let sx = 0, sy = 0;
  hero.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  hero.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? nextSlide : prevSlide)();
  }, { passive: true });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { heroVisible = es[0].isIntersecting; }, { threshold: 0.2 }).observe(hero);
  return renderHeroSlides();
}

function scrollToCatalog() {
  const el = $('catalogo');
  setTimeout(() => el && el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }), 80);
}

/* =========================================================
   CARRUSELES (motor compartido)
   Scroll nativo + snap (táctil), arrastre con mouse, flechas, pausa,
   autoplay solo cuando es visible y el usuario no interactúa.
   ========================================================= */
function bindCarousel(root, opts) {
  opts = opts || {};
  if (root.__car) return root.__car;
  const track = root.querySelector('.car-track');
  const prev = root.querySelector('[data-car-prev]');
  const next = root.querySelector('[data-car-next]');
  const pauseBtn = root.querySelector('[data-car-pause]');
  const interval = opts.interval || CAROUSEL_AUTOPLAY_MS;
  let userPaused = reduceMotion, hoverPaused = false, visible = false, timer = null;

  const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
  const stepPx = () => Math.max(120, Math.round(track.clientWidth * 0.8));
  function go(dir) {
    const behavior = reduceMotion ? 'auto' : 'smooth';
    if (dir > 0 && atEnd()) track.scrollTo({ left: 0, behavior });
    else if (dir < 0 && track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth, behavior });
    else track.scrollBy({ left: dir * stepPx(), behavior });
  }
  function syncPauseBtn() {
    if (!pauseBtn) return;
    pauseBtn.setAttribute('aria-pressed', userPaused);
    pauseBtn.setAttribute('aria-label', userPaused ? 'Reanudar movimiento automático' : 'Pausar movimiento automático');
    pauseBtn.textContent = userPaused ? '▶' : '❚❚';
  }
  function tick() {
    if (!root.isConnected) { stop(); return; }
    if (userPaused || hoverPaused || !visible || document.hidden) return;
    go(1);
  }
  function start() { if (!timer && root.isConnected) timer = setInterval(tick, interval); }
  function stop() { clearInterval(timer); timer = null; }

  prev && prev.addEventListener('click', () => go(-1));
  next && next.addEventListener('click', () => go(1));
  pauseBtn && pauseBtn.addEventListener('click', () => { userPaused = !userPaused; syncPauseBtn(); });

  // Pausa momentánea al interactuar
  let resumeT = null;
  const hold = () => { hoverPaused = true; clearTimeout(resumeT); };
  const release = (delay) => { clearTimeout(resumeT); resumeT = setTimeout(() => { hoverPaused = false; }, delay || 0); };
  root.addEventListener('mouseenter', hold);
  root.addEventListener('mouseleave', () => release(0));
  root.addEventListener('focusin', hold);
  root.addEventListener('focusout', () => release(0));
  root.addEventListener('touchstart', hold, { passive: true });
  root.addEventListener('touchend', () => release(4000), { passive: true });

  // Arrastre con mouse (el táctil ya desplaza de forma nativa)
  let down = false, moved = false, startX = 0, startLeft = 0, pid = null;
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    down = true; moved = false; startX = e.clientX; startLeft = track.scrollLeft; pid = e.pointerId;
  });
  track.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) > 6) { moved = true; track.classList.add('is-dragging'); try { track.setPointerCapture(pid); } catch (er) {} }
    if (moved) track.scrollLeft = startLeft - dx;
  });
  const endDrag = () => { if (!down) return; down = false; track.classList.remove('is-dragging'); };
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);
  track.addEventListener('lostpointercapture', endDrag);
  track.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  track.addEventListener('dragstart', (e) => e.preventDefault());

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: 0.15 }).observe(root);
  } else visible = true;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && root.isConnected) start(); });
  syncPauseBtn();
  start();
  return (root.__car = { go, stop });
}

// Tarjeta compacta para los carruseles (misma ventana de producto y mismo carrito)
function carCard(p, i, opts) {
  opts = opts || {};
  const card = document.createElement('div');
  card.className = 'novCard';
  card.style.animationDelay = `${Math.min(i, 8) * 50}ms`;
  const sold = info(p).sold;
  if (sold) card.classList.add('is-soldout');
  const d = info(p).disc, l = labelInfo(p);
  const tagText = opts.tag || (d ? `-${d.pct}%` : (l ? l.text : ''));
  card.innerHTML = `
    <div class="novCard__img">
      <img src="${escapeHTML(thumbOf(p.imagen))}" data-full="${escapeHTML(p.imagen)}" alt="${escapeHTML(p.nombre)}" loading="lazy" decoding="async" width="210" height="210">
      ${tagText ? `<span class="novCard__tag">${escapeHTML(tagText)}</span>` : ''}
    </div>
    <div class="novCard__body">
      <div class="novCard__name">${escapeHTML(pretty(p.nombre))}</div>
      ${window.CarlandResenas ? window.CarlandResenas.mini(p) : ''}
      <div class="novCard__price">${money(p.precio)}${d ? ` <s class="product__oldPrice">${money(d.old)}</s>` : ''}</div>
      <div class="novCard__row">
        <button type="button" class="novCard__btn novCard__btn--view">Ver</button>
        <button type="button" class="novCard__btn novCard__btn--add" aria-label="Agregar ${escapeHTML(p.nombre)} al carrito">${sold ? 'AGOTADO' : '🛒 Agregar'}</button>
      </div>
    </div>`;
  card.querySelector('.novCard__btn--view').addEventListener('click', (e) => { e.stopPropagation(); openProductModal(p); });
  const add = card.querySelector('.novCard__btn--add');
  if (sold) add.disabled = true;
  else add.addEventListener('click', (e) => { e.stopPropagation(); addToCart(p); flashButton(add, '🛒 Agregar'); });
  card.addEventListener('click', () => openProductModal(p));
  return card;
}
function flashButton(btn, label) {
  btn.classList.add('is-added'); btn.textContent = '✓ Agregado';
  setTimeout(() => { btn.classList.remove('is-added'); btn.textContent = label; }, 1100);
}

/* ---------- NOVEDADES (doble fila, siempre desde el catálogo) ---------- */
const NOV_COUNT = 20, NOV_POOL = 32, NOV_FIXED = 6, NOV_STORE_KEY = 'carland_novedades_ultimas';
function novSelect() {
  let ranked = recencyRank(inStock(catalog));
  if (!ranked.length) return [];
  const fixed = ranked.slice(0, NOV_FIXED);                 // los más recientes siempre aparecen
  let pool = ranked.slice(NOV_FIXED, NOV_POOL);
  let last = [];
  try { last = JSON.parse(localStorage.getItem(NOV_STORE_KEY)) || []; } catch (e) {}
  const fresh = pool.filter(p => !last.includes(p.nombre));
  if (fresh.length >= NOV_COUNT - NOV_FIXED) pool = fresh;  // rotar lo que se vio en la visita anterior
  const picked = [...fixed, ...shuffleArray(pool).slice(0, NOV_COUNT - fixed.length)];
  try { localStorage.setItem(NOV_STORE_KEY, JSON.stringify(picked.map(p => p.nombre))); } catch (e) {}
  return picked;
}
function initNovedades() {
  const section = $('novedades'), track = $('novTrack');
  if (!section || !track) return;
  const items = novSelect();
  track.innerHTML = '';
  if (!items.length) { section.hidden = true; return; }
  section.hidden = false;
  track.classList.toggle('car-track--2row', items.length >= 6);
  items.forEach((p, i) => track.appendChild(carCard(p, i, { tag: 'NUEVO' })));
  track.scrollLeft = 0;
  bindCarousel(section);
}

/* ---------- Carruseles de descubrimiento entre filas del catálogo ---------- */
const RE = {
  deportivos: /lamborghini|lambo|ferrari|porsche|mclaren|alfa|\bf1\b|f1-|\bsto\b|aston|redbull|mercedes|alphine|delorean|dodge charger|rolls/,
  clasicos: /clasic|chevy|taxi|1969|mototaxi|delorean|land cruiser 70|22r|harley|plymouth/,
  camionetas: /toyota|tacoma|tundra|hilux|prado|land cruiser|lc300|lx570|bronco|ranger|raptor|jeep|jimny|cybertruck/,
  motoDep: /r1\b|h2r|hayabusa|s1000|duke|ninja|cbr/,
  motoCross: /cross|croos|vstrom|cb400|adventure|enduro/,
  cabezales: /cabezal|cabesal|tractomula|freightliner|\bmack\b/,
  trailers: /trailer|plataforma|pipa|rastra|tractomula/,
  maquinaria: /volqueta|escabadora|escavadora|maquinaria|aplanadora|cargadora|bus escolar/,
  rcCamionetas: /toyota|land cruiser|jeep|4x4|baja|camion|mcqueen|mario|freight/,
  rcMaquinaria: /escabadora|escavadora|maquinaria|aplanadora|volqueta|bus/
};
const T = {
  nuevos: (scope, title, sub) => ({ title: title || 'Recién llegados', sub: sub || 'Lo último que se sumó al catálogo', scope, sort: 'recent', match: () => true }),
  ofertas: (scope, title) => ({ title: title || 'Ofertas que no duran', sub: 'Precios especiales en modelos seleccionados', scope, sort: 'sale', match: p => info(p).sale }),
  premium: (scope, title) => ({ title: title || 'Premium', sub: 'Piezas de mayor categoría del catálogo', scope, sort: 'price', match: p => Number(p.precio) >= 1500 }),
  k: (scope, title, sub, re) => ({ title, sub, scope, match: p => re.test(info(p).name) || re.test(normText(p.marca)) })
};
const inCat = (cat) => (p) => info(p).cat === cat && !info(p).rc;
const isCat = (cat) => (p) => info(p).cat === cat;
function themesFor(cat) {
  const autos = (p) => info(p).cat === 'Autos' && !info(p).rc;
  const all = () => true;
  switch (cat) {
    case 'Autos': return [
      T.k(autos, 'Deportivos', 'Velocidad, diseño y presencia', RE.deportivos),
      T.k(autos, 'Clásicos', 'Modelos con historia', RE.clasicos),
      T.k(autos, 'Camionetas y 4x4', 'Toyota, Ford, Jeep y más', RE.camionetas),
      T.nuevos(autos, 'Novedades en autos'), T.ofertas(autos, 'Ofertas en autos'), T.premium(autos)];
    case 'Control Remoto': return [
      T.k(p => info(p).rc, 'Camionetas RC', 'Para manejar de verdad', RE.rcCamionetas),
      T.k(p => info(p).rc, 'Maquinaria y más RC', 'Excavadoras, buses y especiales', RE.rcMaquinaria),
      T.nuevos(p => info(p).rc, 'Novedades RC'), T.ofertas(p => info(p).rc, 'Ofertas en control remoto'), T.premium(p => info(p).rc, 'Premium RC')];
    case 'Motocicletas': return [
      T.k(isCat('Motocicletas'), 'Deportivas', 'Pura velocidad en escala', RE.motoDep),
      T.k(isCat('Motocicletas'), 'Cross y aventura', 'Para todo terreno', RE.motoCross),
      T.nuevos(isCat('Motocicletas'), 'Novedades en motos'), T.ofertas(isCat('Motocicletas'), 'Ofertas en motos'), T.premium(isCat('Motocicletas'))];
    case 'Rastras': return [
      T.k(isCat('Rastras'), 'Cabezales', 'Los reyes de la carretera', RE.cabezales),
      T.k(isCat('Rastras'), 'Rastras y tráileres', 'Carga y transporte en escala', RE.trailers),
      T.k(all, 'Volquetas y maquinaria', 'Trabajo pesado', RE.maquinaria),
      T.nuevos(isCat('Rastras'), 'Novedades en rastras')];
    case 'Novedades': return [
      T.nuevos(autos, 'Autos recién llegados'), T.nuevos(isCat('Motocicletas'), 'Motos recién llegadas'),
      T.nuevos(p => info(p).rc, 'Control remoto recién llegado'), T.nuevos(isCat('Rastras'), 'Rastras recién llegadas')];
    case 'Ofertas': return [
      T.ofertas(autos, 'Ofertas en autos'), T.ofertas(isCat('Motocicletas'), 'Ofertas en motos'),
      T.ofertas(p => info(p).rc, 'Ofertas en control remoto'), T.ofertas(isCat('Rastras'), 'Ofertas en rastras')];
    case 'Todos': return [
      T.nuevos(all, 'Recién llegados'),
      T.k(autos, 'Deportivos', 'Velocidad, diseño y presencia', RE.deportivos),
      T.k(p => info(p).rc, 'Control remoto', 'Camionetas y vehículos RC', /./),
      T.k(isCat('Motocicletas'), 'Motocicletas', 'Deportivas y de colección', /./),
      T.k(isCat('Rastras'), 'Rastras y tráileres', 'Cabezales y unidades especiales', /./),
      T.ofertas(all, 'Ofertas que no duran'), T.premium(all)];
    default: return [
      T.nuevos(isCat(cat), `Novedades en ${cat}`), T.ofertas(isCat(cat), `Ofertas en ${cat}`), T.premium(isCat(cat), `Premium en ${cat}`)];
  }
}

const DISC_MIN = 4, DISC_MAX_ITEMS = 12, DISC_MAX_BLOCKS = 8;
function pickDiscoveryItems(theme, usedPrev) {
  let pool = inStock(catalog.filter(p => theme.scope(p) && theme.match(p)));
  if (theme.sort === 'recent') pool = recencyRank(pool);
  else if (theme.sort === 'sale') pool = pool.sort((a, b) => ((info(b).disc ? info(b).disc.pct : 0) - (info(a).disc ? info(a).disc.pct : 0)));
  else if (theme.sort === 'price') pool = pool.sort((a, b) => Number(b.precio) - Number(a.precio));
  else pool = shuffleArray(pool);
  const fresh = pool.filter(p => !usedPrev.has(productKey(p)));      // no repetir el carrusel anterior si hay alternativas
  const use = fresh.length >= DISC_MIN ? fresh : pool;
  const picked = theme.sort ? use.slice(0, 40) : use;
  return (theme.sort === 'recent' || theme.sort === 'sale' || theme.sort === 'price' ? shuffleArray(picked.slice(0, 18)) : picked).slice(0, DISC_MAX_ITEMS);
}

function makeDiscoveryBlock(theme, items, n) {
  const sec = document.createElement('section');
  sec.className = 'disc';
  sec.setAttribute('aria-roledescription', 'carrusel');
  sec.setAttribute('aria-label', theme.title);
  sec.innerHTML = `
    <div class="disc__head">
      <div><span class="section__eyebrow">DESCUBRE</span><h3>${escapeHTML(theme.title)}</h3>${theme.sub ? `<p>${escapeHTML(theme.sub)}</p>` : ''}</div>
      <div class="car-nav">
        <button type="button" class="car-nav__btn" data-car-pause aria-pressed="false">❚❚</button>
        <button type="button" class="car-nav__btn" data-car-prev aria-label="Anterior">‹</button>
        <button type="button" class="car-nav__btn" data-car-next aria-label="Siguiente">›</button>
      </div>
    </div>
    <div class="car-track" tabindex="0"></div>`;
  const track = sec.querySelector('.car-track');
  items.forEach((p, i) => track.appendChild(carCard(p, i)));
  bindCarousel(sec, { interval: CAROUSEL_AUTOPLAY_MS + (n % 3) * 700 });   // desfasados para no moverse todos a la vez
  return sec;
}

/* =========================================================
   CATÁLOGO: filtros, búsqueda y render con carruseles intercalados
   ========================================================= */
function renderFilterButtons() {
  filtersContainer.innerHTML = '';
  const counts = new Map();
  catalog.forEach(p => { const c = info(p).cat; counts.set(c, (counts.get(c) || 0) + 1); });
  const special = ['Novedades', 'Ofertas'];
  const known = CATEGORY_ORDER.filter(c => c !== 'Todos' && !special.includes(c) && counts.has(c));
  const extras = [...counts.keys()].filter(c => !CATEGORY_ORDER.includes(c));
  const cats = ['Todos', ...known, ...extras];
  if (catalog.some(p => info(p).novel)) cats.push('Novedades');
  if (catalog.some(p => info(p).sale)) cats.push('Ofertas');
  cats.push('Favoritos');
  if (!cats.includes(currentCategory)) currentCategory = 'Todos';
  cats.forEach(category => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.cat = category;
    btn.className = `filter-btn ${category === currentCategory ? 'active' : ''}`;
    btn.textContent = category === 'Favoritos' ? '♥ Favoritos' : category;
    btn.setAttribute('aria-pressed', category === currentCategory);
    btn.addEventListener('click', () => filterByCategory(category));
    filtersContainer.appendChild(btn);
  });
}

function filterByCategory(category) {
  currentCategory = category;
  currentSearch = '';
  searchInput.value = '';
  document.querySelectorAll('.filter-btn').forEach(btn => {
    const on = btn.dataset.cat === category;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on);
  });
  filterAndRenderProducts();
}

function filterAndRenderProducts() {
  const q = normText(currentSearch).replace('/', ':');
  let found = null;
  const base = allProducts.filter(p => matchesCategory(p, currentCategory));
  if (q && window.CarlandBuscar) { try { found = window.CarlandBuscar.run(base, currentSearch); } catch (e) { found = null; } }
  renderedProducts = found ? found.list : base.filter(p => !q || info(p).haystack.includes(q));
  if (window.CarlandBuscar) { try { window.CarlandBuscar.note(found, currentSearch); } catch (e) {} }
  if (currentSort) renderedProducts.sort((a, b) => (info(a).sold - info(b).sold) || (currentSort === 'asc' ? a.precio - b.precio : b.precio - a.precio));
  emptyMessage.textContent = currentCategory === 'Favoritos' && !currentSearch
    ? 'Aún no tienes favoritos. Toca el ♡ en un producto para guardarlo aquí.'
    : 'No encontramos productos con esa búsqueda. Prueba con otro nombre, marca o categoría.';
  renderProducts();
}

function gridColumns() {
  const cols = getComputedStyle(grid).gridTemplateColumns;
  const n = cols && cols !== 'none' ? cols.trim().split(/\s+/).length : 0;
  return n || 2;
}
let lastCols = 0;

function renderProducts() {
  grid.innerHTML = '';
  emptyMessage.setAttribute('hidden', '');
  if (renderedProducts.length === 0) { emptyMessage.removeAttribute('hidden'); return; }
  const cols = lastCols = gridColumns();
  const perBlock = cols * (cols <= 2 ? 4 : 3);                 // cada 3–4 filas
  const themes = currentSearch || currentSort || currentCategory === 'Favoritos' ? [] : themesFor(currentCategory);
  let used = new Set(), themeIdx = 0, blocks = 0, misses = 0;
  const frag = document.createDocumentFragment();
  renderedProducts.forEach((product, index) => {
    frag.appendChild(createProductCard(product, index));
    if (themes.length && (index + 1) % perBlock === 0 && index + 1 < renderedProducts.length && blocks < DISC_MAX_BLOCKS) {
      for (let tries = 0; tries < themes.length; tries++) {      // siguiente tema con contenido suficiente
        const theme = themes[themeIdx++ % themes.length];
        const items = pickDiscoveryItems(theme, used);
        if (items.length >= DISC_MIN) {
          frag.appendChild(makeDiscoveryBlock(theme, items, blocks++));
          used = new Set(items.map(productKey));
          break;
        }
      }
    }
  });
  grid.appendChild(frag);
}

function createProductCard(product, index) {
  const card = document.createElement('div');
  card.className = 'product';
  card.style.animationDelay = `${Math.min(index, 12) * 30 + 40}ms`;
  const sold = info(product).sold;
  card.innerHTML = `
    <div class="product__image">
      <div class="product__imageInner">
        <img src="${escapeHTML(thumbOf(product.imagen))}" data-full="${escapeHTML(product.imagen)}" alt="${escapeHTML(product.nombre)}" loading="lazy" decoding="async" width="300" height="300">
      </div>
      ${badgesHTML(product)}
      ${photosOf(product).length > 1 ? `<span class="product__photos" aria-label="${photosOf(product).length} fotos">📷 ${photosOf(product).length}</span>` : ''}
    </div>
    <div class="product__content">
      <div class="product__name">${escapeHTML(pretty(product.nombre))}</div>
      ${window.CarlandResenas ? window.CarlandResenas.mini(product) : ''}
      <div class="product__brand">${escapeHTML(brandText(product))}</div>
      <div class="product__specs">
        <span class="product__spec">${escapeHTML(product.escala)}</span>
        <span class="product__spec">${escapeHTML(product.estado)}</span>
      </div>
      ${priceHTML(product)}
      <div class="product__footer">
        <button type="button" class="product__addBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
          Carrito
        </button>
        <button type="button" class="product__buyBtn">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-7.403h-.004a9.87 9.87 0 00-4.935 1.195c-1.516.742-2.795 1.788-3.656 3.094-1.786 2.885-.788 6.781 2.097 8.567 1.516.935 3.277 1.429 5.083 1.429 1.393 0 2.777-.29 4.1-.876l.633.161a9.574 9.574 0 001.657-.892c.845-.583 1.598-1.326 2.228-2.2 1.786-2.885.788-6.781-2.097-8.567-2.886-1.786-6.781-.788-8.568 2.097z"/></svg>
          Comprar
        </button>
      </div>
    </div>`;
  const fav = document.createElement('button');
  fav.type = 'button';
  fav.className = 'product__fav';
  fav.dataset.fav = product.imagen;
  fav.textContent = isFav(product) ? '♥' : '♡';
  fav.setAttribute('aria-label', 'Guardar en favoritos');
  fav.setAttribute('aria-pressed', isFav(product));
  fav.addEventListener('click', (e) => { e.stopPropagation(); toggleFav(product); });
  card.querySelector('.product__image').appendChild(fav);
  const addBtn = card.querySelector('.product__addBtn');
  const buyBtn = card.querySelector('.product__buyBtn');
  if (sold) {
    card.classList.add('is-soldout');
    [addBtn, buyBtn].forEach(b => { b.disabled = true; b.textContent = 'Agotado'; });
  } else {
    addBtn.addEventListener('click', (e) => { e.stopPropagation(); addToCart(product); });
    buyBtn.addEventListener('click', (e) => { e.stopPropagation(); buyNowWhatsApp(product); });
  }
  card.addEventListener('click', () => openProductModal(product));
  return card;
}

/* ---------- Ofertas especiales (sección inferior) ---------- */
function renderOfertasPreview() {
  const box = $('ofertasPreview');
  if (!box) return;
  box.innerHTML = '';
  const list = inStock(catalog.filter(p => info(p).sale))
    .sort((a, b) => ((info(b).disc ? info(b).disc.pct : 0) - (info(a).disc ? info(a).disc.pct : 0)));
  list.slice(0, 6).forEach((p, i) => box.appendChild(createProductCard(p, i)));
  box.hidden = !list.length;
}

/* =========================================================
   VENTANA DE PRODUCTO (sin cambios respecto a v6)
   ========================================================= */
function createProductModal() {
  if (document.getElementById('productModal')) return;
  const modal = document.createElement('div');
  modal.id = 'productModal';
  modal.className = 'product-modal';
  modal.setAttribute('aria-hidden', 'true');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'productModalName');
  modal.innerHTML = `
    <div class="product-modal__overlay" id="productModalOverlay"></div>
    <div class="product-modal__content">
      <button class="product-modal__close" id="productModalClose" aria-label="Cerrar"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      <div class="product-modal__body">
        <div class="pm-gallery">
          <div class="product-modal__image" id="productModalImage">
            <div class="pm-track" id="pmTrack" tabindex="0" aria-label="Fotos del producto"></div>
            <button type="button" class="pm-arrow pm-arrow--prev" id="pmPrev" aria-label="Foto anterior">‹</button>
            <button type="button" class="pm-arrow pm-arrow--next" id="pmNext" aria-label="Foto siguiente">›</button>
            <span class="pm-count" id="pmCount"></span>
          </div>
          <div class="pm-thumbs" id="pmThumbs"></div>
        </div>
        <div class="product-modal__details">
          <div class="product-modal__label" id="productModalLabel"></div>
          <h2 class="product-modal__name" id="productModalName"></h2>
          <p class="product-modal__brand" id="productModalBrand"></p>
          <div class="product-modal__price"><span class="price-label">Precio</span><span class="price-value" id="productModalPrice">L. 0</span></div>
          <div class="product-modal__specs">
            <div class="spec-item"><span class="spec-label">Categoría</span><span class="spec-value" id="productModalCategory"></span></div>
            <div class="spec-item" id="productModalScaleItem"><span class="spec-label">Escala</span><span class="spec-value" id="productModalScale"></span></div>
            <div class="spec-item"><span class="spec-label">Estado</span><span class="spec-value" id="productModalStatus"></span></div>
            <div class="spec-item" id="productModalStockItem" hidden><span class="spec-label">Unidades</span><span class="spec-value" id="productModalStock"></span></div>
          </div>
          <p class="product-modal__desc" id="productModalDesc" hidden></p>
          <div class="product-modal__buy">
            <a class="pm-notify" id="pmNotify" target="_blank" rel="noopener" hidden>🔔 Avísame cuando vuelva</a>
            <div class="product-modal__buttons">
              <button class="product-modal__addBtn" id="productModalAddBtn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>Agregar al carrito
              </button>
              <button class="product-modal__buyBtn" id="productModalBuyBtn">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>Comprar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      </div>
      <section class="pm-similar" id="pmSimilar" aria-labelledby="pmSimilarTitle">
        <h3 id="pmSimilarTitle">Productos similares</h3>
        <div class="pm-similar__grid" id="pmSimilarGrid"></div>
      </section>
    </div>
  `;
  document.body.appendChild(modal);
  setupGallery();
  const productModalClose = document.getElementById('productModalClose');
  const productModalOverlay = document.getElementById('productModalOverlay');
  const productModalAddBtn = document.getElementById('productModalAddBtn');
  const productModalBuyBtn = document.getElementById('productModalBuyBtn');
  productModalClose.addEventListener('click', closeProductModal);
  productModalOverlay.addEventListener('click', closeProductModal);
  productModalAddBtn.addEventListener('click', () => {
    if (selectedProduct) {
      addToCart(selectedProduct);
      setTimeout(closeProductModal, 600);
    }
  });
  productModalBuyBtn.addEventListener('click', () => {
    if (selectedProduct) {
      buyNowWhatsApp(selectedProduct);
    }
  });
}

/* ---------- galería de la ventana de producto + foto a pantalla completa ---------- */
function trackIndex(t) { return t.clientWidth ? Math.round(t.scrollLeft / t.clientWidth) : 0; }
function trackGo(t, i, smooth) {
  const n = t.children.length;
  if (n) t.scrollTo({ left: ((i + n) % n) * t.clientWidth, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
}
function syncGallery() {
  const t = $('pmTrack'), n = t.children.length, i = Math.min(trackIndex(t), n - 1);
  $('pmCount').textContent = `${i + 1} / ${n}`;
  $('pmCount').hidden = $('pmPrev').hidden = $('pmNext').hidden = $('pmThumbs').hidden = n < 2;
  Array.from($('pmThumbs').children).forEach((b, k) => {
    b.classList.toggle('active', k === i);
    b.setAttribute('aria-current', k === i);
    if (k === i) $('pmThumbs').scrollTo({ left: b.offsetLeft - ($('pmThumbs').clientWidth - b.clientWidth) / 2 });
  });
}
function renderGallery(p) {
  const list = photosOf(p), t = $('pmTrack'), thumbs = $('pmThumbs');
  t.innerHTML = list.map((src, i) => `<div class="pm-slide"><img ${i === 0 ? 'id="productModalImg" ' : ''}src="${escapeHTML(src)}" alt="${escapeHTML(p.nombre)}${list.length > 1 ? `, foto ${i + 1} de ${list.length}` : ''}" ${i ? 'loading="lazy"' : ''} decoding="async"></div>`).join('');
  thumbs.innerHTML = list.map((src, i) => `<button type="button" class="pm-thumb" aria-label="Ver foto ${i + 1}"><img src="${escapeHTML(src)}" alt="" loading="lazy"></button>`).join('');
  t.scrollLeft = 0;
  syncGallery();
}
function setupGallery() {
  const t = $('pmTrack');
  t.addEventListener('scroll', syncGallery, { passive: true });
  $('pmPrev').addEventListener('click', () => trackGo(t, trackIndex(t) - 1, true));
  $('pmNext').addEventListener('click', () => trackGo(t, trackIndex(t) + 1, true));
  $('pmThumbs').addEventListener('click', (e) => {
    const b = e.target.closest('.pm-thumb');
    if (b) trackGo(t, Array.from($('pmThumbs').children).indexOf(b), true);
  });

  const zoom = document.createElement('div');
  zoom.id = 'pmZoom';
  zoom.className = 'pm-zoom';
  zoom.hidden = true;
  zoom.setAttribute('role', 'dialog');
  zoom.setAttribute('aria-modal', 'true');
  zoom.setAttribute('aria-label', 'Foto ampliada');
  zoom.innerHTML = `<div class="pm-track" id="pmZoomTrack"></div>
    <button type="button" class="pm-zoom__close" aria-label="Cerrar foto">✕</button>
    <button type="button" class="pm-arrow pm-arrow--prev" aria-label="Foto anterior">‹</button>
    <button type="button" class="pm-arrow pm-arrow--next" aria-label="Foto siguiente">›</button>
    <span class="pm-zoom__hint">Toca la foto para acercarla</span>`;
  document.body.appendChild(zoom);
  const zt = zoom.querySelector('.pm-track');
  const [close, zPrev, zNext] = zoom.querySelectorAll('button');
  const unzoom = () => zt.querySelectorAll('.pm-slide').forEach(s => { s.classList.remove('is-zoomed'); s.scrollTo(0, 0); });
  const hide = () => { zoom.hidden = true; trackGo(t, trackIndex(zt), false); };
  close.addEventListener('click', hide);
  zPrev.addEventListener('click', () => { unzoom(); trackGo(zt, trackIndex(zt) - 1, true); });
  zNext.addEventListener('click', () => { unzoom(); trackGo(zt, trackIndex(zt) + 1, true); });
  zt.addEventListener('click', (e) => {
    const slide = e.target.closest('.pm-slide');
    if (!slide) return;
    const r = slide.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    const on = !slide.classList.contains('is-zoomed');
    unzoom();
    if (on) {
      slide.classList.add('is-zoomed');
      slide.scrollTo((slide.scrollWidth - slide.clientWidth) * fx, (slide.scrollHeight - slide.clientHeight) * fy);
    }
  });
  t.addEventListener('click', () => {
    const i = trackIndex(t);
    zt.innerHTML = Array.from(t.querySelectorAll('img')).map(im => `<div class="pm-slide"><img src="${escapeHTML(im.getAttribute('src'))}" alt="${escapeHTML(im.alt)}"></div>`).join('');
    zPrev.hidden = zNext.hidden = zt.children.length < 2;
    zoom.hidden = false;
    trackGo(zt, i, false);
    close.focus({ preventScroll: true });
  });
  // Teclado (en captura: Escape cierra primero la foto ampliada)
  document.addEventListener('keydown', (e) => {
    const modal = $('productModal');
    if (!modal.classList.contains('active')) return;
    const track = zoom.hidden ? t : zt;
    if (e.key === 'ArrowRight') trackGo(track, trackIndex(track) + 1, true);
    else if (e.key === 'ArrowLeft') trackGo(track, trackIndex(track) - 1, true);
    else if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      if (!zoom.hidden) hide(); else closeProductModal();
    }
  }, true);
}

/* ---------- productos similares ---------- */
const SIMILAR_MAX = 8;
const SIMILAR_SKIP = new Set(['hot', 'wheels', 'hotwells', 'escala', 'color', 'para', 'con', 'the', '2025', '2026']);
function nameWords(p) { return new Set(info(p).name.split(/[^a-z0-9]+/).filter(w => w.length > 2 && !SIMILAR_SKIP.has(w))); }
function similarProducts(p) {
  const me = info(p), words = nameWords(p), brand = normText(p.marca), price = Number(p.precio) || 0;
  return inStock(catalog)
    .filter(o => !sameProduct(o, p) && !isGiftProduct(o))
    .map(o => {
      const i = info(o), other = Number(o.precio) || 0;
      let score = 0;
      if (i.cat === me.cat) score += 40;
      if (i.rc === me.rc) score += 20;
      if (p.escala && o.escala === p.escala) score += 12;
      if (brand && brand !== 'generic' && normText(o.marca) === brand) score += 8;
      nameWords(o).forEach(w => { if (words.has(w)) score += 10; });
      if (price && other) score += 15 * Math.min(price, other) / Math.max(price, other);
      return { o, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, SIMILAR_MAX)
    .map(x => x.o);
}
function renderSimilar(p) {
  const items = similarProducts(p), grid = $('pmSimilarGrid');
  $('pmSimilar').hidden = !items.length;
  grid.innerHTML = '';
  items.forEach((o, i) => grid.appendChild(carCard(o, i)));
}

function openProductModal(product) {
  selectedProduct = product;
  const modal = document.getElementById('productModal');
  document.getElementById('productModalName').textContent = pretty(product.nombre);
  document.getElementById('productModalBrand').textContent = brandText(product);
  document.getElementById('productModalCategory').textContent = product.categoria;
  document.getElementById('productModalScale').textContent = product.escala;
  document.getElementById('productModalStatus').textContent = product.estado;
  document.getElementById('productModalStatus').dataset.state = product.estado === 'Agotado' ? 'out' : 'ok';
  document.getElementById('productModalScaleItem').hidden = !product.escala;
  // Opcionales: descripción y unidades (solo se muestran si el producto las trae)
  const descTxt = String(product.descripcion || product.descripción || '').trim();
  const descEl = document.getElementById('productModalDesc');
  descEl.textContent = descTxt; descEl.hidden = !descTxt;
  const unitsRaw = product.unidades ?? product.stock ?? product.existencias;
  const unitsN = (unitsRaw === '' || unitsRaw == null) ? NaN : Number(unitsRaw);
  const stockItem = document.getElementById('productModalStockItem');
  const showUnits = Number.isFinite(unitsN) && unitsN > 0 && product.estado !== 'Agotado';
  stockItem.hidden = !showUnits;
  if (showUnits) document.getElementById('productModalStock').textContent = unitsN === 1 ? 'Última unidad' : unitsN + ' disponibles';
  const modalPrice = document.getElementById('productModalPrice');
  const disc = discountInfo(product);
  modalPrice.innerHTML = disc
    ? `${money(product.precio)} <s class="product__oldPrice">${money(disc.old)}</s> <em class="product__discountInline">-${disc.pct}%</em>`
    : money(product.precio);
  const labelEl = document.getElementById('productModalLabel');
  const modalLabel = labelInfo(product);
  if (modalLabel) {
    labelEl.textContent = modalLabel.text;
    labelEl.style.display = 'inline-block';
  } else {
    labelEl.style.display = 'none';
  }
  const soldOut = product.estado === 'Agotado';
  ['productModalAddBtn', 'productModalBuyBtn'].forEach(id => { document.getElementById(id).disabled = soldOut; document.getElementById(id).style.opacity = soldOut ? '.45' : ''; });
  const notify = $('pmNotify');
  notify.hidden = !soldOut;
  notify.href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hola, avísenme cuando vuelva: ${pretty(product.nombre)}`)}`;
  renderSimilar(product);
  if (window.CarlandResenas) window.CarlandResenas.show(product);
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  renderGallery(product);                                   // con la ventana visible, para medir bien
  modal.querySelector('.product-modal__content').scrollTop = 0;
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* =========================================================
   CARRITO (misma lógica v6: envío, regalo y totales)
   ========================================================= */
function isGiftProduct(p) {
  const n = ((p && p.nombre) || '').toLowerCase();
  return n.includes('papel') && n.includes('regalo');
}
function getGiftCatalog() {
  return (Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS : []).find(isGiftProduct) || null;
}

// Estado de compra: modalidad de entrega y papel de regalo (cuando no existe en el catálogo)
let checkoutState = { delivery: 'domicilio', gift: false };
try {
  const saved = JSON.parse(localStorage.getItem('carland_checkout'));
  if (saved && ['domicilio', 'tienda'].includes(saved.delivery)) checkoutState.delivery = saved.delivery;
  if (saved && saved.gift === true) checkoutState.gift = true;
} catch (e) {}
function saveCheckoutState() { try { localStorage.setItem('carland_checkout', JSON.stringify(checkoutState)); } catch (e) {} }
function saveCart() { try { localStorage.setItem('carland_cart', JSON.stringify(cart)); } catch (e) {} }

// Sincroniza el carrito con el catálogo real: cantidades válidas, precios actuales,
// sin duplicados, y fuera lo eliminado o agotado.
function syncCart(announce) {
  const list = Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS : [];
  const clean = [];
  let removed = 0, repriced = 0;
  cart.forEach(item => {
    if (!item || !item.imagen) return;
    const real = list.find(p => sameProduct(p, item));
    if (list.length && (!real || real.estado === 'Agotado')) { removed++; return; }
    const merged = Object.assign({}, item, real || {});
    if (real && Number(item.precio) !== Number(real.precio)) repriced++;
    let qty = Math.floor(Number(item.cantidad));
    if (!(qty >= 1)) qty = 1;
    qty = Math.min(qty, MAX_QTY);
    if (isGiftProduct(merged)) qty = 1;
    const dup = clean.find(c => sameProduct(c, merged));
    if (dup) dup.cantidad = Math.min(dup.cantidad + qty, MAX_QTY);
    else { merged.cantidad = qty; clean.push(merged); }
  });
  cart = clean;
  saveCart();
  if (announce) {
    if (removed) showToast(`Se quitó ${removed} producto${removed > 1 ? 's' : ''} del carrito que ya no está${removed > 1 ? 'n' : ''} disponible${removed > 1 ? 's' : ''}.`, { type: 'warn', ms: 5000 });
    if (repriced) showToast('Actualizamos los precios de tu carrito según el catálogo.', { ms: 4500 });
  }
}

function computeTotals() {
  const items = cart.filter(i => !isGiftProduct(i));
  const giftItems = cart.filter(isGiftProduct);
  const catalogGift = getGiftCatalog();
  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  let giftCost = giftItems.reduce((s, i) => s + i.precio * i.cantidad, 0);
  if (!catalogGift && checkoutState.gift) giftCost += GIFT_PRICE;   // nunca se cobra dos veces
  const giftOn = giftItems.length > 0 || (!catalogGift && checkoutState.gift);
  const freeShip = FREE_SHIPPING_MIN > 0 && subtotal >= FREE_SHIPPING_MIN;
  const shipping = items.length && checkoutState.delivery === 'domicilio' && !freeShip ? SHIPPING_COST : 0;
  return {
    items, giftItems, subtotal, giftCost, giftOn, shipping, freeShip,
    giftUnit: catalogGift ? Number(catalogGift.precio) : GIFT_PRICE,
    total: subtotal + shipping + giftCost
  };
}

function setDelivery(mode) {
  if (!['domicilio', 'tienda'].includes(mode)) return;
  checkoutState.delivery = mode;
  saveCheckoutState();
  updateCartUI();
}

function setGift(on) {
  const catalogGift = getGiftCatalog();
  if (catalogGift) {
    if (on && !cart.some(isGiftProduct)) addToCart(catalogGift, true);
    if (!on) cart = cart.filter(i => !isGiftProduct(i));
    checkoutState.gift = false;
  } else {
    checkoutState.gift = !!on;
  }
  saveCart();
  saveCheckoutState();
  updateCartUI();
}

function buyNowWhatsApp(product) {
  // Compra directa: pasa por el mismo proceso (datos de entrega, recibo y WhatsApp)
  if (!product || product.estado === 'Agotado') return;
  closeProductModal();
  if (!cart.some(i => sameProduct(i, product))) addToCart(product, true);
  closeCart();
  openCheckout();
}

function bumpCart() {
  [cartToggle, cartBadge].forEach(el => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); });
}

function addToCart(product, silent) {
  if (!product || product.estado === 'Agotado') return;
  const existing = cart.find(item => sameProduct(item, product));
  if (existing) {
    if (!isGiftProduct(existing)) existing.cantidad = Math.min(existing.cantidad + 1, MAX_QTY);  // el papel de regalo no se duplica
  } else {
    cart.push({ ...product, cantidad: 1 });
  }
  saveCart();
  updateCartUI();
  if (!silent) {
    bumpCart();
    showToast(`✓ Agregado: ${product.nombre}`, { action: { label: 'Ver carrito', run: openCart } });
  }
}

function removeFromCart(index) {
  cart.splice(index, 1);
  saveCart();
  updateCartUI();
}

function updateQuantity(index, change) {
  if (!cart[index]) return;
  const next = cart[index].cantidad + change;
  if (next <= 0) { removeFromCart(index); return; }
  cart[index].cantidad = isGiftProduct(cart[index]) ? 1 : Math.min(next, MAX_QTY);
  saveCart();
  updateCartUI();
}
window.updateQuantity = updateQuantity;
window.removeFromCart = removeFromCart;

function updateCartUI() {
  const units = cart.reduce((sum, item) => sum + item.cantidad, 0);
  cartBadge.textContent = units > 99 ? '99+' : units;
  cartBadge.hidden = units === 0;
  const countEl = $('cartCount');
  if (countEl) countEl.textContent = units ? `(${units})` : '';
  cartToggle.setAttribute('aria-label', `Abrir carrito de compras, ${units} unidad${units === 1 ? '' : 'es'}`);
  cartItemsContainer.innerHTML = '';
  const Tt = computeTotals();
  const empty = cart.length === 0;
  const options = $('cartOptions');
  if (options) options.hidden = empty;
  const summary = document.querySelector('.cart-summary');
  if (summary) summary.hidden = empty;
  if (empty) cartEmptyMsg.removeAttribute('hidden'); else cartEmptyMsg.setAttribute('hidden', '');

  cart.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'cart-item';
    row.dataset.index = index;
    row.innerHTML = `
      <img src="${escapeHTML(item.imagen)}" alt="${escapeHTML(item.nombre)}" class="cart-item__image" width="84" height="84" loading="lazy">
      <div class="cart-item__info">
        <div class="cart-item__name">${escapeHTML(pretty(item.nombre))}</div>
        <div class="cart-item__brand">${escapeHTML(brandText(item))}</div>
        <div class="cart-item__price">${money(item.precio)} c/u</div>
        <div class="cart-item__qty">
          <button type="button" data-act="dec" aria-label="Disminuir cantidad">−</button>
          <span aria-live="polite">${item.cantidad}</span>
          <button type="button" data-act="inc" aria-label="Aumentar cantidad"${item.cantidad >= MAX_QTY || isGiftProduct(item) ? ' disabled' : ''}>+</button>
        </div>
      </div>
      <div class="cart-item__side">
        <button type="button" class="cart-item__remove" data-act="rm" aria-label="Eliminar ${escapeHTML(item.nombre)}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
        <div class="cart-item__sub"><strong>${money(item.precio * item.cantidad)}</strong></div>
      </div>`;
    cartItemsContainer.appendChild(row);
  });

  if (cartSubtotal) cartSubtotal.textContent = money(Tt.subtotal);
  const setText = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
  setText('cartShipping', Tt.shipping ? money(Tt.shipping) : (empty ? money(0) : (Tt.freeShip ? 'L. 0 (gratis)' : 'L. 0 (retiro en tienda)')));
  const giftRow = $('cartGiftRow');
  if (giftRow) giftRow.hidden = !Tt.giftOn;
  setText('cartGiftAmount', money(Tt.giftCost));
  if (cartTotal) cartTotal.textContent = money(Tt.total);

  const giftCheck = $('cartGiftCheck');
  if (giftCheck) giftCheck.checked = Tt.giftOn;
  const giftPrice = $('cartGiftPrice');
  if (giftPrice) giftPrice.textContent = `+ ${money(Tt.giftUnit)}`;
  document.querySelectorAll('.cart-delivery__opt').forEach(btn => {
    const on = btn.dataset.delivery === checkoutState.delivery;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on);
  });
  // Barra de envío gratis: SOLO si hay una promoción real configurada (FREE_SHIPPING_MIN > 0)
  const bar = $('cartShipBar');
  if (bar) {
    const show = FREE_SHIPPING_MIN > 0 && !empty && checkoutState.delivery === 'domicilio';
    bar.hidden = !show;
    if (show) {
      const missing = Math.max(0, FREE_SHIPPING_MIN - Tt.subtotal);
      $('cartShipText').textContent = missing > 0 ? `Te faltan ${money(missing)} para envío gratis` : '¡Tienes envío gratis! 🎉';
      $('cartShipFill').style.width = Math.min(100, Math.round(Tt.subtotal / FREE_SHIPPING_MIN * 100)) + '%';
    }
  }
  if (cartCheckout) cartCheckout.disabled = Tt.items.length === 0;
  if (typeof window.refreshCheckout === 'function') window.refreshCheckout();
}

let cartOpener = null;
function openCart() {
  cartOpener = document.activeElement;
  cartModal.classList.add('active');
  cartModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  setTimeout(() => cartClose.focus({ preventScroll: true }), 50);
}
function closeCart() {
  cartModal.classList.remove('active');
  cartModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  if (cartOpener && cartOpener.focus && document.contains(cartOpener)) { try { cartOpener.focus({ preventScroll: true }); } catch (e) {} }
}
function clearCart() {
  if (confirm('¿Estás seguro de que deseas vaciar tu carrito?')) {
    cart = [];
    checkoutState.gift = false;
    saveCart();
    saveCheckoutState();
    updateCartUI();
  }
}
function checkoutCart() {
  if (computeTotals().items.length === 0) {
    showToast('Agrega al menos un producto a tu carrito', { type: 'warn' });
    return;
  }
  closeCart();
  openCheckout();
}

/* =========================================================
   EVENTOS GENERALES
   ========================================================= */
function setupEventListeners() {
  cartToggle.addEventListener('click', openCart);
  cartClose.addEventListener('click', closeCart);
  cartOverlay.addEventListener('click', closeCart);
  cartCheckout.addEventListener('click', checkoutCart);
  cartClear.addEventListener('click', clearCart);
  cartItemsContainer.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const row = b.closest('.cart-item');
    const index = row ? Number(row.dataset.index) : -1;
    if (index < 0) return;
    if (b.dataset.act === 'inc') updateQuantity(index, 1);
    else if (b.dataset.act === 'dec') updateQuantity(index, -1);
    else if (b.dataset.act === 'rm') removeFromCart(index);
  });
  const giftCheckEl = $('cartGiftCheck');
  if (giftCheckEl) giftCheckEl.addEventListener('change', (e) => setGift(e.target.checked));
  document.querySelectorAll('.cart-delivery__opt').forEach(btn => btn.addEventListener('click', () => setDelivery(btn.dataset.delivery)));

  let st = null;
  searchInput.addEventListener('input', (e) => {
    currentSearch = e.target.value;
    clearTimeout(st);
    st = setTimeout(filterAndRenderProducts, 120);
  });
  document.querySelectorAll('[data-category-jump]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      filterByCategory(e.currentTarget.dataset.categoryJump);
      scrollToCatalog();
    });
  });
  const sortSelect = $('sortSelect');
  if (sortSelect) sortSelect.addEventListener('change', () => { currentSort = sortSelect.value; filterAndRenderProducts(); });
  const year = $('footerYear');
  if (year) year.textContent = new Date().getFullYear();
  setupBackButton();
  const findModal = $('findModal');
  if (findModal) {
    document.querySelectorAll('[data-find]').forEach(b => b.addEventListener('click', () => findModal.showModal()));
    findModal.addEventListener('click', (e) => {            // cerrar con ✕, al tocar fuera o al elegir una opción
      if (e.target === findModal || e.target.closest('[data-find-close], a')) findModal.close();
    });
  }
  navWhatsapp.href = `https://wa.me/${WHATSAPP_NUMBER}`;
  const mayoreoBtn = $('mayoreoBtn');
  if (mayoreoBtn) {
    mayoreoBtn.onclick = () => {
      const message = '¡Hola! Me gustaría solicitar una cotización de mayoreo. Tengo interés en comprar 3 o más unidades del mismo modelo.';
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank');
    };
  }
  navToggle.addEventListener('click', () => {
    const open = navInfoMobile.style.display === 'flex';
    navInfoMobile.style.display = open ? 'none' : 'flex';
    navToggle.setAttribute('aria-expanded', !open);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (cartModal.classList.contains('active')) closeCart();
  });

  // Recalcular dónde van los carruseles solo si cambia el número de columnas
  let rt = null;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (renderedProducts.length && gridColumns() !== lastCols) renderProducts(); }, 250);
  });
}

/* ---------- botón "atrás" del teléfono: cierra la ventana abierta en vez de salir de la tienda ---------- */
function setupBackButton() {
  // de la que está más arriba a la de más abajo
  const layers = [
    ['#rvLight:not([hidden])', '.rv-light__close'],
    ['#pmZoom:not([hidden])', '.pm-zoom__close'],
    ['#findModal[open]', '[data-find-close]'],
    ['#checkoutModal.active', '#checkoutClose'],
    ['#productModal.active', '#productModalClose'],
    ['#cartModal.active', '#cartClose']
  ];
  const top = () => layers.find(([open]) => document.querySelector(open));
  let guard = false, leaving = false;       // guard = hay una entrada extra en el historial
  function sync() {
    if (leaving) return;
    if (top() && !guard) { history.pushState({ carland: true }, ''); guard = true; }
    else if (!top() && guard) { leaving = true; guard = false; history.back(); }
  }
  window.addEventListener('popstate', () => {
    if (leaving) leaving = false;
    else if (guard) {
      guard = false;
      const layer = top();
      if (layer) document.querySelector(layer[0]).querySelector(layer[1]).click();
    }
    setTimeout(sync, 0);
  });
  new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'open', 'hidden'] });
}

function animateOnScroll() {
  if (!('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05, rootMargin: '0px 0px -60px 0px' });
  document.querySelectorAll('.reveal').forEach(el => {
    if (reduceMotion) { el.style.opacity = '1'; return; }
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = '600ms cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    observer.observe(el);
  });
}

/* =========================================================
   ACTUALIZACIÓN AUTOMÁTICA DEL CATÁLOGO
   Vuelve a leer productos.js (sin caché) al abrir, cada pocos minutos
   y al regresar a la pestaña. Si cambió, refresca catálogo, carruseles y carrito.
   ========================================================= */
let refreshing = false, lastCatalogSig = '';
async function refreshCatalog() {
  if (refreshing) return;
  refreshing = true;
  try {
    const r = await fetch(`productos.js?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const text = await r.text();
    const a = text.indexOf('['), b = text.lastIndexOf(']');
    if (a < 0 || b < 0) return;
    const list = JSON.parse(text.slice(a, b + 1));
    if (!Array.isArray(list) || !list.length) return;       // nunca vaciar la tienda por un error de lectura
    const sig = JSON.stringify(list);
    if (!lastCatalogSig) lastCatalogSig = JSON.stringify(window.PRODUCTOS);
    if (sig === lastCatalogSig) return;
    lastCatalogSig = sig;
    window.PRODUCTOS = list;
    applyCatalog(true);
  } catch (e) { /* sin red o archivo en edición: se conserva lo que hay */ }
  finally { refreshing = false; }
}

function applyCatalog(live) {
  loadCatalog();
  allProducts = [...catalog];
  syncCart(live);
  renderFilterButtons();
  filterAndRenderProducts();
  initNovedades();
  renderOfertasPreview();
  updateCartUI();
  if (selectedProduct && $('productModal') && $('productModal').classList.contains('active')) {
    const fresh = catalog.find(p => sameProduct(p, selectedProduct));
    if (!fresh) closeProductModal(); else openProductModal(fresh);
  }
}

/* =========================================================
   PWA: service worker + botón de instalar (opcional)
   ========================================================= */
let deferredInstall = null;
function setupPWA() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  const btn = $('installBtn');
  if (!btn) return;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; btn.hidden = false; });
  window.addEventListener('appinstalled', () => { btn.hidden = true; deferredInstall = null; });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) btn.hidden = false;      // iOS no tiene aviso automático
  btn.addEventListener('click', async () => {
    if (deferredInstall) { deferredInstall.prompt(); await deferredInstall.userChoice.catch(() => {}); deferredInstall = null; btn.hidden = true; }
    else showToast('En iPhone: toca Compartir y luego "Agregar a pantalla de inicio".', { ms: 6000 });
  });
}

/* =========================================================
   ARRANQUE
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
  loadCatalog();
  allProducts = [...catalog];
  lastCatalogSig = JSON.stringify(window.PRODUCTOS);
  syncCart(true);
  renderFilterButtons();
  filterAndRenderProducts();
  initNovedades();
  renderOfertasPreview();
  updateCartUI();
  setupEventListeners();
  animateOnScroll();
  createProductModal();
  setupPWA();
  loadEnvios().then(list => { enviosPhotos = list; }).finally(() => initHeroCarousel());
  refreshCatalog();
  setInterval(() => { if (!document.hidden) refreshCatalog(); }, CATALOG_REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshCatalog(); });
});

/* =========================================================
   v6 — FINALIZAR COMPRA: formulario → recibo → WhatsApp
   ========================================================= */
(function () {
  let modal, form, receiptBox, order = null;
  const $ = (id) => document.getElementById(id);

  function build() {
    if ($('checkoutModal')) return;
    modal = document.createElement('div');
    modal.id = 'checkoutModal';
    modal.className = 'checkout-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-hidden', 'true');
    modal.setAttribute('aria-labelledby', 'checkoutTitle');
    modal.innerHTML = `
      <div class="checkout-modal__overlay" id="checkoutOverlay"></div>
      <div class="checkout-modal__content">
        <div class="checkout-modal__header">
          <div>
            <h2 id="checkoutTitle">Finalizar compra</h2>
            <div class="checkout-steps"><span id="coStep1" class="active">1 · Tus datos</span><i></i><span id="coStep2">2 · Recibo</span></div>
          </div>
          <button type="button" class="checkout-modal__close" id="checkoutClose" aria-label="Cerrar">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="checkout-modal__body" id="checkoutBody">
          <form id="checkoutForm" novalidate>
            <fieldset class="co-delivery">
              <legend>¿CÓMO DESEAS RECIBIR TU PEDIDO?</legend>
              <label class="co-opt">
                <input type="radio" name="delivery" value="domicilio">
                <span><strong>🚚 ENVÍO A DOMICILIO</strong><small>A toda Honduras · + ${money(SHIPPING_COST)}</small></span>
              </label>
              <label class="co-opt">
                <input type="radio" name="delivery" value="tienda">
                <span><strong>🏬 RECOGER EN TIENDA – CARLAND.1601, SANTA BÁRBARA</strong><small>Sin costo de envío</small></span>
              </label>
            </fieldset>

            <div class="co-field">
              <label for="coName">Nombre y apellido *</label>
              <input id="coName" name="nombre" type="text" autocomplete="name" maxlength="80" placeholder="Ej.: Juan Pérez">
              <span class="co-error" data-for="nombre"></span>
            </div>
            <div class="co-field">
              <label for="coPhone">Número de teléfono *</label>
              <input id="coPhone" name="telefono" type="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="Ej.: 9999-9999">
              <span class="co-error" data-for="telefono"></span>
            </div>

            <div id="coDomFields">
              <div class="co-row">
                <div class="co-field">
                  <label for="coDept">Departamento *</label>
                  <select id="coDept" name="departamento"><option value="">Selecciona…</option></select>
                  <span class="co-error" data-for="departamento"></span>
                </div>
                <div class="co-field">
                  <label for="coMuni">Ciudad o municipio *</label>
                  <select id="coMuni" name="municipio" disabled><option value="">Primero elige el departamento</option></select>
                  <span class="co-error" data-for="municipio"></span>
                </div>
              </div>
              <div class="co-field">
                <label for="coAddress">Dirección exacta y referencias *</label>
                <textarea id="coAddress" name="direccion" rows="3" maxlength="300" placeholder="Barrio/colonia, calle, número de casa y referencias para encontrar la vivienda"></textarea>
                <span class="co-error" data-for="direccion"></span>
              </div>
            </div>

            <div class="co-mini"><span>Total a pagar</span><strong id="coMiniTotal"></strong></div>
            <button type="submit" class="co-primary">VER MI RECIBO →</button>
          </form>

          <div id="checkoutReceipt" hidden></div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    form = $('checkoutForm');
    receiptBox = $('checkoutReceipt');

    const dept = $('coDept');
    Object.keys(window.HONDURAS || {}).forEach(d => {
      const o = document.createElement('option'); o.value = d; o.textContent = d; dept.appendChild(o);
    });
    dept.addEventListener('change', fillMunicipios);

    form.querySelectorAll('input[name="delivery"]').forEach(r => r.addEventListener('change', () => setDelivery(r.value)));
    form.addEventListener('submit', onSubmit);
    form.addEventListener('input', (e) => clearError(e.target.name));
    form.addEventListener('change', (e) => clearError(e.target.name));

    $('checkoutClose').addEventListener('click', closeCheckout);
    $('checkoutOverlay').addEventListener('click', closeCheckout);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('active')) closeCheckout(); });
  }

  function fillMunicipios() {
    const muni = $('coMuni');
    const list = (window.HONDURAS || {})[$('coDept').value] || [];
    muni.innerHTML = '';                                   // al cambiar de departamento se limpia el municipio
    const first = document.createElement('option');
    first.value = ''; first.textContent = list.length ? 'Selecciona…' : 'Primero elige el departamento';
    muni.appendChild(first);
    list.forEach(m => { const o = document.createElement('option'); o.value = m; o.textContent = m; muni.appendChild(o); });
    muni.disabled = !list.length;
    clearError('municipio');
  }

  function setError(name, msg) {
    const el = form.querySelector(`.co-error[data-for="${name}"]`);
    if (el) el.textContent = msg;
    const input = form.elements[name];
    if (input && input.classList) input.classList.add('invalid');
  }
  function clearError(name) {
    if (!name) return;
    const el = form.querySelector(`.co-error[data-for="${name}"]`);
    if (el) el.textContent = '';
    const input = form.elements[name];
    if (input && input.classList) input.classList.remove('invalid');
  }

  function normalizePhone(v) {
    let d = String(v || '').replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('504')) d = d.slice(3);
    return /^[2389]\d{7}$/.test(d) ? d : null;
  }

  function validate() {
    ['nombre', 'telefono', 'departamento', 'municipio', 'direccion'].forEach(clearError);
    const mode = checkoutState.delivery;
    const errors = {};
    const nombre = form.elements.nombre.value.trim().replace(/\s+/g, ' ');
    if (nombre.split(' ').filter(w => w.length >= 2).length < 2) errors.nombre = 'Escribe tu nombre y apellido.';
    const tel = normalizePhone(form.elements.telefono.value);
    if (!tel) errors.telefono = 'Escribe un teléfono válido de 8 dígitos (ej.: 9999-9999).';
    const data = { nombre, telefono: tel ? `${tel.slice(0, 4)}-${tel.slice(4)}` : '', modo: mode };
    if (mode === 'domicilio') {
      const dep = form.elements.departamento.value, mun = form.elements.municipio.value;
      const list = (window.HONDURAS || {})[dep] || [];
      if (!dep) errors.departamento = 'Selecciona tu departamento.';
      if (!mun || !list.includes(mun)) errors.municipio = 'Selecciona tu ciudad o municipio.';
      const dir = form.elements.direccion.value.trim().replace(/\s+/g, ' ');
      if (dir.length < 10) errors.direccion = 'Escribe la dirección exacta y referencias (mínimo 10 caracteres).';
      Object.assign(data, { departamento: dep, municipio: mun, direccion: dir });
    }
    const names = Object.keys(errors);
    names.forEach(n => setError(n, errors[n]));
    if (names.length) { const f = form.elements[names[0]]; if (f && f.focus) f.focus(); return null; }
    return data;
  }

  function dateNow() {
    try { return new Date().toLocaleString('es-HN', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Tegucigalpa' }); }
    catch (e) { return new Date().toLocaleString('es-HN'); }
  }

  function onSubmit(e) {
    e.preventDefault();
    const T = computeTotals();
    if (!T.items.length) { alert('Agrega al menos un producto a tu carrito'); return; }
    const data = validate();
    if (!data) return;
    order = { data, T, fecha: dateNow() };
    renderReceipt();
    showStep(2);
  }

  function showStep(n) {
    form.hidden = n !== 1;
    receiptBox.hidden = n !== 2;
    $('coStep1').classList.toggle('active', n === 1);
    $('coStep2').classList.toggle('active', n === 2);
    $('checkoutBody').scrollTop = 0;
  }

  function renderReceipt() {
    const { data, T, fecha } = order;
    const dom = data.modo === 'domicilio';
    const rows = T.items.map(i => `
      <tr>
        <td class="r-name">${escapeHTML(pretty(i.nombre))}<small>${i.cantidad} × ${money(i.precio)}</small></td>
        <td class="r-amt">${money(i.precio * i.cantidad)}</td>
      </tr>`).join('');
    receiptBox.innerHTML = `
      <div class="receipt">
        <div class="receipt__head">
          <strong>CARLAND.1601</strong>
          <small>Miniaturas y vehículos de colección · Santa Bárbara, Honduras</small>
          <span>🧾 Pedido: ${escapeHTML(fecha)}</span>
        </div>
        <table class="receipt__items"><tbody>${rows}</tbody></table>
        <div class="receipt__totals">
          <div><span>Subtotal de productos</span><span>${money(T.subtotal)}</span></div>
          <div><span>Envío ${dom ? '(a domicilio)' : '(recoger en tienda)'}</span><span>${money(T.shipping)}</span></div>
          ${T.giftOn ? `<div><span>🎁 Papel de regalo navideño</span><span>${money(T.giftCost)}</span></div>` : ''}
          <div class="receipt__total"><span>TOTAL FINAL</span><span>${money(T.total)}</span></div>
        </div>
      </div>
      <div class="receipt__client">
        <h3>DATOS DEL CLIENTE PARA ${dom ? 'ENVÍO' : 'RECOGIDA'}</h3>
        <dl>
          <dt>Nombre completo</dt><dd>${escapeHTML(data.nombre)}</dd>
          <dt>Teléfono</dt><dd>${escapeHTML(data.telefono)}</dd>
          <dt>Modalidad de entrega</dt><dd>${dom ? 'Envío a domicilio' : 'Recoger en tienda – CARLAND.1601, Santa Bárbara'}</dd>
          ${dom ? `<dt>Departamento</dt><dd>${escapeHTML(data.departamento)}</dd>
          <dt>Ciudad o municipio</dt><dd>${escapeHTML(data.municipio)}</dd>
          <dt>Dirección y referencias</dt><dd>${escapeHTML(data.direccion)}</dd>` : ''}
        </dl>
      </div>
      <p class="co-note">Revisa tu información. Al confirmar se abrirá WhatsApp con tu pedido listo para enviar; te responderemos con los números de cuenta para tu pago por depósito o transferencia.</p>
      <div class="co-actions">
        <button type="button" class="co-secondary" id="coBack">← Editar datos</button>
        <button type="button" class="co-primary co-wa" id="coConfirm">CONFIRMAR PEDIDO POR WHATSAPP</button>
      </div>`;
    $('coBack').addEventListener('click', () => showStep(1));
    $('coConfirm').addEventListener('click', sendWhatsApp);
  }

  function buildMessage() {
    const { data, T } = order;
    const dom = data.modo === 'domicilio';
    const L = ['*PEDIDO CARLAND.1601*', ''];
    T.items.forEach(i => L.push(`• ${i.cantidad} × ${pretty(i.nombre)} — ${money(i.precio * i.cantidad)}`));
    if (dom) L.push(`Envío: ${money(T.shipping)}`);
    if (T.giftOn) L.push(`Papel de regalo: ${money(T.giftCost)}`);
    L.push(`*TOTAL: ${money(T.total)}*`, '');
    L.push(`${data.nombre} · ${data.telefono}`);
    L.push(dom ? `Envío a: ${data.direccion}, ${data.municipio}, ${data.departamento}` : 'Recojo en tienda');
    L.push('', '¿Me envían los números de cuenta para pagar?');
    return L.join('\n');
  }

  function sendWhatsApp() {
    if (!order) return;
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildMessage())}`, '_blank');
  }
  window.__carlandBuildMessage = () => buildMessage();   // útil para pruebas

  function openCheckout() {
    build();
    order = null;
    form.reset();
    form.querySelectorAll('.co-error').forEach(el => (el.textContent = ''));
    form.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
    $('coDept').value = '';
    fillMunicipios();
    refreshCheckout();
    showStep(1);
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeCheckout() {
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    openCart();                                           // vuelve al carrito
  }

  function refreshCheckout() {
    if (!modal) return;
    const T = computeTotals();
    form.querySelectorAll('input[name="delivery"]').forEach(r => { r.checked = r.value === checkoutState.delivery; r.closest('.co-opt').classList.toggle('active', r.checked); });
    $('coDomFields').hidden = checkoutState.delivery !== 'domicilio';
    $('coMiniTotal').textContent = money(T.total);
  }

  window.openCheckout = openCheckout;
  window.closeCheckout = closeCheckout;
  window.refreshCheckout = refreshCheckout;
  document.addEventListener('DOMContentLoaded', build);
})();
