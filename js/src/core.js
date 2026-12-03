// GeekNook module: core.js


// --- DEFENSIVE SAFE STORAGE (Private Browsing & Quota Fallback) ---
export const safeStorage = {
  _memory: {},
  getItem(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const val = window.localStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch (e) {
      console.warn('[SafeStorage] Storage read failed, using memory fallback:', e);
    }
    return Object.prototype.hasOwnProperty.call(this._memory, key) ? this._memory[key] : null;
  },
  setItem(key, value) {
    const strVal = String(value);
    this._memory[key] = strVal;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, strVal);
      }
    } catch (e) {
      console.warn('[SafeStorage] Storage write failed (quota exceeded or private mode):', e);
    }
  },
  removeItem(key) {
    delete this._memory[key];
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch (e) {}
  }
};

// --- DEFENSIVE INPUT SANITIZER (XSS Prevention) ---
export const escapeHTML = (str) => {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// --- CDN ASSET RESOLVER ---
export const toAssetUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const base = window.GEEKNOOK_CDN_URL;
  const clean = url.replace(/^\.?\//, '');
  return new URL(clean, base ? base.replace(/\/?$/, '/') : document.baseURI).href;
};

// --- LAZY THREE.JS LOADER ---
export let isThreeLoading = false;
export const threeLoadCallbacks = [];

export function ensureThreeLoaded(callback) {
  if (typeof THREE !== 'undefined') {
    if (callback) callback();
    return;
  }
  if (callback) threeLoadCallbacks.push(callback);
  if (isThreeLoading) return;
  isThreeLoading = true;

  const script = document.createElement('script');
  const cdnBase = (typeof window !== 'undefined' && window.GEEKNOOK_CDN_URL) || '';
  script.src = (cdnBase ? (cdnBase.endsWith('/') ? cdnBase : cdnBase + '/') : '') + 'js/three.min.js';
  script.async = true;
  script.onload = () => {
    isThreeLoading = false;
    while (threeLoadCallbacks.length > 0) {
      const cb = threeLoadCallbacks.shift();
      try { cb(); } catch (e) { console.error('[GeekNook 3D] Callback error:', e); }
    }
  };
  script.onerror = (err) => {
    isThreeLoading = false;
    console.warn('[GeekNook 3D] Failed to load three.min.js:', err);
  };
  document.head.appendChild(script);
}

// --- DEFENSIVE MODAL & SCROLL-LOCK MANAGER ---
export const modalManager = {
  activeModals: new Set(),
  openerByModal: new Map(),
  open(modalId, { initialFocus } = {}) {
    const modal = document.getElementById(modalId);
    if (!modal) {
      console.warn(`[ModalManager] Modal not found: #${modalId}`);
      return;
    }
    if (!this.activeModals.has(modalId)) {
      const opener = document.activeElement;
      if (opener instanceof HTMLElement && !modal.contains(opener)) {
        this.openerByModal.set(modalId, opener);
      }
    }
    modal.classList.add('active');
    this.activeModals.add(modalId);
    this.syncOverflow();

    if (initialFocus) {
      // Visibility changes after the drawer's first rendered transition frame.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if ([...this.activeModals].at(-1) !== modalId || modal.contains(document.activeElement)) return;
        modal.querySelector(initialFocus)?.focus({ preventScroll: true });
      }));
    }

    if (modalId === 'configuratorModal') {
      const wrap3d = document.getElementById('config3dViewport');
      if (wrap3d && wrap3d.style.display !== 'none') {
        ensureThreeLoaded(() => {
          if (app.focusStation3DStudio && app.focusStation3DStudio.start) {
            if (!app.focusStation3DStudio.isInitialized) app.focusStation3DStudio.init();
            app.focusStation3DStudio.start();
          }
        });
      }
    }
  },
  close(modalId) {
    const modal = document.getElementById(modalId);
    const opener = this.openerByModal.get(modalId);
    this.openerByModal.delete(modalId);
    const shouldRestore = modal?.contains(document.activeElement) || document.activeElement === document.body;
    if (modal) {
      modal.classList.remove('active');
      if (document.activeElement && modal.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
    this.activeModals.delete(modalId);
    this.syncOverflow();
    if (shouldRestore && opener?.isConnected) opener.focus({ preventScroll: true });

    if (modalId === 'configuratorModal' && app.focusStation3DStudio && app.focusStation3DStudio.stop) {
      app.focusStation3DStudio.stop();
    }
  },
  closeAll() {
    const opener = [...this.openerByModal.values()].find(element =>
      element.isConnected && !element.closest('.modal-backdrop, .cart-drawer-overlay, .mobile-nav-overlay')
    );
    if (document.activeElement && document.activeElement.blur) {
      document.activeElement.blur();
    }
    document.querySelectorAll('.modal-backdrop.active, .cart-drawer-overlay.active, .mobile-nav-overlay.active').forEach(m => {
      m.classList.remove('active');
    });
    this.activeModals.clear();
    this.openerByModal.clear();
    this.syncOverflow();
    opener?.focus({ preventScroll: true });

    if (app.focusStation3DStudio && app.focusStation3DStudio.stop) {
      app.focusStation3DStudio.stop();
    }
  },
  keepTabInside(event) {
    const modal = [...this.activeModals].reverse()
      .map(id => document.getElementById(id))
      .filter(element => element?.classList.contains('active'))
      .map(element => element.matches('[aria-modal="true"]') ? element : element.querySelector('[aria-modal="true"]'))
      .find(Boolean);
    if (!modal) return;

    const focusable = [...modal.querySelectorAll('a[href], button, input, select, textarea, summary, iframe, [tabindex]')]
      .filter(element => {
        if (element.matches(':disabled, input[type="hidden"]') || element.closest('[inert]')) return false;
        const summary = element.matches('details > summary:first-of-type');
        if (element.tabIndex < 0 && (!summary || element.hasAttribute('tabindex'))) return false;
        for (let parent = element.parentElement; parent && parent !== modal; parent = parent.parentElement) {
          if (parent.matches('details:not([open])') && !parent.querySelector(':scope > summary')?.contains(element)) return false;
        }
        return element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
      });
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const current = document.activeElement;
    if (!modal.contains(current) || current === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  },
  syncOverflow() {
    const anyActive = document.querySelectorAll('.modal-backdrop.active, .cart-drawer-overlay.active, .mobile-nav-overlay.active').length > 0;
    if (anyActive || this.activeModals.size > 0) {
      document.body.style.overflow = 'hidden';
      document.body.classList.add('has-modal-open');
    } else {
      document.body.style.overflow = '';
      document.body.classList.remove('has-modal-open');
    }
  }
};

// --- SUBMIT / ACTION LOCK (Debounce helper) ---
export let isActionLocked = false;
export const withActionLock = (fn, delay = 350) => {
  return function(...args) {
    if (isActionLocked) return;
    isActionLocked = true;
    try {
      return fn.apply(this, args);
    } finally {
      setTimeout(() => { isActionLocked = false; }, delay);
    }
  };
};

// --- CART SANITIZATION & REPAIR ---
export const sanitizeCart = (raw) => {
  if (!Array.isArray(raw)) return [];
  const sanitizedMap = new Map();
  const dataStore = (typeof GEEKNOOK_DATA !== 'undefined') ? GEEKNOOK_DATA : null;

  raw.forEach(item => {
    if (!item || typeof item !== 'object') return;
    let id = String(item.id || '').trim();
    let title = String(item.title || 'Товар GeekNook').trim();
    let option = String(item.option || 'Стандарт').trim();
    if (!option || option === 'undefined' || option === 'null') option = 'Стандарт';

    // Normalize legacy / duplicate names and IDs (specifically laptop stands from previous versions)
    const lowerTitle = title.toLowerCase();
    const lowerId = id.toLowerCase();
    if ((lowerTitle.includes('laptop') && lowerTitle.includes('open')) || lowerId === 'laptop-open' || lowerId === 'addon-laptop') {
      id = 'laptop-open';
      title = 'Laptop Stand Open';
    } else if ((lowerTitle.includes('laptop') && lowerTitle.includes('closed')) || lowerId === 'laptop-closed' || lowerId === 'addon-vertical-laptop') {
      id = 'laptop-closed';
      title = 'Laptop Stand Closed';
    }

    // Generate guaranteed unique key for this product+option combo
    const cartKey = `${id || title}_${option}`;
    const qty = parseInt(item.quantity, 10);
    const safeQty = (!isNaN(qty) && qty > 0) ? Math.min(99, qty) : 1;
    let price = typeof item.price === 'number' && item.price >= 0 ? item.price : 0;
    let image = item.image;

    // Auto-heal missing price or image from product catalog and sync with latest master prices
    if (dataStore && dataStore.allProducts && id) {
      const found = dataStore.allProducts.find(p => p.id === id);
      if (found) {
        const variant = dataStore.getVariant(id, option);
        const catalogPrice = variant?.price ?? found.price;
        price = option.startsWith('В комплекте со скидкой 15%')
          ? Math.round(catalogPrice * 0.85)
          : catalogPrice + (option.includes(' + Шильдик (') ? 1200 : 0);
        if (!image && found.images && found.images[0]) image = found.images[0];
        title = found.title;
      }
    }
    if (!image) {
      image = 'images/tild6138-3463-4138-b133-323262633039__2.jpg';
    }

    if (sanitizedMap.has(cartKey)) {
      // Merge quantities if duplicate exists in storage
      const existing = sanitizedMap.get(cartKey);
      existing.quantity = Math.min(99, existing.quantity + safeQty);
    } else {
      sanitizedMap.set(cartKey, {
        cartKey,
        id: id || 'item',
        title,
        option,
        price,
        image,
        quantity: safeQty
      });
    }
  });

  return Array.from(sanitizedMap.values());
};

export const cartFlags = { savedCartPriceChanged: false, savedCartStockAdjusted: false };
export const app = {};
export const clampItemsToStock = (cartItems) => {
  if (!Array.isArray(cartItems) || !GEEKNOOK_DATA?.stock) return { items: cartItems || [], adjusted: false };
  const remainingByCode = new Map();
  for (const row of GEEKNOOK_DATA.stock.getAllInventory()) {
    remainingByCode.set(row.code, row.capped ? 20 : row.stock);
  }
  const next = [];
  let adjusted = false;
  for (const item of cartItems) {
    const safeQty = Math.max(1, Math.min(99, parseInt(item.quantity, 10) || 1));
    const { counts } = GEEKNOOK_DATA.stock.expandItems([{ ...item, quantity: 1 }]);
    let maxAllowed = safeQty;
    for (const [code, perUnit] of counts.entries()) {
      const left = remainingByCode.has(code) ? remainingByCode.get(code) : 0;
      maxAllowed = Math.min(maxAllowed, Math.floor(left / Math.max(1, perUnit)));
    }
    if (maxAllowed <= 0) {
      adjusted = true;
      continue;
    }
    if (maxAllowed < safeQty) {
      adjusted = true;
    }
    for (const [code, perUnit] of counts.entries()) {
      remainingByCode.set(code, Math.max(0, (remainingByCode.get(code) || 0) - perUnit * maxAllowed));
    }
    next.push(maxAllowed === safeQty ? item : { ...item, quantity: maxAllowed });
  }
  return { items: next, adjusted };
};

export const loadCart = () => {
  try {
    const stored = JSON.parse(safeStorage.getItem('geeknook_cart') || '[]');
    const sanitized = sanitizeCart(stored);
    const clamped = clampItemsToStock(sanitized);
    const clean = clamped.items;
    cartFlags.savedCartStockAdjusted = clamped.adjusted;
    cartFlags.savedCartPriceChanged = Array.isArray(stored) && clean.some(item => stored.some(old => old?.id === item.id && old.option === item.option && old.price !== item.price));
    if (JSON.stringify(stored) !== JSON.stringify(clean)) {
      safeStorage.setItem('geeknook_cart', JSON.stringify(clean));
    }
    return clean;
  } catch (e) {
    console.warn('[Defensive] Failed to parse cart from storage, resetting:', e);
    safeStorage.removeItem('geeknook_cart');
    return [];
  }
};

// --- PROMO CODES SYSTEM (Local + Server DO validation) ---
export const PROMO_CODES = (typeof GEEKNOOK_DATA !== 'undefined' && GEEKNOOK_DATA.PROMO_CODES) || {};

export const loadPromoMeta = () => {
  try {
    const saved = safeStorage.getItem('geeknook_promo');
    if (!saved) return null;
    const clean = saved.trim().toUpperCase();
    const info = typeof GEEKNOOK_DATA !== 'undefined' && GEEKNOOK_DATA.getPromoInfo
      ? GEEKNOOK_DATA.getPromoInfo(clean)
      : (PROMO_CODES[clean] ? { code: clean, ...PROMO_CODES[clean] } : null);
    if (info) return { code: info.code, discount: info.discount, label: info.label || `${info.code} (−${info.discount}%)`, minSubtotal: Number(info.minSubtotal) || 0, source: 'local' };
    const rawMeta = safeStorage.getItem('geeknook_promo_meta');
    if (rawMeta) {
      const parsed = JSON.parse(rawMeta);
      if (parsed && parsed.code === clean && Number(parsed.discount) > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Defensive] Failed to load promo from storage:', e);
  }
  return null;
};

export const initialPromoMeta = loadPromoMeta();
export const initialPromo = initialPromoMeta ? initialPromoMeta.code : '';
export const initialSiteDiscount = (typeof GEEKNOOK_DATA !== 'undefined' && typeof GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT === 'number')
  ? GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT
  : 0;

// --- APPLICATION STATE ---
export const state = {
  cart: loadCart(),
  siteDiscountPercent: initialSiteDiscount,
  promoDiscountPercent: initialPromoMeta ? initialPromoMeta.discount : 0,
  activePromoCode: initialPromo || '',
  activePromoData: initialPromoMeta,
  quickBuyPromoData: null,
  config: {
    finishId: 'black',
    lengthId: '85',
    selectedAddonIds: ['addon-headphones', 'addon-phone'],
    engravingEnabled: false,
    engravingText: 'GEEKNOOK // LAB',
    engravingFont: 'mono',
    engravingMaterial: 'brass'
  },
  quickBuyProduct: null,
  quickBuyProductOption: 'Стандарт',
  activeLegalTab: 'delivery',
  selectedPvz: null,
  cdekDelivery: {
    calculated: false,
    calculating: false,
    cost: 490,
    periodMin: 1,
    periodMax: 3,
    daysText: '',
    city: ''
  },
  quiz: {
    step: 1,
    answers: {
      setupType: null,
      laptopUsage: null,
      focusPriority: null
    }
  },
  quizBundle: null
};

// --- DEFENSIVE FORMATTING HELPERS ---
export const formatPrice = (num) => {
  const val = Number(num);
  const safeNum = (typeof val === 'number' && !isNaN(val) && isFinite(val) && val >= 0)
    ? Math.round(val)
    : 0;
  return new Intl.NumberFormat('ru-RU').format(safeNum) + ' ₽';
};

// --- ANALYTICS MICRO-CONVERSIONS HELPER ---
export const trackGoal = (goalName, params = {}) => {
  try {
    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.reachGoal === 'function') {
      window.geekNookAnalytics.reachGoal(goalName, params);
    } else if (typeof window.ym === 'function') {
      window.ym(113130622, 'reachGoal', goalName, params);
    }
  } catch (e) {
    console.warn('[Analytics] reachGoal error:', e);
  }
};

// --- CART PERSISTENCE & TOASTS ---
export const saveCart = () => {
  try {
    safeStorage.setItem('geeknook_cart', JSON.stringify(state.cart));
  } catch (e) {
    console.warn('[Defensive] saveCart failed:', e);
  }
  if (typeof app.updateCartUI === "function") app.updateCartUI();
  try {
    window.dispatchEvent(new CustomEvent('geeknook:cart-updated'));
  } catch (_) {}
};

export const triggerBadgeBounce = () => {
  const badge = document.getElementById('cartBadge');
  if (!badge) return;
  badge.classList.remove('pop-bounce');
  void badge.offsetWidth;
  badge.classList.add('pop-bounce');
};

export const showToast = (message, type = 'success') => {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  const iconSvg = type === 'error'
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
  const iconWrap = document.createElement('span');
  iconWrap.style.cssText = 'display:inline-flex;align-items:center;';
  iconWrap.innerHTML = iconSvg;
  const textWrap = document.createElement('span');
  textWrap.textContent = String(message ?? '');
  toast.append(iconWrap, textWrap);
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 2800);
};

export const dismissToasts = () => {
  const container = document.getElementById('toastContainer');
  if (container) container.innerHTML = '';
};

// --- SOUND ENGINE (Micro-Haptics Web Audio API) ---
export const SOUND_STORAGE_KEY = 'geeknook_sound_enabled';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = safeStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
  }

  initContext() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  play(type = 'click') {
    if (!this.enabled) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      if (type === 'click') {
        // Subtle mechanical tactile tick
        osc.type = 'sine';
        osc.frequency.setValueAtTime(750, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.035);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        osc.start(now);
        osc.stop(now + 0.035);
      } else if (type === 'snap') {
        // Crisp mechanical magnetic snap + low thud
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(1200, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.05);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (type === 'whoosh') {
        // Soft atmospheric whoosh
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.08);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === 'cart') {
        // Melodic harmonic chime
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.05);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
      } else if (type === 'toggle') {
        // Smooth toggle blip
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      }
    } catch (e) {
      // Silent fallback
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    safeStorage.setItem(SOUND_STORAGE_KEY, this.enabled ? 'true' : 'false');
    this.updateButtonUI();
    if (this.enabled) {
      this.play('toggle');
      showToast('Тактильный звук включен');
    } else {
      showToast('Звук выключен');
    }
    return this.enabled;
  }

  updateButtonUI() {
    const btns = [
      document.getElementById('soundToggleBtn'),
      document.getElementById('mobileSoundToggleBtn')
    ].filter(Boolean);

    btns.forEach(btn => {
      if (this.enabled) {
        btn.classList.remove('sound-muted');
        btn.title = 'Тактильный звук включен (S)';
        const iconOn = btn.querySelector('.sound-icon-on');
        const iconOff = btn.querySelector('.sound-icon-off');
        if (iconOn) iconOn.style.display = 'block';
        if (iconOff) iconOff.style.display = 'none';
      } else {
        btn.classList.add('sound-muted');
        btn.title = 'Тактильный звук выключен (S)';
        const iconOn = btn.querySelector('.sound-icon-on');
        const iconOff = btn.querySelector('.sound-icon-off');
        if (iconOn) iconOn.style.display = 'none';
        if (iconOff) iconOff.style.display = 'block';
      }
    });
  }
}

export const soundEngine = new SoundEngine();
export const toggleSound = () => soundEngine.toggle();

// --- THEME MANAGER (Dark / Light Mode) ---
export const THEME_STORAGE_KEY = 'geeknook_theme';
export const THEME_MANUAL_KEY = 'geeknook_theme_manual';

export const themeManager = {
  currentTheme: 'dark',

  getResolvedTheme() {
    const manual = safeStorage.getItem(THEME_MANUAL_KEY);
    if (manual === 'dark' || manual === 'light') {
      return manual;
    }
    if (window.matchMedia) {
      if (window.matchMedia('(prefers-color-scheme: light)').matches) {
        return 'light';
      }
      if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    }
    return 'dark'; // Default GeekNook theme is dark
  },

  init() {
    this.currentTheme = this.getResolvedTheme();
    this.applyTheme(this.currentTheme, false, false);
    soundEngine.updateButtonUI();

    if (window.matchMedia) {
      const lightMq = window.matchMedia('(prefers-color-scheme: light)');
      const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
      
      const handleSystemThemeChange = () => {
        const manual = safeStorage.getItem(THEME_MANUAL_KEY);
        if (!manual) {
          const nextTheme = this.getResolvedTheme();
          this.applyTheme(nextTheme, false, false);
        }
      };

      if (lightMq.addEventListener) {
        lightMq.addEventListener('change', handleSystemThemeChange);
        darkMq.addEventListener('change', handleSystemThemeChange);
      } else if (lightMq.addListener) {
        lightMq.addListener(handleSystemThemeChange);
        darkMq.addListener(handleSystemThemeChange);
      }
    }

    // Global keyboard shortcuts ('T' for theme, 'S' for sound when not in inputs)
    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const isInput = target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      );
      if (isInput) return;

      if (e.key === 't' || e.key === 'T') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        this.toggleTheme(true);
      } else if (e.key === 's' || e.key === 'S') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        soundEngine.toggle();
      }
    });
  },

  applyTheme(theme, showToastNotification = false, isManualUserChoice = false) {
    this.currentTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', this.currentTheme);

    if (isManualUserChoice) {
      safeStorage.setItem(THEME_MANUAL_KEY, this.currentTheme);
      safeStorage.setItem(THEME_STORAGE_KEY, this.currentTheme);
    }

    const mobileCheckbox = document.getElementById('mobileThemeCheckbox');
    if (mobileCheckbox) {
      mobileCheckbox.checked = (this.currentTheme === 'dark');
    }

    const desktopBtn = document.getElementById('themeToggleBtn');
    if (desktopBtn) {
      const isDark = this.currentTheme === 'dark';
      desktopBtn.title = isDark ? 'Включить светлую тему (T)' : 'Включить тёмную тему (T)';
      desktopBtn.setAttribute('aria-label', isDark ? 'Включить светлую тему' : 'Включить тёмную тему');
    }

    if (showToastNotification && typeof showToast === 'function') {
      soundEngine.play('toggle');
      if (this.currentTheme === 'dark') {
        showToast('Тёмная тема включена');
      } else {
        showToast('Светлая тема включена');
      }
    }
  },

  toggleTheme(showToastNotification = true) {
    const nextTheme = this.currentTheme === 'dark' ? 'light' : 'dark';
    this.applyTheme(nextTheme, showToastNotification, true);
    return nextTheme;
  },

  resetToSystem(showToastNotification = true) {
    safeStorage.removeItem(THEME_MANUAL_KEY);
    safeStorage.removeItem(THEME_STORAGE_KEY);
    const systemTheme = this.getResolvedTheme();
    this.applyTheme(systemTheme, false, false);
    if (showToastNotification && typeof showToast === 'function') {
      soundEngine.play('toggle');
      showToast('Тема синхронизирована с системой');
    }
    return systemTheme;
  }
};

export const toggleTheme = (showToast = true) => themeManager.toggleTheme(showToast);
export const setTheme = (theme, showToast = true) => themeManager.applyTheme(theme, showToast, true);
export const resetThemeToSystem = (showToast = true) => themeManager.resetToSystem(showToast);
export const getTheme = () => themeManager.currentTheme;

// --- HEADER SCROLL DYNAMICS ---
export const initHeaderScroll = () => {
  const header = document.getElementById('siteHeader');
  if (!header) return;
  let ticking = false;
  const checkScroll = () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        const isScrolled = window.scrollY > 40;
        if (header.classList.contains('scrolled') !== isScrolled) {
          header.classList.toggle('scrolled', isScrolled);
        }
        ticking = false;
      });
      ticking = true;
    }
  };
  window.addEventListener('scroll', checkScroll, { passive: true });
  checkScroll();
};
