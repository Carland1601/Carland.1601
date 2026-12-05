/* =========================================================
   CARLAND 1601 — SCRIPT MEJORADO V2 CON TODAS LAS MEJORAS
   ========================================================= */

const WHATSAPP_NUMBER = "50489534880";

const CATEGORY_IMAGES = {
  envios: ['assets/productos/envios1.jpg', 'assets/productos/envios1.jpeg', 'assets/productos/envios2.jpg', 'assets/productos/envios2.jpeg', 'assets/productos/envios3.jpg', 'assets/productos/envios3.jpeg', 'assets/productos/envios4.jpg', 'assets/productos/envios4.jpeg', 'assets/productos/envios5.jpg', 'assets/productos/envios5.jpeg', 'assets/productos/envios6.jpg', 'assets/productos/envios6.jpeg', 'assets/productos/envios7.jpg', 'assets/productos/envios7.jpeg', 'assets/productos/envios8.jpg', 'assets/productos/envios8.jpeg'],
  mcqueen: ['assets/productos/mcqueenrc.png', 'assets/productos/mack.jpg', 'assets/productos/filmore.jpg', 'assets/productos/chevy.png'],
  toyotas: ['assets/productos/tacoma.jpg', 'assets/productos/tacoma-negra.jpg', 'assets/productos/troja.jpg', 'assets/productos/tverde.jpg', 'assets/productos/hiluxa.jpg', 'assets/productos/hiluxn.jpg', 'assets/productos/hiluxr.jpg', 'assets/productos/pradob.jpg', 'assets/productos/pradog.jpg'],
  rastras: ['assets/productos/cn.jpg', 'assets/productos/pipa.jpg', 'assets/productos/cb.jpg', 'assets/productos/trans.jpg', 'assets/productos/tc.jpg', 'assets/productos/ca.jpg', 'assets/productos/cab.jpg', 'assets/productos/cr.jpg'],
  rc: ['assets/productos/rc1.png', 'assets/productos/rc2.png', 'assets/productos/bulrc.png', 'assets/productos/4x4.png', 'assets/productos/landrc.png', 'assets/productos/mariorc.png', 'assets/productos/busrc.png', 'assets/productos/escavador.jpg'],
  ofertas: [],
  novedades: [],
  masVendidos: ['assets/productos/tacoma.png', 'assets/productos/rc1.png']
};

const HERO_SLIDES = [
  {variant: "a", icon: "🚚", eyebrow: "Cobertura nacional", title: "Así recibes tus pedidos", text: "Llega hasta la puerta de tu casa en todo Honduras. Pagas por depósito o transferencia.", filterCategory: "Todos", imageCategory: "envios"},
  {variant: "b", icon: "🏎️", eyebrow: "Colección Premium", title: "Cars & McQueen", text: "Toda la colección de personajes de Cars: Rayo McQueen, Mack, Sally y más.", filterCategory: "Autos", imageCategory: "mcqueen"},
  {variant: "c", icon: "🚙", eyebrow: "Colección", title: "Toyota Trucks", text: "Tacoma, Tundra, Hilux, Prado y toda la línea Toyota lista para coleccionar.", filterCategory: "Autos", imageCategory: "toyotas"},
  {variant: "d", icon: "🚛", eyebrow: "Colección", title: "Rastras & Camiones", text: "Cabezales, pipas, rastras y camiones especiales de carga.", filterCategory: "Rastras", imageCategory: "rastras"},
  {variant: "e", icon: "💥", eyebrow: "Por tiempo limitado", title: "Ofertas de la semana", text: "Precios especiales en modelos seleccionados. No duran mucho.", filterCategory: "Ofertas", imageCategory: "ofertas"},
  {variant: "f", icon: "⭐", eyebrow: "Recién llegados", title: "Nuevos ingresos", text: "Las últimas piezas que se sumaron al catálogo.", filterCategory: "Novedades", imageCategory: "novedades"},
  {variant: "g", icon: "🔥", eyebrow: "Lo más pedido", title: "Más vendidos", text: "Las piezas que más se llevan nuestros clientes esta semana.", filterCategory: "Todos", imageCategory: "masVendidos"}
];

const CATEGORY_ORDER = ["Todos", "Autos", "Motocicletas", "Rastras", "Maquinaria", "Control Remoto", "Otros", "Novedades", "Ofertas"];

let allProducts = [];
let currentCategory = "Todos";
let currentSearch = "";
let renderedProducts = [];
let cart = [];
try { cart = JSON.parse(localStorage.getItem('carland_cart')) || []; } catch (e) { cart = []; }
if (!Array.isArray(cart)) cart = [];
let currentHeroSlide = 0;
let heroAutoplayInterval = null;
let selectedProduct = null;

const grid = document.getElementById("productsGrid");
const emptyMessage = document.getElementById("emptyMessage");
const searchInput = document.getElementById("searchInput");
const filtersContainer = document.getElementById("categoryFilters");
const navbar = document.getElementById("navbar");
const cartToggle = document.getElementById("cartToggle");
const cartBadge = document.getElementById("cartBadge");
const cartModal = document.getElementById("cartModal");
const cartOverlay = document.getElementById("cartOverlay");
const cartClose = document.getElementById("cartClose");
const cartItemsContainer = document.getElementById("cartItems");
const cartEmptyMsg = document.getElementById("cartEmpty");
const cartCheckout = document.getElementById("cartCheckout");
const cartClear = document.getElementById("cartClear");
const cartSubtotal = document.getElementById("cartSubtotal");
const cartTotal = document.getElementById("cartTotal");
const heroTrack = document.getElementById("heroTrack");
const heroDots = document.getElementById("heroDots");
const heroPrevBtn = document.getElementById("heroPrev");
const heroNextBtn = document.getElementById("heroNext");
const navWhatsapp = document.getElementById("navWhatsapp");
const navToggle = document.getElementById("navToggle");
const navInfoMobile = document.getElementById("navInfoMobile");

function getRandomImage(category) {
  const images = CATEGORY_IMAGES[category] || [];
  if (images.length === 0) return 'assets/placeholder.jpg';
  return images[Math.floor(Math.random() * images.length)];
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

document.addEventListener('DOMContentLoaded', () => {
  updateCarouselImages();
  initHeroCarousel();
  renderFilterButtons();
  renderProducts();
  updateCartUI();
  setupEventListeners();
  animateOnScroll();
  createProductModal();
});

function updateCarouselImages() {
  if (Array.isArray(window.PRODUCTOS) && window.PRODUCTOS.length > 0) {
    const ofertas = window.PRODUCTOS.filter(p => p.etiqueta === 'Ofertas');
    CATEGORY_IMAGES.ofertas = ofertas.map(p => p.imagen).length > 0 ? ofertas.map(p => p.imagen) : ['assets/productos/tacoma.png', 'assets/productos/rc1.png'];
    const novedades = window.PRODUCTOS.filter(p => p.etiqueta === 'Novedades');
    CATEGORY_IMAGES.novedades = novedades.map(p => p.imagen).length > 0 ? novedades.map(p => p.imagen) : ['assets/productos/troja.png', 'assets/productos/4x4.png'];
  }
}

function initHeroCarousel() {
  heroPrevBtn.addEventListener('click', prevSlide);
  heroNextBtn.addEventListener('click', nextSlide);
  heroDots.addEventListener('click', (e) => {
    if (e.target.classList.contains('hero__dot')) {
      currentHeroSlide = Array.from(heroDots.children).indexOf(e.target);
      updateHeroCarousel();
    }
  });
  renderHeroSlides().then(() => startHeroAutoplay());
}

// Comprueba que una imagen realmente cargue (evita slides con foto rota)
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

// Elige al azar una imagen que sí exista; si ninguna carga, usa una foto de producto
async function pickWorkingImage(category) {
  const candidates = CATEGORY_IMAGES[category] || [];
  const results = await Promise.all(candidates.map(testImage));
  let working = candidates.filter((_, i) => results[i]);
  if (working.length === 0 && Array.isArray(window.PRODUCTOS)) {
    const fallbacks = shuffleArray(window.PRODUCTOS.map(p => p.imagen)).slice(0, 6);
    const fbResults = await Promise.all(fallbacks.map(testImage));
    working = fallbacks.filter((_, i) => fbResults[i]);
  }
  if (working.length === 0) return null;
  return working[Math.floor(Math.random() * working.length)];
}

async function renderHeroSlides() {
  const images = await Promise.all(HERO_SLIDES.map(slide => pickWorkingImage(slide.imageCategory)));
  heroTrack.innerHTML = '';
  heroDots.innerHTML = '';
  HERO_SLIDES.forEach((slide, index) => {
    const image = images[index];
    const slideEl = document.createElement('div');
    slideEl.className = `hero__slide hero__slide--${slide.variant}`;
    slideEl.setAttribute('aria-hidden', index !== currentHeroSlide);
    slideEl.innerHTML = `
      ${image ? `<div class="hero__bgImage" style="background-image: linear-gradient(135deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 100%), url('${image}')"></div>
      <div class="hero__floatingImage">
        <img src="${image}" alt="${slide.title}">
      </div>` : ''}
      <div class="hero__content">
        <span class="hero__eyebrow">${slide.eyebrow}</span>
        <h1 class="hero__title">${slide.title}</h1>
        <p class="hero__text">${slide.text}</p>
        <div class="hero__actions">
          <button class="hero__cta" onclick="filterByCategory('${slide.filterCategory}'); document.getElementById('catalogo').scrollIntoView({ behavior: 'smooth' });">
            ${slide.icon} Explorar
          </button>
        </div>
      </div>
    `;
    heroTrack.appendChild(slideEl);
    const dot = document.createElement('button');
    dot.className = `hero__dot ${index === currentHeroSlide ? 'active' : ''}`;
    dot.setAttribute('aria-label', `Ir a slide ${index + 1}`);
    heroDots.appendChild(dot);
  });
}

function updateHeroCarousel() {
  const slides = document.querySelectorAll('.hero__slide');
  const dots = document.querySelectorAll('.hero__dot');
  slides.forEach((slide, index) => {
    slide.setAttribute('aria-hidden', index !== currentHeroSlide);
    slide.classList.toggle('active', index === currentHeroSlide);
  });
  dots.forEach((dot, index) => {
    dot.classList.toggle('active', index === currentHeroSlide);
  });
  const offset = -currentHeroSlide * 100;
  heroTrack.style.transform = `translateX(${offset}%)`;
  resetHeroAutoplay();
}

function nextSlide() {
  currentHeroSlide = (currentHeroSlide + 1) % HERO_SLIDES.length;
  updateHeroCarousel();
}

function prevSlide() {
  currentHeroSlide = (currentHeroSlide - 1 + HERO_SLIDES.length) % HERO_SLIDES.length;
  updateHeroCarousel();
}

function startHeroAutoplay() {
  heroAutoplayInterval = setInterval(() => {
    nextSlide();
  }, 5000);
}

function resetHeroAutoplay() {
  clearInterval(heroAutoplayInterval);
  startHeroAutoplay();
}

function createProductModal() {
  if (document.getElementById('productModal')) return;
  const modal = document.createElement('div');
  modal.id = 'productModal';
  modal.className = 'product-modal';
  modal.setAttribute('aria-hidden', 'true');
  modal.setAttribute('role', 'dialog');
  modal.innerHTML = `
    <div class="product-modal__overlay" id="productModalOverlay"></div>
    <div class="product-modal__content">
      <button class="product-modal__close" id="productModalClose" aria-label="Cerrar"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      <div class="product-modal__body">
        <div class="product-modal__image" id="productModalImage"><img src="" alt="" id="productModalImg"></div>
        <div class="product-modal__details">
          <div class="product-modal__label" id="productModalLabel"></div>
          <h2 class="product-modal__name" id="productModalName"></h2>
          <p class="product-modal__brand" id="productModalBrand"></p>
          <div class="product-modal__specs">
            <div class="spec-item"><span class="spec-label">Categoría</span><span class="spec-value" id="productModalCategory"></span></div>
            <div class="spec-item"><span class="spec-label">Escala</span><span class="spec-value" id="productModalScale"></span></div>
            <div class="spec-item"><span class="spec-label">Estado</span><span class="spec-value" id="productModalStatus"></span></div>
          </div>
          <div class="product-modal__buy">
          <div class="product-modal__price"><span class="price-label">Precio</span><span class="price-value" id="productModalPrice">L. 0</span></div>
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
    </div>
  `;
  document.body.appendChild(modal);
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
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeProductModal();
    }
  });
}

function openProductModal(product) {
  selectedProduct = product;
  const modal = document.getElementById('productModal');
  document.getElementById('productModalImg').src = product.imagen;
  document.getElementById('productModalImg').alt = product.nombre;
  document.getElementById('productModalName').textContent = product.nombre;
  document.getElementById('productModalBrand').textContent = product.marca;
  document.getElementById('productModalCategory').textContent = product.categoria;
  document.getElementById('productModalScale').textContent = product.escala;
  document.getElementById('productModalStatus').textContent = product.estado;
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
  modal.querySelector('.product-modal__content').scrollTop = 0;
  const soldOut = product.estado === 'Agotado';
  ['productModalAddBtn', 'productModalBuyBtn'].forEach(id => { document.getElementById(id).disabled = soldOut; document.getElementById(id).style.opacity = soldOut ? '.45' : ''; });
  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

/* =========================================================
   v6 — DINERO, ETIQUETAS Y DESCUENTOS
   ========================================================= */
const SHIPPING_COST = 100;   // envío nacional a domicilio
const GIFT_PRICE = 35;       // papel de regalo (si no existe en el catálogo)
const MAX_QTY = 99;

function money(n) { return `L. ${Number(n || 0).toLocaleString('es-HN')}`; }

function escapeHTML(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
   CARRITO (misma lógica, ahora con envío, regalo y totales)
   ========================================================= */
function sameProduct(a, b) { return a.imagen === b.imagen && a.nombre === b.nombre; }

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

// Limpia el carrito guardado: cantidades válidas, precios reales del catálogo, sin duplicados
(function sanitizeCart() {
  const catalog = Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS : [];
  const clean = [];
  cart.forEach(item => {
    if (!item || !item.imagen) return;
    const real = catalog.find(p => p.imagen === item.imagen && p.nombre === item.nombre);
    if (catalog.length && !real) return;                      // producto que ya no existe
    const merged = Object.assign({}, item, real || {});
    let qty = Math.floor(Number(item.cantidad));
    if (!(qty >= 1)) qty = 1;
    qty = Math.min(qty, MAX_QTY);
    const dup = clean.find(c => sameProduct(c, merged));
    if (dup) dup.cantidad = Math.min(dup.cantidad + qty, MAX_QTY);
    else { merged.cantidad = qty; clean.push(merged); }
  });
  cart = clean;
  saveCart();
})();

function computeTotals() {
  const items = cart.filter(i => !isGiftProduct(i));
  const giftItems = cart.filter(isGiftProduct);
  const catalogGift = getGiftCatalog();
  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  let giftCost = giftItems.reduce((s, i) => s + i.precio * i.cantidad, 0);
  if (!catalogGift && checkoutState.gift) giftCost += GIFT_PRICE;   // nunca se cobra dos veces
  const giftOn = giftItems.length > 0 || (!catalogGift && checkoutState.gift);
  const shipping = items.length && checkoutState.delivery === 'domicilio' ? SHIPPING_COST : 0;
  return {
    items, giftItems, subtotal, giftCost, giftOn, shipping,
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

function addToCart(product, silent) {
  if (!product || product.estado === 'Agotado') return;
  const existingItem = cart.find(item => sameProduct(item, product));
  if (existingItem) {
    if (!isGiftProduct(existingItem)) existingItem.cantidad = Math.min(existingItem.cantidad + 1, MAX_QTY);  // el papel de regalo no se duplica
  } else {
    cart.push({ ...product, cantidad: 1 });
  }
  saveCart();
  updateCartUI();
  if (!silent) openCart();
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
  cart[index].cantidad = Math.min(next, MAX_QTY);
  saveCart();
  updateCartUI();
}

function updateCartUI() {
  cartBadge.textContent = cart.reduce((sum, item) => sum + item.cantidad, 0);
  cartItemsContainer.innerHTML = '';
  const T = computeTotals();
  const empty = cart.length === 0;
  const options = document.getElementById('cartOptions');
  if (options) options.hidden = empty;
  if (empty) cartEmptyMsg.removeAttribute('hidden'); else cartEmptyMsg.setAttribute('hidden', '');

  cart.forEach((item, index) => {
    const cartItem = document.createElement('div');
    cartItem.className = 'cart-item';
    cartItem.innerHTML = `
      <img src="${escapeHTML(item.imagen)}" alt="${escapeHTML(item.nombre)}" class="cart-item__image">
      <div class="cart-item__info">
        <div class="cart-item__name">${escapeHTML(item.nombre)}</div>
        <div class="cart-item__brand">${escapeHTML(item.marca)}</div>
        <div class="cart-item__price">${money(item.precio)} c/u</div>
        <div class="cart-item__sub">Subtotal: <strong>${money(item.precio * item.cantidad)}</strong></div>
      </div>
      <div class="cart-item__controls">
        <button onclick="updateQuantity(${index}, -1)" aria-label="Disminuir cantidad">−</button>
        <span>${item.cantidad}</span>
        <button onclick="updateQuantity(${index}, 1)" aria-label="Aumentar cantidad">+</button>
      </div>
      <button class="cart-item__remove" onclick="removeFromCart(${index})" aria-label="Eliminar">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
        </svg>
      </button>
    `;
    cartItemsContainer.appendChild(cartItem);
  });

  if (cartSubtotal) cartSubtotal.textContent = money(T.subtotal);
  const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  setText('cartShipping', T.shipping ? money(T.shipping) : (empty ? money(0) : 'L. 0 (gratis)'));
  const giftRow = document.getElementById('cartGiftRow');
  if (giftRow) giftRow.hidden = !T.giftOn;
  setText('cartGiftAmount', money(T.giftCost));
  if (cartTotal) cartTotal.textContent = money(T.total);

  const giftCheck = document.getElementById('cartGiftCheck');
  if (giftCheck) giftCheck.checked = T.giftOn;
  const giftPrice = document.getElementById('cartGiftPrice');
  if (giftPrice) giftPrice.textContent = `+ ${money(T.giftUnit)}`;
  document.querySelectorAll('.cart-delivery__opt').forEach(btn => {
    const on = btn.dataset.delivery === checkoutState.delivery;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', on);
  });
  if (cartCheckout) cartCheckout.disabled = T.items.length === 0;
  if (typeof window.refreshCheckout === 'function') window.refreshCheckout();
}

function openCart() {
  cartModal.classList.add('active');
  cartModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  cartModal.classList.remove('active');
  cartModal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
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
    alert('Agrega al menos un producto a tu carrito');
    return;
  }
  closeCart();
  openCheckout();
}

function renderFilterButtons() {
  filtersContainer.innerHTML = '';
  const categories = Array.isArray(window.PRODUCTOS)
    ? [...new Set(window.PRODUCTOS.map(p => p.categoria)), "Todos", "Novedades", "Ofertas"]
    : CATEGORY_ORDER;
  const uniqueCategories = [...new Set([...CATEGORY_ORDER, ...categories])];
  uniqueCategories.forEach(category => {
    if (!category) return;
    const btn = document.createElement('button');
    btn.className = `filter-btn ${category === 'Todos' ? 'active' : ''}`;
    btn.textContent = category;
    btn.onclick = () => filterByCategory(category);
    btn.setAttribute('aria-pressed', category === 'Todos');
    filtersContainer.appendChild(btn);
  });
}

function filterByCategory(category) {
  currentCategory = category;
  currentSearch = '';
  searchInput.value = '';
  const buttons = document.querySelectorAll('.filter-btn');
  buttons.forEach(btn => {
    btn.classList.toggle('active', btn.textContent === category);
    btn.setAttribute('aria-pressed', btn.textContent === category);
  });
  filterAndRenderProducts();
}

function filterAndRenderProducts() {
  if (!Array.isArray(window.PRODUCTOS)) return;
  
  renderedProducts = allProducts.filter(product => {
    let matchesCategory = false;
    
    if (currentCategory === 'Control Remoto') {
      matchesCategory = product.categoria === 'Control Remoto' || product.nombre.toLowerCase().includes('rc');
    } else {
      matchesCategory = currentCategory === 'Todos' || product.categoria === currentCategory || product.etiqueta === currentCategory;
    }
    
    const matchesSearch = currentSearch === '' || 
                         product.nombre.toLowerCase().includes(currentSearch.toLowerCase()) ||
                         product.marca.toLowerCase().includes(currentSearch.toLowerCase()) ||
                         product.escala.toLowerCase().includes(currentSearch.toLowerCase()) ||
                         product.categoria.toLowerCase().includes(currentSearch.toLowerCase());
    
    return matchesCategory && matchesSearch;
  });
  renderProducts();
}

function renderProducts() {
  grid.innerHTML = '';
  emptyMessage.setAttribute('hidden', '');
  if (renderedProducts.length === 0) {
    emptyMessage.removeAttribute('hidden');
    return;
  }
  renderedProducts.forEach((product, index) => {
    const card = createProductCard(product, index);
    grid.appendChild(card);
  });
}

function createProductCard(product, index) {
  const card = document.createElement('div');
  card.className = 'product';
  card.style.animationDelay = `${50 + index * 30}ms`;
  card.style.cursor = 'pointer';
  card.innerHTML = `
    <div class="product__image">
      <div class="product__imageInner">
        <img src="${product.imagen}" alt="${product.nombre}" loading="lazy">
      </div>
      ${badgesHTML(product)}
    </div>
    <div class="product__content">
      <div class="product__name">${product.nombre}</div>
      <div class="product__brand">${product.marca}</div>
      <div class="product__specs">
        <span class="product__spec">${product.escala}</span>
        <span class="product__spec">${product.estado}</span>
      </div>
      ${priceHTML(product)}
      <div class="product__footer">
        <button class="product__addBtn" onclick="event.stopPropagation(); addToCart(${JSON.stringify(product).replace(/"/g, '&quot;')})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
          Carrito
        </button>
        <button class="product__buyBtn" onclick="event.stopPropagation(); buyNowWhatsApp(${JSON.stringify(product).replace(/"/g, '&quot;')})">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.076 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421-7.403h-.004a9.87 9.87 0 00-4.935 1.195c-1.516.742-2.795 1.788-3.656 3.094-1.786 2.885-.788 6.781 2.097 8.567 1.516.935 3.277 1.429 5.083 1.429 1.393 0 2.777-.29 4.1-.876l.633.161a9.574 9.574 0 001.657-.892c.845-.583 1.598-1.326 2.228-2.2 1.786-2.885.788-6.781-2.097-8.567-2.886-1.786-6.781-.788-8.568 2.097z"/></svg>
          Comprar
        </button>
      </div>
    </div>
  `;
  if (product.estado === 'Agotado') {
    card.classList.add('is-soldout');
    card.querySelectorAll('.product__addBtn, .product__buyBtn').forEach(b => { b.disabled = true; b.textContent = 'Agotado'; });
  }
  card.addEventListener('click', () => {
    openProductModal(product);
  });
  return card;
}

function setupEventListeners() {
  cartToggle.addEventListener('click', openCart);
  cartClose.addEventListener('click', closeCart);
  cartOverlay.addEventListener('click', closeCart);
  cartCheckout.addEventListener('click', checkoutCart);
  cartClear.addEventListener('click', clearCart);
  const giftCheckEl = document.getElementById('cartGiftCheck');
  if (giftCheckEl) giftCheckEl.addEventListener('change', (e) => setGift(e.target.checked));
  document.querySelectorAll('.cart-delivery__opt').forEach(btn => btn.addEventListener('click', () => setDelivery(btn.dataset.delivery)));
  searchInput.addEventListener('input', (e) => {
    currentSearch = e.target.value;
    filterAndRenderProducts();
  });
  document.querySelectorAll('[data-category-jump]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const category = e.currentTarget.dataset.categoryJump;
      filterByCategory(category);
      const catalogSection = document.getElementById('catalogo');
      setTimeout(() => {
        catalogSection?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    });
  });
  navWhatsapp.href = `https://wa.me/${WHATSAPP_NUMBER}`;
  const mayoreoBtn = document.getElementById('mayoreoBtn');
  if (mayoreoBtn) {
    mayoreoBtn.onclick = () => {
      const message = '¡Hola! Me gustaría solicitar una cotización de mayoreo. Tengo interés en comprar 3 o más unidades del mismo modelo.';
      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, '_blank');
    };
  }
  navToggle.addEventListener('click', () => {
    navInfoMobile.style.display = navInfoMobile.style.display === 'flex' ? 'none' : 'flex';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (cartModal.classList.contains('active')) {
        closeCart();
      }
      if (document.getElementById('productModal')?.classList.contains('active')) {
        closeProductModal();
      }
    }
  });
}

function animateOnScroll() {
  const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -100px 0px'
  };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
      }
    });
  }, observerOptions);
  document.querySelectorAll('.reveal').forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(20px)';
    el.style.transition = '600ms cubic-bezier(0.25, 0.46, 0.45, 0.94)';
    observer.observe(el);
  });
}

if (typeof window.PRODUCTOS === 'undefined') {
  window.PRODUCTOS = [];
}

if (Array.isArray(window.PRODUCTOS) && window.PRODUCTOS.length > 0) {
  // Orden aleatorio distinto en cada visita o recarga (precios, fotos y nombres no cambian)
  allProducts = shuffleArray(window.PRODUCTOS);
  renderedProducts = [...allProducts];
}


/* =========================================================
   v5 — CARRUSEL "NOVEDADES DE CARLAND.1601"
   Usa window.PRODUCTOS (datos reales) y el modal/carrito existentes.
   ========================================================= */
(function () {
  const NOV_COUNT = 10;          // productos mostrados
  const NOV_POOL_MIN = 16;       // tamaño mínimo del grupo de "recientes"
  const NOV_STORE_KEY = 'carland_novedades_ultimas';
  // Fecha de incorporación (ms). Un producto SIN dateAdded se considera recién agregado (el más nuevo).
  function novDate(p) {
    if (p && p.dateAdded) {
      const t = Date.parse(p.dateAdded);
      if (!isNaN(t)) return t;
    }
    return Date.now();
  }

  // Ordena del más reciente al más antiguo por dateAdded
  function novRank(list) {
    return list
      .map((p, i) => ({ p, i, d: novDate(p) }))
      .sort((a, b) => (b.d - a.d) || (a.i - b.i))
      .map(x => x.p);
  }

  // Muestreo aleatorio ponderado: los más recientes tienen más probabilidad
  function novPick(pool, n) {
    return pool
      .map((p, rank) => ({ p, k: Math.pow(Math.random(), 1 / (pool.length - rank)) }))
      .sort((a, b) => b.k - a.k)
      .slice(0, n)
      .map(x => x.p);
  }

  function novSelect() {
    const all = Array.isArray(window.PRODUCTOS) ? window.PRODUCTOS.filter(p => p && p.nombre && p.imagen) : [];
    if (!all.length) return [];
    let ranked = novRank(all);
    const inStock = ranked.filter(p => p.estado !== 'Agotado');
    if (inStock.length >= NOV_COUNT) ranked = inStock;

    // Grupo de recientes: los productos con dateAdded más nuevo
    let pool = ranked.slice(0, NOV_POOL_MIN);

    // Evitar repetir lo que se vio en la visita anterior (si hay suficientes alternativas)
    let last = [];
    try { last = JSON.parse(localStorage.getItem(NOV_STORE_KEY)) || []; } catch (e) {}
    const fresh = pool.filter(p => !last.includes(p.nombre));
    if (fresh.length >= Math.min(NOV_COUNT, pool.length)) pool = fresh;

    const picked = shuffleArray(novPick(pool, NOV_COUNT)); // orden distinto cada vez
    try { localStorage.setItem(NOV_STORE_KEY, JSON.stringify(picked.map(p => p.nombre))); } catch (e) {}
    return picked;
  }

  function novCard(p, i) {
    const card = document.createElement('div');
    card.className = 'novCard';
    card.style.animationDelay = `${i * 60}ms`;
    const soldOut = p.estado === 'Agotado';
    if (soldOut) card.classList.add('is-soldout');

    const imgBox = document.createElement('div');
    imgBox.className = 'novCard__img';
    const img = document.createElement('img');
    img.src = p.imagen; img.alt = p.nombre; img.loading = 'lazy';
    imgBox.appendChild(img);
    const tag = document.createElement('span');
    tag.className = 'novCard__tag';
    tag.textContent = 'NUEVO';
    imgBox.appendChild(tag);

    const body = document.createElement('div');
    body.className = 'novCard__body';
    const name = document.createElement('div');
    name.className = 'novCard__name';
    name.textContent = p.nombre;
    const price = document.createElement('div');
    price.className = 'novCard__price';
    price.textContent = `L. ${Number(p.precio).toLocaleString('es-HN', { minimumFractionDigits: 0 })}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'novCard__btn';
    btn.textContent = soldOut ? 'AGOTADO' : '¡ORDENA YA!';
    body.append(name, price, btn);
    card.append(imgBox, body);

    // Misma ventana de previsualización del catálogo (carrito y WhatsApp existentes)
    card.addEventListener('click', () => openProductModal(p));
    btn.addEventListener('click', (e) => { e.stopPropagation(); openProductModal(p); });
    return card;
  }

  function initNovedades() {
    const section = document.getElementById('novedades');
    const track = document.getElementById('novTrack');
    const prev = document.getElementById('novPrev');
    const next = document.getElementById('novNext');
    if (!section || !track) return;

    const items = novSelect();
    if (!items.length) { section.hidden = true; return; }
    items.forEach((p, i) => track.appendChild(novCard(p, i)));

    const step = () => {
      const c = track.querySelector('.novCard');
      return c ? c.getBoundingClientRect().width + 16 : 220;
    };
    const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;

    function go(dir) {
      if (dir > 0 && atEnd()) track.scrollTo({ left: 0, behavior: 'smooth' });
      else if (dir < 0 && track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth, behavior: 'smooth' });
      else track.scrollBy({ left: dir * step(), behavior: 'smooth' });
    }
    prev && prev.addEventListener('click', () => { go(-1); restart(); });
    next && next.addEventListener('click', () => { go(1); restart(); });

    // Desplazamiento automático (se pausa al interactuar; respeta "reducir movimiento")
    let timer = null;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function start() { if (!reduce && !timer) timer = setInterval(() => go(1), 3500); }
    function stop() { clearInterval(timer); timer = null; }
    function restart() { stop(); start(); }
    ['mouseenter', 'touchstart', 'focusin'].forEach(ev => section.addEventListener(ev, stop, { passive: true }));
    ['mouseleave', 'touchend', 'focusout'].forEach(ev => section.addEventListener(ev, start, { passive: true }));
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    start();
  }

  document.addEventListener('DOMContentLoaded', initNovedades);
})();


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
        <td class="r-name">${escapeHTML(i.nombre)}<small>${i.cantidad} × ${money(i.precio)}</small></td>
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
    const { data, T, fecha } = order;
    const dom = data.modo === 'domicilio';
    const L = [];
    L.push('*NUEVO PEDIDO – CARLAND.1601*');
    L.push(`Fecha: ${fecha}`);
    L.push('');
    L.push('Hola, deseo realizar esta compra. Por favor, bríndenme los números de cuenta para realizar mi pago mediante depósito o transferencia.');
    L.push('');
    L.push('*DETALLE DE MI COMPRA:*');
    T.items.forEach((i, n) => L.push(`${n + 1}. ${i.nombre} — Cantidad: ${i.cantidad} × ${money(i.precio)} = ${money(i.precio * i.cantidad)}`));
    L.push('');
    L.push(`Subtotal de productos: ${money(T.subtotal)}`);
    L.push(`Envío: ${money(T.shipping)}${dom ? '' : ' (recoger en tienda)'}`);
    if (T.giftOn) L.push(`Papel de regalo navideño: ${money(T.giftCost)}`);
    L.push(`*TOTAL FINAL: ${money(T.total)}*`);
    L.push('');
    L.push('*DATOS DEL CLIENTE:*');
    L.push(`Nombre completo: ${data.nombre}`);
    L.push(`Teléfono: ${data.telefono}`);
    L.push(`Modalidad de entrega: ${dom ? 'Envío a domicilio' : 'Recoger en tienda – CARLAND.1601, Santa Bárbara'}`);
    if (dom) {
      L.push(`Departamento: ${data.departamento}`);
      L.push(`Ciudad o municipio: ${data.municipio}`);
      L.push(`Dirección exacta y referencias: ${data.direccion}`);
    }
    L.push('');
    L.push('*SOLICITUD:*');
    L.push('Quedo pendiente de los números de cuenta para realizar mi pago y confirmar mi pedido.');
    L.push('');
    L.push('¡Gracias por su atención!');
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
