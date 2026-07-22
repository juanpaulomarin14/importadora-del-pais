// ===== Utilities =====
function formatBs(price){
  if(price === null || price === undefined) return null;
  return new Intl.NumberFormat('es-BO', {minimumFractionDigits: 2, maximumFractionDigits: 2}).format(price);
}

const CATEGORY_LABELS = {
  "Heladeras": "Heladeras",
  "Freezers": "Freezers",
  "Aire Acondicionado": "Aire Acondicionado",
  "Horno": "Hornos",
  "cocina": "Cocinas",
  "Televisiones": "Televisores",
  "Lavadoras": "Lavadoras",
  "Microondas": "Microondas",
  "Consolas": "Consolas y Gaming"
};

const CATEGORY_ICONS = {
  "Heladeras": "🧊",
  "Freezers": "❄️",
  "Aire Acondicionado": "🌬️",
  "Horno": "🔥",
  "cocina": "🍳",
  "Televisiones": "📺",
  "Lavadoras": "🌀",
  "Microondas": "📡",
  "Consolas": "🎮"
};

const WHATSAPP_NUMBER = "59160966360";

let PRODUCTS = [];
let activeCategory = "all";
let searchTerm = "";
let sortMode = "price-asc";
let activeBrand = "all";
let maxPrice = Infinity;

async function init(){
  try{
    const res = await fetch('products.json');
    PRODUCTS = await res.json();
    PRODUCTS.forEach(p => p.sheet = p.sheet.trim());
  }catch(err){
    console.error('No se pudo cargar products.json', err);
    document.getElementById('productGrid').innerHTML = '<p class="no-results">No se pudo cargar el catálogo. Verificá que products.json esté junto a index.html.</p>';
    return;
  }
  document.getElementById('statCount').textContent = PRODUCTS.length;
  renderMosaic();
  renderCategoryStrip();
  populateBrandSelect();
  setupPriceRange();
  renderGrid();
  bindControls();
  bindModal();
  bindNav();
}

function populateBrandSelect(){
  const select = document.getElementById('brandSelect');
  const brands = [...new Set(PRODUCTS.map(p => p.brand).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'es'));
  brands.forEach(b => {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    select.appendChild(opt);
  });
  select.addEventListener('change', () => {
    activeBrand = select.value;
    renderGrid();
  });
}

function setupPriceRange(){
  const prices = PRODUCTS.map(p => p.price).filter(p => p !== null);
  const highest = Math.ceil(Math.max(...prices) / 100) * 100;
  const range = document.getElementById('priceRange');
  range.max = highest;
  range.value = highest;
  maxPrice = highest;
  document.getElementById('priceMaxLabel').textContent = 'Bs. ' + formatBs(highest);
  document.getElementById('priceMinLabel').textContent = 'Bs. 0';
  range.addEventListener('input', () => {
    maxPrice = Number(range.value);
    document.getElementById('priceMaxLabel').textContent = 'Bs. ' + formatBs(maxPrice);
    renderGrid();
  });
}

// ===== Hero mosaic =====
function renderMosaic(){
  const wrap = document.getElementById('heroMosaic');
  const picks = pickFeatured(4);
  wrap.innerHTML = picks.map((p, i) => `
    <div class="mosaic-card mc-${i+1}">
      <img src="${p.img}" alt="${escapeHtml(p.name)}" loading="lazy">
      <div class="mc-name">${escapeHtml(truncate(p.name, 42))}</div>
      <div class="mc-price">${p.price ? 'Bs. ' + formatBs(p.price) : 'Consultar'}</div>
    </div>
  `).join('');
}

function pickFeatured(n){
  // one from a spread of categories for visual variety
  const seen = new Set();
  const out = [];
  for(const p of PRODUCTS){
    if(!seen.has(p.sheet) && p.img){
      seen.add(p.sheet);
      out.push(p);
    }
    if(out.length >= n) break;
  }
  return out;
}

// ===== Category strip =====
function renderCategoryStrip(){
  const strip = document.getElementById('catStrip');
  const counts = {};
  PRODUCTS.forEach(p => counts[p.sheet] = (counts[p.sheet]||0) + 1);

  const chips = [`<button class="cat-chip active" data-cat="all">🛒 Todo <span class="cc-count">${PRODUCTS.length}</span></button>`];
  Object.keys(counts).forEach(sheet => {
    const label = CATEGORY_LABELS[sheet] || sheet;
    const icon = CATEGORY_ICONS[sheet] || "•";
    chips.push(`<button class="cat-chip" data-cat="${sheet}">${icon} ${label} <span class="cc-count">${counts[sheet]}</span></button>`);
  });
  strip.innerHTML = chips.join('');

  strip.querySelectorAll('.cat-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      strip.querySelectorAll('.cat-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderGrid();
      document.getElementById('catalogo').scrollIntoView({behavior:'smooth', block:'start'});
    });
  });
}

// ===== Grid =====
function renderGrid(){
  const grid = document.getElementById('productGrid');
  const noResults = document.getElementById('noResults');

  let list = PRODUCTS.filter(p => {
    const matchCat = activeCategory === "all" || p.sheet === activeCategory;
    const term = searchTerm.trim().toLowerCase();
    const matchSearch = !term || p.name.toLowerCase().includes(term) || p.brand.toLowerCase().includes(term);
    const matchBrand = activeBrand === "all" || p.brand === activeBrand;
    const matchPrice = p.price === null || p.price <= maxPrice;
    return matchCat && matchSearch && matchBrand && matchPrice;
  });

  list = sortList(list, sortMode);

  if(list.length === 0){
    grid.innerHTML = "";
    noResults.hidden = false;
    return;
  }
  noResults.hidden = true;

  grid.innerHTML = list.map(p => `
    <article class="product-card" data-code="${p.code}" tabindex="0" role="button" aria-label="Ver detalle de ${escapeHtml(p.name)}">
      <div class="pc-image-wrap">
        <span class="pc-badge">${escapeHtml(CATEGORY_LABELS[p.sheet] || p.sheet)}</span>
        ${p.img ? `<img src="${p.img}" alt="${escapeHtml(p.name)}" loading="lazy">` : ''}
      </div>
      <div class="pc-brand">${escapeHtml(p.brand || '')}</div>
      <div class="pc-name">${escapeHtml(p.name)}</div>
      <div class="pc-footer">
        ${p.price !== null ? `
          <div class="pc-price-tag">
            <span class="pc-price-label">Precio</span>
            <span class="pc-price"><span class="bs">Bs.</span> ${formatBs(p.price)}</span>
          </div>
        ` : `<span class="pc-price-unset">Precio a consultar</span>`}
        <span class="pc-view">↗</span>
      </div>
    </article>
  `).join('');

  grid.querySelectorAll('.product-card').forEach(card => {
    const open = () => openModal(card.dataset.code);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open(); } });
  });
}

function sortList(list, mode){
  const copy = [...list];
  if(mode === 'price-asc') copy.sort((a,b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if(mode === 'price-desc') copy.sort((a,b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
  if(mode === 'name-asc') copy.sort((a,b) => a.name.localeCompare(b.name, 'es'));
  return copy;
}

// ===== Controls =====
function bindControls(){
  const search = document.getElementById('searchInput');
  search.addEventListener('input', () => {
    searchTerm = search.value;
    renderGrid();
  });
  const sort = document.getElementById('sortSelect');
  sort.addEventListener('change', () => {
    sortMode = sort.value;
    renderGrid();
  });
}

// ===== Modal =====
function bindModal(){
  const overlay = document.getElementById('modalOverlay');
  const closeBtn = document.getElementById('modalClose');
  closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', (e) => { if(e.target === overlay) closeModal(); });
  document.addEventListener('keydown', (e) => { if(e.key === 'Escape') closeModal(); });
}

function openModal(code){
  const p = PRODUCTS.find(x => x.code === code);
  if(!p) return;
  const body = document.getElementById('modalBody');
  body.innerHTML = `
    <div class="modal-body-inner">
      <div class="modal-img-wrap">
        ${p.img ? `<img src="${p.img}" alt="${escapeHtml(p.name)}">` : ''}
      </div>
      <div>
        <div class="modal-code">${escapeHtml(p.code)} · ${escapeHtml(CATEGORY_LABELS[p.sheet] || p.sheet)}</div>
        <div class="modal-brand">${escapeHtml(p.brand || '')}</div>
        <h3 class="modal-name">${escapeHtml(p.name)}</h3>
        <div class="modal-price">
          ${p.price !== null ? `<small>Bs.</small> ${formatBs(p.price)}` : `<small>Precio a consultar</small>`}
        </div>
        <div class="modal-specs">${escapeHtml(p.specs || 'Sin especificaciones adicionales.')}</div>
        <div class="modal-actions">
          <a href="https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('Hola, quiero consultar por: ' + p.name + ' (' + p.code + ')')}" target="_blank" rel="noopener" class="btn-cta">💬 Consultar por WhatsApp</a>
        </div>
      </div>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal(){
  document.getElementById('modalOverlay').classList.remove('open');
  document.body.style.overflow = '';
}

// ===== Mobile nav =====
function bindNav(){
  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('mainNav');
  toggle.addEventListener('click', () => nav.classList.toggle('open'));
  nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
}

// ===== Helpers =====
function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
function truncate(str, n){
  return str.length > n ? str.slice(0, n-1) + '…' : str;
}

init();
