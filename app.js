const firebaseConfig = {
  projectId: 'tienda-rosario-8c860',
  appId: '1:170378554429:web:7f544e85ad017aa7b48e54',
  storageBucket: 'tienda-rosario-8c860.firebasestorage.app',
  apiKey: 'AIzaSyD4oGhyLWbsucv-UnSyL-FCpljRJXzRtcM',
  authDomain: 'tienda-rosario-8c860.firebaseapp.com',
  messagingSenderId: '170378554429'
};

let db = null;
let auth = null;
let productosRef = null;
let categoriasRef = null;

try {
  if (typeof firebase !== 'undefined') {
    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    db = firebase.firestore();
    db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    if (typeof firebase.auth === 'function') {
      auth = firebase.auth();
    }
    productosRef = db.collection('productos');
    categoriasRef = db.collection('categorias');
  }
} catch (err) {
  console.warn('Firestore no disponible en este momento:', err);
}

const DEFAULT_CATEGORIES = Array.isArray(window.BODEGA_CATEGORIES) && window.BODEGA_CATEGORIES.length > 0
  ? window.BODEGA_CATEGORIES
  : [
      { id: 'cat-gaseosas', name: 'Gaseosas', emoji: '🥤', order: 1 },
      { id: 'cat-galletas', name: 'Galletas', emoji: '🍪', order: 2 },
      { id: 'cat-golosinas', name: 'Golosinas', emoji: '🍬', order: 3 },
      { id: 'cat-bebidas', name: 'Bebidas alcohólicas', emoji: '🍷', order: 4 },
      { id: 'cat-abarrotes', name: 'Abarrotes', emoji: '🌾', order: 5 },
      { id: 'cat-lacteos', name: 'Lácteos y Pan', emoji: '🥛', order: 6 }
    ];

const DEFAULT_PRODUCTS = Array.isArray(window.BODEGA_PRODUCTS) && window.BODEGA_PRODUCTS.length > 0
  ? window.BODEGA_PRODUCTS
  : [
      { id: 'gaseosa-cola', name: 'Gaseosa Cola', unit: 'Botella de 1.5 Litros', price: 2.20, category: 'Gaseosas', image: 'img/gaseosa_cola.svg' },
      { id: 'arroz', name: 'Arroz Blanco Extra', unit: 'Bolsa de 1 Kilogramo', price: 2.10, category: 'Abarrotes', image: 'img/arroz.jpg' }
    ];

const FALLBACK_IMAGE = 'img/arroz.jpg';

const CATEGORY_FALLBACK_IMAGES = {
  'Gaseosas': 'img/gaseosa_cola.svg',
  'Galletas': 'img/galletas_chocolate.svg',
  'Golosinas': 'img/chocolates.svg',
  'Bebidas alcohólicas': 'img/vino.svg',
  'Abarrotes': 'img/arroz.jpg',
  'Lácteos y Pan': 'img/leche.jpg',
  'Helados': 'img/helado.svg',
  'Aguas, Jugos y Energizantes': 'img/agua_jugo.svg',
  'Snacks y Piqueos': 'img/snack.svg',
  'Papel Higiénico y Limpieza': 'img/papel_higienico.svg',
  'Cuidado Personal': 'img/cuidado_personal.svg'
};

const CATEGORY_COVER_IMAGES = {
  'Gaseosas': 'img/cat-gaseosas.jpg',
  'Galletas': 'img/cat-galletas.jpg',
  'Golosinas': 'img/cat-golosinas.jpg',
  'Bebidas alcohólicas': 'img/cat-bebidas.jpg',
  'Abarrotes': 'img/arroz.jpg',
  'Lácteos y Pan': 'img/leche.jpg',
  'Helados': 'img/cat-helados.jpg',
  'Aguas, Jugos y Energizantes': 'img/cat-aguas-jugos.jpg',
  'Snacks y Piqueos': 'img/cat-snacks.jpg',
  'Papel Higiénico y Limpieza': 'img/cat-papel-limpieza.jpg',
  'Cuidado Personal': 'img/cat-cuidado-personal.jpg'
};

function getFallbackImageForCategory(categoryName) {
  return CATEGORY_FALLBACK_IMAGES[categoryName] || FALLBACK_IMAGE;
}

function getCategoryCoverImage(cat) {
  if (cat && cat.image) return cat.image;
  if (cat && CATEGORY_COVER_IMAGES[cat.name]) return CATEGORY_COVER_IMAGES[cat.name];
  const sample = products.find(
    (p) => p.category === cat?.name && p.image && !String(p.image).endsWith('.svg')
  );
  return sample ? sample.image : FALLBACK_IMAGE;
}

const STORAGE_KEYS = {
  viewMode: 'tr_view_mode',
  sortBy: 'tr_sort_by',
  largeText: 'tr_large_text',
  theme: 'tr_theme',
  adminPinHash: 'tr_admin_pin_hash',
  categoriesCache: 'tr_categories_cache',
  productsCache: 'tr_products_cache'
};
const ADMIN_PIN_SESSION_KEY = 'tr_admin_pin_ok';
const DEFAULT_ADMIN_PIN = '2026';

function readStorage(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignorar si almacenamiento está lleno o restringido
  }
}

function readJsonStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Si excede cuota (ej. data URLs grandes), intentar guardar omitiendo data URLs pesadas
    try {
      const compact = items.map((item) =>
        item && typeof item.image === 'string' && item.image.startsWith('data:') && item.image.length > 8192
          ? { ...item, image: FALLBACK_IMAGE }
          : item
      );
      localStorage.setItem(key, JSON.stringify(compact));
    } catch {
      // Ignorar
    }
  }
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function indexProduct(product) {
  const searchKey = normalizeText(`${product.name || ''} ${product.category || ''} ${product.unit || ''}`);
  return { ...product, _searchKey: searchKey };
}

const cachedCategories = readJsonStorage(STORAGE_KEYS.categoriesCache);
const cachedProducts = readJsonStorage(STORAGE_KEYS.productsCache);

let categories = (cachedCategories || DEFAULT_CATEGORIES).map((c) => ({ ...c }));
let products = (cachedProducts || DEFAULT_PRODUCTS).map(indexProduct);
let hasSeededProducts = false;
let hasSeededCategories = false;
let isSynced = false;
let currentTab = 'home';
let activeCategory = 'Todas';
let searchTerm = '';
let viewMode = readStorage(STORAGE_KEYS.viewMode, 'grid') === 'list' ? 'list' : 'grid';
let sortBy = ['category', 'price-asc', 'price-desc', 'name-asc'].includes(readStorage(STORAGE_KEYS.sortBy, 'category'))
  ? readStorage(STORAGE_KEYS.sortBy, 'category')
  : 'category';
let pendingPhotoDataUrl = '';
let photoMode = 'search';
let hasCustomImageSearch = false;
let productPendingDeleteId = null;
let selectedDetailProductId = null;
let searchDebounceTimer = null;
let urlInputDebounceTimer = null;
let activeImageSearchController = null;
let isSelectMode = false;
const selectedProductIds = new Set();
let isAdmin = false;
let adminAuthMethod = '';
let adminUserEmail = '';
let activeAdminTab = 'email';

// Views & Tabs
const viewHome = document.getElementById('viewHome');
const viewCatalog = document.getElementById('viewCatalog');
const tabHomeBtn = document.getElementById('tabHomeBtn');
const tabCatalogBtn = document.getElementById('tabCatalogBtn');
const desktopTabHomeBtn = document.getElementById('desktopTabHomeBtn');
const desktopTabCatalogBtn = document.getElementById('desktopTabCatalogBtn');

// Home elements
const homeCategoriesGrid = document.getElementById('homeCategoriesGrid');
const homeAddProductBtn = document.getElementById('homeAddProductBtn');
const manageCategoriesHomeBtn = document.getElementById('manageCategoriesHomeBtn');

// Theme & Admin elements
const themeToggleBtn = document.getElementById('themeToggleBtn');
const themeColorMeta = document.getElementById('themeColorMeta');
const adminToggleBtn = document.getElementById('adminToggleBtn');
const adminModal = document.getElementById('adminModal');
const adminModalBackdrop = document.getElementById('adminModalBackdrop');
const closeAdminModalBtn = document.getElementById('closeAdminModalBtn');
const adminLoginView = document.getElementById('adminLoginView');
const adminMethodEmailBtn = document.getElementById('adminMethodEmailBtn');
const adminMethodPinBtn = document.getElementById('adminMethodPinBtn');
const adminEmailForm = document.getElementById('adminEmailForm');
const adminEmailInput = document.getElementById('adminEmailInput');
const adminPasswordInput = document.getElementById('adminPasswordInput');
const adminEmailError = document.getElementById('adminEmailError');
const adminEmailSubmitBtn = document.getElementById('adminEmailSubmitBtn');
const adminPinForm = document.getElementById('adminPinForm');
const adminPinInput = document.getElementById('adminPinInput');
const adminPinError = document.getElementById('adminPinError');
const adminPinSubmitBtn = document.getElementById('adminPinSubmitBtn');
const adminSessionView = document.getElementById('adminSessionView');
const adminSessionInfo = document.getElementById('adminSessionInfo');
const adminChangePinForm = document.getElementById('adminChangePinForm');
const adminNewPinInput = document.getElementById('adminNewPinInput');
const adminSavePinBtn = document.getElementById('adminSavePinBtn');
const adminChangePinMsg = document.getElementById('adminChangePinMsg');
const adminLogoutBtn = document.getElementById('adminLogoutBtn');

// Catalog elements
const catalogContainer = document.getElementById('catalogContainer');
const resultsCount = document.getElementById('resultsCount');
const emptyState = document.getElementById('emptyState');
const searchInput = document.getElementById('searchInput');
const searchShortcutHint = document.getElementById('searchShortcutHint');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const sortSelect = document.getElementById('sortSelect');
const viewGridBtn = document.getElementById('viewGridBtn');
const viewListBtn = document.getElementById('viewListBtn');
const resetFiltersBtn = document.getElementById('resetFiltersBtn');
const categoryButtons = document.getElementById('categoryButtons');
const textSizeBtn = document.getElementById('textSizeBtn');
const printCatalogBtn = document.getElementById('printCatalogBtn');
const printDateLine = document.getElementById('printDateLine');
const addProductBtn = document.getElementById('addProductBtn');
const manageCategoriesCatalogBtn = document.getElementById('manageCategoriesCatalogBtn');
const toggleSelectModeBtn = document.getElementById('toggleSelectModeBtn');
const bulkSelectBar = document.getElementById('bulkSelectBar');
const bulkSelectCount = document.getElementById('bulkSelectCount');
const selectAllVisibleBtn = document.getElementById('selectAllVisibleBtn');
const clearSelectionBtn = document.getElementById('clearSelectionBtn');
const bulkDeleteBtn = document.getElementById('bulkDeleteBtn');
const exitSelectModeBtn = document.getElementById('exitSelectModeBtn');
const toastRegion = document.getElementById('toastRegion');

// Product Detail Modal
const productDetailModal = document.getElementById('productDetailModal');
const detailModalBackdrop = document.getElementById('detailModalBackdrop');
const closeDetailModalBtn = document.getElementById('closeDetailModalBtn');
const detailCategoryBadge = document.getElementById('detailCategoryBadge');
const detailMoreBtn = document.getElementById('detailMoreBtn');
const detailDropdownMenu = document.getElementById('detailDropdownMenu');
const detailEditBtn = document.getElementById('detailEditBtn');
const detailQuickEditBtn = document.getElementById('detailQuickEditBtn');
const detailDeleteBtn = document.getElementById('detailDeleteBtn');
const detailImage = document.getElementById('detailImage');
const detailName = document.getElementById('detailName');
const detailUnit = document.getElementById('detailUnit');
const detailPrice = document.getElementById('detailPrice');

// Product Form Modal
const productModal = document.getElementById('productModal');
const productModalTitle = document.getElementById('productModalTitle');
const productModalBackdrop = document.getElementById('productModalBackdrop');
const closeModalBtn = document.getElementById('closeModalBtn');
const cancelFormBtn = document.getElementById('cancelFormBtn');
const productForm = document.getElementById('productForm');
const productIdInput = document.getElementById('productIdInput');
const productNameInput = document.getElementById('productNameInput');
const productPriceInput = document.getElementById('productPriceInput');
const productCategoryInput = document.getElementById('productCategoryInput');
const productUnitInput = document.getElementById('productUnitInput');
const photoModeSearchBtn = document.getElementById('photoModeSearchBtn');
const photoModeUrlBtn = document.getElementById('photoModeUrlBtn');
const photoModeFileBtn = document.getElementById('photoModeFileBtn');
const photoSearchPanel = document.getElementById('photoSearchPanel');
const photoUrlPanel = document.getElementById('photoUrlPanel');
const photoFilePanel = document.getElementById('photoFilePanel');
const imageSearchInput = document.getElementById('imageSearchInput');
const runImageSearchBtn = document.getElementById('runImageSearchBtn');
const imageSearchStatus = document.getElementById('imageSearchStatus');
const imageSearchResults = document.getElementById('imageSearchResults');
const googleImagesLink = document.getElementById('googleImagesLink');
const productPhotoUrlInput = document.getElementById('productPhotoUrlInput');
const productPhotoInput = document.getElementById('productPhotoInput');
const photoPreviewWrap = document.getElementById('photoPreviewWrap');
const photoPreviewImg = document.getElementById('photoPreviewImg');
const photoPreviewMeta = document.getElementById('photoPreviewMeta');
const photoPreviewError = document.getElementById('photoPreviewError');
const removePhotoBtn = document.getElementById('removePhotoBtn');
const saveProductBtn = document.getElementById('saveProductBtn');

// Categories Modal
const categoriesModal = document.getElementById('categoriesModal');
const categoriesModalBackdrop = document.getElementById('categoriesModalBackdrop');
const closeCategoriesModalBtn = document.getElementById('closeCategoriesModalBtn');
const categoryForm = document.getElementById('categoryForm');
const categoryEditIdInput = document.getElementById('categoryEditIdInput');
const categoryEmojiInput = document.getElementById('categoryEmojiInput');
const categoryNameInput = document.getElementById('categoryNameInput');
const saveCategoryBtn = document.getElementById('saveCategoryBtn');
const saveCategoryBtnIcon = document.getElementById('saveCategoryBtnIcon');
const saveCategoryBtnLabel = document.getElementById('saveCategoryBtnLabel');
const cancelCategoryEditBtn = document.getElementById('cancelCategoryEditBtn');
const categoriesManageList = document.getElementById('categoriesManageList');

// Delete Modal
const deleteModal = document.getElementById('deleteModal');
const deleteModalBackdrop = document.getElementById('deleteModalBackdrop');
const deleteModalMessage = document.getElementById('deleteModalMessage');
const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

function formatPrice(amount) {
  return 'S/\u00A0' + Number(amount).toFixed(2);
}

function formatPriceHtml(amount) {
  return `<span class="price-currency">S/</span><span class="price-amount">${Number(amount).toFixed(2)}</span>`;
}

function showToast(message) {
  if (!toastRegion) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  toastRegion.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-leaving');
    setTimeout(() => toast.remove(), 220);
  }, 2400);
}

function runWithTransition(callback) {
  callback();
}

function getCategoryCountsMap() {
  const counts = new Map();
  for (let i = 0; i < products.length; i += 1) {
    const catName = products[i].category;
    counts.set(catName, (counts.get(catName) || 0) + 1);
  }
  return counts;
}

function setViewMode(mode, persist = true) {
  viewMode = mode === 'list' ? 'list' : 'grid';
  const isList = viewMode === 'list';
  runWithTransition(() => {
    catalogContainer.classList.toggle('is-list-view', isList);
    if (viewGridBtn && viewListBtn) {
      viewGridBtn.classList.toggle('active', !isList);
      viewGridBtn.setAttribute('aria-pressed', String(!isList));
      viewListBtn.classList.toggle('active', isList);
      viewListBtn.setAttribute('aria-pressed', String(isList));
    }
  });
  if (persist) {
    writeStorage(STORAGE_KEYS.viewMode, viewMode);
  }
}

function updateSearchUiState() {
  const hasText = searchInput.value.length > 0;
  clearSearchBtn.classList.toggle('hidden', !hasText);
  if (searchShortcutHint) {
    searchShortcutHint.classList.toggle('hidden', hasText);
  }
}

function updateBulkSelectionUi() {
  const count = selectedProductIds.size;
  if (bulkSelectCount) {
    bulkSelectCount.textContent = count === 1 ? '1 seleccionado' : `${count} seleccionados`;
  }
  if (bulkDeleteBtn) {
    bulkDeleteBtn.disabled = count === 0;
  }
  if (clearSelectionBtn) {
    clearSelectionBtn.disabled = count === 0;
  }
}

function toggleSelectMode(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : !isSelectMode;
  if (next && !isAdmin) return;
  isSelectMode = next;
  catalogContainer.classList.toggle('is-select-mode', isSelectMode);
  if (bulkSelectBar) {
    bulkSelectBar.classList.toggle('hidden', !isSelectMode);
  }
  if (toggleSelectModeBtn) {
    toggleSelectModeBtn.setAttribute('aria-pressed', String(isSelectMode));
    toggleSelectModeBtn.textContent = isSelectMode ? 'Cancelar selección' : 'Seleccionar';
  }
  if (!isSelectMode) {
    selectedProductIds.clear();
    catalogContainer.querySelectorAll('.product-card.is-selected').forEach((card) => {
      card.classList.remove('is-selected');
      card.setAttribute('aria-pressed', 'false');
    });
  }
  updateBulkSelectionUi();
}

function toggleProductSelection(productId, cardEl) {
  if (!productId) return;
  const willSelect = !selectedProductIds.has(productId);
  if (willSelect) {
    selectedProductIds.add(productId);
  } else {
    selectedProductIds.delete(productId);
  }
  if (cardEl) {
    cardEl.classList.toggle('is-selected', willSelect);
    cardEl.setAttribute('aria-pressed', String(willSelect));
  }
  updateBulkSelectionUi();
}

async function seedDefaultCategories() {
  if (!db || !categoriasRef || hasSeededCategories) return;
  hasSeededCategories = true;
  const batch = db.batch();
  DEFAULT_CATEGORIES.forEach((cat) => {
    batch.set(categoriasRef.doc(cat.id), {
      name: cat.name,
      emoji: cat.emoji,
      order: cat.order
    });
  });
  await batch.commit();
}

async function seedDefaultProducts() {
  if (!db || !productosRef || hasSeededProducts) return;
  hasSeededProducts = true;
  const batch = db.batch();
  DEFAULT_PRODUCTS.forEach((item, index) => {
    batch.set(productosRef.doc(item.id), {
      name: item.name,
      unit: item.unit,
      price: item.price,
      category: item.category,
      image: item.image,
      createdAt: Date.now() - index
    });
  });
  await batch.commit();
}

function compressImageToDataUrl(file, maxWidth = 480, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Imagen inválida'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function switchTab(tabName) {
  currentTab = tabName;
  const isHome = tabName === 'home';

  viewHome.classList.toggle('hidden', !isHome);
  viewCatalog.classList.toggle('hidden', isHome);

  tabHomeBtn.classList.toggle('active', isHome);
  tabCatalogBtn.classList.toggle('active', !isHome);
  desktopTabHomeBtn.classList.toggle('active', isHome);
  desktopTabCatalogBtn.classList.toggle('active', !isHome);

  if (isHome) {
    tabHomeBtn.setAttribute('aria-current', 'page');
    desktopTabHomeBtn.setAttribute('aria-current', 'page');
    tabCatalogBtn.removeAttribute('aria-current');
    desktopTabCatalogBtn.removeAttribute('aria-current');
    renderHomeCategories();
  } else {
    tabCatalogBtn.setAttribute('aria-current', 'page');
    desktopTabCatalogBtn.setAttribute('aria-current', 'page');
    tabHomeBtn.removeAttribute('aria-current');
    desktopTabHomeBtn.removeAttribute('aria-current');
    renderCatalog();
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

function setActiveCategory(categoryName) {
  activeCategory = categoryName;
  document.querySelectorAll('.category-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.category === categoryName);
  });
}

function renderCategoryPillsAndSelect() {
  const pillsFrag = document.createDocumentFragment();
  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `category-btn ${activeCategory === 'Todas' ? 'active' : ''}`;
  allBtn.dataset.category = 'Todas';
  allBtn.textContent = 'Todas';
  pillsFrag.appendChild(allBtn);

  const selectFrag = document.createDocumentFragment();
  categories.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `category-btn ${activeCategory === cat.name ? 'active' : ''}`;
    btn.dataset.category = cat.name;
    btn.textContent = cat.name;
    pillsFrag.appendChild(btn);

    const opt = document.createElement('option');
    opt.value = cat.name;
    opt.textContent = cat.name;
    selectFrag.appendChild(opt);
  });

  categoryButtons.innerHTML = '';
  categoryButtons.appendChild(pillsFrag);

  const prevValue = productCategoryInput.value;
  productCategoryInput.innerHTML = '';
  productCategoryInput.appendChild(selectFrag);
  if (categories.some((c) => c.name === prevValue)) {
    productCategoryInput.value = prevValue;
  }
}

function renderHomeCategories() {
  const countsMap = getCategoryCountsMap();
  const frag = document.createDocumentFragment();

  categories.forEach((cat) => {
    const count = countsMap.get(cat.name) || 0;
    const coverSrc = getCategoryCoverImage(cat);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'home-category-card';
    card.dataset.category = cat.name;

    card.innerHTML = `
      <div class="home-category-photo-wrap">
        <img
          src="${escapeHtml(coverSrc)}"
          alt="${escapeHtml(cat.name)}"
          class="home-category-photo"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          width="512"
          height="512"
        >
      </div>
      <div class="home-category-meta">
        <span class="home-category-name">${escapeHtml(cat.name)}</span>
        <span class="home-category-count">${count === 1 ? '1 producto' : `${count} productos`}</span>
      </div>
    `;

    card.addEventListener('click', () => {
      setActiveCategory(cat.name);
      switchTab('catalog');
    });

    frag.appendChild(card);
  });

  homeCategoriesGrid.innerHTML = '';
  homeCategoriesGrid.appendChild(frag);
}

function getFilteredProducts() {
  const normalizedQuery = normalizeText(searchTerm.trim());
  return products.filter((product) => {
    const matchesCategory = activeCategory === 'Todas' || product.category === activeCategory;
    if (!matchesCategory) return false;
    if (normalizedQuery === '') return true;
    const key = product._searchKey || normalizeText(`${product.name} ${product.category} ${product.unit || ''}`);
    return key.includes(normalizedQuery);
  });
}

function getSortedProducts(items) {
  if (sortBy === 'price-asc') {
    return [...items].sort((a, b) => Number(a.price) - Number(b.price));
  }
  if (sortBy === 'price-desc') {
    return [...items].sort((a, b) => Number(b.price) - Number(a.price));
  }
  if (sortBy === 'name-asc') {
    return [...items].sort((a, b) => String(a.name).localeCompare(String(b.name), 'es'));
  }
  return items;
}

function createProductCard(product) {
  const card = document.createElement('article');
  const isSelected = isSelectMode && selectedProductIds.has(product.id);
  card.className = isSelected ? 'product-card is-selected' : 'product-card';
  card.dataset.productId = product.id;
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-pressed', String(isSelected));
  card.setAttribute('aria-label', `Ver ${product.name}, ${formatPrice(product.price)}`);

  const imgSrc = escapeHtml(product.image || getFallbackImageForCategory(product.category));
  const safeName = escapeHtml(product.name);
  const safeCategory = escapeHtml(product.category || '');
  const safeUnit = escapeHtml(product.unit || 'Presentación estándar');

  card.innerHTML = `
    <div class="product-image-wrap">
      <span class="product-select-check" aria-hidden="true">
        <svg class="select-check-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
      </span>
      <img
        src="${imgSrc}"
        alt="${safeName}"
        class="product-image"
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        data-fallback-category="${safeCategory}"
        width="512"
        height="512"
      >
    </div>
    <div class="product-body">
      <div class="product-body-main">
        <span class="product-inline-category">${safeCategory}</span>
        <h3 class="product-name">${safeName}</h3>
        <p class="product-unit">${safeUnit}</p>
      </div>
      <p class="product-price">${formatPriceHtml(product.price)}</p>
    </div>
  `;

  return card;
}

function renderCatalog() {
  const filtered = getFilteredProducts();
  catalogContainer.innerHTML = '';

  const syncSuffix = isSynced ? ' · Sincronizado' : '';

  if (filtered.length === 0) {
    resultsCount.textContent = `0 productos${syncSuffix}`;
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  resultsCount.textContent =
    (filtered.length === 1
      ? '1 producto'
      : `${filtered.length} productos`) + syncSuffix;

  const frag = document.createDocumentFragment();

  if (sortBy !== 'category') {
    const sorted = getSortedProducts(filtered);
    const label = activeCategory === 'Todas' ? 'Todos los artículos' : activeCategory;
    frag.appendChild(buildCategoryGroup(label, label, sorted));
    catalogContainer.appendChild(frag);
    return;
  }

  const visibleCategories =
    activeCategory === 'Todas'
      ? categories
      : categories.filter((cat) => cat.name === activeCategory);

  const renderedIds = new Set();

  visibleCategories.forEach((cat) => {
    const items = filtered.filter((p) => p.category === cat.name);
    if (items.length === 0) return;

    items.forEach((p) => renderedIds.add(p.id));
    frag.appendChild(buildCategoryGroup(cat.name, cat.name, items));
  });

  if (activeCategory === 'Todas') {
    const uncategorized = filtered.filter((p) => !renderedIds.has(p.id));
    if (uncategorized.length > 0) {
      frag.appendChild(buildCategoryGroup('Otros', 'Otros productos', uncategorized));
    }
  }

  catalogContainer.appendChild(frag);
}

function buildCategoryGroup(ariaLabel, titleText, items) {
  const section = document.createElement('section');
  section.className = 'category-group';
  section.setAttribute('aria-label', ariaLabel);

  const header = document.createElement('div');
  header.className = 'category-group-header';
  header.innerHTML = `
    <h2 class="category-group-title">${escapeHtml(titleText)}</h2>
    <span class="category-group-count">${items.length === 1 ? '1 producto' : `${items.length} productos`}</span>
  `;

  const grid = document.createElement('div');
  grid.className = 'product-grid';
  const gridFrag = document.createDocumentFragment();
  items.forEach((product) => {
    gridFrag.appendChild(createProductCard(product));
  });
  grid.appendChild(gridFrag);

  section.appendChild(header);
  section.appendChild(grid);
  return section;
}

// Modal Categorías
function renderCategoriesManageList() {
  categoriesManageList.innerHTML = '';

  categories.forEach((cat) => {
    const count = products.filter((p) => p.category === cat.name).length;
    const coverSrc = getCategoryCoverImage(cat);
    const row = document.createElement('div');
    row.className = 'category-manage-item';
    row.innerHTML = `
      <div class="category-manage-info">
        <img
          src="${escapeHtml(coverSrc)}"
          alt=""
          class="category-manage-thumb"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          width="36"
          height="36"
        >
        <div class="category-manage-text">
          <div class="category-manage-name">${escapeHtml(cat.name)}</div>
          <span class="category-manage-count">${count === 1 ? '1 producto' : `${count} productos`}</span>
        </div>
      </div>
      <div class="category-manage-actions">
        <button type="button" class="btn btn-secondary btn-compact" data-cat-edit="${escapeHtml(cat.id)}">Editar</button>
        <button type="button" class="btn btn-danger-outline btn-compact" data-cat-del="${escapeHtml(cat.id)}">Eliminar</button>
      </div>
    `;
    categoriesManageList.appendChild(row);
  });
}

function resetCategoryForm() {
  categoryEditIdInput.value = '';
  categoryEmojiInput.value = '';
  categoryNameInput.value = '';
  if (saveCategoryBtnLabel) {
    saveCategoryBtnLabel.textContent = 'Añadir';
  } else {
    saveCategoryBtn.textContent = 'Añadir';
  }
  if (saveCategoryBtnIcon) {
    saveCategoryBtnIcon.classList.remove('hidden');
  }
  cancelCategoryEditBtn.classList.add('hidden');
}

function openCategoriesModal() {
  if (!isAdmin) return;
  resetCategoryForm();
  renderCategoriesManageList();
  categoriesModal.classList.remove('hidden');
  categoryNameInput.focus();
}

function closeCategoriesModal() {
  categoriesModal.classList.add('hidden');
}

// Helpers y Buscador Automático de Imágenes
function isHttpUrl(value) {
  return /^https?:\/\/\S+$/i.test(String(value || '').trim());
}

function formatPhotoMeta(src) {
  if (!src) return '';
  if (isHttpUrl(src)) {
    return 'Enlace externo · muy ligero';
  }
  if (src.startsWith('data:image/')) {
    const kb = Math.max(1, Math.round((src.length * 0.75) / 1024));
    return `Foto en base de datos (~${kb} KB)`;
  }
  return 'Imagen predeterminada';
}

function buildDefaultImageQuery(name, unit) {
  return [name, unit]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
}

function extractSizeTokens(text) {
  const norm = normalizeText(text).replace(/,/g, '.');
  const tokens = new Set();
  const regex = /(\d+(?:\.\d+)?)\s*(litros?|l\b|ml\b|g\b|gr\b|kg\b|kilogramos?|oz\b|unid(?:ades)?\b|rollos?\b)/gi;
  let match;
  while ((match = regex.exec(norm)) !== null) {
    const num = match[1];
    let unit = match[2];
    if (unit.startsWith('litro') || unit === 'l') unit = 'l';
    else if (unit.startsWith('kilogramo') || unit === 'kg') unit = 'kg';
    else if (unit === 'gr' || unit === 'g') unit = 'g';
    else if (unit.startsWith('unid')) unit = 'u';
    else if (unit.startsWith('rollo')) unit = 'rollos';
    tokens.add(`${num}${unit}`);
    tokens.add(`${num} ${unit}`);
  }
  return Array.from(tokens);
}

function buildCompactQuery(name, unit) {
  const cleanName = String(name || '').trim();
  const sizeTokens = extractSizeTokens(unit || '');
  const compactSize = sizeTokens.find((t) => !t.includes(' ')) || '';
  const unitNorm = normalizeText(unit || '');
  const extras = [];
  if (unitNorm.includes('lata')) extras.push('lata');
  if (unitNorm.includes('retornable')) extras.push('retornable');
  if (unitNorm.includes('tubo')) extras.push('tubo');
  if (unitNorm.includes('six pack') || unitNorm.includes('pack')) extras.push('pack');
  if (compactSize) extras.push(compactSize);
  return [cleanName, ...extras].filter(Boolean).join(' ').trim();
}

function extractCoreQuery(fullQuery, nameHint) {
  if (nameHint && nameHint.trim()) return nameHint.trim();
  const stopWords = new Set([
    'botella', 'personal', 'paquete', 'bolsa', 'familiar', 'lata', 'caja', 'sobre',
    'pote', 'tubo', 'unidad', 'unidades', 'rollo', 'rollos', 'litros', 'litro',
    'kilogramo', 'kilogramos', 'gramos', 'ml', 'gr', 'kg', 'de', 'con', 'en', 'x'
  ]);
  const words = String(fullQuery || '')
    .trim()
    .split(/\s+/)
    .filter((w) => {
      const n = normalizeText(w).replace(/[(),.]/g, '');
      return n.length > 1 && !stopWords.has(n) && !/^\d+(?:\.\d+)?(?:l|ml|g|gr|kg|u)?$/.test(n);
    });
  return words.slice(0, 4).join(' ').trim() || String(fullQuery || '').trim();
}

function scoreImageCandidate(item, fullQuery, unitHint) {
  const haystack = normalizeText(`${item.title || ''} ${item.quantity || ''}`).replace(/,/g, '.');
  const fullNorm = normalizeText(fullQuery).replace(/,/g, '.');
  const unitNorm = normalizeText(unitHint || '').replace(/,/g, '.');
  let score = 0;

  // Prioridad alta a coincidencia exacta de tamaño (ej. 3l, 1.5l, 355ml, 108g)
  const wantedSizes = extractSizeTokens(`${unitHint || ''} ${fullQuery}`);
  const itemSizes = extractSizeTokens(`${item.title || ''} ${item.quantity || ''}`);
  let matchedSize = false;
  for (const ws of wantedSizes) {
    if (itemSizes.includes(ws) || haystack.includes(ws)) {
      score += 120;
      matchedSize = true;
      break;
    }
  }
  if (!matchedSize && wantedSizes.length > 0 && itemSizes.length > 0) {
    score -= 25;
  }

  // Palabras clave de envase / formato
  const formatWords = ['lata', 'retornable', 'vidrio', 'tubo', 'pack', 'six', 'sin azucar', 'light', 'integral', 'doble hoja', 'mega', 'bidon', 'sachet', 'frasco'];
  for (const fw of formatWords) {
    if ((unitNorm.includes(fw) || fullNorm.includes(fw)) && haystack.includes(fw)) {
      score += 40;
    }
  }

  // Penalizar combos de comida cuando no se buscaron esos términos
  const comboTerms = ['pollo rostizado', 'combo', 'lonchera', '+'];
  let isIrrelevantCombo = false;
  for (const ct of comboTerms) {
    if (haystack.includes(ct) && !fullNorm.includes(ct)) {
      score -= 95;
      isIrrelevantCombo = true;
      break;
    }
  }

  // Coincidencia de palabras del texto buscado
  const queryWords = fullNorm.split(/\s+/).filter((w) => w.length > 2);
  for (const w of queryWords) {
    if (haystack.includes(w)) score += 10;
  }

  if (!isIrrelevantCombo) {
    if (item.source === 'Plaza Vea') score += 85;
    else if (item.source === 'Metro' || item.source === 'Wong') score += 75;
    else if (item.source === 'Catálogo' || item.source === 'Productos' || item.source === 'Cuidado') score += 15;
  }

  return score;
}

function updateGoogleImagesLink(queryText) {
  if (!googleImagesLink) return;
  const q = (queryText || buildDefaultImageQuery(productNameInput.value, productUnitInput.value)).trim();
  googleImagesLink.href = q
    ? `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q + ' producto peru')}`
    : 'https://www.google.com/search?tbm=isch';
}

function syncDefaultImageSearchQuery() {
  if (!imageSearchInput || hasCustomImageSearch) return;
  const combined = buildDefaultImageQuery(productNameInput.value, productUnitInput.value);
  imageSearchInput.value = combined;
  updateGoogleImagesLink(combined);
}

function setPhotoMode(mode) {
  photoMode = ['search', 'url', 'file'].includes(mode) ? mode : 'search';
  const tabs = [
    { btn: photoModeSearchBtn, panel: photoSearchPanel, active: photoMode === 'search' },
    { btn: photoModeUrlBtn, panel: photoUrlPanel, active: photoMode === 'url' },
    { btn: photoModeFileBtn, panel: photoFilePanel, active: photoMode === 'file' }
  ];
  tabs.forEach(({ btn, panel, active }) => {
    if (btn) {
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    if (panel) {
      panel.classList.toggle('hidden', !active);
    }
  });

  if (photoMode === 'search' && imageSearchInput) {
    if (!imageSearchInput.value.trim()) {
      syncDefaultImageSearchQuery();
    }
    updateGoogleImagesLink(imageSearchInput.value);
  }
}

async function fetchJsonWithTimeout(url, signal, timeoutMs = 6500) {
  const timer = setTimeout(() => {
    if (signal && !signal.aborted && typeof signal._abort === 'function') {
      signal._abort();
    }
  }, timeoutMs);
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchProductImages(fullQuery, category, controller, nameHint = '', unitHint = '') {
  const timeoutCtrl = new AbortController();
  const onParentAbort = () => timeoutCtrl.abort();
  controller.signal.addEventListener('abort', onParentAbort, { once: true });
  timeoutCtrl.signal._abort = () => timeoutCtrl.abort();

  const compactQuery = buildCompactQuery(nameHint || extractCoreQuery(fullQuery), unitHint || fullQuery);
  const coreQuery = extractCoreQuery(fullQuery, nameHint);

  const offQueries = Array.from(
    new Set([fullQuery, compactQuery, coreQuery].map((s) => s.trim()).filter(Boolean))
  );

  const mapOffHits = (json) => {
    if (!json || !Array.isArray(json.hits)) return [];
    return json.hits
      .map((h) => {
        const qty = h.quantity ? String(h.quantity).trim() : '';
        const baseTitle = h.product_name || fullQuery;
        return {
          url: h.image_front_url || h.image_url || h.image_front_small_url || '',
          title: qty ? `${baseTitle} · ${qty}` : baseTitle,
          quantity: qty,
          source: 'Catálogo'
        };
      })
      .filter((item) => isHttpUrl(item.url));
  };

  const tasks = [];

  // 0. Tiendas peruanas (Plaza Vea, Metro, Wong) vía servidor local si está disponible
  tasks.push(
    fetchJsonWithTimeout(
      `/api/store-images?q=${encodeURIComponent(fullQuery)}&compact=${encodeURIComponent(compactQuery)}&core=${encodeURIComponent(coreQuery)}`,
      timeoutCtrl.signal,
      5500
    ).then((json) => {
      if (!json || !Array.isArray(json.items)) return [];
      return json.items.filter((item) => item && isHttpUrl(item.url));
    })
  );

  // 1. Open Food Facts con término completo, compacto (tamaño) y base (con campo quantity)
  offQueries.forEach((queryVariant, idx) => {
    const pageSize = idx === offQueries.length - 1 ? 24 : 10;
    tasks.push(
      fetchJsonWithTimeout(
        `https://search.openfoodfacts.org/search?q=${encodeURIComponent(queryVariant)}&page_size=${pageSize}&fields=product_name,quantity,image_front_url,image_front_small_url,image_url`,
        timeoutCtrl.signal
      ).then(mapOffHits)
    );
  });

  // 2. Open Products Facts / Open Beauty Facts según categoría
  if (category === 'Papel Higiénico y Limpieza') {
    tasks.push(
      fetchJsonWithTimeout(
        `https://world.openproductsfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(compactQuery || fullQuery)}&search_simple=1&action=process&json=1&page_size=12&fields=product_name,quantity,image_front_url`,
        timeoutCtrl.signal
      ).then((json) => {
        if (!json || !Array.isArray(json.products)) return [];
        return json.products
          .map((p) => ({
            url: p.image_front_url || '',
            title: p.quantity ? `${p.product_name || fullQuery} · ${p.quantity}` : (p.product_name || fullQuery),
            quantity: p.quantity || '',
            source: 'Productos'
          }))
          .filter((item) => isHttpUrl(item.url));
      })
    );
  } else if (category === 'Cuidado Personal') {
    tasks.push(
      fetchJsonWithTimeout(
        `https://world.openbeautyfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(compactQuery || fullQuery)}&search_simple=1&action=process&json=1&page_size=12&fields=product_name,quantity,image_front_url`,
        timeoutCtrl.signal
      ).then((json) => {
        if (!json || !Array.isArray(json.products)) return [];
        return json.products
          .map((p) => ({
            url: p.image_front_url || '',
            title: p.quantity ? `${p.product_name || fullQuery} · ${p.quantity}` : (p.product_name || fullQuery),
            quantity: p.quantity || '',
            source: 'Cuidado'
          }))
          .filter((item) => isHttpUrl(item.url));
      })
    );
  }

  // 3. Wikimedia Commons buscando con el término completo (nombre + presentación)
  tasks.push(
    fetchJsonWithTimeout(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(fullQuery)}&gsrlimit=8&prop=imageinfo&iiprop=url|mime&iiurlwidth=400&format=json&origin=*`,
      timeoutCtrl.signal
    ).then((json) => {
      const pages = Object.values(json?.query?.pages || {});
      return pages
        .map((p) => {
          const info = p.imageinfo?.[0];
          const mime = info?.mime || '';
          if (!/^image\/(jpeg|png|webp)$/i.test(mime)) return null;
          const url = info?.thumburl || info?.url || '';
          const cleanTitle = String(p.title || fullQuery)
            .replace(/^File:/i, '')
            .replace(/\.[a-z0-9]+$/i, '');
          return { url, title: cleanTitle, quantity: '', source: 'Commons' };
        })
        .filter((item) => item && isHttpUrl(item.url));
    })
  );

  const settled = await Promise.allSettled(tasks);
  controller.signal.removeEventListener('abort', onParentAbort);

  const combined = [];
  const seenUrls = new Set();
  for (const res of settled) {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue;
    for (const item of res.value) {
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      combined.push({
        ...item,
        _score: scoreImageCandidate(item, fullQuery, unitHint)
      });
    }
  }

  combined.sort((a, b) => b._score - a._score);
  return combined.slice(0, 12);
}

function renderImageSearchResults(items) {
  if (!imageSearchResults) return;
  imageSearchResults.innerHTML = '';

  if (!items || items.length === 0) {
    imageSearchResults.classList.add('hidden');
    return;
  }

  const frag = document.createDocumentFragment();
  items.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = pendingPhotoDataUrl === item.url ? 'image-search-option is-selected' : 'image-search-option';
    btn.dataset.imageUrl = item.url;
    btn.title = `${item.title} (${item.source})`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(pendingPhotoDataUrl === item.url));

    btn.innerHTML = `
      <div class="image-search-thumb-wrap">
        <span class="image-search-source">${escapeHtml(item.source || '')}</span>
        <img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.title)}" class="image-search-thumb" loading="lazy" referrerpolicy="no-referrer">
      </div>
      <span class="image-search-label">${escapeHtml(item.title)}</span>
    `;

    const thumb = btn.querySelector('img');
    if (thumb) {
      thumb.addEventListener('error', () => {
        btn.remove();
        if (imageSearchResults.children.length === 0) {
          imageSearchResults.classList.add('hidden');
          if (imageSearchStatus) {
            imageSearchStatus.textContent = 'No se pudieron cargar las miniaturas. Prueba con Google Imágenes o Enlace URL';
          }
        }
      });
    }

    frag.appendChild(btn);
  });

  imageSearchResults.appendChild(frag);
  imageSearchResults.classList.remove('hidden');
}

async function runImageSearch() {
  if (!imageSearchInput || !runImageSearchBtn || !imageSearchStatus) return;
  const fallbackCombined = buildDefaultImageQuery(productNameInput.value, productUnitInput.value);
  const query = (imageSearchInput.value || fallbackCombined).trim();
  if (!query) {
    imageSearchStatus.textContent = 'Escribe el nombre y presentación para buscar imágenes';
    imageSearchInput.focus();
    return;
  }
  imageSearchInput.value = query;
  updateGoogleImagesLink(query);

  if (activeImageSearchController) {
    activeImageSearchController.abort();
  }
  activeImageSearchController = new AbortController();

  runImageSearchBtn.disabled = true;
  runImageSearchBtn.textContent = 'Buscando...';
  imageSearchStatus.textContent = `Buscando "${query}"...`;
  imageSearchResults.classList.add('hidden');
  imageSearchResults.innerHTML = '';

  try {
    const useFormHints = !hasCustomImageSearch || normalizeText(query) === normalizeText(fallbackCombined);
    const results = await searchProductImages(
      query,
      productCategoryInput.value,
      activeImageSearchController,
      useFormHints ? productNameInput.value : '',
      useFormHints ? productUnitInput.value : ''
    );
    if (activeImageSearchController.signal.aborted) return;

    if (results.length === 0) {
      imageSearchStatus.textContent = `Sin resultados para "${query}". Prueba otro término o Google Imágenes`;
      return;
    }

    imageSearchStatus.textContent = `${results.length} ${results.length === 1 ? 'imagen encontrada' : 'imágenes encontradas'}`;
    renderImageSearchResults(results);
  } finally {
    runImageSearchBtn.disabled = false;
    runImageSearchBtn.textContent = 'Buscar';
  }
}

// Modal Añadir / Editar Producto
function openProductModal(productToEdit = null) {
  if (!isAdmin) return;
  productForm.reset();
  productPhotoInput.value = '';
  hasCustomImageSearch = false;
  if (productPhotoUrlInput) productPhotoUrlInput.value = '';
  if (imageSearchInput) imageSearchInput.value = '';
  if (imageSearchResults) {
    imageSearchResults.innerHTML = '';
    imageSearchResults.classList.add('hidden');
  }
  if (imageSearchStatus) {
    imageSearchStatus.textContent = 'Elige una miniatura para guardar solo su enlace';
  }
  renderCategoryPillsAndSelect();

  if (productToEdit) {
    productModalTitle.textContent = 'Editar producto';
    productIdInput.value = productToEdit.id;
    productNameInput.value = productToEdit.name;
    productPriceInput.value = Number(productToEdit.price).toFixed(2);
    productCategoryInput.value = productToEdit.category;
    productUnitInput.value = productToEdit.unit || '';
    pendingPhotoDataUrl = productToEdit.image || '';
    if (imageSearchInput) {
      imageSearchInput.value = buildDefaultImageQuery(productToEdit.name, productToEdit.unit);
    }

    if (isHttpUrl(pendingPhotoDataUrl)) {
      if (productPhotoUrlInput) productPhotoUrlInput.value = pendingPhotoDataUrl;
      setPhotoMode('url');
    } else if (pendingPhotoDataUrl.startsWith('data:image/')) {
      setPhotoMode('file');
    } else {
      setPhotoMode('search');
    }
  } else {
    productModalTitle.textContent = 'Nuevo producto';
    productIdInput.value = '';
    if (activeCategory !== 'Todas') {
      productCategoryInput.value = activeCategory;
    }
    pendingPhotoDataUrl = '';
    setPhotoMode('search');
  }

  updateGoogleImagesLink(imageSearchInput ? imageSearchInput.value : '');
  updatePhotoPreview();
  productModal.classList.remove('hidden');
  productNameInput.focus();
}

function closeProductModal() {
  if (activeImageSearchController) {
    activeImageSearchController.abort();
    activeImageSearchController = null;
  }
  productModal.classList.add('hidden');
}

function updatePhotoPreview() {
  if (photoPreviewError) {
    photoPreviewError.textContent = '';
    photoPreviewError.classList.add('hidden');
  }

  if (pendingPhotoDataUrl) {
    photoPreviewImg.src = pendingPhotoDataUrl;
    if (photoPreviewMeta) {
      photoPreviewMeta.textContent = formatPhotoMeta(pendingPhotoDataUrl);
    }
    photoPreviewWrap.classList.remove('hidden');
  } else {
    photoPreviewImg.src = FALLBACK_IMAGE;
    if (photoPreviewMeta) photoPreviewMeta.textContent = '';
    photoPreviewWrap.classList.add('hidden');
  }
}

function openProductDetailModal(product) {
  selectedDetailProductId = product.id;
  detailCategoryBadge.textContent = product.category;
  delete detailImage.dataset.fallbackApplied;
  detailImage.dataset.fallbackCategory = product.category || '';
  detailImage.src = product.image || getFallbackImageForCategory(product.category);
  detailImage.alt = product.name;
  detailName.textContent = product.name;
  detailUnit.textContent = product.unit || '';
  detailUnit.classList.toggle('hidden', !product.unit);
  detailPrice.innerHTML = formatPriceHtml(product.price);

  detailDropdownMenu.classList.add('hidden');
  detailMoreBtn.setAttribute('aria-expanded', 'false');
  productDetailModal.classList.remove('hidden');
}

function closeProductDetailModal() {
  selectedDetailProductId = null;
  detailDropdownMenu.classList.add('hidden');
  detailMoreBtn.setAttribute('aria-expanded', 'false');
  productDetailModal.classList.add('hidden');
}

function openDeleteModal(product) {
  if (!isAdmin) return;
  productPendingDeleteId = product.id;
  deleteModalMessage.textContent = `¿Está seguro de que desea eliminar "${product.name}"?`;
  deleteModal.classList.remove('hidden');
  confirmDeleteBtn.focus();
}

function closeDeleteModal() {
  productPendingDeleteId = null;
  deleteModal.classList.add('hidden');
}

// Eventos de navegación (PC y celular)
tabHomeBtn.addEventListener('click', () => switchTab('home'));
tabCatalogBtn.addEventListener('click', () => switchTab('catalog'));
desktopTabHomeBtn.addEventListener('click', () => switchTab('home'));
desktopTabCatalogBtn.addEventListener('click', () => switchTab('catalog'));

// Búsqueda, ordenamiento, vista y categorías
searchInput.addEventListener('input', (event) => {
  const value = event.target.value;
  updateSearchUiState();
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    searchTerm = value;
    renderCatalog();
  }, 90);
});

clearSearchBtn.addEventListener('click', () => {
  clearTimeout(searchDebounceTimer);
  searchTerm = '';
  searchInput.value = '';
  updateSearchUiState();
  searchInput.focus();
  renderCatalog();
});

resetFiltersBtn.addEventListener('click', () => {
  clearTimeout(searchDebounceTimer);
  searchTerm = '';
  searchInput.value = '';
  updateSearchUiState();
  setActiveCategory('Todas');
  renderCatalog();
});

if (sortSelect) {
  sortSelect.value = sortBy;
  sortSelect.addEventListener('change', (event) => {
    sortBy = event.target.value;
    writeStorage(STORAGE_KEYS.sortBy, sortBy);
    runWithTransition(() => renderCatalog());
  });
}

if (viewGridBtn && viewListBtn) {
  viewGridBtn.addEventListener('click', () => setViewMode('grid'));
  viewListBtn.addEventListener('click', () => setViewMode('list'));
}

categoryButtons.addEventListener('click', (event) => {
  const btn = event.target.closest('.category-btn');
  if (!btn) return;
  setActiveCategory(btn.dataset.category);
  renderCatalog();
});

// PDF y Letra grande
printCatalogBtn.addEventListener('click', () => {
  const previousCategory = activeCategory;
  const previousSearch = searchTerm;

  setActiveCategory('Todas');
  searchTerm = '';
  searchInput.value = '';
  clearSearchBtn.classList.add('hidden');
  renderCatalog();

  const today = new Date().toLocaleDateString('es-PE', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  printDateLine.textContent = `Precios en Soles peruanos (S/) · Actualizado al ${today}`;

  window.print();

  setActiveCategory(previousCategory);
  searchTerm = previousSearch;
  searchInput.value = previousSearch;
  clearSearchBtn.classList.toggle('hidden', previousSearch.length === 0);
  renderCatalog();
});

function syncTextSizeButton(isLarge) {
  textSizeBtn.setAttribute('aria-pressed', String(isLarge));
  const label = isLarge ? 'Restaurar tamaño normal' : 'Aumentar tamaño de letra';
  textSizeBtn.setAttribute('title', label);
  textSizeBtn.setAttribute('aria-label', label);
}

textSizeBtn.addEventListener('click', () => {
  const isLarge = document.body.classList.toggle('large-text');
  syncTextSizeButton(isLarge);
  writeStorage(STORAGE_KEYS.largeText, isLarge ? '1' : '0');
});

// Modo claro / oscuro
function getPreferredTheme() {
  const saved = readStorage(STORAGE_KEYS.theme);
  if (saved === 'dark' || saved === 'light') return saved;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyTheme(theme, persist = false) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', next === 'dark' ? '#151816' : '#f7f6f0');
  }
  if (themeToggleBtn) {
    const isDark = next === 'dark';
    themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    themeToggleBtn.setAttribute('title', isDark ? 'Modo claro' : 'Modo oscuro');
    themeToggleBtn.setAttribute('aria-label', isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
  }
  if (persist) {
    writeStorage(STORAGE_KEYS.theme, next);
  }
}

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', () => {
    const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark', true);
  });
}

if (typeof window.matchMedia === 'function') {
  const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const onSystemThemeChange = (event) => {
    const saved = readStorage(STORAGE_KEYS.theme);
    if (saved === 'dark' || saved === 'light') return;
    applyTheme(event.matches ? 'dark' : 'light', false);
  };
  if (typeof colorSchemeQuery.addEventListener === 'function') {
    colorSchemeQuery.addEventListener('change', onSystemThemeChange);
  }
}

// Modo administrador dual (Firebase Auth + PIN rápido)
async function hashPin(pin) {
  const text = `tr-pin:${String(pin || '').trim()}`;
  if (window.crypto && window.crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(text);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function syncAdminUi() {
  document.body.classList.toggle('is-admin', isAdmin);
  if (adminToggleBtn) {
    adminToggleBtn.setAttribute('aria-pressed', String(isAdmin));
    const label = isAdmin ? 'Administrador activo (opciones)' : 'Modo administrador';
    adminToggleBtn.setAttribute('title', label);
    adminToggleBtn.setAttribute('aria-label', label);
  }
  if (!isAdmin) {
    if (isSelectMode) toggleSelectMode(false);
    if (productModal && !productModal.classList.contains('hidden')) closeProductModal();
    if (categoriesModal && !categoriesModal.classList.contains('hidden')) closeCategoriesModal();
    if (deleteModal && !deleteModal.classList.contains('hidden')) closeDeleteModal();
    if (detailDropdownMenu) detailDropdownMenu.classList.add('hidden');
  }
}

function setAdminMethodTab(method) {
  activeAdminTab = method === 'pin' ? 'pin' : 'email';
  const isEmail = activeAdminTab === 'email';
  if (adminMethodEmailBtn) {
    adminMethodEmailBtn.classList.toggle('active', isEmail);
    adminMethodEmailBtn.setAttribute('aria-selected', String(isEmail));
  }
  if (adminMethodPinBtn) {
    adminMethodPinBtn.classList.toggle('active', !isEmail);
    adminMethodPinBtn.setAttribute('aria-selected', String(!isEmail));
  }
  if (adminEmailForm) adminEmailForm.classList.toggle('hidden', !isEmail);
  if (adminPinForm) adminPinForm.classList.toggle('hidden', isEmail);
  if (adminEmailError) adminEmailError.classList.add('hidden');
  if (adminPinError) adminPinError.classList.add('hidden');
}

function openAdminModal() {
  if (!adminModal) return;
  if (adminEmailError) adminEmailError.classList.add('hidden');
  if (adminPinError) adminPinError.classList.add('hidden');
  if (adminChangePinMsg) adminChangePinMsg.classList.add('hidden');

  if (isAdmin) {
    if (adminLoginView) adminLoginView.classList.add('hidden');
    if (adminSessionView) adminSessionView.classList.remove('hidden');
    if (adminSessionInfo) {
      adminSessionInfo.textContent =
        adminAuthMethod === 'email' && adminUserEmail
          ? `Firebase Auth · ${adminUserEmail}`
          : 'Acceso con PIN rápido en este navegador';
    }
    if (adminNewPinInput) adminNewPinInput.value = '';
  } else {
    if (adminSessionView) adminSessionView.classList.add('hidden');
    if (adminLoginView) adminLoginView.classList.remove('hidden');
    setAdminMethodTab(activeAdminTab);
    if (adminPasswordInput) adminPasswordInput.value = '';
    if (adminPinInput) adminPinInput.value = '';
  }

  adminModal.classList.remove('hidden');
  if (!isAdmin) {
    if (activeAdminTab === 'pin' && adminPinInput) adminPinInput.focus();
    else if (adminEmailInput) adminEmailInput.focus();
  }
}

function closeAdminModal() {
  if (!adminModal) return;
  adminModal.classList.add('hidden');
}

if (adminToggleBtn) {
  adminToggleBtn.addEventListener('click', openAdminModal);
}
if (closeAdminModalBtn) {
  closeAdminModalBtn.addEventListener('click', closeAdminModal);
}
if (adminModalBackdrop) {
  adminModalBackdrop.addEventListener('click', closeAdminModal);
}
if (adminMethodEmailBtn) {
  adminMethodEmailBtn.addEventListener('click', () => {
    setAdminMethodTab('email');
    if (adminEmailInput) adminEmailInput.focus();
  });
}
if (adminMethodPinBtn) {
  adminMethodPinBtn.addEventListener('click', () => {
    setAdminMethodTab('pin');
    if (adminPinInput) adminPinInput.focus();
  });
}

if (adminEmailForm) {
  adminEmailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!auth) {
      if (adminEmailError) {
        adminEmailError.textContent = 'Firebase Auth no está disponible en este momento';
        adminEmailError.classList.remove('hidden');
      }
      return;
    }

    const email = adminEmailInput.value.trim();
    const password = adminPasswordInput.value;
    if (!email || !password) return;

    adminEmailSubmitBtn.disabled = true;
    adminEmailSubmitBtn.textContent = 'Verificando...';
    if (adminEmailError) adminEmailError.classList.add('hidden');

    try {
      const cred = await auth.signInWithEmailAndPassword(email, password);
      isAdmin = true;
      adminAuthMethod = 'email';
      adminUserEmail = cred?.user?.email || email;
      syncAdminUi();
      closeAdminModal();
      showToast('Modo administrador activado');
    } catch (err) {
      let msg = 'No se pudo iniciar sesión. Verifica tu correo y contraseña';
      if (err && err.code === 'auth/operation-not-allowed') {
        msg = 'Activa Correo/contraseña en Firebase Console -> Authentication';
      } else if (err && err.code === 'auth/too-many-requests') {
        msg = 'Demasiados intentos. Espera un momento antes de volver a probar';
      }
      if (adminEmailError) {
        adminEmailError.textContent = msg;
        adminEmailError.classList.remove('hidden');
      }
    } finally {
      adminEmailSubmitBtn.disabled = false;
      adminEmailSubmitBtn.textContent = 'Iniciar sesión';
    }
  });
}

if (adminPinForm) {
  adminPinForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const enteredPin = adminPinInput.value.trim();
    if (!enteredPin) return;

    adminPinSubmitBtn.disabled = true;
    if (adminPinError) adminPinError.classList.add('hidden');

    try {
      const storedHash = readStorage(STORAGE_KEYS.adminPinHash);
      const expectedHash = storedHash || (await hashPin(DEFAULT_ADMIN_PIN));
      const enteredHash = await hashPin(enteredPin);

      if (enteredHash === expectedHash) {
        try {
          sessionStorage.setItem(ADMIN_PIN_SESSION_KEY, '1');
        } catch {
          // Ignorar si sessionStorage no está disponible
        }
        isAdmin = true;
        adminAuthMethod = 'pin';
        adminUserEmail = '';
        syncAdminUi();
        closeAdminModal();
        showToast('Modo administrador activado');
      } else if (adminPinError) {
        adminPinError.textContent = 'PIN incorrecto';
        adminPinError.classList.remove('hidden');
        adminPinInput.select();
      }
    } finally {
      adminPinSubmitBtn.disabled = false;
    }
  });
}

if (adminChangePinForm) {
  adminChangePinForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const nextPin = adminNewPinInput.value.trim();
    if (!/^\d{4,8}$/.test(nextPin)) {
      if (adminChangePinMsg) {
        adminChangePinMsg.textContent = 'Usa entre 4 y 8 dígitos numéricos';
        adminChangePinMsg.classList.remove('hidden');
      }
      return;
    }

    adminSavePinBtn.disabled = true;
    try {
      const nextHash = await hashPin(nextPin);
      writeStorage(STORAGE_KEYS.adminPinHash, nextHash);
      adminNewPinInput.value = '';
      if (adminChangePinMsg) {
        adminChangePinMsg.textContent = 'PIN guardado en este navegador';
        adminChangePinMsg.classList.remove('hidden');
      }
      showToast('PIN actualizado');
    } finally {
      adminSavePinBtn.disabled = false;
    }
  });
}

if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener('click', async () => {
    try {
      sessionStorage.removeItem(ADMIN_PIN_SESSION_KEY);
    } catch {
      // Ignorar
    }
    if (auth && auth.currentUser) {
      try {
        await auth.signOut();
      } catch {
        // Ignorar
      }
    }
    isAdmin = false;
    adminAuthMethod = '';
    adminUserEmail = '';
    syncAdminUi();
    closeAdminModal();
    showToast('Modo administrador cerrado');
  });
}

if (auth) {
  auth.onAuthStateChanged((user) => {
    if (user) {
      isAdmin = true;
      adminAuthMethod = 'email';
      adminUserEmail = user.email || '';
    } else {
      let pinActive = false;
      try {
        pinActive = sessionStorage.getItem(ADMIN_PIN_SESSION_KEY) === '1';
      } catch {
        pinActive = false;
      }
      if (pinActive) {
        isAdmin = true;
        adminAuthMethod = 'pin';
        adminUserEmail = '';
      } else {
        isAdmin = false;
        adminAuthMethod = '';
        adminUserEmail = '';
      }
    }
    syncAdminUi();
  });
}

// Gestión de categorías
manageCategoriesHomeBtn.addEventListener('click', openCategoriesModal);
manageCategoriesCatalogBtn.addEventListener('click', openCategoriesModal);
closeCategoriesModalBtn.addEventListener('click', closeCategoriesModal);
categoriesModalBackdrop.addEventListener('click', closeCategoriesModal);
cancelCategoryEditBtn.addEventListener('click', resetCategoryForm);

categoryForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const editId = categoryEditIdInput.value.trim();
  const name = categoryNameInput.value.trim();
  const emoji = categoryEmojiInput.value.trim();
  if (!name) return;

  saveCategoryBtn.disabled = true;
  try {
    if (categoriasRef && db) {
      if (editId) {
        const existing = categories.find((c) => c.id === editId);
        const oldName = existing?.name;
        await categoriasRef.doc(editId).update({ name, emoji });

        if (oldName && oldName !== name) {
          const batch = db.batch();
          products
            .filter((p) => p.category === oldName)
            .forEach((p) => {
              batch.update(productosRef.doc(p.id), { category: name });
            });
          await batch.commit();
          if (activeCategory === oldName) {
            activeCategory = name;
          }
        }
      } else {
        const newId = 'cat-' + Date.now();
        await categoriasRef.doc(newId).set({
          name,
          emoji,
          order: categories.length + 1
        });
      }
    } else {
      if (editId) {
        const existing = categories.find((c) => c.id === editId);
        const oldName = existing?.name;
        categories = categories.map((c) => (c.id === editId ? { ...c, name, emoji } : c));
        if (oldName && oldName !== name) {
          products = products.map((p) => (p.category === oldName ? { ...p, category: name } : p));
        }
      } else {
        categories.push({ id: 'cat-' + Date.now(), name, emoji, order: categories.length + 1 });
      }
      renderCategoryPillsAndSelect();
      renderHomeCategories();
      renderCatalog();
      renderCategoriesManageList();
    }
    resetCategoryForm();
    showToast('Categoría guardada');
  } catch (err) {
    alert('No se pudo guardar la categoría.');
    console.error(err);
  } finally {
    saveCategoryBtn.disabled = false;
  }
});

categoriesManageList.addEventListener('click', async (event) => {
  const editId = event.target.closest('[data-cat-edit]')?.dataset.catEdit;
  const delId = event.target.closest('[data-cat-del]')?.dataset.catDel;

  if (editId) {
    const cat = categories.find((c) => c.id === editId);
    if (!cat) return;
    categoryEditIdInput.value = cat.id;
    categoryEmojiInput.value = cat.emoji || '';
    categoryNameInput.value = cat.name;
    if (saveCategoryBtnLabel) {
      saveCategoryBtnLabel.textContent = 'Guardar';
    } else {
      saveCategoryBtn.textContent = 'Guardar';
    }
    if (saveCategoryBtnIcon) {
      saveCategoryBtnIcon.classList.add('hidden');
    }
    cancelCategoryEditBtn.classList.remove('hidden');
    categoryNameInput.focus();
  }

  if (delId) {
    const cat = categories.find((c) => c.id === delId);
    if (!cat) return;
    if (categories.length <= 1) {
      alert('Debe quedar al menos una categoría.');
      return;
    }
    if (!confirm(`¿Eliminar la categoría "${cat.name}"?`)) return;

    try {
      if (categoriasRef) {
        await categoriasRef.doc(delId).delete();
      } else {
        categories = categories.filter((c) => c.id !== delId);
        renderCategoryPillsAndSelect();
        renderHomeCategories();
        renderCatalog();
        renderCategoriesManageList();
      }
      if (activeCategory === cat.name) {
        setActiveCategory('Todas');
      }
      showToast('Categoría eliminada');
    } catch (err) {
      alert('No se pudo eliminar la categoría.');
      console.error(err);
    }
  }
});

// Añadir / Detalle / Editar / Eliminar Productos / Selección múltiple
if (toggleSelectModeBtn) {
  toggleSelectModeBtn.addEventListener('click', () => toggleSelectMode());
}
if (exitSelectModeBtn) {
  exitSelectModeBtn.addEventListener('click', () => toggleSelectMode(false));
}
if (selectAllVisibleBtn) {
  selectAllVisibleBtn.addEventListener('click', () => {
    const visible = getFilteredProducts();
    visible.forEach((p) => selectedProductIds.add(p.id));
    catalogContainer.querySelectorAll('[data-product-id]').forEach((card) => {
      card.classList.add('is-selected');
      card.setAttribute('aria-pressed', 'true');
    });
    updateBulkSelectionUi();
  });
}
if (clearSelectionBtn) {
  clearSelectionBtn.addEventListener('click', () => {
    selectedProductIds.clear();
    catalogContainer.querySelectorAll('.product-card.is-selected').forEach((card) => {
      card.classList.remove('is-selected');
      card.setAttribute('aria-pressed', 'false');
    });
    updateBulkSelectionUi();
  });
}
if (bulkDeleteBtn) {
  bulkDeleteBtn.addEventListener('click', async () => {
    const ids = Array.from(selectedProductIds);
    if (ids.length === 0) return;
    const msg = ids.length === 1
      ? '¿Eliminar 1 producto seleccionado de la tienda?'
      : `¿Eliminar ${ids.length} productos seleccionados de la tienda?`;
    if (!confirm(msg)) return;

    bulkDeleteBtn.disabled = true;
    const prevLabel = bulkDeleteBtn.textContent;
    bulkDeleteBtn.textContent = 'Eliminando...';

    try {
      if (productosRef && db) {
        const CHUNK = 400;
        for (let i = 0; i < ids.length; i += CHUNK) {
          const batch = db.batch();
          ids.slice(i, i + CHUNK).forEach((id) => {
            batch.delete(productosRef.doc(id));
          });
          await batch.commit();
        }
      } else {
        const idSet = new Set(ids);
        products = products.filter((p) => !idSet.has(p.id));
        writeJsonStorage(STORAGE_KEYS.productsCache, products);
        renderHomeCategories();
        renderCatalog();
      }
      selectedProductIds.clear();
      updateBulkSelectionUi();
      showToast(ids.length === 1 ? '1 producto eliminado' : `${ids.length} productos eliminados`);
      toggleSelectMode(false);
    } catch (err) {
      alert('No se pudieron eliminar los productos seleccionados.');
      console.error(err);
    } finally {
      bulkDeleteBtn.textContent = prevLabel;
      updateBulkSelectionUi();
    }
  });
}

homeAddProductBtn.addEventListener('click', () => openProductModal(null));
addProductBtn.addEventListener('click', () => openProductModal(null));

catalogContainer.addEventListener('click', (event) => {
  const card = event.target.closest('[data-product-id]');
  if (!card) return;
  if (isSelectMode) {
    toggleProductSelection(card.dataset.productId, card);
    return;
  }
  const product = products.find((p) => p.id === card.dataset.productId);
  if (product) openProductDetailModal(product);
});

catalogContainer.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('[data-product-id]');
  if (!card) return;
  event.preventDefault();
  if (isSelectMode) {
    toggleProductSelection(card.dataset.productId, card);
    return;
  }
  const product = products.find((p) => p.id === card.dataset.productId);
  if (product) openProductDetailModal(product);
});

detailMoreBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  const isHidden = detailDropdownMenu.classList.toggle('hidden');
  detailMoreBtn.setAttribute('aria-expanded', String(!isHidden));
});

detailEditBtn.addEventListener('click', () => {
  const product = products.find((p) => p.id === selectedDetailProductId);
  closeProductDetailModal();
  if (product) openProductModal(product);
});

if (detailQuickEditBtn) {
  detailQuickEditBtn.addEventListener('click', () => {
    const product = products.find((p) => p.id === selectedDetailProductId);
    closeProductDetailModal();
    if (product) openProductModal(product);
  });
}

detailDeleteBtn.addEventListener('click', () => {
  const product = products.find((p) => p.id === selectedDetailProductId);
  closeProductDetailModal();
  if (product) openDeleteModal(product);
});

closeDetailModalBtn.addEventListener('click', closeProductDetailModal);
detailModalBackdrop.addEventListener('click', closeProductDetailModal);

// Respaldo automático si una imagen externa falla al cargar
catalogContainer.addEventListener(
  'error',
  (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || img.dataset.fallbackApplied === '1') return;
    img.dataset.fallbackApplied = '1';
    img.src = getFallbackImageForCategory(img.dataset.fallbackCategory || '');
  },
  true
);

detailImage.addEventListener('error', () => {
  if (detailImage.dataset.fallbackApplied === '1') return;
  detailImage.dataset.fallbackApplied = '1';
  detailImage.src = getFallbackImageForCategory(detailImage.dataset.fallbackCategory || '');
});

// Pestañas del selector de imagen (Buscar / Enlace URL / Subir foto)
if (photoModeSearchBtn) {
  photoModeSearchBtn.addEventListener('click', () => setPhotoMode('search'));
}
if (photoModeUrlBtn) {
  photoModeUrlBtn.addEventListener('click', () => setPhotoMode('url'));
}
if (photoModeFileBtn) {
  photoModeFileBtn.addEventListener('click', () => setPhotoMode('file'));
}

if (runImageSearchBtn) {
  runImageSearchBtn.addEventListener('click', runImageSearch);
}
productNameInput.addEventListener('input', syncDefaultImageSearchQuery);
productUnitInput.addEventListener('input', syncDefaultImageSearchQuery);

if (imageSearchInput) {
  imageSearchInput.addEventListener('input', () => {
    hasCustomImageSearch = imageSearchInput.value.trim().length > 0;
    updateGoogleImagesLink(imageSearchInput.value);
  });
  imageSearchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runImageSearch();
    }
  });
}
if (imageSearchResults) {
  imageSearchResults.addEventListener('click', (event) => {
    const option = event.target.closest('[data-image-url]');
    if (!option) return;
    const url = option.dataset.imageUrl;
    if (!isHttpUrl(url)) return;

    pendingPhotoDataUrl = url;
    productPhotoInput.value = '';
    if (productPhotoUrlInput) productPhotoUrlInput.value = url;

    imageSearchResults.querySelectorAll('.image-search-option').forEach((el) => {
      const selected = el === option;
      el.classList.toggle('is-selected', selected);
      el.setAttribute('aria-selected', String(selected));
    });

    updatePhotoPreview();
    showToast('Enlace seleccionado');
  });
}

if (productPhotoUrlInput) {
  const applyUrlInput = () => {
    const raw = productPhotoUrlInput.value.trim();
    if (!raw) {
      if (isHttpUrl(pendingPhotoDataUrl)) {
        pendingPhotoDataUrl = '';
        updatePhotoPreview();
      }
      return;
    }
    if (isHttpUrl(raw)) {
      pendingPhotoDataUrl = raw;
      productPhotoInput.value = '';
      updatePhotoPreview();
    }
  };
  productPhotoUrlInput.addEventListener('input', () => {
    clearTimeout(urlInputDebounceTimer);
    urlInputDebounceTimer = setTimeout(applyUrlInput, 220);
  });
  productPhotoUrlInput.addEventListener('paste', () => {
    setTimeout(applyUrlInput, 20);
  });
}

photoPreviewImg.addEventListener('load', () => {
  if (photoPreviewError) {
    photoPreviewError.textContent = '';
    photoPreviewError.classList.add('hidden');
  }
});

photoPreviewImg.addEventListener('error', () => {
  if (!pendingPhotoDataUrl || !isHttpUrl(pendingPhotoDataUrl) || !photoPreviewError) return;
  photoPreviewError.textContent = 'No se pudo cargar este enlace. Verifica la URL directa de la imagen';
  photoPreviewError.classList.remove('hidden');
});

productPhotoInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    pendingPhotoDataUrl = await compressImageToDataUrl(file);
    if (productPhotoUrlInput) productPhotoUrlInput.value = '';
    updatePhotoPreview();
  } catch (err) {
    alert('No se pudo procesar la foto seleccionada.');
  }
});

removePhotoBtn.addEventListener('click', () => {
  pendingPhotoDataUrl = '';
  productPhotoInput.value = '';
  if (productPhotoUrlInput) productPhotoUrlInput.value = '';
  if (imageSearchResults) {
    imageSearchResults.querySelectorAll('.image-search-option.is-selected').forEach((el) => {
      el.classList.remove('is-selected');
      el.setAttribute('aria-selected', 'false');
    });
  }
  updatePhotoPreview();
});

productForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const id = productIdInput.value.trim();
  const name = productNameInput.value.trim();
  const price = parseFloat(productPriceInput.value);
  const category = productCategoryInput.value;
  const unit = productUnitInput.value.trim();

  if (photoMode === 'url' && productPhotoUrlInput) {
    const typedUrl = productPhotoUrlInput.value.trim();
    if (typedUrl && !isHttpUrl(typedUrl)) {
      alert('Ingresa un enlace válido que empiece con https:// o http://');
      productPhotoUrlInput.focus();
      return;
    }
    if (typedUrl) {
      pendingPhotoDataUrl = typedUrl;
    }
  }

  const image = pendingPhotoDataUrl || getFallbackImageForCategory(category);

  if (!name || Number.isNaN(price) || price < 0) return;

  saveProductBtn.disabled = true;
  saveProductBtn.textContent = 'Guardando...';

  try {
    if (productosRef) {
      if (id) {
        await productosRef.doc(id).update({ name, price, category, unit, image });
      } else {
        const newId = 'prod-' + Date.now();
        await productosRef.doc(newId).set({
          name,
          price,
          category,
          unit,
          image,
          createdAt: Date.now()
        });
      }
    } else {
      if (id) {
        products = products.map((p) => (p.id === id ? indexProduct({ ...p, name, price, category, unit, image }) : p));
      } else {
        products.unshift(indexProduct({ id: 'prod-' + Date.now(), name, price, category, unit, image, createdAt: Date.now() }));
      }
      writeJsonStorage(STORAGE_KEYS.productsCache, products);
      renderHomeCategories();
      renderCatalog();
    }

    closeProductModal();
    showToast(id ? 'Producto actualizado' : 'Producto añadido');
    if (currentTab !== 'catalog') {
      setActiveCategory(category);
      switchTab('catalog');
    }
  } catch (err) {
    alert('No se pudo guardar en Firestore.');
    console.error(err);
  } finally {
    saveProductBtn.disabled = false;
    saveProductBtn.textContent = 'Guardar producto';
  }
});

closeModalBtn.addEventListener('click', closeProductModal);
cancelFormBtn.addEventListener('click', closeProductModal);
productModalBackdrop.addEventListener('click', closeProductModal);

cancelDeleteBtn.addEventListener('click', closeDeleteModal);
deleteModalBackdrop.addEventListener('click', closeDeleteModal);

confirmDeleteBtn.addEventListener('click', async () => {
  if (!productPendingDeleteId) return;
  confirmDeleteBtn.disabled = true;
  try {
    if (productosRef) {
      await productosRef.doc(productPendingDeleteId).delete();
    } else {
      products = products.filter((p) => p.id !== productPendingDeleteId);
      renderHomeCategories();
      renderCatalog();
    }
    closeDeleteModal();
    showToast('Producto eliminado');
  } catch (err) {
    alert('No se pudo eliminar el producto de Firestore.');
    console.error(err);
  } finally {
    confirmDeleteBtn.disabled = false;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!productDetailModal.classList.contains('hidden')) closeProductDetailModal();
    if (!productModal.classList.contains('hidden')) closeProductModal();
    if (!deleteModal.classList.contains('hidden')) closeDeleteModal();
    if (!categoriesModal.classList.contains('hidden')) closeCategoriesModal();
    if (adminModal && !adminModal.classList.contains('hidden')) closeAdminModal();
    return;
  }

  const activeTag = document.activeElement?.tagName;
  const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
  const modalOpen =
    !productDetailModal.classList.contains('hidden') ||
    !productModal.classList.contains('hidden') ||
    !deleteModal.classList.contains('hidden') ||
    !categoriesModal.classList.contains('hidden') ||
    (adminModal && !adminModal.classList.contains('hidden'));

  if (!isTyping && !modalOpen && (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'))) {
    event.preventDefault();
    if (currentTab !== 'catalog') {
      switchTab('catalog');
    }
    const clearSlashAndFocus = () => {
      if (searchInput.value === '/') {
        searchInput.value = '';
        searchTerm = '';
        updateSearchUiState();
      }
      searchInput.focus();
      searchInput.select();
    };
    setTimeout(clearSlashAndFocus, 20);
  }
});

// Suscripción en tiempo real a Categorías y Productos en Firestore
if (categoriasRef) {
  categoriasRef.onSnapshot(
    async (snapshot) => {
      if (snapshot.empty && !hasSeededCategories) {
        await seedDefaultCategories();
        return;
      }

      categories = snapshot.docs
        .map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
        .sort((a, b) => (a.order || 999) - (b.order || 999));

      writeJsonStorage(STORAGE_KEYS.categoriesCache, categories);
      renderCategoryPillsAndSelect();
      renderHomeCategories();
      renderCatalog();
      if (!categoriesModal.classList.contains('hidden')) {
        renderCategoriesManageList();
      }
    },
    (error) => {
      console.error('Error conectando categorías:', error);
    }
  );
}

if (productosRef) {
  productosRef.onSnapshot(
    async (snapshot) => {
      if (snapshot.empty && !hasSeededProducts) {
        await seedDefaultProducts();
        return;
      }

      isSynced = true;
      products = snapshot.docs
        .map((docSnap) => indexProduct({ id: docSnap.id, ...docSnap.data() }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

      writeJsonStorage(STORAGE_KEYS.productsCache, products);
      renderHomeCategories();
      renderCatalog();
    },
    (error) => {
      console.error('Error conectando con Firestore:', error);
    }
  );
}

// Restaurar preferencias e iniciar render inmediato
applyTheme(getPreferredTheme(), false);
try {
  if (sessionStorage.getItem(ADMIN_PIN_SESSION_KEY) === '1') {
    isAdmin = true;
    adminAuthMethod = 'pin';
  }
} catch {
  // Ignorar
}
syncAdminUi();
if (readStorage(STORAGE_KEYS.largeText) === '1') {
  document.body.classList.add('large-text');
  syncTextSizeButton(true);
} else {
  syncTextSizeButton(false);
}
setViewMode(viewMode, false);
updateSearchUiState();
renderCategoryPillsAndSelect();
renderHomeCategories();
renderCatalog();
