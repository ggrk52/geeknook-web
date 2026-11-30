/**
 * GeekNook Modern Application Script
 * Implements fluid 60fps animations, interactive workbench configurator,
 * quick-add micro-interactions, full editorial journal reader, and slide-over cart.
 */

(() => {
  'use strict';

  // --- DEFENSIVE SAFE STORAGE (Private Browsing & Quota Fallback) ---
  const safeStorage = {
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
  const escapeHTML = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // --- CDN ASSET RESOLVER ---
  const toAssetUrl = (url) => {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:') || url.startsWith('blob:')) return url;
    const base = window.GEEKNOOK_CDN_URL;
    const clean = url.replace(/^\.?\//, '');
    return new URL(clean, base ? base.replace(/\/?$/, '/') : document.baseURI).href;
  };

  // --- LAZY THREE.JS LOADER ---
  let isThreeLoading = false;
  const threeLoadCallbacks = [];

  function ensureThreeLoaded(callback) {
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
  const modalManager = {
    activeModals: new Set(),
    open(modalId) {
      const modal = document.getElementById(modalId);
      if (!modal) {
        console.warn(`[ModalManager] Modal not found: #${modalId}`);
        return;
      }
      modal.classList.add('active');
      this.activeModals.add(modalId);
      this.syncOverflow();

      if (modalId === 'configuratorModal') {
        const wrap3d = document.getElementById('config3dViewport');
        if (wrap3d && wrap3d.style.display !== 'none') {
          ensureThreeLoaded(() => {
            if (typeof focusStation3DStudio !== 'undefined' && focusStation3DStudio.start) {
              if (!focusStation3DStudio.isInitialized) focusStation3DStudio.init();
              focusStation3DStudio.start();
            }
          });
        }
      }
    },
    close(modalId) {
      const modal = document.getElementById(modalId);
      if (modal) {
        modal.classList.remove('active');
        if (document.activeElement && modal.contains(document.activeElement)) {
          document.activeElement.blur();
        }
      }
      this.activeModals.delete(modalId);
      this.syncOverflow();

      if (modalId === 'configuratorModal' && typeof focusStation3DStudio !== 'undefined' && focusStation3DStudio.stop) {
        focusStation3DStudio.stop();
      }
    },
    closeAll() {
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      document.querySelectorAll('.modal-backdrop.active, .cart-drawer-overlay.active, .mobile-nav-overlay.active').forEach(m => {
        m.classList.remove('active');
      });
      this.activeModals.clear();
      this.syncOverflow();

      if (typeof focusStation3DStudio !== 'undefined' && focusStation3DStudio.stop) {
        focusStation3DStudio.stop();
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
  let isActionLocked = false;
  const withActionLock = (fn, delay = 350) => {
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
  const sanitizeCart = (raw) => {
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

  let savedCartPriceChanged = false;
  let savedCartStockAdjusted = false;
  const clampItemsToStock = (cartItems) => {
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

  const loadCart = () => {
    try {
      const stored = JSON.parse(safeStorage.getItem('geeknook_cart') || '[]');
      const sanitized = sanitizeCart(stored);
      const clamped = clampItemsToStock(sanitized);
      const clean = clamped.items;
      savedCartStockAdjusted = clamped.adjusted;
      savedCartPriceChanged = Array.isArray(stored) && clean.some(item => stored.some(old => old?.id === item.id && old.option === item.option && old.price !== item.price));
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
  const PROMO_CODES = (typeof GEEKNOOK_DATA !== 'undefined' && GEEKNOOK_DATA.PROMO_CODES) || {};

  const loadPromoMeta = () => {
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

  const initialPromoMeta = loadPromoMeta();
  const initialPromo = initialPromoMeta ? initialPromoMeta.code : '';
  const initialSiteDiscount = (typeof GEEKNOOK_DATA !== 'undefined' && typeof GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT === 'number')
    ? GEEKNOOK_DATA.SITE_DISCOUNT_PERCENT
    : 0;

  // --- APPLICATION STATE ---
  const state = {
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
  const formatPrice = (num) => {
    const val = Number(num);
    const safeNum = (typeof val === 'number' && !isNaN(val) && isFinite(val) && val >= 0)
      ? Math.round(val)
      : 0;
    return new Intl.NumberFormat('ru-RU').format(safeNum) + ' ₽';
  };

  // --- ANALYTICS MICRO-CONVERSIONS HELPER ---
  const trackGoal = (goalName, params = {}) => {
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
  const saveCart = () => {
    try {
      safeStorage.setItem('geeknook_cart', JSON.stringify(state.cart));
    } catch (e) {
      console.warn('[Defensive] saveCart failed:', e);
    }
    updateCartUI();
    try {
      window.dispatchEvent(new CustomEvent('geeknook:cart-updated'));
    } catch (_) {}
  };

  const triggerBadgeBounce = () => {
    const badge = document.getElementById('cartBadge');
    if (!badge) return;
    badge.classList.remove('pop-bounce');
    void badge.offsetWidth;
    badge.classList.add('pop-bounce');
  };

  const showToast = (message, type = 'success') => {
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

  const dismissToasts = () => {
    const container = document.getElementById('toastContainer');
    if (container) container.innerHTML = '';
  };

  // --- SOUND ENGINE (Micro-Haptics Web Audio API) ---
  const SOUND_STORAGE_KEY = 'geeknook_sound_enabled';

  class SoundEngine {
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

  const soundEngine = new SoundEngine();
  const toggleSound = () => soundEngine.toggle();

  // --- THEME MANAGER (Dark / Light Mode) ---
  const THEME_STORAGE_KEY = 'geeknook_theme';
  const THEME_MANUAL_KEY = 'geeknook_theme_manual';

  const themeManager = {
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

  const toggleTheme = (showToast = true) => themeManager.toggleTheme(showToast);
  const setTheme = (theme, showToast = true) => themeManager.applyTheme(theme, showToast, true);
  const resetThemeToSystem = (showToast = true) => themeManager.resetToSystem(showToast);
  const getTheme = () => themeManager.currentTheme;

  // --- HEADER SCROLL DYNAMICS ---
  const initHeaderScroll = () => {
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

  const discountedUnitPrice = (price, sitePercent = 0, promoPercent = 0) => {
    if (typeof GEEKNOOK_DATA !== 'undefined' && typeof GEEKNOOK_DATA.calcDiscountedUnitPrice === 'function') {
      return GEEKNOOK_DATA.calcDiscountedUnitPrice(price, sitePercent, promoPercent);
    }
    const afterSite = sitePercent > 0 ? Math.round((Number(price) || 0) * (100 - sitePercent) / 100) : Math.round(Number(price) || 0);
    return promoPercent > 0 ? Math.round(afterSite * (100 - promoPercent) / 100) : afterSite;
  };

  const cartDiscount = (sitePercent = 0, promoPercent = 0) => state.cart.reduce((sum, item) => {
    const price = Number(item.price) || 0;
    return sum + (price - discountedUnitPrice(price, sitePercent, promoPercent)) * (Number(item.quantity) || 1);
  }, 0);

  const getActivePromoData = () => {
    const code = String(state.activePromoCode || '').trim().toUpperCase();
    if (!code) return null;
    if (PROMO_CODES[code]) {
      return {
        code,
        discount: PROMO_CODES[code].discount || 0,
        label: PROMO_CODES[code].label || `${code} (−${PROMO_CODES[code].discount || 0}%)`,
        minSubtotal: Number(PROMO_CODES[code].minSubtotal) || 0,
        source: 'local'
      };
    }
    if (state.activePromoData && state.activePromoData.code === code) {
      return state.activePromoData;
    }
    return null;
  };

  const getCartPricing = () => {
    const sitePercent = Number(state.siteDiscountPercent) || 0;
    const pData = getActivePromoData();
    const activePromo = pData ? pData.code : '';
    const rawPromoPercent = pData ? (Number(pData.discount) || 0) : 0;
    const minSubtotal = pData ? (Number(pData.minSubtotal) || 0) : 0;
    const subtotal = state.cart.reduce((sum, i) => sum + ((Number(i.price) || 0) * (parseInt(i.quantity, 10) || 1)), 0);
    const promoConditionUnmet = Boolean(activePromo && minSubtotal > 0 && subtotal < minSubtotal);
    const promoPercent = promoConditionUnmet ? 0 : rawPromoPercent;
    const discountAmount = cartDiscount(sitePercent, promoPercent);
    const grandTotal = Math.max(0, subtotal - discountAmount);
    const badge = (typeof GEEKNOOK_DATA !== 'undefined' && GEEKNOOK_DATA.formatDiscountBadge)
      ? GEEKNOOK_DATA.formatDiscountBadge(sitePercent, promoPercent)
      : (promoPercent > 0 ? `−${promoPercent}%` : (sitePercent > 0 ? `-${sitePercent}%` : ''));
    return {
      sitePercent,
      promoPercent,
      rawPromoPercent,
      minSubtotal,
      promoConditionUnmet,
      activePromo,
      promoData: pData,
      subtotal,
      discountAmount,
      grandTotal,
      badge
    };
  };

  const describeCartPromotion = (sitePercent, promoPercent, code, totalDiscount) => {
    if (sitePercent > 0 && promoPercent > 0) {
      const siteAmount = cartDiscount(sitePercent);
      return `Акция −${sitePercent}% (−${formatPrice(siteAmount)}), ${code} — ещё ${promoPercent}% от акционной цены (−${formatPrice(totalDiscount - siteAmount)})`;
    }
    if (promoPercent > 0 && code) {
      return `Промокод ${code} (−${promoPercent}%)`;
    }
    return sitePercent > 0 ? `Акция −${sitePercent}%` : 'Скидка';
  };

  const stockRequirements = (item) =>
    GEEKNOOK_DATA.bundles.find(bundle => bundle.id === item.id)?.components || [item];

  const getProductTotalStock = (product) => {
    if (!product) return 0;
    if (GEEKNOOK_DATA?.stock?.getProductTotalStock) {
      return GEEKNOOK_DATA.stock.getProductTotalStock(product);
    }
    const variants = product.skus ? Object.values(product.skus) : [product];
    return variants.reduce((sum, v) => sum + (Number.isInteger(v?.stock) ? Math.max(0, v.stock) : 0), 0);
  };

  const LOW_STOCK_DISPLAY_LIMIT = 5;

  const formatVariantAvailabilityText = (stock) => {
    if (stock === 0) return 'Нет в наличии';
    if (!Number.isInteger(stock)) return 'Наличие уточняется';
    if (stock <= LOW_STOCK_DISPLAY_LIMIT) return `Осталось: ${stock} шт. • Отправка до 2 рабочих дней`;
    return 'В наличии • Отправка до 2 рабочих дней';
  };

  const formatStockBadgeInfo = (totalStock) => {
    if (totalStock <= 0) {
      return { cls: 'out-of-stock', text: 'Нет в наличии' };
    }
    if (totalStock <= LOW_STOCK_DISPLAY_LIMIT) {
      return { cls: 'in-stock low-stock', text: `Осталось: ${totalStock} шт. • Отправка до 2 раб. дней` };
    }
    return { cls: 'in-stock', text: 'В наличии • Отправка до 2 рабочих дней' };
  };

  const resolveOptionForProduct = (product, optionName = 'Стандарт') => {
    let cleanOption = String(optionName || 'Стандарт').trim();
    if (cleanOption === 'Стандарт' && product) {
      if (GEEKNOOK_DATA?.getFirstAvailableOption) {
        cleanOption = GEEKNOOK_DATA.getFirstAvailableOption(product);
      } else {
        cleanOption = (product.options?.lengths || product.options?.sizes || product.options?.variants)?.[0] || cleanOption;
      }
    }
    return cleanOption;
  };

  const checkStock = (additions = [], includeCart = true) => {
    const counts = new Map();
    for (const item of [...(includeCart ? state.cart : []), ...additions]) {
      for (const component of stockRequirements(item)) {
        const variant = GEEKNOOK_DATA.getVariant(component.id, component.option || '');
        const rawAvail = Number.isInteger(variant?.stock) ? variant.stock : 0;
        const available = variant?.stockCapped ? 20 : rawAvail;
        const part = variant?.part || component.id;
        const count = (counts.get(part) || 0) + (Number(item.quantity) || 1);
        if (count > available) {
          showToast(
            rawAvail === 0
              ? 'Товар временно отсутствует на складе'
              : (!variant?.stockCapped && rawAvail <= LOW_STOCK_DISPLAY_LIMIT
                ? `Осталось всего ${rawAvail} шт. — больше оформить нельзя`
                : 'Превышен доступный остаток на складе для онлайн-заказа'),
            'error'
          );
          return false;
        }
        counts.set(part, count);
      }
    }
    return true;
  };

  const checkQuickBuyStock = () => state.quickBuyProduct &&
    checkStock([{ id: state.quickBuyProduct.id, option: state.quickBuyProductOption }], false);

  const reconcileCartWithStock = (notify = false) => {
    const { items, adjusted } = clampItemsToStock(state.cart);
    if (adjusted) {
      state.cart = items;
      saveCart();
      if (notify) {
        showToast('Часть товаров в корзине закончилась на складе и была скорректирована.', 'warning');
      }
    }
  };

  const refreshCatalogStockUI = (opts = {}) => {
    if (!opts.skipReconcile) reconcileCartWithStock(false);
    document.querySelectorAll('.product-item-card[data-product-id]').forEach(cardEl => {
      const pid = cardEl.getAttribute('data-product-id');
      const product = GEEKNOOK_DATA?.allProducts?.find(p => p.id === pid);
      if (!product) return;
      const totalStock = getProductTotalStock(product);
      const unavailable = totalStock <= 0;
      const info = formatStockBadgeInfo(totalStock);
      const ind = cardEl.querySelector('.card-stock-indicator');
      if (ind) {
        ind.className = `card-stock-indicator ${info.cls}`;
        const textEl = ind.querySelector('.stock-text');
        if (textEl) textEl.textContent = info.text;
      }
      cardEl.classList.toggle('is-out-of-stock', unavailable);
      cardEl.querySelectorAll('.quick-add-btn, .btn-card-quick-add, .btn-card-one-click').forEach(btn => {
        btn.disabled = unavailable;
        if (btn.classList.contains('btn-card-one-click')) {
          const span = btn.querySelector('span');
          if (span) span.textContent = unavailable ? 'Нет в наличии' : 'В 1 клик';
        }
      });
    });

    if (typeof renderBundles === 'function') renderBundles();
    const cfgModal = document.getElementById('configuratorModal');
    if (cfgModal && cfgModal.classList.contains('active') && typeof renderConfiguratorUI === 'function') {
      renderConfiguratorUI();
    }
    const qvModal = document.getElementById('quickViewModal');
    if (qvModal && qvModal.classList.contains('active')) {
      const activeChip = qvModal.querySelector('.option-chip.active');
      const curProdId = qvModal.getAttribute('data-active-product-id');
      if (curProdId) {
        const curProd = GEEKNOOK_DATA?.allProducts?.find(p => p.id === curProdId);
        const opt = activeChip ? activeChip.getAttribute('data-val') : '';
        if (curProd) {
          const stock = GEEKNOOK_DATA.getVariant(curProd.id, opt || '')?.stock;
          const badge = qvModal.querySelector('.qv-live-stock-badge span:last-child');
          if (badge) {
            badge.textContent = formatVariantAvailabilityText(stock);
          }
          qvModal.querySelectorAll('.qv-purchase-actions button').forEach(b => {
            b.disabled = stock === 0;
          });
        }
      }
    }
    updateCartUI();
  };

  // --- CART MANAGEMENT ---
  const addToCart = (productId, optionName = 'Стандарт', openDrawer = true) => {
    if (!productId || typeof productId !== 'string') {
      console.warn('[Defensive] Invalid productId passed to addToCart:', productId);
      return;
    }
    if (!GEEKNOOK_DATA || !Array.isArray(GEEKNOOK_DATA.allProducts)) {
      showToast('Каталог товаров временно недоступен', 'error');
      return;
    }

    const product = GEEKNOOK_DATA.allProducts.find(p => p.id === productId);
    if (!product) {
      console.warn(`[Defensive] Product not found for id: "${productId}"`);
      showToast('Товар не найден в каталоге', 'error');
      return;
    }

    const cleanOption = resolveOptionForProduct(product, optionName);
    if (!checkStock([{ id: product.id, option: cleanOption }])) return;
    const cartKey = `${product.id}_${cleanOption}`;
    const existing = state.cart.find(i => i.cartKey === cartKey);

    let finalPrice = typeof product.price === 'number' ? product.price : 0;
    if (product.optionPrices && product.optionPrices[cleanOption]) {
      finalPrice = product.optionPrices[cleanOption];
    }

    if (existing) {
      existing.quantity = Math.min(99, (parseInt(existing.quantity, 10) || 1) + 1);
    } else {
      const variantObj = GEEKNOOK_DATA.getVariant(product.id, cleanOption);
      state.cart.push({
        cartKey,
        id: product.id,
        title: product.title,
        option: cleanOption,
        price: finalPrice,
        image: variantObj?.image || (product.images && product.images[0]) || 'images/tild6138-3463-4138-b133-323262633039__2.jpg',
        quantity: 1
      });
    }

    saveCart();
    triggerBadgeBounce();
    soundEngine.play('cart');
    showToast(`«${product.title} (${cleanOption})» добавлен в корзину!`);

    // Track Analytics & Ecommerce
    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackAddToCart === 'function') {
      window.geekNookAnalytics.trackAddToCart({
        id: product.id,
        sku: product.sku || product.id,
        name: product.title,
        price: finalPrice,
        option: cleanOption,
        quantity: 1
      });
    }

    if (openDrawer) {
      openCartDrawer();
    }
  };

  // Tactile Quick Add with Pop Feedback
  const quickAddWithFeedback = withActionLock((btnEl, productId, optionName = 'Стандарт') => {
    if (!productId || typeof productId !== 'string') return;
    const product = GEEKNOOK_DATA?.allProducts?.find(p => p.id === productId);
    if (!product) {
      showToast('Товар временно отсутствует', 'error');
      return;
    }

    const cleanOption = resolveOptionForProduct(product, optionName);
    if (!checkStock([{ id: product.id, option: cleanOption }])) return;
    const cartKey = `${product.id}_${cleanOption}`;
    const existing = state.cart.find(i => i.cartKey === cartKey);

    let finalPrice = typeof product.price === 'number' ? product.price : 0;
    if (product.optionPrices && product.optionPrices[cleanOption]) {
      finalPrice = product.optionPrices[cleanOption];
    }

    if (existing) {
      existing.quantity = Math.min(99, (parseInt(existing.quantity, 10) || 1) + 1);
    } else {
      const variantObj = GEEKNOOK_DATA.getVariant(product.id, cleanOption);
      state.cart.push({
        cartKey,
        id: product.id,
        title: product.title,
        option: cleanOption,
        price: finalPrice,
        image: variantObj?.image || (product.images && product.images[0]) || 'images/tild6138-3463-4138-b133-323262633039__2.jpg',
        quantity: 1
      });
    }

    saveCart();
    triggerBadgeBounce();
    soundEngine.play('cart');
    showToast(`«${product.title}» добавлен в корзину!`, 'success');

    if (btnEl) {
      btnEl.classList.add('added');
      const isGlassBtn = btnEl.classList.contains('quick-add-btn');
      const origHtml = btnEl.innerHTML;
      btnEl.innerHTML = isGlassBtn
        ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg><span>Добавлено!</span>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
      setTimeout(() => {
        btnEl.classList.remove('added');
        btnEl.innerHTML = origHtml;
      }, 1200);
    }
  }, 250);

  const updateCartQuantity = (itemRef, delta) => {
    const safeDelta = parseInt(delta, 10);
    if (isNaN(safeDelta) || safeDelta === 0) return;

    let item = null;
    if (typeof itemRef === 'number') {
      if (itemRef < 0 || itemRef >= state.cart.length) return;
      item = state.cart[itemRef];
    } else if (typeof itemRef === 'string') {
      item = state.cart.find(i => i.cartKey === itemRef || i.id === itemRef);
    }

    if (!item) return;

    const currentQty = parseInt(item.quantity, 10) || 1;
    const newQty = currentQty + safeDelta;
    if (safeDelta > 0 && currentQty < 99 && !checkStock([{ ...item, quantity: Math.min(99, newQty) - currentQty }])) return;

    if (newQty <= 0) {
      const idx = state.cart.indexOf(item);
      if (idx >= 0) {
        state.cart.splice(idx, 1);
      }
    } else {
      item.quantity = Math.min(99, Math.max(1, newQty));
    }
    saveCart();
  };

  const removeCartItem = (itemRef) => {
    let idx = -1;
    if (typeof itemRef === 'number') {
      idx = itemRef;
    } else {
      idx = state.cart.findIndex(i => i.cartKey === itemRef || i.id === itemRef);
    }

    if (idx >= 0 && idx < state.cart.length) {
      const removed = state.cart.splice(idx, 1)[0];
      saveCart();
      if (removed) {
        showToast(`«${escapeHTML(removed.title)}» удалён из корзины`, 'success');
      }
    }
  };

  const clearCart = () => {
    if (state.cart.length === 0) {
      showToast('Корзина уже пуста');
      return;
    }
    state.cart = [];
    state.promoDiscountPercent = 0;
    state.activePromoCode = '';
    state.activePromoData = null;
    try {
      safeStorage.removeItem('geeknook_promo');
      safeStorage.removeItem('geeknook_promo_meta');
    } catch (e) {}
    saveCart();
    if (typeof updateCheckoutPromoUI === 'function') updateCheckoutPromoUI();
    showToast('Корзина полностью очищена', 'success');
  };

  const updateCartUI = () => {
    const badge = document.getElementById('cartBadge');
    const list = document.getElementById('cartItemsList');
    const subtotalEl = document.getElementById('cartSubtotal');
    const discountEl = document.getElementById('cartDiscount');
    const shippingEl = document.getElementById('cartShipping');
    const grandTotalEl = document.getElementById('cartGrandTotal');
    const progressFill = document.getElementById('shippingProgressBar');
    const progressText = document.getElementById('shippingProgressText');

    const totalCount = state.cart.reduce((sum, i) => sum + (parseInt(i.quantity, 10) || 0), 0);
    if (badge) {
      badge.textContent = totalCount;
      badge.style.display = totalCount > 0 ? 'flex' : 'none';
    }
    const mobileCartBadge = document.getElementById('mobileNavCartCount');
    if (mobileCartBadge) {
      mobileCartBadge.textContent = totalCount;
    }

    const {
      sitePercent,
      promoPercent,
      rawPromoPercent,
      minSubtotal,
      promoConditionUnmet,
      activePromo,
      promoData,
      subtotal,
      discountAmount,
      grandTotal,
      badge: discountBadge
    } = getCartPricing();

    if (subtotalEl) subtotalEl.textContent = formatPrice(subtotal);
    const discountRow = document.getElementById('cartDiscountRow');
    if (discountRow) discountRow.style.display = discountAmount > 0 ? 'flex' : 'none';
    if (discountEl) discountEl.textContent = discountAmount > 0 ? `−${formatPrice(discountAmount)}` : '0 ₽';
    const discountLabel = document.getElementById('cartDiscountLabel');
    if (discountLabel) {
      discountLabel.textContent = discountAmount > 0
        ? describeCartPromotion(sitePercent, promoPercent, activePromo, discountAmount)
        : 'Скидка';
    }
    const cartPromoBanner = document.getElementById('cartPromoBanner');
    const cartPromoBannerBadge = document.getElementById('cartPromoBannerBadge');
    const cartPromoBannerText = document.getElementById('cartPromoBannerText');
    if (cartPromoBanner) {
      if (discountAmount > 0) {
        cartPromoBanner.style.display = 'flex';
        if (cartPromoBannerBadge) cartPromoBannerBadge.textContent = discountBadge || 'СКИДКА';
        if (cartPromoBannerText) {
          cartPromoBannerText.textContent = activePromo
            ? `Промокод ${activePromo} (−${promoPercent}%) применён к заказу`
            : `Скидка ${sitePercent}% применена к заказу`;
        }
      } else {
        cartPromoBanner.style.display = 'none';
      }
    }
    if (shippingEl) shippingEl.textContent = 'Бесплатно';
    if (grandTotalEl) grandTotalEl.textContent = formatPrice(grandTotal);

    // Sync Cart Drawer Promo Box UI
    const cartPromoRow = document.getElementById('cartPromoRow');
    const cartPromoApplied = document.getElementById('cartPromoApplied');
    const cartPromoTag = document.getElementById('cartPromoTag');
    const promoInput = document.getElementById('promoInput');
    const cartPromoHintRow = document.getElementById('cartPromoHintRow');
    const cartPromoStatus = document.getElementById('cartPromoStatus');

    if (activePromo && promoData) {
      if (cartPromoRow) cartPromoRow.style.display = 'none';
      if (cartPromoApplied) cartPromoApplied.style.display = 'flex';
      if (cartPromoTag) cartPromoTag.textContent = `✓ ${promoData.label || `${activePromo} (−${rawPromoPercent}%)`}`;
      if (promoInput) promoInput.value = '';
      if (cartPromoHintRow) cartPromoHintRow.style.display = 'none';
    } else {
      if (cartPromoRow) cartPromoRow.style.display = 'flex';
      if (cartPromoApplied) cartPromoApplied.style.display = 'none';
      if (cartPromoHintRow) cartPromoHintRow.style.display = 'block';
    }

    if (cartPromoStatus) {
      if (promoConditionUnmet) {
        const diff = Math.max(0, minSubtotal - subtotal);
        cartPromoStatus.textContent = `Промокод ${activePromo} (−${rawPromoPercent}%) действует от ${formatPrice(minSubtotal)}. Добавьте ещё на ${formatPrice(diff)}.`;
        cartPromoStatus.className = 'promo-status-msg';
        cartPromoStatus.style.display = 'block';
      } else if (!activePromo) {
        if (!cartPromoStatus.classList.contains('is-error')) {
          cartPromoStatus.style.display = 'none';
          cartPromoStatus.textContent = '';
        }
      } else {
        cartPromoStatus.style.display = 'none';
        cartPromoStatus.textContent = '';
      }
    }

    if (progressFill && progressText) {
      progressFill.style.width = '100%';
      progressText.textContent = 'Доставка бесплатная';
    }

    // Render cart items
    if (list) {
      if (state.cart.length === 0) {
        list.innerHTML = `
          <div style="text-align:center;padding:48px 20px;color:var(--text-muted);">
            <div style="margin-bottom:14px;color:var(--text-muted);display:flex;justify-content:center;">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <path d="M16 10a4 4 0 0 1-8 0"></path>
              </svg>
            </div>
            <div style="font-weight:700;font-size:1.1rem;margin-bottom:6px;color:var(--text-main);">Ваша корзина пуста</div>
            <p style="font-size:0.875rem;margin-bottom:18px;">Добавьте понравившийся товар или соберите комплект в конструкторе!</p>
            <button type="button" class="btn-checkout" style="padding:10px 24px;display:inline-flex;width:auto;min-width:180px;font-size:0.9rem;" onclick="window.geekNookApp.closeCartDrawer(); const el = document.getElementById('boards'); if(el) el.scrollIntoView({behavior:'smooth'});">
              Перейти в каталог
            </button>
          </div>
        `;
      } else {
        list.innerHTML = state.cart.map((item, idx) => {
          const safeTitle = escapeHTML(item.title);
          const safeOption = escapeHTML(item.option !== 'Стандарт' ? item.option : '');
          const safeQty = Math.max(1, Math.min(99, parseInt(item.quantity, 10) || 1));
          const unitCatalogPrice = Number(item.price) || 0;
          const safeItemTotal = unitCatalogPrice * safeQty;
          const discountedItemTotal = discountedUnitPrice(unitCatalogPrice, sitePercent, promoPercent) * safeQty;
          const displayStock = GEEKNOOK_DATA?.stock?.getVariantStock
            ? GEEKNOOK_DATA.stock.getVariantStock(item.id, item.option || '')
            : 99;
          const stockLimit = GEEKNOOK_DATA?.stock?.getVariantMaxOrderQty
            ? GEEKNOOK_DATA.stock.getVariantMaxOrderQty(item.id, item.option || '')
            : displayStock;
          const stockNoteHtml = displayStock <= 5
            ? `<div class="cart-item-stock-note">${displayStock <= 0 ? 'Нет в наличии' : `На складе: ${displayStock} шт.`}</div>`
            : '';

          return `
            <div class="cart-item-row">
              <img class="cart-item-thumb" src="${toAssetUrl(item.image)}" alt="${safeTitle}" onerror="this.onerror=null;this.src=toAssetUrl('images/tild6138-3463-4138-b133-323262633039__2.jpg')" />
              <div class="cart-item-info">
                <div class="cart-item-top">
                  <div class="cart-item-title">${safeTitle}</div>
                  <button class="cart-item-remove-btn" onclick="window.geekNookApp.removeCartItem(${idx})" title="Удалить товар" aria-label="Удалить товар">✕</button>
                </div>
                <div class="cart-item-opt">${safeOption}</div>
                ${stockNoteHtml}
                <div class="cart-item-bottom">
                  <div class="qty-control">
                    <button class="qty-btn" onclick="window.geekNookApp.updateCartQuantity(${idx}, -1)" aria-label="Уменьшить">−</button>
                    <span class="qty-val">${safeQty}</span>
                    <button class="qty-btn" ${safeQty >= stockLimit ? 'disabled' : ''} onclick="window.geekNookApp.updateCartQuantity(${idx}, 1)" aria-label="Увеличить">+</button>
                  </div>
                  <div class="cart-item-price-wrap">
                    ${discountedItemTotal < safeItemTotal ? `<div class="cart-item-old-price">${formatPrice(safeItemTotal)}</div>` : ''}
                    <div class="cart-item-price">${formatPrice(discountedItemTotal)}</div>
                    ${discountBadge && discountedItemTotal < safeItemTotal ? `<span class="cart-item-discount-badge">${discountBadge}</span>` : ''}
                  </div>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Render Smart Bundle Engine (Upsell Desk Mat when Shelf is present)
    const bundleWrap = document.getElementById('cartBundleUpsellWrap');
    if (bundleWrap) {
      const hasShelf = state.cart.some(i => (i.id && (i.id.includes('focus-station') || i.id.startsWith('board-'))) || (i.title && i.title.includes('Focus Station')));
      const hasMat = state.cart.some(i => (i.id && (i.id.includes('desk-mat') || i.id.includes('mat-'))) || (i.title && i.title.toLowerCase().includes('коврик')));

      if (hasShelf && !hasMat) {
        const selectedMatId = state.selectedBundleMatId || 'desk-mat-dark';
        const matOptions = [
          { id: 'desk-mat-dark', name: 'Тёмный фетр', size: '80 × 40 см', price: 1499, discPrice: 1274, img: 'images/tild3835-3834-4638-b030-666334626134__dsc_3305.jpg' },
          { id: 'desk-mat-light', name: 'Серый меланж', size: '80 × 40 см', price: 1499, discPrice: 1274, img: 'images/tild3139-3036-4738-b765-383337383336__dsc_3319.jpg' },
          { id: 'desk-mat-xl', name: 'XL Формат', size: '120 × 60 см', price: 2999, discPrice: 2549, img: 'images/tild3835-3834-4638-b030-666334626134__dsc_3305.jpg' }
        ];
        for (const mat of matOptions) {
          const variant = GEEKNOOK_DATA.getVariant(mat.id, mat.size);
          mat.price = variant?.price ?? mat.price;
          mat.discPrice = discountedUnitPrice(mat.price, 15);
          mat.stock = variant?.stock;
        }
        const curMat = matOptions.find(m => m.id === selectedMatId) || matOptions[0];

        bundleWrap.innerHTML = `
          <div class="cart-bundle-upsell-card">
            <div class="cart-bundle-header">
              <div class="cart-bundle-badge">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                <span>Комплект // Скидка 15%</span>
              </div>
              <div class="cart-bundle-title">Коврик Desk Mat к полке</div>
            </div>
            <div class="cart-bundle-desc">Премиальный акустический фетр и силиконовый грип защищают столешницу от царапин и завершают сетап Focus Station.</div>
            <div class="cart-bundle-content">
              <img class="cart-bundle-thumb" src="${toAssetUrl(curMat.img)}" alt="${curMat.name}" />
              <div class="cart-bundle-controls">
                <div class="cart-bundle-variants">
                  ${matOptions.map(m => `
                    <button type="button" class="bundle-variant-chip ${m.id === selectedMatId ? 'active' : ''}" onclick="window.geekNookApp.selectBundleMatVariant('${m.id}')">
                      ${m.name}
                    </button>
                  `).join('')}
                </div>
                <div class="cart-bundle-bottom">
                  <div class="bundle-prices-row">
                    <span class="bundle-price-current">${formatPrice(curMat.discPrice)}</span>
                    <span class="bundle-price-old">${formatPrice(curMat.price)}</span>
                  </div>
                  <button type="button" class="btn-bundle-add" ${curMat.stock === 0 ? 'disabled' : ''} onclick="window.geekNookApp.addBundleMatToCart('${curMat.id}', '${curMat.size}', ${curMat.discPrice})">
                    ${curMat.stock === 0 ? 'Нет в наличии' : '+ В комплект (-15%)'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else if (hasShelf && hasMat) {
        bundleWrap.innerHTML = `
          <div class="cart-bundle-active-banner">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            <span>Комплект «Focus Station + Коврик» активирован со скидкой!</span>
          </div>
        `;
      } else {
        bundleWrap.innerHTML = '';
      }
    }

    const drawerCheckoutBtn = document.querySelector('#cartDrawerOverlay .btn-checkout');
    const drawerTgBtn = document.querySelector('#cartDrawerOverlay .btn-checkout-telegram');
    const isCartEmpty = state.cart.length === 0;
    if (drawerCheckoutBtn) {
      drawerCheckoutBtn.disabled = isCartEmpty;
      drawerCheckoutBtn.style.opacity = isCartEmpty ? '0.5' : '1';
      drawerCheckoutBtn.style.pointerEvents = isCartEmpty ? 'none' : 'auto';
    }
    if (drawerTgBtn) {
      drawerTgBtn.disabled = isCartEmpty;
      drawerTgBtn.style.opacity = isCartEmpty ? '0.5' : '1';
      drawerTgBtn.style.pointerEvents = isCartEmpty ? 'none' : 'auto';
    }

    // Sync Persistent Mobile Sticky Buy Bar (≤ 768px CRO Smart Bar)
    updateStickyBuyBarUI();
  };

  const updateStickyBuyBarUI = () => {
    const titleEl = document.getElementById('stickyBarTitle');
    const priceEl = document.getElementById('stickyBarPrice');
    const badgeEl = document.getElementById('stickyBarBadge');
    const btnTextEl = document.getElementById('stickyBtnText');
    if (!titleEl || !priceEl || !btnTextEl) return;

    const totalCount = state.cart.reduce((sum, i) => sum + (parseInt(i.quantity, 10) || 0), 0);
    const { sitePercent, promoPercent, discountAmount, grandTotal, badge } = getCartPricing();

    if (totalCount > 0) {
      const itemWord = totalCount === 1 ? 'товар' : (totalCount < 5 ? 'товара' : 'товаров');
      titleEl.textContent = `В корзине ${totalCount} ${itemWord}`;
      priceEl.textContent = formatPrice(grandTotal);
      if (badgeEl) {
        badgeEl.textContent = discountAmount > 0 && badge
          ? `Скидка ${badge}`
          : 'Бесплатно СДЭК';
      }
      btnTextEl.textContent = 'Оформить';
    } else {
      titleEl.textContent = 'Focus Station 22 мм';
      priceEl.textContent = 'от 19 999 ₽';
      if (badgeEl) badgeEl.textContent = 'Дуб & Д16Т';
      btnTextEl.textContent = 'В каталог';
    }
  };

  const handleStickyBuyAction = () => {
    soundEngine.play('click');
    const totalCount = state.cart.reduce((sum, i) => sum + (parseInt(i.quantity, 10) || 0), 0);
    if (totalCount > 0) {
      openCartDrawer();
    } else {
      const el = document.getElementById('boards');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else {
        window.location.hash = '#boards';
      }
    }
  };

  const initMobileStickyBuyBar = () => {
    const bar = document.getElementById('mobileStickyBuyBar');
    if (!bar) return;

    let ticking = false;
    const checkScroll = () => {
      if (window.innerWidth > 768) {
        bar.classList.remove('visible');
        document.body.classList.remove('has-sticky-buy-bar');
        return;
      }
      const hero = document.getElementById('hero');
      const heroBottom = hero ? hero.getBoundingClientRect().bottom : -1;
      const shouldShow = (heroBottom < 100) || (window.scrollY > 350);

      if (shouldShow) {
        bar.classList.add('visible');
        document.body.classList.add('has-sticky-buy-bar');
      } else {
        bar.classList.remove('visible');
        document.body.classList.remove('has-sticky-buy-bar');
      }
    };

    const onScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          checkScroll();
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    checkScroll();
    updateStickyBuyBarUI();
  };

  const selectBundleMatVariant = (matId) => {
    state.selectedBundleMatId = matId;
    soundEngine.play('click');
    updateCartUI();
  };

  const addBundleMatToCart = (matId, sizeStr, customPrice) => {
    soundEngine.play('cart');
    const matProduct = (typeof GEEKNOOK_DATA !== 'undefined' && GEEKNOOK_DATA.allProducts) 
      ? GEEKNOOK_DATA.allProducts.find(p => p.id === matId) 
      : null;
    const title = matProduct ? matProduct.title : 'Коврик Desk Mat';
    const variant = GEEKNOOK_DATA.getVariant(matId, sizeStr || '80 × 40 см');
    const price = variant ? Math.round((variant.price ?? matProduct.price) * 0.85) : customPrice || 1274;
    const image = (matProduct && matProduct.images && matProduct.images[0]) 
      ? matProduct.images[0] 
      : 'images/tild3835-3834-4638-b030-666334626134__dsc_3305.jpg';
    const option = `В комплекте со скидкой 15% (${sizeStr || '80 × 40 см'})`;
    if (!checkStock([{ id: matId, option }])) return;
    const cartKey = `${matId}_${option}`;

    const existing = state.cart.find(i => i.cartKey === cartKey);
    if (existing) {
      existing.quantity = Math.min(99, (parseInt(existing.quantity, 10) || 1) + 1);
    } else {
      state.cart.push({
        cartKey,
        id: matId,
        title,
        option,
        price,
        image,
        quantity: 1
      });
    }
    saveCart();
    triggerBadgeBounce();
    showToast(`🎉 «${title}» добавлен в комплект со скидкой 15%!`, 'success');
    updateCartUI();
  };

  const openCartDrawer = () => {
    refreshOrderReceipts();
    reconcileCartWithStock(false);
    if (savedCartStockAdjusted) {
      savedCartStockAdjusted = false;
      showToast('Часть товаров в сохранённой корзине закончилась на складе и была скорректирована.', 'warning');
    }
    if (savedCartPriceChanged) {
      savedCartPriceChanged = false;
      showToast('Цены в сохранённой корзине обновились. Проверьте итог заказа.', 'warning');
    }
    const drawer = document.getElementById('cartDrawerOverlay');
    if (drawer) {
      drawer.classList.add('active');
      modalManager.syncOverflow();
    }
    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackCartOpen === 'function') {
      window.geekNookAnalytics.trackCartOpen();
    }
  };

  const closeCartDrawer = () => {
    const drawer = document.getElementById('cartDrawerOverlay');
    if (drawer) {
      drawer.classList.remove('active');
      modalManager.syncOverflow();
    }
    try {
      if (window.location.hash === '#cart' || (window.location.search && window.location.search.includes('openCart=1'))) {
        const urlParams = new URLSearchParams(window.location.search);
        urlParams.delete('openCart');
        urlParams.delete('cart');
        const searchStr = urlParams.toString() ? '?' + urlParams.toString() : '';
        const cleanPath = window.location.pathname + searchStr;
        history.replaceState(null, '', cleanPath || '/');
      }
    } catch (_) {}
  };

  const openMobileNav = () => {
    const nav = document.getElementById('mobileNavOverlay');
    if (nav) {
      nav.classList.add('active');
      modalManager.syncOverflow();
      soundEngine.updateButtonUI();
      const mobileCartBadge = document.getElementById('mobileNavCartCount');
      if (mobileCartBadge) {
        mobileCartBadge.textContent = state.cart.reduce((sum, i) => sum + (parseInt(i.quantity, 10) || 0), 0);
      }
    }
  };

  const closeMobileNav = () => {
    const nav = document.getElementById('mobileNavOverlay');
    if (nav) {
      nav.classList.remove('active');
      modalManager.syncOverflow();
    }
  };

  const CDEK_KNOWN_CITIES = {
    'москва': 44,
    'санкт-петербург': 137,
    'петербург': 137,
    'питер': 137,
    'казань': 424,
    'екатеринбург': 134,
    'нижний новгород': 41,
    'краснодар': 43,
    'самара': 188,
    'челябинск': 139,
    'ростов-на-дону': 42,
    'уфа': 135,
    'омск': 136,
    'красноярск': 271,
    'воронеж': 40,
    'пермь': 138,
    'волгоград': 39,
    'тюмень': 140,
    'сочи': 45,
    'новосибирск': 270,
    'владивосток': 273,
    'иркутск': 274,
    'ярославль': 46,
    'томск': 275,
    'барнаул': 272,
    'саратов': 189,
    'тула': 51,
    'тверь': 55,
    'ижевск': 415,
    'ульяновск': 191
  };

  const estimateCdekDelivery = (cityName) => {
    const c = (cityName || '').toLowerCase();
    if (c.includes('москва') || c.includes('московск')) {
      return { cost: 315, periodMin: 1, periodMax: 2, daysText: '1–2 раб. дня' };
    }
    if (c.includes('петербург') || c.includes('питер') || c.includes('ленинград')) {
      return { cost: 440, periodMin: 1, periodMax: 2, daysText: '1–2 раб. дня' };
    }
    if (c.includes('нижний') || c.includes('тула') || c.includes('тверь') || c.includes('ярославль') || c.includes('рязан') || c.includes('владимир') || c.includes('калуга') || c.includes('орел') || c.includes('брянск') || c.includes('иваново')) {
      return { cost: 490, periodMin: 2, periodMax: 3, daysText: '2–3 раб. дня' };
    }
    if (c.includes('казан') || c.includes('самара') || c.includes('саратов') || c.includes('краснодар') || c.includes('ростов') || c.includes('волгоград') || c.includes('воронеж') || c.includes('уфа') || c.includes('перм')) {
      return { cost: 575, periodMin: 2, periodMax: 3, daysText: '2–3 раб. дня' };
    }
    if (c.includes('екатеринбург') || c.includes('челябинск') || c.includes('тюмен') || c.includes('сочи') || c.includes('ставропол') || c.includes('оренбург')) {
      return { cost: 680, periodMin: 3, periodMax: 4, daysText: '3–4 раб. дня' };
    }
    if (c.includes('новосибирск') || c.includes('омск') || c.includes('красноярск') || c.includes('томск') || c.includes('барнаул') || c.includes('кемеров')) {
      return { cost: 1075, periodMin: 4, periodMax: 5, daysText: '4–5 раб. дней' };
    }
    if (c.includes('владивосток') || c.includes('хабаровск') || c.includes('иркутск') || c.includes('якутск') || c.includes('камчат')) {
      return { cost: 1075, periodMin: 5, periodMax: 7, daysText: '5–7 раб. дней' };
    }
    return { cost: 550, periodMin: 2, periodMax: 4, daysText: '2–4 раб. дня' };
  };

  const calculateCdekDelivery = async (city, pvzCode) => {
    if (!city) return;
    state.cdekDelivery.calculating = true;
    state.cdekDelivery.city = city;

    const badgeCalc = document.getElementById('checkoutPvzBadgeCalc');
    const shipVal = document.getElementById('checkoutShippingVal');
    if (badgeCalc) {
      badgeCalc.textContent = '🚚 Расчёт тарифа СДЭК...';
      badgeCalc.style.color = 'var(--text-muted)';
    }
    if (shipVal) {
      shipVal.textContent = 'Расчёт...';
    }

    const cleanCity = city.trim();
    const cityCode = CDEK_KNOWN_CITIES[cleanCity.toLowerCase()] || 0;

    let applied = false;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const apiBase = (window.GEEKNOOK_API_BASE_URL || '').replace(/\/$/, '');
      const url = `${apiBase}/api/cdek-calc.php?to_city=${encodeURIComponent(cleanCity)}${cityCode ? `&to_code=${cityCode}` : ''}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.delivery_sum) {
          state.cdekDelivery.calculated = true;
          state.cdekDelivery.calculating = false;
          state.cdekDelivery.cost = Math.round(json.delivery_sum);
          state.cdekDelivery.periodMin = json.period_min || 1;
          state.cdekDelivery.periodMax = json.period_max || 3;
          const minP = json.period_min || 1;
          const maxP = json.period_max || 3;
          state.cdekDelivery.daysText = minP === maxP ? `${minP} раб. дн.` : `${minP}–${maxP} раб. дня`;
          applied = true;
        }
      }
    } catch (e) {
      // Graceful fallback to calibrated calculation
    }

    state.cdekDelivery.estimated = !applied;
    if (!applied) {
      const est = estimateCdekDelivery(cleanCity);
      state.cdekDelivery.calculated = true;
      state.cdekDelivery.calculating = false;
      state.cdekDelivery.cost = est.cost;
      state.cdekDelivery.periodMin = est.periodMin;
      state.cdekDelivery.periodMax = est.periodMax;
      state.cdekDelivery.daysText = est.daysText;
    }

    if (badgeCalc) {
      badgeCalc.innerHTML = `🚚 ${applied ? 'Срок доставки СДЭК' : 'Предварительная оценка доставки'}: <strong>${state.cdekDelivery.daysText}</strong> (доставка бесплатно)`;
      badgeCalc.style.color = '#10b981';
    }

    updateCheckoutPromoUI();
  };

  const setPromoStatusMessage = (msg = '', type = '') => {
    ['cartPromoStatus', 'checkoutPromoStatus'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (!msg) {
        el.style.display = 'none';
        el.textContent = '';
        el.className = 'promo-status-msg';
      } else {
        el.textContent = msg;
        el.className = 'promo-status-msg' + (type === 'error' ? ' is-error' : (type === 'success' ? ' is-success' : ''));
        el.style.display = 'block';
      }
    });
  };

  const updateCheckoutPromoUI = () => {
    const row = document.getElementById('checkoutPromoRow');
    const applied = document.getElementById('checkoutPromoApplied');
    const tag = document.getElementById('checkoutPromoTag');
    const input = document.getElementById('checkoutPromoInput');
    const discountRow = document.getElementById('checkoutDiscountRow');
    const discountLabel = document.getElementById('checkoutDiscountLabel');
    const discountVal = document.getElementById('checkoutDiscountVal');
    const shippingVal = document.getElementById('checkoutShippingVal');
    const grandTotalEl = document.getElementById('checkoutGrandTotalSummary');
    const checkoutStatusEl = document.getElementById('checkoutPromoStatus');

    const {
      sitePercent,
      promoPercent,
      rawPromoPercent,
      minSubtotal,
      promoConditionUnmet,
      activePromo,
      promoData,
      subtotal,
      discountAmount,
      grandTotal
    } = getCartPricing();

    if (activePromo && promoData) {
      if (row) row.style.display = 'none';
      if (applied) applied.style.display = 'flex';
      if (tag) tag.textContent = `✓ ${promoData.label || `${activePromo} (−${rawPromoPercent}%)`}`;
      if (input) input.value = '';
    } else {
      if (row) row.style.display = 'flex';
      if (applied) applied.style.display = 'none';
    }

    if (checkoutStatusEl) {
      if (promoConditionUnmet) {
        const diff = Math.max(0, minSubtotal - subtotal);
        checkoutStatusEl.textContent = `Промокод ${activePromo} (−${rawPromoPercent}%) действует от ${formatPrice(minSubtotal)}. Добавьте ещё на ${formatPrice(diff)}.`;
        checkoutStatusEl.className = 'promo-status-msg';
        checkoutStatusEl.style.display = 'block';
      } else if (!activePromo && !checkoutStatusEl.classList.contains('is-error')) {
        checkoutStatusEl.style.display = 'none';
        checkoutStatusEl.textContent = '';
      } else if (activePromo) {
        checkoutStatusEl.style.display = 'none';
        checkoutStatusEl.textContent = '';
      }
    }

    if (discountRow) {
      if (discountAmount > 0) {
        discountRow.style.display = 'flex';
        if (discountLabel) {
          discountLabel.textContent = activePromo && promoPercent > 0
            ? describeCartPromotion(sitePercent, promoPercent, activePromo, discountAmount)
            : `Скидка на сайте (-${sitePercent}%):`;
        }
        if (discountVal) discountVal.textContent = `-${formatPrice(discountAmount)}`;
      } else {
        discountRow.style.display = 'none';
      }
    }

    if (shippingVal) shippingVal.textContent = 'Бесплатно';

    const subtotalEl = document.getElementById('checkoutSubtotalVal');
    if (subtotalEl) subtotalEl.textContent = formatPrice(subtotal);

    if (grandTotalEl) grandTotalEl.textContent = formatPrice(grandTotal);
  };

  const commitActivatedPromo = (promoMeta) => {
    const sitePct = Number(state.siteDiscountPercent) || 0;
    state.promoDiscountPercent = promoMeta.discount;
    state.activePromoCode = promoMeta.code;
    state.activePromoData = promoMeta;
    try {
      safeStorage.setItem('geeknook_promo', promoMeta.code);
      safeStorage.setItem('geeknook_promo_meta', JSON.stringify(promoMeta));
    } catch (e) {}
    setPromoStatusMessage('', '');
    saveCart();
    updateCheckoutPromoUI();
    window.geekNookAnalytics?.reachGoal?.('PROMO_APPLIED', { code: promoMeta.code, discount: promoMeta.discount, source: promoMeta.source || 'local' });
    const msg = sitePct > 0
      ? `Промокод ${promoMeta.code} активирован: доп. скидка ${promoMeta.discount}% поверх скидки сайта −${sitePct}%!`
      : `Промокод ${promoMeta.code} активирован: скидка ${promoMeta.discount}%!`;
    showToast(msg, 'success');
  };

  const applyPromoCode = async (customCode) => {
    const input = document.getElementById('promoInput');
    const code = (typeof customCode === 'string' && customCode.trim())
      ? customCode.trim().toUpperCase()
      : (input ? input.value.trim().toUpperCase() : '');

    if (!code) {
      setPromoStatusMessage('Введите промокод', 'error');
      showToast('Введите промокод', 'error');
      return false;
    }

    const subtotal = state.cart.reduce((sum, i) => sum + ((Number(i.price) || 0) * (parseInt(i.quantity, 10) || 1)), 0);

    if (PROMO_CODES[code]) {
      const promo = PROMO_CODES[code];
      const minSub = Number(promo.minSubtotal) || 0;
      if (minSub > 0 && subtotal < minSub) {
        const msg = `Промокод ${code} действует от ${formatPrice(minSub)}`;
        setPromoStatusMessage(msg, 'error');
        showToast(msg, 'error');
        return false;
      }
      commitActivatedPromo({
        code,
        discount: promo.discount,
        label: promo.label || `${code} (−${promo.discount}%)`,
        minSubtotal: minSub,
        source: 'local'
      });
      return true;
    }

    if (typeof GEEKNOOK_DATA?.stock?.validatePromo === 'function') {
      const res = await GEEKNOOK_DATA.stock.validatePromo(code, subtotal > 0 ? subtotal : null);
      if (res && res.ok) {
        commitActivatedPromo({
          code: res.code,
          discount: res.discountPct,
          label: res.label || `${res.code} (−${res.discountPct}%)`,
          minSubtotal: Number(res.minSubtotal) || 0,
          source: 'server'
        });
        return true;
      }
      const errMsg = res?.error || 'Неверный промокод';
      setPromoStatusMessage(errMsg, 'error');
      window.geekNookAnalytics?.reachGoal?.('PROMO_FAILED', { code, reason: errMsg });
      showToast(errMsg, 'error');
      return false;
    }

    setPromoStatusMessage('Неверный промокод', 'error');
    showToast('Неверный промокод', 'error');
    return false;
  };

  const applyCheckoutPromo = () => {
    const input = document.getElementById('checkoutPromoInput');
    if (!input) return;
    const code = input.value.trim().toUpperCase();
    if (!code) {
      setPromoStatusMessage('Введите промокод', 'error');
      showToast('Введите промокод', 'error');
      return;
    }
    return applyPromoCode(code);
  };

  const removePromoCode = () => {
    state.promoDiscountPercent = 0;
    state.activePromoCode = '';
    state.activePromoData = null;
    try {
      safeStorage.removeItem('geeknook_promo');
      safeStorage.removeItem('geeknook_promo_meta');
    } catch (e) {}
    setPromoStatusMessage('', '');
    saveCart();
    updateCheckoutPromoUI();
    const pInp = document.getElementById('promoInput');
    if (pInp) pInp.value = '';
    const chkInp = document.getElementById('checkoutPromoInput');
    if (chkInp) chkInp.value = '';
    showToast('Промокод удалён');
  };

  const toggleCardXRay = (productId, event) => {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }
    soundEngine.play('snap');
    const blueprint = document.getElementById(`cardXray_${productId}`);
    if (!blueprint) return;
    const isActive = blueprint.classList.toggle('active');
    const card = blueprint.closest('.product-item-card');
    const btn = card ? card.querySelector('.btn-card-xray') : null;
    if (btn) {
      btn.classList.toggle('active', isActive);
      const span = btn.querySelector('span');
      if (span) span.textContent = isActive ? 'Фото' : 'Схема';
    }
  };

  // --- PRODUCT CARD COMPONENT ---
  const renderProductCard = (p, idx = 0) => {
    const variants = p.skus ? Object.values(p.skus) : [p];
    const totalStock = getProductTotalStock(p);
    const unavailable = totalStock <= 0;
    const stockBadgeInfo = formatStockBadgeInfo(totalStock);
    const availability = stockBadgeInfo.text;
    const hasPriceRange = (p.options?.lengths || p.options?.sizes || p.options?.variants)
      && new Set(variants.map(v => v.price ?? p.price)).size > 1;
    const badgeHtml = p.badge ? `<span class="card-badge">${p.badge}</span>` : '';
    const materialTag = p.materials ? p.materials.split(',')[0].trim() : 'Инженерный массив';
    const hasHoverImg = p.images && p.images.length > 1;
    let rawMainImg = p.images && p.images[0] ? p.images[0] : (p.image || '');
    if (p.id === 'focus-station-walnut') {
      rawMainImg = 'images/focus-station-walnut-studio.jpg';
    }
    const mainImg = toAssetUrl(rawMainImg);
    const hoverImg = hasHoverImg ? toAssetUrl(p.images[1]) : '';
    const isFocusStation = p.id.includes('focus-station') || p.id.startsWith('board-') || Boolean(p.options && p.options.lengths);

    const xrayBtnHtml = isFocusStation ? `
      <button type="button" class="btn-card-xray" onclick="window.geekNookApp.toggleCardXRay('${p.id}', event);" title="Инженерный чертёж и схема узлов" aria-label="Схема узлов Focus Station">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="22" y1="12" x2="18" y2="12"></line><line x1="6" y1="12" x2="2" y2="12"></line><line x1="12" y1="6" x2="12" y2="2"></line><line x1="12" y1="22" x2="12" y2="18"></line></svg>
        <span>Схема</span>
      </button>
    ` : '';

    const xrayBlueprintHtml = isFocusStation ? `
      <div class="card-xray-blueprint" id="cardXray_${p.id}" onclick="event.stopPropagation();">
        <div class="xray-grid-bg"></div>
        <div class="xray-header-tag">Схема и габариты Focus Station</div>
        <svg class="xray-schematic-svg" viewBox="0 0 340 220" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Deck Profile -->
          <rect x="25" y="65" width="290" height="20" rx="3" fill="rgba(37, 99, 235, 0.2)" stroke="#38bdf8" stroke-width="1.6"/>
          <line x1="35" y1="72" x2="305" y2="72" stroke="#60a5fa" stroke-width="1.2" stroke-dasharray="3 3"/>
          <!-- T-Track groove -->
          <rect x="55" y="62" width="230" height="6" rx="1.5" fill="#0284c7" stroke="#38bdf8" stroke-width="1"/>
          <!-- Aluminum legs -->
          <rect x="42" y="85" width="16" height="65" rx="2" fill="rgba(15, 23, 42, 0.9)" stroke="#38bdf8" stroke-width="1.5"/>
          <rect x="282" y="85" width="16" height="65" rx="2" fill="rgba(15, 23, 42, 0.9)" stroke="#38bdf8" stroke-width="1.5"/>
          <!-- Cork dampers -->
          <rect x="40" y="150" width="20" height="7" rx="1" fill="#d97706" stroke="#f59e0b" stroke-width="1"/>
          <rect x="280" y="150" width="20" height="7" rx="1" fill="#d97706" stroke="#f59e0b" stroke-width="1"/>
          <!-- Dimension lines -->
          <line x1="25" y1="48" x2="315" y2="48" stroke="#38bdf8" stroke-width="1" stroke-dasharray="2 2"/>
          <text x="170" y="44" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle">↔ 850 / 1160 мм</text>
          <line x1="14" y1="65" x2="14" y2="157" stroke="#38bdf8" stroke-width="1" stroke-dasharray="2 2"/>
          <text x="10" y="115" fill="#38bdf8" font-size="9" font-family="monospace" text-anchor="middle" transform="rotate(-90 10 115)">↕ 92 мм</text>
          <!-- Node Pins -->
          <g class="xray-node-pin" onclick="window.geekNookApp.showToast('Массив 22 мм: 11 слоев натурального масла Osmo')">
            <circle cx="170" cy="75" r="7" fill="#2563eb" stroke="#60a5fa" stroke-width="1.5"/>
            <text x="170" y="78" fill="#ffffff" font-size="8" text-anchor="middle">1</text>
          </g>
          <g class="xray-node-pin" onclick="window.geekNookApp.showToast('Сплав Д16Т: анодированные опоры, нагрузка до 70 кг')">
            <circle cx="50" cy="115" r="7" fill="#2563eb" stroke="#60a5fa" stroke-width="1.5"/>
            <text x="50" y="118" fill="#ffffff" font-size="8" text-anchor="middle">2</text>
          </g>
          <g class="xray-node-pin" onclick="window.geekNookApp.showToast('T-Track 45°: быстрый монтаж держателей гаджетов')">
            <circle cx="110" cy="65" r="7" fill="#2563eb" stroke="#60a5fa" stroke-width="1.5"/>
            <text x="110" y="68" fill="#ffffff" font-size="8" text-anchor="middle">3</text>
          </g>
          <g class="xray-node-pin" onclick="window.geekNookApp.showToast('Пробка 4 мм: гашение вибраций и защита стола от царапин')">
            <circle cx="50" cy="153" r="7" fill="#d97706" stroke="#fde68a" stroke-width="1.5"/>
            <text x="50" y="156" fill="#ffffff" font-size="8" text-anchor="middle">4</text>
          </g>
        </svg>
        <div class="xray-footer-bar">
          <span class="xray-footer-tip">1: Дуб 22 мм • 2: Д16Т • 3: T-Track • 4: Пробка</span>
          <button type="button" class="xray-3d-link" onclick="window.geekNookApp.openConfigurator();">3D Студия →</button>
        </div>
      </div>
    ` : '';

    return `
      <div class="product-item-card reveal-card" id="${p.id}" style="--stagger-delay: ${(idx % 4) * 0.08}s;" data-product-id="${p.id}">

        <div class="card-spotlight"></div>
        <div class="product-img-box" onclick="window.geekNookApp.openQuickView('${p.id}')">
          ${badgeHtml}
          ${xrayBtnHtml}
          <img class="card-img-main" src="${mainImg}" alt="${p.title}" loading="lazy" decoding="async" />
          ${hasHoverImg ? `<img class="card-img-hover" src="${hoverImg}" alt="${p.title}" loading="lazy" decoding="async" />` : ''}
          ${xrayBlueprintHtml}
          <div class="card-floating-glass-bar" onclick="event.stopPropagation();">
            <button class="glass-action-btn quick-view-btn" onclick="window.geekNookApp.openQuickView('${p.id}')" title="Быстрый просмотр" aria-label="Быстрый просмотр ${escapeHTML(p.title)}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              <span>Обзор</span>
            </button>
            <button class="glass-action-btn quick-add-btn" ${unavailable ? 'disabled' : ''} onclick="window.geekNookApp.quickAddWithFeedback(this, '${p.id}');" title="Добавить в корзину" aria-label="Добавить «${escapeHTML(p.title)}» в корзину">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              <span>В корзину</span>
            </button>
          </div>
        </div>
        <div class="card-meta-tag">${materialTag}${p.options && p.options.lengths ? ' • 2 размера: 85 и 116 см' : ''}</div>
        ${p.catalogUrl
          ? `<h4 class="product-card-title"><a href="${escapeHTML(p.catalogUrl)}" style="color:inherit;text-decoration:none">${escapeHTML(p.title)}</a></h4>`
          : `<h4 class="product-card-title"><a href="#${p.id}" onclick="window.geekNookApp.openQuickView('${p.id}'); return false;">${escapeHTML(p.title)}</a></h4>`}

        <div class="product-card-sub">${p.subtitle || p.shortDescr || ''}</div>
        <div class="product-card-price">
          <div class="price-primary-row">
            <span class="price-current">${hasPriceRange ? 'от ' : ''}${formatPrice(discountedUnitPrice(p.price, Number(state.siteDiscountPercent) || 0))}</span>
            ${(Number(state.siteDiscountPercent) || 0) > 0 ? `<span class="old-price">${formatPrice(p.price)}</span><span class="card-discount-pill"><span class="discount-pill-tag">−${Number(state.siteDiscountPercent)}%</span></span>` : ''}
          </div>
        </div>
        <div class="card-stock-indicator ${stockBadgeInfo.cls}">
          <span class="stock-pulse-dot"></span>
          <span class="stock-text">${availability}</span>
        </div>
        <div class="card-actions-row">
          <a href="#${p.id}" class="btn-card-details" onclick="window.geekNookApp.openQuickView('${p.id}'); return false;">
            <span>Подробнее</span>
          </a>
          <button type="button" class="btn-card-one-click" ${unavailable ? 'disabled' : ''} onclick="window.geekNookApp.openQuickBuy('${p.id}'); event.stopPropagation();" title="Быстрый заказ в 1 клик" aria-label="Быстрый заказ «${escapeHTML(p.title)}» в 1 клик">
            <span>${unavailable ? 'Нет в наличии' : 'В 1 клик'}</span>
          </button>
          <button class="btn-card-quick-add" ${unavailable ? 'disabled' : ''} onclick="window.geekNookApp.quickAddWithFeedback(this, '${p.id}'); event.stopPropagation();" title="Добавить в корзину" aria-label="Добавить «${escapeHTML(p.title)}» в корзину">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
        </div>
      </div>
    `;
  };

  // Only verified article identities/dimensions are described. No fabricated
  // ratings, availability or offers; existing discount calculations stay intact.
  const renderCatalogStructuredData = () => {
    const products = [...GEEKNOOK_DATA.boards, ...GEEKNOOK_DATA.accessories, ...GEEKNOOK_DATA.mats];
    const graph = products.flatMap(p => (p.catalogVariants || []).map(v => ({
      '@type': 'Product',
      '@id': `https://geeknook.ru/#article-${v.article}`,
      name: `${p.title}${v.option ? ' · ' + v.option : ''}`,
      sku: v.article,
      brand: { '@type': 'Brand', name: 'GEEK NOOK' },
      url: p.catalogUrl || `https://geeknook.ru/#${p.id}`,
      image: toAssetUrl((p.images || [])[0] || p.image || ''),
      additionalProperty: [{ '@type': 'PropertyValue', name: 'Габариты', value: v.dimensions.join(' × ') + ' см' }]
    })));
    let element = document.getElementById('gn-catalog-structured-data');
    if (!element) {
      element = document.createElement('script');
      element.id = 'gn-catalog-structured-data';
      element.type = 'application/ld+json';
      document.head.appendChild(element);
    }
    element.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
  };

  // --- CATALOG RENDERERS ---
  const renderBoards = () => {
    const wrap = document.getElementById('boardsGrid');
    if (!wrap) return;
    wrap.innerHTML = GEEKNOOK_DATA.boards.map((p, idx) => renderProductCard(p, idx)).join('');
  };

  const renderAccessories = () => {
    const wrap = document.getElementById('accessoriesGrid');
    if (!wrap) return;
    // Show all 8 verified accessories in two clean 4-column rows
    wrap.innerHTML = GEEKNOOK_DATA.accessories.map((p, idx) => renderProductCard(p, idx)).join('');
  };

  const renderMats = () => {
    const wrap = document.getElementById('matsGrid');
    if (!wrap) return;
    wrap.innerHTML = GEEKNOOK_DATA.mats.map((p, idx) => renderProductCard(p, idx)).join('');
  };

  // --- SUBTLE 3D TILT & MAGNETIC SPOTLIGHT INTERACTION (Option 2) ---
  const initCardTiltInteraction = () => {
    if (typeof window === 'undefined' || !window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }

    const gridIds = ['boardsGrid', 'accessoriesGrid', 'matsGrid'];

    gridIds.forEach((gridId) => {
      const grid = document.getElementById(gridId);
      if (!grid) return;

      let activeCard = null;
      let cardRect = null;
      let rafId = null;
      let targetRotX = 0;
      let targetRotY = 0;
      let curRotX = 0;
      let curRotY = 0;
      let mouseXPct = 50;
      let mouseYPct = 50;

      const animateTilt = () => {
        if (!activeCard) return;

        curRotX += (targetRotX - curRotX) * 0.14;
        curRotY += (targetRotY - curRotY) * 0.14;

        activeCard.style.transform = `perspective(1100px) rotateX(${curRotX.toFixed(2)}deg) rotateY(${curRotY.toFixed(2)}deg) translateZ(4px)`;
        activeCard.style.setProperty('--mouse-x', `${mouseXPct.toFixed(1)}%`);
        activeCard.style.setProperty('--mouse-y', `${mouseYPct.toFixed(1)}%`);

        if (Math.abs(targetRotX - curRotX) > 0.01 || Math.abs(targetRotY - curRotY) > 0.01) {
          rafId = requestAnimationFrame(animateTilt);
        } else {
          rafId = null;
        }
      };

      const resetCard = (card) => {
        if (!card) return;
        card.classList.remove('is-tilting');
        card.style.transform = '';
        card.style.removeProperty('--mouse-x');
        card.style.removeProperty('--mouse-y');
        targetRotX = 0;
        targetRotY = 0;
        curRotX = 0;
        curRotY = 0;
        cardRect = null;
      };

      grid.addEventListener('mousemove', (e) => {
        const card = e.target.closest('.product-item-card');
        if (!card) {
          if (activeCard) {
            resetCard(activeCard);
            activeCard = null;
          }
          return;
        }

        if (activeCard !== card) {
          if (activeCard) resetCard(activeCard);
          activeCard = card;
          card.classList.add('is-tilting');
          cardRect = card.getBoundingClientRect();
        }

        if (!cardRect) {
          cardRect = card.getBoundingClientRect();
        }

        const x = e.clientX - cardRect.left;
        const y = e.clientY - cardRect.top;

        mouseXPct = Math.max(0, Math.min(100, (x / cardRect.width) * 100));
        mouseYPct = Math.max(0, Math.min(100, (y / cardRect.height) * 100));

        const maxTilt = 3.6;
        targetRotY = ((x / cardRect.width) - 0.5) * (maxTilt * 2);
        targetRotX = -((y / cardRect.height) - 0.5) * (maxTilt * 2);

        if (!rafId) {
          rafId = requestAnimationFrame(animateTilt);
        }
      });

      grid.addEventListener('mouseleave', () => {
        if (activeCard) {
          resetCard(activeCard);
          activeCard = null;
        }
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      });
    });
  };

  // --- SVG ICON DICTIONARIES ---
  const ADVANTAGE_ICONS = {
    cnc: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
    wood: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`,
    felt: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>`,
    track: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>`,
    warranty: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`,
    ruler: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 8.7l-5-5a1 1 0 0 0-1.4 0l-12 12a1 1 0 0 0 0 1.4l5 5a1 1 0 0 0 1.4 0l12-12a1 1 0 0 0 0-1.4z"></path><line x1="7.5" y1="10.5" x2="9.5" y2="12.5"></line><line x1="10.5" y1="7.5" x2="12.5" y2="9.5"></line><line x1="13.5" y1="4.5" x2="15.5" y2="6.5"></line></svg>`
  };

  const ABOUT_ICONS = {
    russia: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`,
    design: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>`,
    materials: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`,
    quality: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`
  };

  const renderAdvantages = () => {
    const wrap = document.getElementById('advantagesGrid');
    if (!wrap) return;
    wrap.innerHTML = GEEKNOOK_DATA.advantages.map((adv, idx) => `
      <div class="advantage-col reveal-card" style="--stagger-delay: ${idx * 0.06}s;">
        <span class="advantage-idx">${String(idx + 1).padStart(2, '0')} // СТАНДАРТ</span>
        <div class="advantage-icon-circle">${ADVANTAGE_ICONS[adv.icon] || ""}</div>
        <h4 class="advantage-title">${adv.title}</h4>
        <p class="advantage-descr">${adv.descr}</p>
      </div>
    `).join('');
  };

  const renderProduction = () => {
    const photosWrap = document.getElementById('productionPhotosRow');
    if (!photosWrap) return;
    photosWrap.innerHTML = GEEKNOOK_DATA.production.photos.map((p, idx) => `
      <div class="prod-photo-item reveal-card" style="--stagger-delay: ${idx * 0.1}s;" onclick="window.geekNookApp.openLightbox('${toAssetUrl(p.src)}', '${p.caption}')">
        <img src="${toAssetUrl(p.src)}" alt="${p.caption}" loading="lazy" />
        <div class="prod-photo-caption">${p.caption}</div>
      </div>
    `).join('');
  };

  const renderClientSetups = () => {
    const wrap = document.getElementById('clientSetupsRow');
    if (!wrap || !GEEKNOOK_DATA.clientSetups) return;
    wrap.innerHTML = GEEKNOOK_DATA.clientSetups.map((s, idx) => `
      <div class="setup-review-card reveal-card" style="--stagger-delay: ${idx * 0.08}s;">
        <div class="setup-review-img-wrap" onclick="window.geekNookApp.openLightbox('${toAssetUrl(s.src)}', '${s.title} • ${s.author}')">
          <img src="${toAssetUrl(s.src)}" alt="${s.title}" loading="lazy" decoding="async" />
          <div class="setup-review-badge">SETUP // 0${idx + 1} • ${s.tag}</div>
        </div>
        <div class="setup-review-body">
          <div class="review-stars-row">
            <div class="review-stars" aria-label="5 из 5 звёзд">★★★★★</div>
            <span class="review-score">${(s.rating || 5.0).toFixed(1)}</span>
            <span class="review-verified-tag">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              Проверен
            </span>
          </div>
          <p class="review-quote">«${s.quote || s.text || ''}»</p>
          <div class="review-author-box">
            <div class="review-author-avatar">${s.author ? s.author.charAt(0) : 'G'}</div>
            <div>
              <div class="review-author-name">${s.author}</div>
              <div class="review-author-role">${s.role}</div>
            </div>
          </div>
        </div>
      </div>
    `).join('');
  };

  const renderGallery = () => {
    const wrap = document.getElementById('galleryGrid');
    if (!wrap) return;
    wrap.innerHTML = GEEKNOOK_DATA.gallery.map((g, idx) => `
      <div class="gallery-tile-item reveal-card" style="--stagger-delay: ${idx * 0.08}s;" onclick="window.geekNookApp.openLightbox('${toAssetUrl(g.src)}', '${g.title} — ${g.subtitle}')">
        <img src="${toAssetUrl(g.src)}" alt="${g.title}" loading="lazy" decoding="async" />
        <div class="gallery-tile-overlay">
          <div class="gallery-tile-title">${g.title}</div>
          <div class="gallery-tile-sub">${g.subtitle}</div>
        </div>
      </div>
    `).join('');
  };

  const renderAbout = () => {
    const badgesWrap = document.getElementById('aboutBadgesGrid');
    if (!badgesWrap) return;
    badgesWrap.innerHTML = GEEKNOOK_DATA.about.badges.map(b => `
      <div class="about-badge-card">
        <span class="about-badge-icon">${ABOUT_ICONS[b.icon] || ""}</span>
        <span>${b.title}</span>
      </div>
    `).join('');
  };

  const renderJournal = () => {
    const wrap = document.getElementById('journalGrid');
    if (!wrap || !GEEKNOOK_DATA.articles) return;
    wrap.innerHTML = GEEKNOOK_DATA.articles.map((art, idx) => `
      <div class="journal-card-item reveal-card" style="--stagger-delay: ${idx * 0.1}s;" onclick="window.geekNookApp.openArticle('${art.id}')">
        <div class="journal-img-wrap">
          <span class="journal-badge">СТАТЬЯ // ${art.readTime}</span>
          <img src="${toAssetUrl(art.image)}" alt="${art.title}" loading="lazy" decoding="async" />
        </div>
        <div class="journal-card-body">
          <h3 class="journal-card-title">${art.title}</h3>
          <p class="journal-card-preview">${art.preview}</p>
          <div class="journal-card-link">
            <span>Читать статью</span>
          </div>
        </div>
      </div>
    `).join('');
  };

  // --- SCROLL-DRIVEN REVEAL OBSERVER ---
  const initScrollReveals = () => {
    document.querySelectorAll('.block-header, .configurator-callout-box, .production-text-col, .about-split-grid').forEach(el => {
      el.classList.add('reveal-on-scroll');
    });

    const elements = document.querySelectorAll('.reveal-on-scroll, .reveal-card');

    if (!('IntersectionObserver' in window)) {
      elements.forEach(el => el.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          obs.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.08,
      rootMargin: '0px 0px -30px 0px'
    });

    elements.forEach(el => observer.observe(el));
  };

  // --- QUICK VIEW MODAL ---
  const openQuickView = (productId) => {
    const product = GEEKNOOK_DATA.allProducts.find(p => p.id === productId);
    if (!product) return;

    const modal = document.getElementById('quickViewModal');
    const content = document.getElementById('quickViewContent');
    if (!modal || !content) return;
    modal.setAttribute('data-active-product-id', product.id);

    const renderChipStockTag = (optLabel) => {
      const st = GEEKNOOK_DATA.getVariant(product.id, optLabel)?.stock;
      return st === 0 ? ' <span style="opacity:0.65;font-size:0.75em;">(нет)</span>' : '';
    };

    let optionsHtml = '';
    if (product.options && product.options.lengths) {
      optionsHtml = `
        <div style="margin-bottom:18px;">
          <div style="font-size:0.8125rem;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Размер основания:</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${product.options.lengths.map((len, idx) => `
              <button type="button" class="option-chip ${idx === 0 ? 'active' : ''}" data-val="${len}" style="padding:8px 16px;border-radius:6px;border:1px solid var(--border);font-size:0.875rem;font-weight:600;cursor:pointer;transition:all var(--transition-fast);">
                ${len} ${len.includes('85') ? '(Компакт)' : '(Простор)'}${renderChipStockTag(len)}
              </button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (product.options && product.options.sizes) {
      optionsHtml = `
        <div style="margin-bottom:18px;">
          <div style="font-size:0.8125rem;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Размер коврика:</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${product.options.sizes.map((sz, idx) => `
              <button type="button" class="option-chip ${idx === 0 ? 'active' : ''}" data-val="${sz}" style="padding:8px 16px;border-radius:6px;border:1px solid var(--border);font-size:0.875rem;font-weight:600;cursor:pointer;transition:all var(--transition-fast);">${sz}${renderChipStockTag(sz)}</button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (product.options && product.options.variants) {
      optionsHtml = `
        <div style="margin-bottom:18px;">
          <div style="font-size:0.8125rem;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Вариант исполнения:</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${product.options.variants.map((vr, idx) => `
              <button type="button" class="option-chip ${idx === 0 ? 'active' : ''}" data-val="${vr}" style="padding:8px 16px;border-radius:6px;border:1px solid var(--border);font-size:0.875rem;font-weight:600;cursor:pointer;transition:all var(--transition-fast);">${vr}${renderChipStockTag(vr)}</button>
            `).join('')}
          </div>
        </div>
      `;
    }

    const defaultOption = (product.options?.lengths || product.options?.sizes || product.options?.variants || [])[0];
    const verifiedDefault = product.catalogVariants?.find(v => v.option === defaultOption) || product.catalogVariants?.[0];
    const verifiedRows = verifiedDefault ? `
      <tr><td>Артикул</td><td class="qv-verified-article">${escapeHTML(verifiedDefault.article)}</td></tr>
      <tr><td>Габариты</td><td class="qv-verified-dimensions">${verifiedDefault.dimensions.join(' × ')} см</td></tr>
    ` : '';
    const specsHtml = verifiedRows + Object.entries(product.specs || {})
      .filter(([k]) => !verifiedDefault || (!k.startsWith('Артикул') && !['Габариты', 'Размер'].includes(k)))
      .map(([k, v]) => `
      <tr data-spec-key="${k}">
        <td>${k}</td>
        <td class="spec-val-cell">${v}</td>
      </tr>
    `).join('');

    const standLengths = ['85 см', '116 см'];
    const canCompareStand = product.category === 'boards' &&
      standLengths.every(length => product.options?.lengths?.includes(length));
    const standComparison = canCompareStand ? `
      <details class="qv-size-guide" ontoggle="if(this.open) window.geekNookAnalytics?.reachGoal?.('COMPARE_STAND_SIZES')">
        <summary><strong>Сравнить 85 и 116 см</strong></summary>
        <p>Версия 116 см длиннее на 31 см. У обеих подставок высота 9 см и глубина 23 см.</p>
        <p class="qv-comparison-caption">Визуализация в едином масштабе · Отделка «Орех»</p>
        <div class="qv-stand-comparison">
          ${standLengths.map(length => {
            const size = parseInt(length, 10);
            const variant = GEEKNOOK_DATA.getVariant(product.id, length);
            const useCase = size === 85
              ? 'Для одного монитора, если по краям стола нужно оставить больше места.'
              : 'Если рядом с монитором нужно место для ноутбука или второго экрана.';
            return `
              <div class="qv-comparison-option">
                <div class="qv-comparison-studio">
                  <div class="qv-stand-scale" style="--stand-length:${size}">
                    <img src="${toAssetUrl('images/focus-station-compare-' + size + '.webp')}" alt="" loading="lazy" decoding="async">
                    <div class="qv-comparison-ruler" aria-hidden="true"><span>${length}</span></div>
                  </div>
                </div>
                <div class="qv-comparison-info">
                  <div class="qv-comparison-price"><strong>${size} × 9 × 23 см</strong>
                    ${variant?.price ? ((Number(state.siteDiscountPercent) || 0) > 0
                      ? `<span><del aria-label="Цена до акции ${formatPrice(variant.price)}">${formatPrice(variant.price)}</del> <strong>${formatPrice(discountedUnitPrice(variant.price, Number(state.siteDiscountPercent)))}</strong></span>`
                      : `<span><strong>${formatPrice(variant.price)}</strong></span>`) : ''}
                  </div>
                  <p>${useCase}</p>
                  <button type="button" class="btn-secondary qv-compare-select" data-size="${length}">Выбрать ${length}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <p>Перед выбором измерьте свободный участок столешницы и основания экранов. Положение опор на визуализации условное.</p>
        <h3>Focus Station на столе</h3>
        <div class="qv-comparison-photos">
          <figure>
            <img src="${toAssetUrl('images/tild3163-3433-4266-a564-373463643232__dsc_3411_.jpg')}" alt="" loading="lazy" decoding="async">
            <figcaption>Монитор и ноутбук на рабочем месте</figcaption>
          </figure>
          <figure>
            <img src="${toAssetUrl('images/tild6566-3439-4264-a237-633566656531__6.jpg')}" alt="" loading="lazy" decoding="async">
            <figcaption>Кромка панели и крепление держателя</figcaption>
          </figure>
        </div>
        <p>Фирменные фотографии. Аксессуары показаны как пример оформления рабочего места.</p>
      </details>
    ` : '';

    content.innerHTML = `
      <div class="quick-view-grid">
        <div>
          <div class="quick-gallery-main">
            <img id="qvMainImg" src="${toAssetUrl(product.images[0])}" alt="${product.title}" />
          </div>
          <div class="quick-gallery-thumbs">
            ${product.images.map((img, idx) => `
              <button type="button" class="quick-thumb ${idx === 0 ? 'active' : ''}" aria-label="Фото ${idx + 1}: ${escapeHTML(product.title)}" aria-pressed="${idx === 0}" onclick="window.geekNookApp.switchQvImage('${toAssetUrl(img)}', this)"><img src="${toAssetUrl(img)}" alt="" loading="lazy" /></button>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;">
          <div style="font-size:0.75rem;color:var(--primary);font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:6px;">
            ${product.category === 'boards' ? 'Флагманская доска' : (product.category === 'accessories' ? 'Модуль T-Track' : 'Аксессуар')}
          </div>
          <h2 style="font-family:var(--font-display);font-size:1.85rem;font-weight:800;letter-spacing:-0.02em;margin-bottom:8px;">${product.title}</h2>
          <div style="font-size:0.9375rem;color:var(--text-muted);margin-bottom:12px;">${product.subtitle || ''}</div>

          <div class="qv-live-stock-badge">
            <span class="stock-pulse-dot"></span>
            <span>Отправка со склада в течение 2 рабочих дней после подтверждения</span>
          </div>

          <div style="display:flex;align-items:baseline;gap:12px;margin-bottom:20px;flex-wrap:wrap;">
            <span id="qvPriceCurrent" style="font-family:var(--font-mono);font-size:1.85rem;font-weight:800;letter-spacing:-0.02em;color:var(--text-main);">${formatPrice(discountedUnitPrice(product.price, Number(state.siteDiscountPercent) || 0))}</span>
            ${(Number(state.siteDiscountPercent) || 0) > 0 ? `<span id="qvPriceOld" style="font-family:var(--font-mono);font-size:1.1rem;color:var(--text-subtle);text-decoration:line-through;">${formatPrice(product.price)}</span>
            <span id="qvDiscountBadge" style="background:rgba(16,185,129,0.12);color:#10b981;font-size:0.75rem;font-weight:700;padding:3px 8px;border-radius:4px;border:1px solid rgba(16,185,129,0.3);">Акция −${Number(state.siteDiscountPercent)}%</span>` : ''}
          </div>

          <p style="font-size:0.9375rem;line-height:1.65;color:var(--text-main);margin-bottom:20px;">${product.category === 'boards' ? 'Полка для монитора высотой 9 см. Держатели для устройств можно закрепить в верхнем и нижнем пазах T-Track.' : (product.fullDescr || product.shortDescr || '')}</p>

          ${optionsHtml}
          ${canCompareStand ? `<div class="qv-fit-guide">${standComparison}</div>` : ''}

          <div class="qv-purchase-actions">
            <button class="btn-checkout" onclick="window.geekNookApp.addFromQuickView('${product.id}')">Добавить в корзину</button>
            <button class="btn-secondary" onclick="window.geekNookApp.openQuickBuy('${product.id}')">Купить в 1 клик</button>
          </div>

          ${product.category === 'boards' ? `<div class="qv-fit-guide"><p>Держатели T-Track и коврик выбираются отдельно.</p></div>` : ''}

          <p class="qv-order-terms">Бесплатно в ПВЗ СДЭК. Осмотрите товар до оплаты. <a href="/legal#warranty" onclick="window.geekNookApp.openLegalModal('warranty'); return false;">Гарантия и возврат</a></p>
          <details class="qv-spec-details" open><summary>Габариты и характеристики</summary><table class="specs-table">
            <tbody>
              ${specsHtml}
            </tbody>
          </table></details>

          <div class="qv-trust-badges">
            <div class="qv-trust-item">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle></svg>
              <span>Бесплатная доставка СДЭК</span>
            </div>
            <div class="qv-trust-item">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
              <span>Гарантия 6 месяцев</span>
            </div>
            <div class="qv-trust-item">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="m9 12 2 2 4-4"></path></svg>
              <span>Оплата при осмотре</span>
            </div>
          </div>
        </div>
      </div>
    `;

    const showVariantStock = option => {
      const stock = GEEKNOOK_DATA.getVariant(product.id, option || '')?.stock;
      const badge = content.querySelector('.qv-live-stock-badge span:last-child');
      badge.textContent = formatVariantAvailabilityText(stock);
      content.querySelectorAll('.qv-purchase-actions button').forEach(button => {
        button.disabled = stock === 0;
      });
    };
    showVariantStock(defaultOption);

    content.querySelectorAll('.qv-compare-select').forEach(button => {
      button.addEventListener('click', () => {
        const option = [...content.querySelectorAll('.option-chip')].find(chip => chip.dataset.val === button.dataset.size);
        if (!option) return;
        option.click();
        button.closest('details').open = false;
        option.focus();
        window.geekNookAnalytics?.reachGoal?.('COMPARE_STAND_SIZE_SELECT', { id: product.id, option: option.dataset.val });
      });
    });

    // Dynamic Option Chips Click Handler (Price & Specs Switching)
    content.querySelectorAll('.option-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.parentElement.querySelectorAll('.option-chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const val = btn.getAttribute('data-val');
        if (!val) return;

        showVariantStock(val);

        // Dynamic price update
        if (product.optionPrices && product.optionPrices[val]) {
          const curEl = document.getElementById('qvPriceCurrent');
          const oldEl = document.getElementById('qvPriceOld');
          const optPrice = product.optionPrices[val];
          const sitePct = Number(state.siteDiscountPercent) || 0;
          if (curEl) {
            curEl.textContent = formatPrice(discountedUnitPrice(optPrice, sitePct));
            curEl.classList.remove('price-pulse');
            void curEl.offsetWidth;
            curEl.classList.add('price-pulse');
          }
          if (oldEl) {
            oldEl.textContent = formatPrice(optPrice);
          }
        }

        const verifiedVariant = product.catalogVariants?.find(v => v.option === val);
        if (verifiedVariant) {
          content.querySelector('.qv-verified-article').textContent = verifiedVariant.article;
          content.querySelector('.qv-verified-dimensions').textContent = verifiedVariant.dimensions.join(' × ') + ' см';
        }

        // Dynamic dimensions & image update in specs table
        if (product.skus && product.skus[val]) {
          const skuInfo = product.skus[val];
          const dimRow = content.querySelector('tr[data-spec-key="Габариты"] .spec-val-cell');
          if (dimRow && skuInfo.dimensions) {
            dimRow.textContent = skuInfo.dimensions;
          }
          if (skuInfo.image) {
            const mainImg = document.getElementById('qvMainImg');
            if (mainImg) mainImg.src = toAssetUrl(skuInfo.image);
          }
        }
      });
    });

    modalManager.open('quickViewModal');
    window.geekNookAnalytics?.trackProductView?.(product);
  };

  const switchQvImage = (src, thumbEl) => {
    const mainImg = document.getElementById('qvMainImg');
    if (mainImg) mainImg.src = src;
    document.querySelectorAll('.quick-thumb').forEach(t => {
      t.classList.remove('active');
      t.setAttribute('aria-pressed', 'false');
    });
    if (thumbEl) {
      thumbEl.classList.add('active');
      thumbEl.setAttribute('aria-pressed', 'true');
    }
  };

  const addFromQuickView = (productId) => {
    const modal = document.getElementById('quickViewModal');
    let opt = 'Стандарт';
    const activeChip = modal ? modal.querySelector('.option-chip.active') : null;
    if (activeChip) {
      opt = activeChip.getAttribute('data-val') || 'Стандарт';
    }
    const cartAdd = (window.geekNookApp && window.geekNookApp.addToCart) ? window.geekNookApp.addToCart : addToCart;
    cartAdd(productId, opt);
    closeModal('quickViewModal');
  };

  // --- CONFIGURATOR WORKBENCH ---
  const openConfigurator = () => {
    trackGoal('CONFIG_OPEN');
    renderConfiguratorUI();
    modalManager.open('configuratorModal');
  };

  const triggerPricePulse = () => {
    const priceEl = document.getElementById('modalConfigTotalPrice');
    if (!priceEl) return;
    priceEl.classList.remove('price-pulse');
    void priceEl.offsetWidth;
    priceEl.classList.add('price-pulse');
  };

  const renderConfiguratorUI = () => {
    const finish = GEEKNOOK_DATA.configurator.finishes.find(f => f.id === state.config.finishId) || GEEKNOOK_DATA.configurator.finishes[0];
    const length = GEEKNOOK_DATA.configurator.lengths.find(l => l.id === state.config.lengthId) || GEEKNOOK_DATA.configurator.lengths[0];

    const previewImg = document.getElementById('modalConfigPreviewImg');
    const statusPill = document.getElementById('modalConfigStatusPill');
    const totalPriceEl = document.getElementById('modalConfigTotalPrice');

    if (previewImg) previewImg.src = toAssetUrl(finish.img);
    if (statusPill) statusPill.textContent = `Focus Station • ${finish.name} • ${length.id} см`;

    // Calculate total price with optional laser engraving
    const addonsTotal = state.config.selectedAddonIds.reduce((sum, id) => {
      const a = GEEKNOOK_DATA.configurator.addons.find(item => item.id === id);
      return sum + (a ? a.price : 0);
    }, 0);

    const engravingPrice = state.config.engravingEnabled ? 1200 : 0;
    const shelfPrice = GEEKNOOK_DATA.getVariant(`focus-station-${finish.id}`, `${length.id} см`)?.price
      ?? length.priceBase + finish.priceDelta;
    const grandTotal = shelfPrice + addonsTotal + engravingPrice;
    if (totalPriceEl) totalPriceEl.textContent = formatPrice(grandTotal);

    // Sync Engraving badge and inputs
    const engravingBadge = document.getElementById('engravingBadgeOverlay');
    const engravingText = document.getElementById('engravingBadgeText');
    const engravingCheckbox = document.getElementById('configEngravingCheckbox');
    const engravingInputWrap = document.getElementById('configEngravingInputWrap');
    const engravingInput = document.getElementById('configEngravingInput');
    const engravingCharCount = document.getElementById('engravingCharCount');

    const curFont = state.config.engravingFont || 'mono';
    const curMat = state.config.engravingMaterial || 'brass';

    if (engravingCheckbox) engravingCheckbox.checked = Boolean(state.config.engravingEnabled);
    if (engravingInputWrap) engravingInputWrap.style.display = state.config.engravingEnabled ? 'block' : 'none';
    if (engravingBadge) {
      engravingBadge.style.display = state.config.engravingEnabled ? 'flex' : 'none';
      engravingBadge.className = `engraving-badge-overlay mat-${curMat}`;
    }
    if (engravingText) {
      engravingText.className = `engraving-text font-${curFont}`;
      engravingText.textContent = state.config.engravingText ? state.config.engravingText.toUpperCase() : 'GEEKNOOK // LAB';
    }
    if (engravingInput && !engravingInput.value) engravingInput.value = state.config.engravingText || '';
    if (engravingCharCount) {
      engravingCharCount.textContent = `${(state.config.engravingText || '').length} / 24`;
    }

    // Sync font chips active state
    document.querySelectorAll('#engravingFontChips .engraving-chip').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-font') === curFont);
    });

    // Sync material chips active state
    document.querySelectorAll('#engravingMaterialChips .engraving-chip').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-mat') === curMat);
    });

    // Finishes
    const finishesWrap = document.getElementById('modalConfigFinishes');
    if (finishesWrap) {
      finishesWrap.innerHTML = GEEKNOOK_DATA.configurator.finishes.map(f => `
        <div class="finish-option ${f.id === state.config.finishId ? 'active' : ''}"
             onclick="window.geekNookApp.selectConfigFinish('${f.id}')"
             style="border:2px solid ${f.id === state.config.finishId ? 'var(--primary)' : 'var(--border)'};border-radius:8px;padding:12px;cursor:pointer;background:var(--surface-card);color:var(--text-main);transition:all var(--transition-fast);">
          <div style="width:24px;height:24px;border-radius:50%;background:${f.hex};margin-bottom:8px;border:1px solid rgba(128,128,128,0.3);"></div>
          <div style="font-weight:700;font-size:0.875rem;">${f.name}</div>
        </div>
      `).join('');
    }

    // Lengths
    const lengthsWrap = document.getElementById('modalConfigLengths');
    if (lengthsWrap) {
      lengthsWrap.innerHTML = GEEKNOOK_DATA.configurator.lengths.map(l => {
        const shelfId = `focus-station-${finish.id}`;
        const shelfStock = GEEKNOOK_DATA.stock?.getVariantStock ? GEEKNOOK_DATA.stock.getVariantStock(shelfId, `${l.id} см`) : 1;
        return `
        <div class="length-btn ${l.id === state.config.lengthId ? 'active' : ''} ${shelfStock === 0 ? 'out-of-stock' : ''}"
             onclick="window.geekNookApp.selectConfigLength('${l.id}')"
             style="border:2px solid ${l.id === state.config.lengthId ? 'var(--primary)' : 'var(--border)'};border-radius:8px;padding:12px;cursor:pointer;background:var(--surface-card);color:var(--text-main);transition:all var(--transition-fast);${shelfStock === 0 ? 'opacity:0.55;' : ''}">
          <div style="font-weight:800;font-size:0.9375rem;">${l.title}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);">${l.descr}</div>
          <div style="font-size:0.7rem;margin-top:4px;font-weight:600;color:${shelfStock === 0 ? '#ef4444' : (shelfStock <= LOW_STOCK_DISPLAY_LIMIT ? '#f59e0b' : '#10b981')};">${shelfStock === 0 ? 'Нет в наличии' : (shelfStock <= LOW_STOCK_DISPLAY_LIMIT ? `Осталось: ${shelfStock} шт.` : 'В наличии')}</div>
        </div>
      `;
      }).join('');
    }

    // Addons
    const addonsWrap = document.getElementById('modalConfigAddons');
    if (addonsWrap) {
      addonsWrap.innerHTML = GEEKNOOK_DATA.configurator.addons.map(a => {
        const addonStock = GEEKNOOK_DATA.stock?.getVariantStock ? GEEKNOOK_DATA.stock.getVariantStock(a.id, '') : 1;
        const isSelected = addonStock > 0 && state.config.selectedAddonIds.includes(a.id);
        return `
          <div class="addon-check-item ${isSelected ? 'active' : ''} ${addonStock === 0 ? 'out-of-stock' : ''}"
               onclick="${addonStock === 0 ? "window.geekNookApp.showToast('Модуль временно закончился на складе', 'error')" : `window.geekNookApp.toggleConfigAddon('${a.id}')`}"
               style="display:flex;align-items:center;justify-content:space-between;border:1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'};border-radius:8px;padding:10px 14px;cursor:${addonStock === 0 ? 'not-allowed' : 'pointer'};background:var(--surface-card);color:var(--text-main);margin-bottom:8px;transition:all var(--transition-fast);${addonStock === 0 ? 'opacity:0.5;' : ''}">
            <div style="display:flex;align-items:center;gap:12px;">
              <img src="${toAssetUrl(a.img)}" style="width:40px;height:40px;border-radius:4px;object-fit:cover;" />
              <div>
                <div style="font-size:0.875rem;font-weight:600;">${a.name}</div>
                <div style="font-size:0.8125rem;color:var(--primary);font-weight:700;">+${formatPrice(a.price)} <span style="font-weight:500;font-size:0.72rem;color:${addonStock === 0 ? '#ef4444' : (addonStock <= LOW_STOCK_DISPLAY_LIMIT ? '#f59e0b' : 'var(--text-muted)')};">• ${addonStock === 0 ? 'Нет в наличии' : (addonStock <= LOW_STOCK_DISPLAY_LIMIT ? `Осталось: ${addonStock} шт.` : 'В наличии')}</span></div>
              </div>
            </div>
            <div style="width:20px;height:20px;border-radius:4px;border:2px solid ${isSelected ? 'var(--primary)' : 'var(--border)'};background:${isSelected ? 'var(--primary)' : 'transparent'};color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;">
              ${isSelected ? '✓' : ''}
            </div>
          </div>
        `;
      }).join('');
    }
  };

  const selectConfigFinish = (id) => {
    if (state.config.finishId === id) return;
    state.config.finishId = id;
    soundEngine.play('click');

    const previewImg = document.getElementById('modalConfigPreviewImg');
    if (previewImg) {
      previewImg.classList.add('crossfade-out');
      setTimeout(() => {
        renderConfiguratorUI();
        triggerPricePulse();
        previewImg.classList.remove('crossfade-out');
        previewImg.classList.add('crossfade-in');
        setTimeout(() => previewImg.classList.remove('crossfade-in'), 250);
      }, 140);
    } else {
      renderConfiguratorUI();
      triggerPricePulse();
    }
  };

  const selectConfigLength = (id) => {
    state.config.lengthId = id;
    soundEngine.play('click');
    renderConfiguratorUI();
    triggerPricePulse();
  };

  const toggleConfigAddon = (id) => {
    const idx = state.config.selectedAddonIds.indexOf(id);
    if (idx >= 0) {
      state.config.selectedAddonIds.splice(idx, 1);
    } else {
      state.config.selectedAddonIds.push(id);
    }
    soundEngine.play('click');
    renderConfiguratorUI();
    triggerPricePulse();
  };

  const toggleConfigEngraving = (enabled) => {
    state.config.engravingEnabled = Boolean(enabled);
    if (enabled) {
      trackGoal('CONFIG_ENGRAVE', { material: state.config.engravingMaterial });
    }
    soundEngine.play('toggle');
    renderConfiguratorUI();
    triggerPricePulse();
    if (focusStation3DStudio?.isInitialized) {
      focusStation3DStudio.updateModel();
    }
  };

  const updateConfigEngravingText = (text) => {
    const clean = (text || '').slice(0, 24);
    state.config.engravingText = clean;
    const badgeText = document.getElementById('engravingBadgeText');
    if (badgeText) {
      badgeText.textContent = clean.trim() ? clean.trim().toUpperCase() : 'GEEKNOOK // LAB';
    }
    const charCount = document.getElementById('engravingCharCount');
    if (charCount) {
      charCount.textContent = `${clean.length} / 24`;
    }
    if (focusStation3DStudio?.isInitialized) {
      focusStation3DStudio.updateModel();
    }
  };

  const selectEngravingFont = (fontId) => {
    state.config.engravingFont = fontId;
    soundEngine.play('click');
    renderConfiguratorUI();
    if (focusStation3DStudio?.isInitialized) {
      focusStation3DStudio.updateModel();
    }
  };

  const selectEngravingMaterial = (matId) => {
    state.config.engravingMaterial = matId;
    soundEngine.play('click');
    renderConfiguratorUI();
    if (focusStation3DStudio?.isInitialized) {
      focusStation3DStudio.updateModel();
    }
  };

  const setEngravingPreset = (text) => {
    soundEngine.play('click');
    const input = document.getElementById('configEngravingInput');
    if (input) input.value = text;
    updateConfigEngravingText(text);
  };

  // --- PROCEDURAL PHOTOREALISTIC PBR WOOD TEXTURES & THREE.JS 3D ENGINE ---
  let cachedWoodTextures = null;
  let cachedStudioEnvMap = null;

  const getStudioEnvironmentMap = (renderer) => {
    if (cachedStudioEnvMap) return cachedStudioEnvMap;
    if (!renderer || typeof THREE === 'undefined' || typeof THREE.PMREMGenerator !== 'function') return null;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      // 1. Studio background gradient (Dark graphite to dark studio floor)
      const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
      bgGrad.addColorStop(0, '#2b3342');
      bgGrad.addColorStop(0.46, '#181d26');
      bgGrad.addColorStop(0.54, '#10141b');
      bgGrad.addColorStop(1, '#090c10');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 1024, 512);

      // 2. Main Overhead Softbox (Large diffuse studio key light at top-center)
      const softbox = ctx.createRadialGradient(512, 100, 15, 512, 100, 200);
      softbox.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      softbox.addColorStop(0.35, 'rgba(245, 248, 255, 0.92)');
      softbox.addColorStop(0.7, 'rgba(210, 225, 250, 0.35)');
      softbox.addColorStop(1, 'rgba(180, 200, 235, 0.0)');
      ctx.fillStyle = softbox;
      ctx.beginPath();
      ctx.ellipse(512, 100, 280, 130, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3. Left Key Strip Light (Clean neutral studio strip)
      const leftStrip = ctx.createLinearGradient(120, 0, 260, 0);
      leftStrip.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
      leftStrip.addColorStop(0.5, 'rgba(235, 242, 255, 0.85)');
      leftStrip.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = leftStrip;
      ctx.fillRect(120, 70, 140, 220);

      // 4. Right Warm Reflector Strip Light (Warm amber studio bounce)
      const rightStrip = ctx.createLinearGradient(760, 0, 900, 0);
      rightStrip.addColorStop(0, 'rgba(255, 245, 230, 0.0)');
      rightStrip.addColorStop(0.5, 'rgba(255, 232, 205, 0.75)');
      rightStrip.addColorStop(1, 'rgba(255, 245, 230, 0.0)');
      ctx.fillStyle = rightStrip;
      ctx.fillRect(760, 80, 140, 210);

      // 5. Floor Subtle Warm Reflection
      const floorBounce = ctx.createRadialGradient(512, 380, 10, 512, 380, 180);
      floorBounce.addColorStop(0, 'rgba(195, 175, 155, 0.18)');
      floorBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = floorBounce;
      ctx.beginPath();
      ctx.ellipse(512, 380, 320, 85, 0, 0, Math.PI * 2);
      ctx.fill();

      const equirectTex = new THREE.CanvasTexture(canvas);
      equirectTex.mapping = THREE.EquirectangularReflectionMapping;
      if (typeof THREE.sRGBEncoding !== 'undefined') {
        equirectTex.encoding = THREE.sRGBEncoding;
      }

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      pmremGenerator.compileEquirectangularShader();
      const renderTarget = pmremGenerator.fromEquirectangular(equirectTex);
      pmremGenerator.dispose();
      equirectTex.dispose();

      cachedStudioEnvMap = renderTarget.texture;
      return cachedStudioEnvMap;
    } catch (err) {
      console.warn('[GeekNook 3D] Failed to create studio env map:', err);
      return null;
    }
  };

  const getWoodTextures = () => {
    if (cachedWoodTextures) return cachedWoodTextures;
    if (typeof THREE === 'undefined') return null;

    const finishes = {
      'finish-oak': {
        name: 'Кавказский дуб',
        base: ['#d2a26d', '#c2935b', '#e0b57e', '#b4834b'],
        fiber: 'rgba(118, 78, 38, 0.22)',
        rings: 'rgba(84, 54, 25, 0.26)',
        pores: 'rgba(65, 40, 18, 0.32)',
        rays: 'rgba(245, 225, 185, 0.38)',
        hasRays: true,
        baseRoughness: 0.32,
        poreRoughness: 0.65,
        metalness: 0.02,
        grainWaviness: 4.2
      },
      'finish-walnut': {
        name: 'Американский орех',
        base: ['#462e1d', '#392212', '#523724', '#2d180c'],
        fiber: 'rgba(32, 16, 7, 0.26)',
        rings: 'rgba(24, 12, 5, 0.32)',
        pores: 'rgba(18, 8, 3, 0.28)',
        rays: null,
        hasRays: false,
        baseRoughness: 0.28,
        poreRoughness: 0.58,
        metalness: 0.02,
        grainWaviness: 5.5
      },
      'finish-black': {
        name: 'Чёрное дерево',
        base: ['#181a1f', '#131417', '#202229', '#0f1013'],
        fiber: 'rgba(52, 58, 70, 0.28)',
        rings: 'rgba(12, 13, 16, 0.38)',
        pores: 'rgba(38, 42, 52, 0.26)',
        rays: null,
        hasRays: false,
        baseRoughness: 0.34,
        poreRoughness: 0.68,
        metalness: 0.04,
        grainWaviness: 3.8
      }
    };

    cachedWoodTextures = {};

    Object.entries(finishes).forEach(([key, config]) => {
      // 1. Diffuse canvas (1024x512)
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = 1024;
      diffCanvas.height = 512;
      const dctx = diffCanvas.getContext('2d');

      // 2. Height canvas (1024x512) for computing Normal Map & Roughness Map
      const heightCanvas = document.createElement('canvas');
      heightCanvas.width = 1024;
      heightCanvas.height = 512;
      const hctx = heightCanvas.getContext('2d');

      // Base gradient for diffuse
      const grad = dctx.createLinearGradient(0, 0, 1024, 0);
      grad.addColorStop(0, config.base[0]);
      grad.addColorStop(0.33, config.base[1]);
      grad.addColorStop(0.66, config.base[2]);
      grad.addColorStop(1, config.base[3]);
      dctx.fillStyle = grad;
      dctx.fillRect(0, 0, 1024, 512);

      // Heightmap neutral base (128 = flat)
      hctx.fillStyle = '#808080';
      hctx.fillRect(0, 0, 1024, 512);

      // Subtle longitudinal wood grain flow & cathedral arches
      for (let y = 0; y < 512; y += 2) {
        const freqY = y * 0.018;
        const waveAmp = config.grainWaviness;

        dctx.strokeStyle = config.fiber;
        dctx.lineWidth = 1.0 + (y % 4 === 0 ? 1.4 : 0.5);
        dctx.beginPath();
        dctx.moveTo(0, y);

        for (let x = 0; x < 1024; x += 24) {
          const wave = Math.sin(x * 0.012 + freqY) * waveAmp + Math.cos(x * 0.028) * 1.8;
          dctx.lineTo(x, y + wave);
        }
        dctx.stroke();

        // Heightmap fibers
        const hShade = Math.sin(y * 0.14) * 8;
        hctx.strokeStyle = hShade >= 0 
          ? `rgba(255, 255, 255, ${(hShade / 45).toFixed(2)})` 
          : `rgba(0, 0, 0, ${(-hShade / 45).toFixed(2)})`;
        hctx.lineWidth = 1.2;
        hctx.beginPath();
        hctx.moveTo(0, y);
        for (let x = 0; x < 1024; x += 24) {
          const wave = Math.sin(x * 0.012 + freqY) * waveAmp;
          hctx.lineTo(x, y + wave);
        }
        hctx.stroke();
      }

      // Natural Tangential Cathedral Arches
      const archCenters = [200, 520, 840];
      archCenters.forEach((cx, idx) => {
        const cy = 256 + (idx % 2 === 0 ? -40 : 45);
        for (let r = 20; r < 240; r += 16) {
          dctx.strokeStyle = config.rings;
          dctx.lineWidth = 1.8;
          dctx.beginPath();
          dctx.ellipse(cx, cy, r * 2.2, r * 0.52, 0.04, 0, Math.PI * 2);
          dctx.stroke();

          // Heightmap rings
          hctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
          hctx.lineWidth = 2.0;
          hctx.beginPath();
          hctx.ellipse(cx, cy, r * 2.2, r * 0.52, 0.04, 0, Math.PI * 2);
          hctx.stroke();
        }
      });

      // Medullary rays (Сердцевинные лучи) - signature feature of Quarter-Sawn Oak
      if (config.hasRays && config.rays) {
        dctx.fillStyle = config.rays;
        hctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        for (let i = 0; i < 220; i++) {
          const rx = Math.random() * 980;
          const ry = Math.random() * 508;
          const rw = 18 + Math.random() * 32;
          const rh = 1.4 + Math.random() * 1.6;
          dctx.fillRect(rx, ry, rw, rh);
          hctx.fillRect(rx, ry, rw, rh);
        }
      }

      // Micro vessel pores
      dctx.fillStyle = config.pores;
      hctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      for (let p = 0; p < 950; p++) {
        const px = Math.random() * 1020;
        const py = Math.random() * 510;
        const pw = 3.5 + Math.random() * 4.5;
        const ph = 1.0;
        dctx.fillRect(px, py, pw, ph);
        hctx.fillRect(px, py, pw, ph);
      }

      // 3. Sobel Filter to generate True Tangent-Space Normal Map & Roughness Map
      const normalCanvas = document.createElement('canvas');
      normalCanvas.width = 1024;
      normalCanvas.height = 512;
      const nctx = normalCanvas.getContext('2d');

      const roughnessCanvas = document.createElement('canvas');
      roughnessCanvas.width = 1024;
      roughnessCanvas.height = 512;
      const rctx = roughnessCanvas.getContext('2d');

      const hData = hctx.getImageData(0, 0, 1024, 512).data;
      const normalImg = nctx.createImageData(1024, 512);
      const nData = normalImg.data;
      const roughImg = rctx.createImageData(1024, 512);
      const rData = roughImg.data;

      const baseRoughByte = Math.round((config.baseRoughness || 0.32) * 255);
      const poreRoughByte = Math.round((config.poreRoughness || 0.65) * 255);
      const W = 1024;
      const H = 512;
      const normalStrength = 1.9;

      for (let y = 0; y < H; y++) {
        const yP = (y > 0 ? y - 1 : 0) * W;
        const yC = y * W;
        const yN = (y < H - 1 ? y + 1 : H - 1) * W;

        for (let x = 0; x < W; x++) {
          const xP = x > 0 ? x - 1 : 0;
          const xN = x < W - 1 ? x + 1 : W - 1;

          // 3x3 Sobel kernel sampling
          const tl = hData[(yP + xP) * 4];
          const tc = hData[(yP + x) * 4];
          const tr = hData[(yP + xN) * 4];

          const ml = hData[(yC + xP) * 4];
          const mc = hData[(yC + x) * 4];
          const mr = hData[(yC + xN) * 4];

          const bl = hData[(yN + xP) * 4];
          const bc = hData[(yN + x) * 4];
          const br = hData[(yN + xN) * 4];

          const dX = ((tr + 2 * mr + br) - (tl + 2 * ml + bl)) * (normalStrength / 8);
          const dY = ((bl + 2 * bc + br) - (tl + 2 * tc + tr)) * (normalStrength / 8);
          const dZ = 255.0;

          const invL = 1.0 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);
          const nx = -dX * invL;
          const ny = -dY * invL;
          const nz = dZ * invL;

          const idx = (yC + x) * 4;
          nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
          nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
          nData[idx + 3] = 255;

          const depth = Math.max(0, (128 - mc) / 128);
          const rVal = Math.round(baseRoughByte + (poreRoughByte - baseRoughByte) * depth);
          rData[idx] = rVal;
          rData[idx + 1] = rVal;
          rData[idx + 2] = rVal;
          rData[idx + 3] = 255;
        }
      }
      nctx.putImageData(normalImg, 0, 0);
      rctx.putImageData(roughImg, 0, 0);

      const diffuseTex = new THREE.CanvasTexture(diffCanvas);
      diffuseTex.wrapS = THREE.ClampToEdgeWrapping;
      diffuseTex.wrapT = THREE.ClampToEdgeWrapping;
      if (typeof THREE.sRGBEncoding !== 'undefined') {
        diffuseTex.encoding = THREE.sRGBEncoding;
      }

      const normalTex = new THREE.CanvasTexture(normalCanvas);
      normalTex.wrapS = THREE.ClampToEdgeWrapping;
      normalTex.wrapT = THREE.ClampToEdgeWrapping;

      const roughTex = new THREE.CanvasTexture(roughnessCanvas);
      roughTex.wrapS = THREE.ClampToEdgeWrapping;
      roughTex.wrapT = THREE.ClampToEdgeWrapping;

      cachedWoodTextures[key] = {
        diffuse: diffuseTex,
        normal: normalTex,
        roughnessMap: roughTex,
        roughness: config.baseRoughness,
        metalness: config.metalness
      };
    });

    return cachedWoodTextures;
  };

  const createBeveledDeckMesh = (width = 8.5, height = 0.24, depth = 2.3) => {
    const shape = new THREE.Shape();
    const hw = width / 2;
    const hd = depth / 2;
    const r = 0.12;

    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const extrudeSettings = {
      depth: height,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.035,
      bevelThickness: 0.035
    };

    const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    geo.rotateX(Math.PI / 2);

    // Planar UV projection across horizontal desk face and edges
    const pos = geo.attributes.position;
    const uvs = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const pz = pos.getZ(i);
      const py = pos.getY(i);
      uvs.setXY(i, (px / width) + 0.5, (pz / depth) + 0.5 + py * 0.2);
    }
    uvs.needsUpdate = true;
    geo.computeVertexNormals();

    const textures = getWoodTextures();
    const oak = textures?.['finish-oak'] || {};
    const mat = new THREE.MeshStandardMaterial({
      map: oak.diffuse || null,
      normalMap: oak.normal || null,
      roughnessMap: oak.roughnessMap || null,
      roughness: 1.0,
      metalness: oak.metalness || 0.02,
      envMapIntensity: 0.95
    });
    if (oak.normal) {
      mat.normalScale = new THREE.Vector2(0.55, 0.55);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const createContactShadowMesh = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
    grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.32)');
    grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.08)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 4.5), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.05;
    return plane;
  };

  function create3DSceneController(options) {
    return {
      isInitialized: false,
      isRunning: true,
      isVisible: true,
      rafId: null,
      observer: null,
      _animate: null,
      scene: null,
      camera: null,
      renderer: null,
      mainGroup: null,
      deckMesh: null,
      tTrackSlot: null,
      badgeMesh: null,
      badgeTexture: null,
      badgeCanvas: null,
      legsGroup: null,
      corkGroup: null,
      shadowMesh: null,
      modulesGroup: null,
      monitorsGroup: null,
      currentMonitorPreset: 'none',
      lights: {},
      isExploded: false,
      autoRotate: Boolean(options.autoRotateDefault),
      isUserInteracting: false,
      currentFinish: options.initialFinish || 'finish-oak',
      currentLength: options.initialLength || 85,
      lightingMode: 'studio',
      clock: (typeof THREE !== 'undefined' && typeof THREE.Clock === 'function') ? new THREE.Clock() : { getDelta() { return 0.016; }, getElapsedTime() { return 0; } },

      start() {
        this.isRunning = true;
        if (!this.rafId && this.isVisible && this.renderer && this._animate) {
          this.clock.getDelta();
          this.rafId = requestAnimationFrame(this._animate);
        }
      },

      stop() {
        this.isRunning = false;
        if (this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      },

      init() {
        if (this.isInitialized) {
          this.updateModel();
          return;
        }
        if (typeof THREE === 'undefined') return;
        if (typeof THREE.Clock === 'function') {
          this.clock = new THREE.Clock();
        }

        const canvas = document.getElementById(options.canvasId);
        const container = document.getElementById(options.containerId);
        if (!canvas || !container) return;

        const width = container.clientWidth || 600;
        const height = container.clientHeight || 420;
        const isMobile = (window.innerWidth || 1024) < 768;
        const maxDpr = isMobile ? 1.4 : 1.6;

        // 1. Scene & Camera
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
        this.camera.position.set(0, 5.2, 13.0);

        // 2. Renderer with soft shadows, sRGB & ACES Filmic Tone Mapping
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        if (typeof THREE.sRGBEncoding !== 'undefined') {
          this.renderer.outputEncoding = THREE.sRGBEncoding;
        }
        if (typeof THREE.ACESFilmicToneMapping !== 'undefined') {
          this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
          this.renderer.toneMappingExposure = 1.12;
        }

        // Studio IBL Environment Map
        const envMap = getStudioEnvironmentMap(this.renderer);
        if (envMap) {
          this.scene.environment = envMap;
        }

        // 3. Cinematic 3-Point Lights
        this.lights.ambient = new THREE.AmbientLight(0xffffff, 0.85);
        this.scene.add(this.lights.ambient);

        this.lights.dir = new THREE.DirectionalLight(0xffffff, 1.1);
        this.lights.dir.position.set(7, 14, 9);
        this.lights.dir.castShadow = true;
        const shadowMapRes = isMobile ? 512 : 1024;
        this.lights.dir.shadow.mapSize.width = shadowMapRes;
        this.lights.dir.shadow.mapSize.height = shadowMapRes;
        this.lights.dir.shadow.bias = -0.0005;
        this.scene.add(this.lights.dir);

        this.lights.fill = new THREE.DirectionalLight(0xffffff, 0.45);
        this.lights.fill.position.set(-6, 4, 6);
        this.scene.add(this.lights.fill);

        this.lights.rim = new THREE.PointLight(0x60a5fa, 0.8, 25);
        this.lights.rim.position.set(-8, 5, -7);
        this.scene.add(this.lights.rim);

        // 4. Main Model Group
        this.mainGroup = new THREE.Group();
        this.scene.add(this.mainGroup);

        this.buildModel();
        this.initOrbitControls(canvas);

        // 5. Render loop with idle breathing & auto-rotation (with offscreen pause)
        this._animate = () => {
          if (!this.isRunning || !this.isVisible) {
            this.rafId = null;
            return;
          }
          this.rafId = requestAnimationFrame(this._animate);
          const time = this.clock.getElapsedTime();

          // Idle organic floating & breathing
          const idleFloatY = Math.sin(time * 1.4) * 0.03;
          const targetDeckY = this.isExploded ? 1.85 : 1.0;
          const targetLegY = this.isExploded ? 0.22 : 0.48;
          const targetCorkY = this.isExploded ? -0.22 : -0.02;

          if (this.deckMesh) {
            this.deckMesh.position.y += (targetDeckY + idleFloatY - this.deckMesh.position.y) * 0.08;
            if (this.monitorsGroup) {
              this.monitorsGroup.position.y = this.deckMesh.position.y;
            }
          }
          if (this.legsGroup) {
            this.legsGroup.children.forEach(l => {
              l.position.y += (targetLegY - l.position.y) * 0.08;
            });
          }
          if (this.corkGroup) {
            this.corkGroup.children.forEach(c => {
              c.position.y += (targetCorkY - c.position.y) * 0.08;
            });
          }

          // Auto-rotation when enabled and user not dragging
          if (this.autoRotate && !this.isUserInteracting) {
            this.mainGroup.rotation.y += 0.0035;
          }

          // Smooth orbital momentum damping
          if (this.orbit && !this.orbit.isDragging) {
            if (Math.abs(this.orbit.velTheta) > 0.0001 || Math.abs(this.orbit.velPhi) > 0.0001) {
              this.orbit.spherical.theta += this.orbit.velTheta;
              this.orbit.spherical.phi = Math.max(0.35, Math.min(1.45, this.orbit.spherical.phi + this.orbit.velPhi));
              this.orbit.velTheta *= 0.92;
              this.orbit.velPhi *= 0.92;
              this.orbit.updateCam();
            }
          }

          this.renderer.render(this.scene, this.camera);
        };

        // Automatic IntersectionObserver to pause rendering when scrolled out of viewport
        if ('IntersectionObserver' in window) {
          this.observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
              const visible = entry.isIntersecting && entry.intersectionRatio > 0;
              this.isVisible = visible;
              if (this.isVisible) {
                if (!this.rafId && this.isRunning) {
                  this.clock.getDelta();
                  this.rafId = requestAnimationFrame(this._animate);
                }
              } else {
                if (this.rafId) {
                  cancelAnimationFrame(this.rafId);
                  this.rafId = null;
                }
              }
            });
          }, { threshold: [0, 0.05] });
          this.observer.observe(container);
        }

        this.rafId = requestAnimationFrame(this._animate);

        // Resize listener
        window.addEventListener('resize', () => {
          if (!container.clientWidth) return;
          const w = container.clientWidth;
          const h = container.clientHeight;
          this.camera.aspect = w / h;
          this.camera.updateProjectionMatrix();
          this.renderer.setSize(w, h);
        });

        this.isInitialized = true;
        this.updateModel();
      },

      buildModel() {
        // 1. Deck Mesh with bevel
        this.deckMesh = createBeveledDeckMesh(8.5, 0.24, 2.3);
        this.deckMesh.position.y = 1.0;
        this.mainGroup.add(this.deckMesh);

        // 2. T-Track Slot
        const slotGeo = new THREE.BoxGeometry(8.1, 0.08, 0.16);
        const slotMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.24,
          metalness: 0.88,
          envMapIntensity: 1.1
        });
        this.tTrackSlot = new THREE.Mesh(slotGeo, slotMat);
        this.tTrackSlot.position.set(0, 0.11, -0.85);
        this.deckMesh.add(this.tTrackSlot);

        // 3. Metallic Engraved Badge
        this.badgeCanvas = document.createElement('canvas');
        this.badgeCanvas.width = 512;
        this.badgeCanvas.height = 128;
        this.badgeTexture = new THREE.CanvasTexture(this.badgeCanvas);
        this.updateBadgeTexture('GEEKNOOK // LAB');

        const badgeGeo = new THREE.BoxGeometry(1.6, 0.15, 0.03);
        const badgeMat = new THREE.MeshStandardMaterial({
          map: this.badgeTexture,
          metalness: 0.90,
          roughness: 0.22,
          envMapIntensity: 1.35
        });
        this.badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
        this.badgeMesh.position.set(2.8, 0, 1.16);
        this.deckMesh.add(this.badgeMesh);

        // 4. Aluminum Legs (Д16Т anodized)
        this.legsGroup = new THREE.Group();
        this.mainGroup.add(this.legsGroup);

        const legMat = new THREE.MeshStandardMaterial({
          color: 0x1e2634,
          metalness: 0.88,
          roughness: 0.22,
          envMapIntensity: 1.25
        });
        const legGeo = new THREE.BoxGeometry(0.35, 1.0, 2.1);

        const leftLeg = new THREE.Mesh(legGeo, legMat);
        leftLeg.position.set(-3.6, 0.48, 0);
        leftLeg.castShadow = true;
        this.legsGroup.add(leftLeg);

        const rightLeg = new THREE.Mesh(legGeo, legMat);
        rightLeg.position.set(3.6, 0.48, 0);
        rightLeg.castShadow = true;
        this.legsGroup.add(rightLeg);

        // 5. Cork feet
        this.corkGroup = new THREE.Group();
        this.mainGroup.add(this.corkGroup);

        const corkMat = new THREE.MeshStandardMaterial({
          color: 0xb45309,
          roughness: 0.95,
          metalness: 0.0
        });
        const corkGeo = new THREE.BoxGeometry(0.37, 0.04, 2.12);

        const leftCork = new THREE.Mesh(corkGeo, corkMat);
        leftCork.position.set(-3.6, -0.02, 0);
        this.corkGroup.add(leftCork);

        const rightCork = new THREE.Mesh(corkGeo, corkMat);
        rightCork.position.set(3.6, -0.02, 0);
        this.corkGroup.add(rightCork);

        // 6. Contact Ground Shadow
        this.shadowMesh = createContactShadowMesh();
        this.mainGroup.add(this.shadowMesh);

        // 7. Addons / Modules group (Precision CNC Ergonomics)
        this.modulesGroup = new THREE.Group();
        this.mainGroup.add(this.modulesGroup);

        const lipMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.05 });

        // A. Laptop Stand with inclined riser arms & protective stops
        const laptopMod = new THREE.Group();
        laptopMod.name = 'addon-laptop-stand-open';

        const lapBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.32), legMat);
        lapBase.castShadow = true;
        laptopMod.add(lapBase);

        const armGeo = new THREE.BoxGeometry(0.14, 1.15, 0.06);
        const leftArm = new THREE.Mesh(armGeo, legMat);
        leftArm.rotation.x = -0.32;
        leftArm.position.set(-0.65, 0.52, -0.16);
        leftArm.castShadow = true;
        laptopMod.add(leftArm);

        const rightArm = new THREE.Mesh(armGeo, legMat);
        rightArm.rotation.x = -0.32;
        rightArm.position.set(0.65, 0.52, -0.16);
        rightArm.castShadow = true;
        laptopMod.add(rightArm);

        const crossBrace = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.06, 0.06), legMat);
        crossBrace.rotation.x = -0.32;
        crossBrace.position.set(0, 0.88, -0.28);
        laptopMod.add(crossBrace);

        const leftLip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), lipMat);
        leftLip.position.set(-0.65, 0.12, 0.04);
        laptopMod.add(leftLip);

        const rightLip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), lipMat);
        rightLip.position.set(0.65, 0.12, 0.04);
        laptopMod.add(rightLip);

        laptopMod.position.set(-1.8, 1.14, -0.85);
        this.modulesGroup.add(laptopMod);

        // B. Headphone Stand with contoured radius cradle & collar
        const hpMod = new THREE.Group();
        hpMod.name = 'addon-headphone-stand';

        const hpBase = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.32), legMat);
        hpBase.castShadow = true;
        hpMod.add(hpBase);

        const hpBar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.45, 18), legMat);
        hpBar.position.set(0, 0.72, 0);
        hpBar.castShadow = true;
        hpMod.add(hpBar);

        const hpCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 18), legMat);
        hpCollar.position.set(0, 0.12, 0);
        hpMod.add(hpCollar);

        const cradleShape = new THREE.Shape();
        cradleShape.moveTo(-0.45, 0);
        cradleShape.quadraticCurveTo(0, 0.12, 0.45, 0);
        cradleShape.lineTo(0.48, 0.14);
        cradleShape.quadraticCurveTo(0, 0.28, -0.48, 0.14);
        cradleShape.closePath();

        const cradleGeo = new THREE.ExtrudeGeometry(cradleShape, {
          depth: 0.36,
          bevelEnabled: true,
          bevelSegments: 3,
          steps: 1,
          bevelSize: 0.02,
          bevelThickness: 0.02
        });
        cradleGeo.center();
        const hpCradle = new THREE.Mesh(cradleGeo, legMat);
        hpCradle.position.set(0, 1.46, 0.12);
        hpCradle.castShadow = true;
        hpMod.add(hpCradle);

        hpMod.position.set(1.8, 1.12, -0.85);
        this.modulesGroup.add(hpMod);

        // C. Phone Dock & Desk Tray with angled smartphone slot & pen trench
        const trayMod = new THREE.Group();
        trayMod.name = 'addon-phone-dock';

        const trayBase = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.95), legMat);
        trayBase.position.set(0, 0.06, 0);
        trayBase.castShadow = true;
        trayMod.add(trayBase);

        const phoneBackRest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 0.06), legMat);
        phoneBackRest.rotation.x = -0.26;
        phoneBackRest.position.set(0, 0.28, -0.2);
        phoneBackRest.castShadow = true;
        trayMod.add(phoneBackRest);

        const phonePad = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.28), lipMat);
        phonePad.position.set(0, 0.125, -0.06);
        trayMod.add(phonePad);

        const penRail = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.24), legMat);
        penRail.position.set(0, 0.13, 0.26);
        trayMod.add(penRail);

        trayMod.position.set(0, 1.12, -0.85);
        this.modulesGroup.add(trayMod);

        // 8. Procedural Monitors Visualizer Group
        this.monitorsGroup = new THREE.Group();
        this.mainGroup.add(this.monitorsGroup);
        this.updateMonitors();
      },

      updateBadgeTexture(text, fontId, matId) {
        if (!this.badgeCanvas) return;
        const font = fontId || state.config.engravingFont || 'mono';
        const mat = matId || state.config.engravingMaterial || 'brass';
        const ctx = this.badgeCanvas.getContext('2d');
        const w = this.badgeCanvas.width;
        const h = this.badgeCanvas.height;

        if (mat === 'brass') {
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#d4af37');
          grad.addColorStop(0.45, '#fef08a');
          grad.addColorStop(1, '#b45309');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, w - 4, h - 4);
        } else if (mat === 'black') {
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#18181b');
          grad.addColorStop(0.5, '#27272a');
          grad.addColorStop(1, '#09090b');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#3f3f46';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, w - 4, h - 4);
        } else {
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#78350f');
          grad.addColorStop(0.5, '#92400e');
          grad.addColorStop(1, '#582408');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = '#451a03';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, w - 4, h - 4);
        }

        const drawScrew = (x, y) => {
          ctx.fillStyle = mat === 'black' ? '#52525b' : (mat === 'wood' ? '#3e1a06' : '#78350f');
          ctx.beginPath();
          ctx.arc(x, y, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = mat === 'black' ? '#a1a1aa' : (mat === 'wood' ? '#1c0b02' : '#451a03');
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - 6, y);
          ctx.lineTo(x + 6, y);
          ctx.stroke();
        };
        drawScrew(24, h / 2);
        drawScrew(w - 24, h / 2);

        let fontStr = 'bold 34px monospace';
        if (font === 'sans') {
          fontStr = 'bold 36px -apple-system, BlinkMacSystemFont, sans-serif';
        } else if (font === 'serif') {
          fontStr = 'italic bold 36px Georgia, serif';
        }
        ctx.font = fontStr;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const clean = (text || 'GEEKNOOK // LAB').toUpperCase();
        if (mat === 'black') {
          ctx.fillStyle = '#f4f4f5';
          ctx.fillText(clean, w / 2, h / 2);
        } else if (mat === 'wood') {
          ctx.fillStyle = '#1c1917';
          ctx.fillText(clean, w / 2, h / 2);
        } else {
          ctx.fillStyle = '#291403';
          ctx.fillText(clean, w / 2, h / 2);
        }

        if (this.badgeMesh && this.badgeMesh.material) {
          if (mat === 'brass') {
            this.badgeMesh.material.metalness = 0.92;
            this.badgeMesh.material.roughness = 0.20;
            this.badgeMesh.material.envMapIntensity = 1.4;
          } else if (mat === 'black') {
            this.badgeMesh.material.metalness = 0.85;
            this.badgeMesh.material.roughness = 0.35;
            this.badgeMesh.material.envMapIntensity = 0.9;
          } else {
            this.badgeMesh.material.metalness = 0.05;
            this.badgeMesh.material.roughness = 0.85;
            this.badgeMesh.material.envMapIntensity = 0.3;
          }
          this.badgeMesh.material.needsUpdate = true;
        }

        if (this.badgeTexture) this.badgeTexture.needsUpdate = true;
      },

      createScreenTexture(title, mode = 'studio') {
        const scCanvas = document.createElement('canvas');
        scCanvas.width = 512;
        scCanvas.height = 320;
        const ctx = scCanvas.getContext('2d');
        const w = scCanvas.width;
        const h = scCanvas.height;

        // Background wallpaper gradient
        const bgGrad = ctx.createLinearGradient(0, 0, w, h);
        if (mode === 'cyber') {
          bgGrad.addColorStop(0, '#061325');
          bgGrad.addColorStop(0.5, '#0f172a');
          bgGrad.addColorStop(1, '#1e1035');
        } else if (mode === 'sunset') {
          bgGrad.addColorStop(0, '#1c1917');
          bgGrad.addColorStop(0.5, '#431407');
          bgGrad.addColorStop(1, '#1e1b4b');
        } else {
          bgGrad.addColorStop(0, '#0a0f1d');
          bgGrad.addColorStop(0.6, '#111827');
          bgGrad.addColorStop(1, '#1e293b');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle desktop grid / wallpaper glow
        ctx.strokeStyle = mode === 'cyber' ? 'rgba(6, 182, 212, 0.15)' : 'rgba(59, 130, 246, 0.12)';
        ctx.lineWidth = 1;
        for (let x = 0; x < w; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += 32) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        // Top Menubar / Window Chrome
        ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
        ctx.fillRect(0, 0, w, 28);
        const drawDot = (cx, cy, col) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx, cy, 4, 0, Math.PI * 2);
          ctx.fill();
        };
        drawDot(16, 14, '#ef4444');
        drawDot(28, 14, '#f59e0b');
        drawDot(40, 14, '#10b981');

        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(title || 'GEEKNOOK // RETINA PRO', 60, 18);

        // Minimalist IDE / Workspace lines
        const lineColors = mode === 'cyber' ? ['#06b6d4', '#ec4899', '#3b82f6', '#a855f7'] : ['#38bdf8', '#818cf8', '#34d399', '#f59e0b'];
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = lineColors[i % lineColors.length];
          const lw = 60 + Math.sin(i * 1.5) * 45;
          ctx.fillRect(24, 48 + i * 22, lw, 8);

          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.fillRect(24 + lw + 12, 48 + i * 22, 120 + Math.cos(i * 2) * 60, 8);
        }

        // Bottom right subtle watermark
        ctx.fillStyle = mode === 'cyber' ? '#06b6d4' : '#38bdf8';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'right';
        ctx.fillText('FOCUS STATION 3D', w - 20, h - 16);

        const tex = new THREE.CanvasTexture(scCanvas);
        if (typeof THREE.sRGBEncoding !== 'undefined') {
          tex.encoding = THREE.sRGBEncoding;
        }
        return tex;
      },

      createSingleMonitorUnit(width, height, isCurved = false, curveAngle = 0, screenTex) {
        const group = new THREE.Group();
        const alumMat = new THREE.MeshStandardMaterial({
          color: 0x1f2937,
          metalness: 0.88,
          roughness: 0.22,
          envMapIntensity: 1.25
        });
        const bezelMat = new THREE.MeshStandardMaterial({
          color: 0x05070a,
          roughness: 0.6,
          metalness: 0.1
        });
        const screenMat = new THREE.MeshStandardMaterial({
          map: screenTex,
          roughness: 0.15,
          metalness: 0.05,
          envMapIntensity: 0.95
        });

        // 1. Stand Base (rests on Focus Station top surface at local y = 0.12)
        const baseGeo = new THREE.BoxGeometry(1.8, 0.04, 1.25);
        const base = new THREE.Mesh(baseGeo, alumMat);
        base.position.set(0, 0.14, -0.45);
        base.castShadow = true;
        group.add(base);

        // 2. Stand Stem Riser
        const stemGeo = new THREE.BoxGeometry(0.3, 1.9, 0.14);
        const stem = new THREE.Mesh(stemGeo, alumMat);
        stem.position.set(0, 1.05, -0.45);
        stem.castShadow = true;
        group.add(stem);

        // 3. Monitor Panel
        const panelGroup = new THREE.Group();
        panelGroup.position.set(0, 2.05, -0.32);

        if (!isCurved) {
          const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.12), alumMat);
          chassis.castShadow = true;
          panelGroup.add(chassis);

          const bezel = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height - 0.04, 0.02), bezelMat);
          bezel.position.z = 0.06;
          panelGroup.add(bezel);

          const display = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.16, height - 0.16), screenMat);
          display.position.z = 0.075;
          panelGroup.add(display);
        } else {
          const centerW = width * 0.52;
          const wingW = width * 0.25;

          const centerChassis = new THREE.Mesh(new THREE.BoxGeometry(centerW, height, 0.12), alumMat);
          centerChassis.castShadow = true;
          panelGroup.add(centerChassis);

          const centerDisplay = new THREE.Mesh(new THREE.PlaneGeometry(centerW - 0.1, height - 0.14), screenMat);
          centerDisplay.position.z = 0.065;
          panelGroup.add(centerDisplay);

          const leftWing = new THREE.Group();
          leftWing.position.set(-centerW / 2, 0, 0);
          leftWing.rotation.y = curveAngle;

          const leftChassis = new THREE.Mesh(new THREE.BoxGeometry(wingW, height, 0.12), alumMat);
          leftChassis.position.set(-wingW / 2, 0, 0);
          leftChassis.castShadow = true;
          leftWing.add(leftChassis);

          const leftDisplay = new THREE.Mesh(new THREE.PlaneGeometry(wingW - 0.08, height - 0.14), screenMat);
          leftDisplay.position.set(-wingW / 2, 0, 0.065);
          leftWing.add(leftDisplay);
          panelGroup.add(leftWing);

          const rightWing = new THREE.Group();
          rightWing.position.set(centerW / 2, 0, 0);
          rightWing.rotation.y = -curveAngle;

          const rightChassis = new THREE.Mesh(new THREE.BoxGeometry(wingW, height, 0.12), alumMat);
          rightChassis.position.set(wingW / 2, 0, 0);
          rightChassis.castShadow = true;
          rightWing.add(rightChassis);

          const rightDisplay = new THREE.Mesh(new THREE.PlaneGeometry(wingW - 0.08, height - 0.14), screenMat);
          rightDisplay.position.set(wingW / 2, 0, 0.065);
          rightWing.add(rightDisplay);
          panelGroup.add(rightWing);
        }

        group.add(panelGroup);
        return group;
      },

      updateMonitors() {
        if (!this.monitorsGroup) return;
        while (this.monitorsGroup.children.length > 0) {
          const c = this.monitorsGroup.children[0];
          this.monitorsGroup.remove(c);
        }

        const preset = this.currentMonitorPreset || 'none';
        if (preset === 'none') {
          this.updateCompatibilityAlert();
          return;
        }

        const screenTex = this.createScreenTexture(
          preset === 'dual27' ? 'DUAL RETINA 27"' : (preset === 'ultrawide34' ? '34" CURVED ULTRAWIDE' : (preset === 'superwide49' ? '49" ODYSSEY SUPERWIDE' : 'STUDIO DISPLAY 27"')),
          this.lightingMode
        );

        if (preset === 'single27') {
          const mon = this.createSingleMonitorUnit(6.1, 3.55, false, 0, screenTex);
          this.monitorsGroup.add(mon);
        } else if (preset === 'dual27') {
          const leftMon = this.createSingleMonitorUnit(6.1, 3.55, false, 0, screenTex);
          leftMon.position.set(-3.1, 0, 0);
          leftMon.rotation.y = 0.13;
          this.monitorsGroup.add(leftMon);

          const rightMon = this.createSingleMonitorUnit(6.1, 3.55, false, 0, screenTex);
          rightMon.position.set(3.1, 0, 0);
          rightMon.rotation.y = -0.13;
          this.monitorsGroup.add(rightMon);
        } else if (preset === 'ultrawide34') {
          const mon = this.createSingleMonitorUnit(8.2, 3.4, true, 0.18, screenTex);
          this.monitorsGroup.add(mon);
        } else if (preset === 'superwide49') {
          const mon = this.createSingleMonitorUnit(11.8, 3.3, true, 0.25, screenTex);
          this.monitorsGroup.add(mon);
        }

        this.updateCompatibilityAlert();
      },

      setMonitorPreset(preset) {
        this.currentMonitorPreset = preset;
        this.updateMonitors();

        if (options.containerId === 'prod3dViewport') {
          document.querySelectorAll('#prod3dMonitorPills .prod-pill').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-mon') === preset);
          });
        }
        if (options.containerId === 'config3dViewport') {
          document.querySelectorAll('#config3dMonitorsBar .btn-3d-mon').forEach(b => {
            b.classList.toggle('active', b.getAttribute('data-mon') === preset);
          });
        }
      },

      updateCompatibilityAlert() {
        const badgeId = (options.containerId === 'prod3dViewport') ? 'prod3dCompatBadge' : 'config3dCompatBadge';
        const textId = (options.containerId === 'prod3dViewport') ? 'prod3dCompatText' : 'config3dCompatText';
        const btnId = (options.containerId === 'prod3dViewport') ? 'prod3dCompatBtn' : 'config3dCompatBtn';

        const badge = document.getElementById(badgeId);
        const text = document.getElementById(textId);
        const btn = document.getElementById(btnId);
        if (!badge || !text) return;

        const preset = this.currentMonitorPreset || 'none';
        const len = Number(this.currentLength) || 85;

        if (preset === 'none') {
          badge.style.display = 'none';
          return;
        }

        if (preset === 'dual27') {
          badge.style.display = 'flex';
          if (len === 85) {
            badge.className = 'config-3d-compat-badge badge-warning';
            text.textContent = '⚠️ Размах 2× 27" — 122 см (свес 18 см с боков). Рекомендуем Focus Station 116 см!';
            if (btn) btn.style.display = 'inline-flex';
          } else {
            badge.className = 'config-3d-compat-badge badge-success';
            text.textContent = '✓ Идеальная геометрия: полка 116 см точно соответствует дуал-сетапу 2× 27".';
            if (btn) btn.style.display = 'none';
          }
        } else if (preset === 'superwide49') {
          badge.style.display = 'flex';
          if (len === 85) {
            badge.className = 'config-3d-compat-badge badge-warning';
            text.textContent = '⚠️ Экран 49" (119 см) шире полки 85 см. Рекомендуем 116 см для устойчивого базирования!';
            if (btn) btn.style.display = 'inline-flex';
          } else {
            badge.className = 'config-3d-compat-badge badge-success';
            text.textContent = '✓ Превосходный масштаб: пропорции 116 см гармоничны с супер-ультравайдом 49".';
            if (btn) btn.style.display = 'none';
          }
        } else if (preset === 'single27' || preset === 'ultrawide34') {
          badge.style.display = 'flex';
          badge.className = 'config-3d-compat-badge badge-success';
          if (len === 85) {
            text.textContent = '✓ Отличная посадка: компактная полка 85 см оставляет максимум свободного места на столе.';
          } else {
            text.textContent = '✓ Просторная посадка: на полке 116 см свободно помещаются колонки, планшет или ноутбук.';
          }
          if (btn) btn.style.display = 'none';
        }
      },

      initOrbitControls(canvas) {
        let isDragging = false;
        let isPinching = false;
        let pinchStartDist = 0;
        let pinchStartRadius = 13.0;
        let prevMouse = { x: 0, y: 0 };
        let spherical = { radius: 13.0, theta: 0.25, phi: 1.15 };
        let velTheta = 0;
        let velPhi = 0;

        const updateCam = () => {
          this.camera.position.x = spherical.radius * Math.sin(spherical.phi) * Math.sin(spherical.theta);
          this.camera.position.y = spherical.radius * Math.cos(spherical.phi);
          this.camera.position.z = spherical.radius * Math.sin(spherical.phi) * Math.cos(spherical.theta);
          this.camera.lookAt(0, 0.7, 0);
        };

        this.orbit = {
          get isDragging() { return isDragging || isPinching; },
          spherical,
          get velTheta() { return velTheta; },
          set velTheta(v) { velTheta = v; },
          get velPhi() { return velPhi; },
          set velPhi(v) { velPhi = v; },
          updateCam
        };

        canvas.addEventListener('mousedown', (e) => {
          isDragging = true;
          this.isUserInteracting = true;
          velTheta = 0;
          velPhi = 0;
          prevMouse = { x: e.clientX, y: e.clientY };
        });

        window.addEventListener('mousemove', (e) => {
          if (!isDragging) return;
          const dx = e.clientX - prevMouse.x;
          const dy = e.clientY - prevMouse.y;
          prevMouse = { x: e.clientX, y: e.clientY };

          velTheta = -dx * 0.006;
          velPhi = -dy * 0.006;
          spherical.theta += velTheta;
          spherical.phi = Math.max(0.35, Math.min(1.45, spherical.phi + velPhi));
          updateCam();
        });

        window.addEventListener('mouseup', () => {
          isDragging = false;
          setTimeout(() => { this.isUserInteracting = false; }, 800);
        });

        canvas.addEventListener('wheel', (e) => {
          e.preventDefault();
          spherical.radius = Math.max(7, Math.min(20, spherical.radius + e.deltaY * 0.012));
          updateCam();
        }, { passive: false });

        canvas.addEventListener('touchstart', (e) => {
          if (e.touches.length === 1) {
            isDragging = true;
            isPinching = false;
            this.isUserInteracting = true;
            velTheta = 0;
            velPhi = 0;
            prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          } else if (e.touches.length === 2) {
            isDragging = false;
            isPinching = true;
            this.isUserInteracting = true;
            velTheta = 0;
            velPhi = 0;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchStartDist = Math.hypot(dx, dy);
            pinchStartRadius = spherical.radius;
          }
        }, { passive: true });

        window.addEventListener('touchmove', (e) => {
          if (isPinching && e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            if (pinchStartDist > 0) {
              const ratio = pinchStartDist / Math.max(10, dist);
              spherical.radius = Math.max(7.0, Math.min(20.0, pinchStartRadius * ratio));
              updateCam();
            }
          } else if (isDragging && e.touches.length === 1) {
            const dx = e.touches[0].clientX - prevMouse.x;
            const dy = e.touches[0].clientY - prevMouse.y;
            prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };

            velTheta = -dx * 0.006;
            velPhi = -dy * 0.006;
            spherical.theta += velTheta;
            spherical.phi = Math.max(0.35, Math.min(1.45, spherical.phi + velPhi));
            updateCam();
          }
        }, { passive: true });

        window.addEventListener('touchend', (e) => {
          if (e.touches.length === 0) {
            isDragging = false;
            isPinching = false;
            setTimeout(() => { this.isUserInteracting = false; }, 800);
          } else if (e.touches.length === 1) {
            isPinching = false;
            isDragging = true;
            prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }
        });

        updateCam();
      },

      updateModel() {
        if (!this.deckMesh) return;

        // 1. Finish texture & material (PBR with normalMap and roughnessMap)
        const textures = getWoodTextures();
        const wood = textures?.[this.currentFinish] || textures?.['finish-oak'];
        if (wood && this.deckMesh.material) {
          this.deckMesh.material.map = wood.diffuse;
          this.deckMesh.material.normalMap = wood.normal || null;
          if (wood.normal) {
            this.deckMesh.material.normalScale = new THREE.Vector2(0.55, 0.55);
          }
          this.deckMesh.material.roughnessMap = wood.roughnessMap || null;
          this.deckMesh.material.roughness = 1.0;
          this.deckMesh.material.metalness = wood.metalness || 0.02;
          this.deckMesh.material.envMapIntensity = 0.95;
          this.deckMesh.material.needsUpdate = true;
        }

        // 2. Length scale
        const scaleX = Number(this.currentLength) === 116 ? 1.36 : 1.0;
        this.deckMesh.scale.x = scaleX;

        if (this.legsGroup) {
          const legOffset = 3.6 * scaleX;
          this.legsGroup.children[0].position.x = -legOffset;
          this.legsGroup.children[1].position.x = legOffset;
          this.corkGroup.children[0].position.x = -legOffset;
          this.corkGroup.children[1].position.x = legOffset;
        }
        if (this.shadowMesh) {
          this.shadowMesh.scale.x = scaleX;
        }

        // Status badge
        if (options.statusBadgeId) {
          const badge = document.getElementById(options.statusBadgeId);
          if (badge) {
            const woodName = this.currentFinish === 'finish-walnut' ? 'Американский орех' : (this.currentFinish === 'finish-black' ? 'Чёрное дерево' : 'Кавказский дуб 22 мм');
            badge.textContent = `Focus Station • ${woodName} • ${this.currentLength} см • Сплав Д16Т • Т-паз 45°`;
          }
        }

        this.updateCompatibilityAlert();
      },

      setFinish(finishId) {
        this.currentFinish = finishId;
        this.updateModel();
      },

      setLength(len) {
        this.currentLength = Number(len);
        this.updateModel();
      },

      toggleExplode() {
        this.isExploded = !this.isExploded;
        return this.isExploded;
      },

      toggleAutoRotate() {
        this.autoRotate = !this.autoRotate;
        return this.autoRotate;
      },

      setLighting(mode) {
        this.lightingMode = mode;
        if (mode === 'cyber') {
          this.lights.ambient.color.setHex(0x1e1b4b);
          this.lights.dir.color.setHex(0x06b6d4);
          this.lights.rim.color.setHex(0xec4899);
          if (this.renderer && typeof THREE.ACESFilmicToneMapping !== 'undefined') {
            this.renderer.toneMappingExposure = 1.18;
          }
        } else if (mode === 'sunset') {
          this.lights.ambient.color.setHex(0x7c2d12);
          this.lights.dir.color.setHex(0xfb923c);
          this.lights.rim.color.setHex(0xfacc15);
          if (this.renderer && typeof THREE.ACESFilmicToneMapping !== 'undefined') {
            this.renderer.toneMappingExposure = 1.15;
          }
        } else {
          // studio
          this.lights.ambient.color.setHex(0xffffff);
          this.lights.dir.color.setHex(0xffffff);
          this.lights.rim.color.setHex(0x60a5fa);
          if (this.renderer && typeof THREE.ACESFilmicToneMapping !== 'undefined') {
            this.renderer.toneMappingExposure = 1.12;
          }
        }
        if (this.monitorsGroup && this.currentMonitorPreset !== 'none') {
          this.updateMonitors();
        }
      }
    };
  }

  // 1. Configurator 3D Studio Instance
  const focusStation3DStudio = create3DSceneController({
    canvasId: 'config3dCanvas',
    containerId: 'config3dViewport',
    autoRotateDefault: false
  });

  // Configurator-specific module sync
  const originalConfigUpdate = focusStation3DStudio.updateModel.bind(focusStation3DStudio);
  focusStation3DStudio.updateModel = function() {
    this.currentFinish = state.config.finishId;
    this.currentLength = state.config.lengthId;
    originalConfigUpdate();

    // Laser Engraved Badge in modal
    if (this.badgeMesh) {
      this.badgeMesh.visible = Boolean(state.config.engravingEnabled);
      if (state.config.engravingEnabled) {
        this.updateBadgeTexture(state.config.engravingText, state.config.engravingFont, state.config.engravingMaterial);
      }
    }

    // Addon modules in modal
    if (this.modulesGroup) {
      const hasAddons = state.config.selectedAddonIds.length > 0;
      const trackWrap = document.getElementById('config3dTrackWrap');
      if (trackWrap) trackWrap.style.display = hasAddons ? 'flex' : 'none';

      this.modulesGroup.children.forEach(child => {
        child.visible = state.config.selectedAddonIds.includes(child.name);
      });
    }
  };

  focusStation3DStudio.setModulePosition = function(pct) {
    const offset = (Number(pct) / 100) * 2.6;
    if (this.modulesGroup) {
      this.modulesGroup.position.x = offset;
    }
  };

  // 2. Production Section 3D Studio Instance (Embedded in Page)
  const production3DStudio = create3DSceneController({
    canvasId: 'production3dCanvas',
    containerId: 'prod3dViewport',
    statusBadgeId: 'prod3dStatusBadge',
    autoRotateDefault: true
  });

  const initProduction3DStudio = () => {
    const container = document.getElementById('prod3dViewport');
    if (!container) return;

    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            obs.disconnect();
            ensureThreeLoaded(() => {
              if (!production3DStudio.isInitialized) {
                production3DStudio.init();
              }
            });
          }
        });
      }, { rootMargin: '600px 0px' });
      observer.observe(container);
    } else {
      ensureThreeLoaded(() => {
        if (!production3DStudio.isInitialized) {
          production3DStudio.init();
        }
      });
    }
  };

  const setProduction3dFinish = (finishId) => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      production3DStudio.setFinish(finishId);
    });
    document.querySelectorAll('#prod3dFinishPills .prod-pill').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-finish') === finishId);
    });
  };

  const setProduction3dLength = (len) => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      production3DStudio.setLength(len);
    });
    document.querySelectorAll('#prod3dLengthPills .prod-pill').forEach(btn => {
      btn.classList.toggle('active', Number(btn.getAttribute('data-len')) === Number(len));
    });
  };

  const setProduction3dLighting = (mode) => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      production3DStudio.setLighting(mode);
    });
    document.querySelectorAll('#prod3dLightPills .prod-pill').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-light') === mode);
    });
  };

  const toggleProduction3dExplode = () => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      const isExp = production3DStudio.toggleExplode();
      const btn = document.getElementById('btnProd3dExplode');
      if (btn) btn.classList.toggle('active', isExp);
      showToast(isExp ? '3D Взрыв-схема: компоненты разнесены' : '3D Сборка Focus Station');
    });
  };

  const toggleProduction3dAutoRotate = () => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      const rotating = production3DStudio.toggleAutoRotate();
      const btn = document.getElementById('btnProd3dAutoRotate');
      if (btn) btn.classList.toggle('active', rotating);
      showToast(rotating ? 'Авто-вращение 360° включено' : 'Авто-вращение остановлено');
    });
  };

  const toggleProduction3dAddon = (addonId) => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      if (!production3DStudio.modulesGroup) return;
      const item = production3DStudio.modulesGroup.getObjectByName(addonId);
      let isVisible = false;
      if (item) {
        item.visible = !item.visible;
        isVisible = item.visible;
      }
      const btn = document.querySelector(`#prod3dAddonPills [data-addon="${addonId}"]`);
      if (btn) btn.classList.toggle('active', isVisible);

      let label = 'Модуль';
      if (addonId === 'addon-laptop-stand-open') label = 'Кронштейн ноутбука';
      else if (addonId === 'addon-headphone-stand') label = 'Стойка наушников';
      else if (addonId === 'addon-phone-dock') label = 'Док-станция для телефона';
      showToast(isVisible ? `✨ ${label} установлен на Т-паз 45°` : `${label} снят с подставки`);
    });
  };

  const setConfigViewMode = (mode) => {
    soundEngine.play('toggle');
    const btn2d = document.getElementById('configView2dBtn');
    const btn3d = document.getElementById('configView3dBtn');
    const wrap2d = document.getElementById('config2dPreviewWrap');
    const wrap3d = document.getElementById('config3dViewport');

    if (mode === '3d') {
      btn2d?.classList.remove('active');
      btn3d?.classList.add('active');
      if (wrap2d) wrap2d.style.display = 'none';
      if (wrap3d) {
        wrap3d.style.display = 'block';
        ensureThreeLoaded(() => {
          focusStation3DStudio.init();
          focusStation3DStudio.start();
        });
      }
    } else {
      btn3d?.classList.remove('active');
      btn2d?.classList.add('active');
      if (wrap3d) wrap3d.style.display = 'none';
      if (wrap2d) wrap2d.style.display = 'block';
      if (typeof focusStation3DStudio !== 'undefined' && focusStation3DStudio.stop) {
        focusStation3DStudio.stop();
      }
    }
  };

  const toggle3dExplode = () => ensureThreeLoaded(() => focusStation3DStudio.toggleExplode());
  const set3dLighting = (mode) => ensureThreeLoaded(() => focusStation3DStudio.setLighting(mode));
  const update3dModulePosition = (val) => ensureThreeLoaded(() => focusStation3DStudio.setModulePosition(val));

  const set3dMonitorPreset = (preset) => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      focusStation3DStudio.setMonitorPreset(preset);
    });
  };

  const setProduction3dMonitorPreset = (preset) => {
    soundEngine.play('click');
    ensureThreeLoaded(() => {
      production3DStudio.setMonitorPreset(preset);
    });
  };

  const switchShelfTo116FromWarning = () => {
    soundEngine.play('snap');
    selectConfigLength('116');
    ensureThreeLoaded(() => {
      focusStation3DStudio.setLength(116);
    });
    showToast('✓ Выбран размер Focus Station 116 см для двух мониторов!', 'success');
  };

  const addConfiguredBundleToCart = () => {
    const finish = GEEKNOOK_DATA.configurator.finishes.find(f => f.id === state.config.finishId);
    const length = GEEKNOOK_DATA.configurator.lengths.find(l => l.id === state.config.lengthId);

    // Add main shelf
    const fontNames = { mono: 'Mono Code', sans: 'Clean Sans', serif: 'Executive Serif' };
    const matNames = { brass: 'Латунь', black: 'Чёрный анод', wood: 'Выжигание' };
    const engravingSuffix = state.config.engravingEnabled 
      ? ` + Шильдик (${matNames[state.config.engravingMaterial] || 'Латунь'}, ${fontNames[state.config.engravingFont] || 'Mono'}) «${state.config.engravingText || 'GEEKNOOK LAB'}»` 
      : '';

    
    // Custom shelf cart key
    const boardId = finish.id === 'oak' ? 'focus-station-oak' : (finish.id === 'black' ? 'focus-station-black' : 'focus-station-walnut');
    const boardOption = `${length.id} см`;
    if (!checkStock([
      { id: boardId, option: boardOption },
      ...state.config.selectedAddonIds.map(id => ({ id }))
    ])) return;
    const mainShelfPrice = (GEEKNOOK_DATA.getVariant(boardId, boardOption)?.price ?? length.priceBase + finish.priceDelta)
      + (state.config.engravingEnabled ? 1200 : 0);
    const boardTitle = `Focus Station ${length.id} (${finish.name})`;
    const shelfKey = `${boardId}_${length.id}_${state.config.engravingEnabled ? `engraved_${state.config.engravingMaterial}_${state.config.engravingFont}` : 'plain'}`;
    const existingShelf = state.cart.find(i => i.cartKey === shelfKey);
    if (existingShelf) {
      existingShelf.quantity += 1;
    } else {
      state.cart.push({
        cartKey: shelfKey,
        id: boardId,
        title: boardTitle,
        option: `${length.id} см (${finish.name})${engravingSuffix}`,
        price: mainShelfPrice,
        image: finish.img,
        quantity: 1
      });
    }

    // Add individual selected modular addons with deduplication
    state.config.selectedAddonIds.forEach(id => {
      const addon = GEEKNOOK_DATA.configurator.addons.find(a => a.id === id);
      if (addon) {
        const cartKey = `custom_${addon.id}`;
        const existing = state.cart.find(i => i.cartKey === cartKey);
        if (existing) {
          existing.quantity += 1;
        } else {
          state.cart.push({
            cartKey,
            id: addon.id,
            title: addon.name,
            option: 'Модуль T-Track',
            price: addon.price,
            image: addon.img,
            quantity: 1
          });
        }
      }
    });

    saveCart();
    triggerBadgeBounce();
    soundEngine.play('cart');
    closeModal('configuratorModal');
    showToast('Индивидуальный комплект добавлен в корзину!', 'success');
    openCartDrawer();
  };

  // --- CHECKOUT PROCESS ---
  const openCheckout = () => {
    if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.preload === 'function') {
      window.geekNookCdekPicker.preload();
    }
    if (state.cart.length === 0) {
      showToast('Корзина пуста', 'error');
      return;
    }

    if (!checkStock()) return;
    dismissToasts();
    closeCartDrawer();
    window.geekNookAnalytics?.trackCheckoutStart?.(state.cart);
    const summaryList = document.getElementById('checkoutItemsSummary');
    const summaryTotal = document.getElementById('checkoutGrandTotalSummary');
    const { sitePercent, promoPercent, grandTotal } = getCartPricing();

    if (summaryList) {
      summaryList.innerHTML = state.cart.map(i => {
        const safeTitle = escapeHTML(i.title);
        const safeQty = Math.max(1, Math.min(99, parseInt(i.quantity, 10) || 1));
        const safeTotal = (Number(i.price) || 0) * safeQty;
        const discountedTotal = discountedUnitPrice(Number(i.price) || 0, sitePercent, promoPercent) * safeQty;
        return `
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:0.875rem;">
            <span style="color:var(--text-muted);">${safeTitle} × ${safeQty}${i.option && i.option !== 'Стандарт' ? `<small class="checkout-item-option">${escapeHTML(i.option)}</small>` : ''}</span>
            <span style="font-weight:600;">
              ${discountedTotal < safeTotal ? `<span style="text-decoration:line-through;color:var(--text-muted);font-size:0.8rem;margin-right:6px;opacity:0.75;">${formatPrice(safeTotal)}</span>` : ''}
              <span>${formatPrice(discountedTotal)}</span>
            </span>
          </div>
        `;
      }).join('');
    }

    if (summaryTotal) summaryTotal.textContent = formatPrice(grandTotal);
    updateCheckoutPromoUI();

    const submitBtn = document.querySelector('#checkoutForm button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = 'Подтвердить заказ';
    }

    modalManager.open('checkoutModal');
  };

  const openCdekMap = () => {
    if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.open === 'function') {
      window.geekNookCdekPicker.open((point) => {
        applySelectedPvz(point);
      });
      return;
    }

    const base = window.GEEKNOOK_CDN_URL || '';
    const cleanBase = base ? (base.endsWith('/') ? base : base + '/') : '';
    const s1 = document.createElement('script');
    s1.src = cleanBase + 'js/data/cdek-popular.js?v=' + Date.now();
    document.head.appendChild(s1);

    const s2 = document.createElement('script');
    s2.src = cleanBase + 'js/modules/cdek-picker.js?v=' + Date.now();
    s2.onload = () => {
      if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.open === 'function') {
        window.geekNookCdekPicker.open((point) => {
          applySelectedPvz(point);
        });
      }
    };
    document.head.appendChild(s2);
  };

  const closeCdekMap = () => {
    if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.close === 'function') {
      window.geekNookCdekPicker.close();
    }
  };

  const applySelectedPvz = (point) => {
    if (!point) return;
    state.selectedPvz = point;

    const addrInput = document.getElementById('checkoutAddressInput') || document.querySelector('#checkoutModal input[name="address"]');
    if (addrInput) {
      addrInput.value = point.fullText || `${point.city}, ${point.address} (ПВЗ СДЭК: ${point.code})`;
    }

    const badge = document.getElementById('checkoutPvzBadge');
    const badgeCode = document.getElementById('checkoutPvzBadgeCode');
    const badgeAddr = document.getElementById('checkoutPvzBadgeAddress');
    if (badge && badgeCode && badgeAddr) {
      badgeCode.textContent = `ПВЗ СДЭК: ${point.code}`;
      badgeAddr.textContent = `${point.city}, ${point.address}`;
      badge.style.display = 'flex';
    }

    const deliverySelect = document.getElementById('checkoutDeliverySelect') || document.querySelector('#checkoutModal select[name="delivery"]');
    if (deliverySelect) {
      deliverySelect.value = 'СДЭК — пункт самовывоза';
    }

    const addrErr = document.getElementById('checkoutAddressError');
    if (addrInput) addrInput.classList.remove('input-error');
    if (addrErr) addrErr.style.display = 'none';

    // Calculate live delivery cost & timeline
    calculateCdekDelivery(point.city, point.code);

    showToast(`✓ Выбран ПВЗ СДЭК: ${point.code} (${point.city})`, 'success');
  };

  const clearSelectedPvz = () => {
    state.selectedPvz = null;
    state.cdekDelivery = {
      calculated: false,
      calculating: false,
      cost: 490,
      periodMin: 1,
      periodMax: 3,
      daysText: '',
      city: ''
    };
    const addrInput = document.getElementById('checkoutAddressInput') || document.querySelector('#checkoutModal input[name="address"]');
    if (addrInput) addrInput.value = '';
    const badge = document.getElementById('checkoutPvzBadge');
    if (badge) badge.style.display = 'none';
    const badgeCalc = document.getElementById('checkoutPvzBadgeCalc');
    if (badgeCalc) badgeCalc.textContent = '';
    updateCheckoutPromoUI();
  };

  const handleDeliveryChange = (val) => {
    if (val === 'СДЭК — пункт самовывоза' && !state.selectedPvz) {
      showToast('Нажмите «Выбрать ПВЗ на карте» для удобного выбора', 'info');
    }
  };

  const handleCheckoutSubmit = withActionLock(async (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.dataset.tildaDispatched !== 'true' && !checkStock()) return;
    const isTildaSubmitting = form.dataset.tildaSubmitting === '1';
    if (!isTildaSubmitting && form.querySelector('button[type="submit"]')?.disabled) return;
    const formData = new FormData(form);

    const nameInput = form.querySelector('input[name="name"]');
    const phoneInput = form.querySelector('input[name="phone"]');
    const emailInput = form.querySelector('input[name="email"]');
    const addressInput = form.querySelector('input[name="address"]');
    const nameErrEl = document.getElementById('checkoutNameError');
    const phoneErrEl = document.getElementById('checkoutPhoneError');
    const emailErrEl = document.getElementById('checkoutEmailError');
    const addressErrEl = document.getElementById('checkoutAddressError');

    if (nameInput) nameInput.classList.remove('input-error');
    if (phoneInput) phoneInput.classList.remove('input-error');
    if (emailInput) emailInput.classList.remove('input-error');
    if (addressInput) addressInput.classList.remove('input-error');
    if (nameErrEl) nameErrEl.style.display = 'none';
    if (phoneErrEl) phoneErrEl.style.display = 'none';
    if (emailErrEl) emailErrEl.style.display = 'none';
    if (addressErrEl) addressErrEl.style.display = 'none';

    // 0. 152-FZ Personal Data Consent Validation
    const consentInput = document.getElementById('checkoutConsentCheckbox');
    const consentErrEl = document.getElementById('checkoutConsentError');
    if (consentErrEl) consentErrEl.style.display = 'none';

    if (consentInput && !consentInput.checked) {
      if (consentErrEl) {
        consentErrEl.textContent = 'Пожалуйста, подтвердите согласие на обработку персональных данных (152-ФЗ)';
        consentErrEl.style.display = 'block';
      }
      consentInput.focus();
      showToast('Подтвердите согласие на обработку персональных данных', 'error');
      return;
    }

    // 1. Full Name Validation (First Name & Last Name, at least 2 words)
    const rawName = (formData.get('name') || '').trim();
    const nameWords = rawName.split(/\s+/).filter(w => w.length >= 2);
    if (nameWords.length < 2) {
      if (nameInput) {
        nameInput.classList.add('input-error');
        nameInput.focus();
      }
      if (nameErrEl) {
        nameErrEl.textContent = 'Пожалуйста, укажите Имя и Фамилию для получения в СДЭК';
        nameErrEl.style.display = 'block';
      }
      showToast('Укажите Имя и Фамилию для получения в СДЭК', 'error');
      return;
    }

    // 2. Full Phone Validation (10 digits after +7 / 8)
    const rawPhone = (formData.get('phone') || '').trim();
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const phoneDigits = (digitsOnly.startsWith('7') || digitsOnly.startsWith('8')) ? digitsOnly.slice(1) : digitsOnly;
    if (phoneDigits.length !== 10) {
      if (phoneInput) {
        phoneInput.classList.add('input-error');
        phoneInput.focus();
      }
      if (phoneErrEl) {
        phoneErrEl.textContent = 'Введите полный номер телефона: +7 (XXX) XXX-XX-XX';
        phoneErrEl.style.display = 'block';
      }
      showToast('Введите полный номер телефона (10 цифр)', 'error');
      return;
    }

    // 3. Email Validation
    const rawEmail = (formData.get('email') || '').trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || !emailRegex.test(rawEmail)) {
      if (emailInput) {
        emailInput.classList.add('input-error');
        emailInput.focus();
      }
      if (emailErrEl) {
        emailErrEl.textContent = 'Пожалуйста, укажите корректный email (например, name@example.com)';
        emailErrEl.style.display = 'block';
      }
      showToast('Укажите корректный email для отправки чека', 'error');
      return;
    }

    // 4. CDEK PVZ Validation
    const rawAddress = (formData.get('address') || '').trim();
    if (!rawAddress && !state.selectedPvz) {
      if (addressInput) {
        addressInput.classList.add('input-error');
        addressInput.focus();
      }
      if (addressErrEl) {
        addressErrEl.textContent = 'Пожалуйста, выберите пункт выдачи СДЭК на карте или укажите код ПВЗ';
        addressErrEl.style.display = 'block';
      }
      showToast('Выберите пункт выдачи СДЭК для доставки', 'error');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span style="display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:8px;vertical-align:middle;"></span><span>Оформляем заказ...</span>';
    }

    const safeName = escapeHTML(rawName || 'Покупатель');
    const safePhone = escapeHTML(rawPhone || '');
    const safeAddress = escapeHTML(formData.get('address') || 'Самовывоз');
    const safeDelivery = escapeHTML(formData.get('delivery') || 'СДЭК');
    const safePayment = escapeHTML(formData.get('payment') || 'При получении');

    const { sitePercent, promoPercent, activePromo, subtotal, discountAmount, grandTotal } = getCartPricing();
    const orderNumber = form.dataset.orderNumber || ('GN-' + Math.floor(100000 + Math.random() * 900000));
    const isFreeShipping = true;
    const shippingCost = 0;

    const detailsEl = document.getElementById('successOrderDetails');
    if (detailsEl) {
      const promoInfoHtml = discountAmount > 0
        ? `<div style="margin-bottom:8px;color:#10b981;"><strong>Скидка (${activePromo ? describeCartPromotion(sitePercent, promoPercent, activePromo, discountAmount) : `−${sitePercent}%`}):</strong> -${formatPrice(discountAmount)}</div>`
        : '';

      const pvzInfoHtml = state.selectedPvz
        ? `<div style="margin-bottom:8px;color:#60a5fa;"><strong>Пункт выдачи СДЭК:</strong> [${escapeHTML(state.selectedPvz.code)}] ${escapeHTML(state.selectedPvz.address)} (${escapeHTML(state.selectedPvz.city)})</div>`
        : '';

      const deliveryInfoHtml = `<div style="margin-bottom:8px;"><strong>Доставка${state.cdekDelivery?.estimated && !isFreeShipping ? ' (предварительно)' : ''}:</strong> ${isFreeShipping ? '<span style="color:#10b981;">0 ₽ (Бесплатно)</span>' : formatPrice(shippingCost)} ${state.cdekDelivery && state.cdekDelivery.daysText ? `(Срок: ${state.cdekDelivery.daysText})` : ''}</div>`;

      detailsEl.innerHTML = `
        <div style="margin-bottom:8px;"><strong>Номер заказа:</strong> #${orderNumber}</div>
        <div style="margin-bottom:8px;"><strong>Получатель:</strong> ${safeName} (${safePhone})</div>
        <div style="margin-bottom:8px;"><strong>Адрес доставки:</strong> ${safeAddress}</div>
        ${pvzInfoHtml}
        ${deliveryInfoHtml}
        <div style="margin-bottom:8px;"><strong>Способ оплаты:</strong> ${safePayment}</div>
        ${promoInfoHtml}
        <div style="margin-top:12px;padding-top:12px;border-top:1px dashed var(--border);font-weight:800;font-size:1.1rem;color:var(--primary);">
          Сумма к оплате: ${formatPrice(grandTotal)}
        </div>
      `;
    }

    // Prepare full Cart Order Payload for all notification channels
    const formattedPhone = `+7 (${phoneDigits.slice(0, 3)}) ${phoneDigits.slice(3, 6)}-${phoneDigits.slice(6, 8)}-${phoneDigits.slice(8, 10)}`;

    const itemsList = state.cart.map((item, idx) => {
      const optStr = item.option && item.option !== 'Стандарт' ? ` (${item.option})` : '';
      const qty = parseInt(item.quantity, 10) || 1;
      const unitPrice = Number(item.price) || 0;
      const itemTotal = unitPrice * qty;
      return `${idx + 1}. ${item.title}${optStr} × ${qty} шт. = ${formatPrice(itemTotal)}`;
    });

    const cartOrderPayload = {
      type: 'cart',
      order_number: orderNumber,
      name: rawName,
      phone: formattedPhone,
      email: rawEmail,
      address: rawAddress || (state.selectedPvz ? `[${state.selectedPvz.code}] ${state.selectedPvz.address}` : 'Самовывоз'),
      pvz: state.selectedPvz ? {
        code: state.selectedPvz.code,
        address: state.selectedPvz.address,
        city: state.selectedPvz.city
      } : null,
      delivery: safeDelivery,
      payment: safePayment,
      items: state.cart.map(i => ({
        id: i.id,
        title: i.title,
        option: i.option || 'Стандарт',
        price: Number(i.price) || 0,
        quantity: parseInt(i.quantity, 10) || 1
      })),
      items_summary: itemsList.join('\n'),
      subtotal: subtotal,
      discount_percent: sitePercent,
      promo_discount_percent: promoPercent,
      discount_amount: discountAmount,
      shipping_cost: shippingCost,
      is_free_shipping: isFreeShipping,
      grand_total: grandTotal,
      promo_code: activePromo || '',
      utm: getCapturedUtm(),
      tildaDispatched: form.dataset.tildaDispatched === 'true',
      timestamp: new Date().toISOString()
    };

    // Dispatch the order and record analytics only after acknowledgement.
    // Dispatch the cart order to all channels (Telegram, Email, LocalStorage)
    try {
      const receipt = await dispatchUnifiedOrder(cartOrderPayload);
      displayStockStatus(receipt);
    } catch(err) {
      console.warn('[GeekNook] dispatchCartOrder error:', err);
      showToast(err?.isStockError ? err.message : 'Не удалось отправить заказ. Проверьте соединение и попробуйте ещё раз.', 'error');
      if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = originalBtnText; }
      return;
    } finally {
      delete form.dataset.tildaSubmitting;
    }

    delete form.dataset.orderNumber;
    delete form.dataset.tildaDispatched;

    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackOrderSubmit === 'function') {
      window.geekNookAnalytics.trackOrderSubmit(orderNumber, grandTotal, cartOrderPayload.items, safeDelivery, safePayment);
    }

    // Close checkout after the notification service acknowledges the order.
    modalManager.close('checkoutModal');
    modalManager.open('successModal');

    if (!cartOrderPayload.tildaDispatched) clearSubmittedCart();
    if (submitBtn) { submitBtn.disabled = false; submitBtn.innerHTML = originalBtnText; }

  }, 400);

  // --- LIGHTBOX GALLERY ---
  const openLightbox = (src, caption = '') => {
    const modal = document.getElementById('lightboxModal');
    const img = document.getElementById('lightboxImg');
    const captionEl = document.getElementById('lightboxCaption');
    if (!modal || !img) return;

    let finalSrc = src || '';
    if (typeof window.getGeekNookAssetUrl === 'function') {
      finalSrc = window.getGeekNookAssetUrl(finalSrc);
    } else if (finalSrc && (finalSrc.startsWith('images/') || finalSrc.startsWith('./images/')) && !finalSrc.startsWith('http') && window.GEEKNOOK_CDN_URL) {
      finalSrc = window.GEEKNOOK_CDN_URL + finalSrc.replace(/^\.?\//, '');
    }

    img.src = finalSrc;
    if (captionEl) captionEl.textContent = escapeHTML(caption);

    modalManager.open('lightboxModal');
  };

  // --- JOURNAL ARTICLE READER ---
  const openArticle = (articleId) => {
    const article = GEEKNOOK_DATA?.articles?.find(a => a.id === articleId);
    if (!article) return;

    const content = document.getElementById('articleModalContent');
    if (!content) return;

    content.innerHTML = `
      <div style="padding:clamp(24px, 4vw, 48px);max-width:860px;margin:0 auto;">
        <div style="font-size:0.8125rem;color:var(--primary);font-weight:700;margin-bottom:8px;font-family:var(--font-mono);letter-spacing:0.06em;">ЖУРНАЛ GEEKNOOK • ${escapeHTML(article.readTime)}</div>
        <h2 style="font-size:clamp(1.6rem,2.8vw,2.4rem);font-weight:900;margin-bottom:18px;line-height:1.25;letter-spacing:-0.02em;">${escapeHTML(article.title)}</h2>
        <img src="${article.image}" alt="${escapeHTML(article.title)}" onerror="this.onerror=null;this.src='images/tild6138-3463-4138-b133-323262633039__2.jpg'" style="border-radius:12px;margin:20px 0;width:100%;max-height:420px;object-fit:cover;box-shadow:0 12px 32px rgba(0,0,0,0.08);" />
        <div style="font-size:1.05rem;line-height:1.8;color:var(--text-main);">
          ${article.content}
        </div>
      </div>
    `;

    modalManager.open('articleModal');
  };

  const openModal = (modalId) => {
    modalManager.open(modalId);
  };

  const closeModal = (modalId) => {
    modalManager.close(modalId);
  };

  // --- FAQ ACCORDION ---
  const renderFAQ = () => {
    const list = document.getElementById('faqAccordionList');
    if (!list || !GEEKNOOK_DATA.faq) return;
    list.innerHTML = GEEKNOOK_DATA.faq.map((item, idx) => `
      <div class="faq-accordion-item ${idx === 0 ? 'active' : ''}" id="faqItem_${idx}">
        <button class="faq-question" onclick="window.geekNookApp.toggleFAQ(${idx})" aria-expanded="${idx === 0 ? 'true' : 'false'}">
          <span>${item.q}</span>
          <span class="faq-icon">+</span>
        </button>
        <div class="faq-answer">
          <p>${item.a}</p>
        </div>
      </div>
    `).join('');
  };

  const toggleFAQ = (idx) => {
    const item = document.getElementById(`faqItem_${idx}`);
    if (!item) return;
    const isCurrentlyActive = item.classList.contains('active');
    document.querySelectorAll('.faq-accordion-item').forEach(el => {
      el.classList.remove('active');
      const btn = el.querySelector('.faq-question');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    });
    if (!isCurrentlyActive) {
      item.classList.add('active');
      const btn = item.querySelector('.faq-question');
      if (btn) btn.setAttribute('aria-expanded', 'true');
    }
  };

  // --- 1-CLICK QUICK BUY ---
  const resolveQuickBuyBasePrice = (product, chosenOption) => {
    let basePrice = Number(product?.price) || 19999;
    if (chosenOption && chosenOption !== 'Стандарт') {
      if (product?.skus?.[chosenOption]?.price) {
        basePrice = Number(product.skus[chosenOption].price) || basePrice;
      } else if (product?.optionPrices?.[chosenOption]) {
        basePrice = Number(product.optionPrices[chosenOption]) || basePrice;
      }
    }
    return basePrice;
  };

  const renderQuickBuySummary = (product, chosenOption, promoMeta = null) => {
    const summaryEl = document.getElementById('quickBuyProductSummary');
    if (!summaryEl || !product) return;
    summaryEl.setAttribute('data-prod-id', product.id);
    summaryEl.setAttribute('data-prod-opt', chosenOption);
    const safeTitle = escapeHTML(product.title);
    const safeOpt = escapeHTML(chosenOption !== 'Стандарт' ? `(${chosenOption})` : '');
    const basePrice = resolveQuickBuyBasePrice(product, chosenOption);
    const sitePct = Number(state.siteDiscountPercent) || 0;
    const minSub = Number(promoMeta?.minSubtotal) || 0;
    const promoUnmet = Boolean(promoMeta && minSub > 0 && basePrice < minSub);
    const promoPct = (promoMeta && !promoUnmet) ? (Number(promoMeta.discount) || 0) : 0;
    const discountedPrice = discountedUnitPrice(basePrice, sitePct, promoPct);
    const badgeLabel = GEEKNOOK_DATA?.formatDiscountBadge
      ? GEEKNOOK_DATA.formatDiscountBadge(sitePct, promoPct)
      : (promoPct > 0 ? `−${promoPct}%` : (sitePct > 0 ? `−${sitePct}%` : ''));
    const hasDiscount = discountedPrice < basePrice;

    summaryEl.innerHTML = `
      <img class="quick-buy-prod-img" src="${toAssetUrl(product.images && product.images[0])}" alt="${safeTitle}" onerror="this.onerror=null;this.src=toAssetUrl('images/tild6138-3463-4138-b133-323262633039__2.jpg')" />
      <div>
        <div class="quick-buy-prod-title">${safeTitle} ${safeOpt}</div>
        <div class="quick-buy-prod-price" style="display:flex;align-items:center;gap:8px;margin-top:4px;flex-wrap:wrap;">
          ${hasDiscount ? `<span style="text-decoration:line-through;color:var(--text-muted);font-size:0.9rem;opacity:0.75;">${formatPrice(basePrice)}</span>` : ''}
          <span style="color:var(--text-main);font-weight:800;">${formatPrice(discountedPrice)}</span>
          ${hasDiscount && badgeLabel ? `<span class="cart-item-discount-badge" style="background:rgba(16,185,129,0.15);color:#10b981;font-size:0.75rem;padding:2px 6px;border-radius:4px;font-weight:700;">${badgeLabel}</span>` : ''}
        </div>
      </div>
    `;

    const qbStatus = document.getElementById('quickBuyPromoStatus');
    if (qbStatus) {
      if (promoUnmet) {
        qbStatus.textContent = `Промокод ${promoMeta.code} (−${promoMeta.discount}%) действует от ${formatPrice(minSub)}.`;
        qbStatus.className = 'promo-status-msg';
        qbStatus.style.display = 'block';
      } else if (promoMeta && promoPct > 0) {
        qbStatus.textContent = `✓ Промокод ${promoMeta.code} (−${promoPct}%) применён`;
        qbStatus.className = 'promo-status-msg is-success';
        qbStatus.style.display = 'block';
      } else {
        qbStatus.style.display = 'none';
        qbStatus.textContent = '';
      }
    }
  };

  const applyQuickBuyPromo = async () => {
    const product = state.quickBuyProduct;
    const option = state.quickBuyProductOption || 'Стандарт';
    const basePrice = resolveQuickBuyBasePrice(product, option);
    const input = document.getElementById('quickBuyPromo');
    const code = input ? input.value.trim().toUpperCase() : '';
    const qbStatus = document.getElementById('quickBuyPromoStatus');

    if (!code) {
      state.quickBuyPromoData = null;
      renderQuickBuySummary(product, option, null);
      if (qbStatus) { qbStatus.style.display = 'none'; qbStatus.textContent = ''; }
      return false;
    }

    let resolved = null;
    if (PROMO_CODES[code]) {
      const p = PROMO_CODES[code];
      const minSub = Number(p.minSubtotal) || 0;
      if (minSub > 0 && basePrice < minSub) {
        const msg = `Промокод ${code} действует от ${formatPrice(minSub)}`;
        if (qbStatus) { qbStatus.textContent = msg; qbStatus.className = 'promo-status-msg is-error'; qbStatus.style.display = 'block'; }
        showToast(msg, 'error');
        return false;
      }
      resolved = { code, discount: p.discount, label: p.label || `${code} (−${p.discount}%)`, minSubtotal: minSub, source: 'local' };
    } else if (typeof GEEKNOOK_DATA?.stock?.validatePromo === 'function') {
      const res = await GEEKNOOK_DATA.stock.validatePromo(code, basePrice);
      if (res && res.ok) {
        resolved = { code: res.code, discount: res.discountPct, label: res.label, minSubtotal: Number(res.minSubtotal) || 0, source: 'server' };
      } else {
        const errMsg = res?.error || 'Неверный промокод';
        state.quickBuyPromoData = null;
        renderQuickBuySummary(product, option, null);
        if (qbStatus) { qbStatus.textContent = errMsg; qbStatus.className = 'promo-status-msg is-error'; qbStatus.style.display = 'block'; }
        showToast(errMsg, 'error');
        return false;
      }
    }

    if (!resolved) {
      state.quickBuyPromoData = null;
      if (qbStatus) { qbStatus.textContent = 'Неверный промокод'; qbStatus.className = 'promo-status-msg is-error'; qbStatus.style.display = 'block'; }
      showToast('Неверный промокод', 'error');
      return false;
    }

    state.quickBuyPromoData = resolved;
    renderQuickBuySummary(product, option, resolved);
    showToast(`Промокод ${resolved.code} (−${resolved.discount}%) применён`, 'success');
    return true;
  };

  const openQuickBuy = (productId) => {
    if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.preload === 'function') {
      window.geekNookCdekPicker.preload();
    }
    const product = GEEKNOOK_DATA?.allProducts?.find(p => p.id === productId);
    if (!product) return;
    state.quickBuyProduct = product;

    // Check if quick view is open and has an active option
    const qvModal = document.getElementById('quickViewModal');
    let chosenOption = 'Стандарт';
    if (qvModal && qvModal.classList.contains('active')) {
      const activeChip = qvModal.querySelector('.option-chip.active');
      if (activeChip) chosenOption = activeChip.getAttribute('data-val') || 'Стандарт';
      modalManager.close('quickViewModal');
    }
    state.quickBuyProductOption = resolveOptionForProduct(product, chosenOption);
    chosenOption = state.quickBuyProductOption;
    if (!checkQuickBuyStock()) return;

    const activePromoMeta = getActivePromoData();
    state.quickBuyPromoData = activePromoMeta;
    renderQuickBuySummary(product, chosenOption, activePromoMeta);

    const qPromoInput = document.getElementById('quickBuyPromo');
    if (qPromoInput) {
      qPromoInput.value = activePromoMeta ? activePromoMeta.code : '';
    }

    const qbSubmitBtn = document.querySelector('#quickBuyModal button[type="submit"]');
    if (qbSubmitBtn) {
      qbSubmitBtn.disabled = false;
      qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик';
    }

    modalManager.open('quickBuyModal');
  };

  const getProductMeta = (prodId, optionStr = '') => {
    const allProds = (typeof GEEKNOOK_DATA !== 'undefined' && Array.isArray(GEEKNOOK_DATA?.allProducts))
      ? GEEKNOOK_DATA.allProducts
      : (window.geekNookApp?.GEEKNOOK_DATA?.allProducts || []);
    const found = allProds.find(p => p.id === prodId);
    if (!found) {
      return { sku: 'GN-ACC-002', part: '202404210', barcode: '460042888815' };
    }

    const variant = GEEKNOOK_DATA?.getVariant ? GEEKNOOK_DATA.getVariant(prodId, optionStr) : null;
    if (variant && variant !== found && variant.part) {
      return {
        sku: variant.sku || found.sku || 'GN-ACC-002',
        part: variant.part,
        barcode: variant.barcode || found.barcode || '460042888815'
      };
    }

    const opt = String(optionStr || '').toLowerCase();
    const is116 = opt.includes('116');

    let artStr = '';
    let barcodeStr = '';

    if (is116 && found.specs?.['Артикул (116 см)']) {
      artStr = found.specs['Артикул (116 см)'];
      barcodeStr = found.specs['Штрихкод (116 см)'] || '';
    } else if (found.specs?.['Артикул (85 см)']) {
      artStr = found.specs['Артикул (85 см)'];
      barcodeStr = found.specs['Штрихкод (85 см)'] || '';
    } else if (found.specs?.['Артикул']) {
      artStr = found.specs['Артикул'];
      barcodeStr = found.specs['Штрихкод (EAN13)'] || found.barcode || '';
    }

    let part = found.part || (artStr ? artStr.split(' ')[0] : '202404210');
    let sku = found.sku;
    if (!sku && artStr) {
      const matchSku = artStr.match(/SKU\s+([A-Z0-9_-]+)/i);
      if (matchSku) sku = matchSku[1];
    }
    if (!sku) sku = 'GN-ACC-002';
    if (!barcodeStr) barcodeStr = found.barcode || '460042888815';

    return { sku, part, barcode: barcodeStr };
  };

  const formatOrderStandardMessage = (orderPayload) => {
    const isQuickBuy = orderPayload.type === 'quick_buy';

    const orderNumberStr = String(orderPayload.order_number || '');

    // 2. Items list formatted strictly as:
    // 1. Gamepad Stand: 2990 (1 x 2990) GN-ACC-002, Артикул: 202404212, Штрихкод: 460042888815, SKU: GN-ACC-002
    let itemsText = '';
    let totalPayment = 0;

    if (isQuickBuy) {
      const meta = getProductMeta(orderPayload.product_id, orderPayload.product_option);
      const optStr = (orderPayload.product_option && orderPayload.product_option !== 'Стандарт') ? ` (${orderPayload.product_option})` : '';
      const unitPrice = Number(orderPayload.price) || 2990;
      totalPayment = unitPrice;
      itemsText = `1. ${orderPayload.product_title || 'Gamepad Stand'}${optStr}: ${unitPrice} (1 x ${unitPrice}) ${meta.sku}, Артикул: ${meta.part}, Штрихкод: ${meta.barcode}, SKU: ${meta.sku}`;
    } else {
      const items = (Array.isArray(orderPayload.items) && orderPayload.items.length > 0)
        ? orderPayload.items
        : [{ id: 'gamepad-stand', title: 'Gamepad Stand', price: 2990, quantity: 1 }];

      totalPayment = Number(orderPayload.grand_total) || items.reduce((s, i) => s + (Number(i.price) || 0) * (parseInt(i.quantity, 10) || 1), 0);
      itemsText = items.map((item, idx) => {
        const meta = getProductMeta(item.id, item.option);
        const optStr = (item.option && item.option !== 'Стандарт') ? ` (${item.option})` : '';
        const qty = parseInt(item.quantity, 10) || 1;
        const uPrice = Number(item.price) || 0;
        const lineTotal = uPrice * qty;
        return `${idx + 1}. ${item.title || 'Товар'}${optStr}: ${lineTotal} (${qty} x ${uPrice}) ${meta.sku}, Артикул: ${meta.part}, Штрихкод: ${meta.barcode}, SKU: ${meta.sku}`;
      }).join('\n');
    }

    // 3. Customer Info
    const cleanName = (orderPayload.name || '').trim();
    const cleanEmail = (orderPayload.email || '').trim();

    // Phone format: e.g. +70000000000 (clean digits without spaces/dashes)
    const rawPhoneDigits = String(orderPayload.phone || '').replace(/\D/g, '');
    const cleanPhone = (rawPhoneDigits.startsWith('7') || rawPhoneDigits.startsWith('8'))
      ? '+7' + rawPhoneDigits.slice(1)
      : (rawPhoneDigits.length ? '+' + rawPhoneDigits : '+70000000000');

    // CDEK PVZ Code
    let pvzCode = orderPayload.pvz?.code || '';
    if (!pvzCode && orderPayload.address) {
      const m = orderPayload.address.match(/\[([A-Z0-9_-]+)\]/i);
      pvzCode = m ? m[1] : orderPayload.address;
    }
    if (!pvzCode) pvzCode = 'Уточняется';

    // Lead code & Block code
    let leadPart = String(Math.floor(1000000000 + Math.random() * 9000000000));
    const leadCode = `10075109:${leadPart}`;
    const blockCode = 'rec3929429901';
    const formType = isQuickBuy ? 'QuickBuy' : 'Cart';
    const pageUrl = 'https://geeknook.ru/#boards';

    return {
      orderNumberStr,
      itemsText,
      totalPayment,
      cleanName,
      cleanEmail,
      cleanPhone,
      pvzCode,
      leadCode,
      blockCode,
      formType,
      pageUrl
    };
  };

  function clearSubmittedCart() {
    state.cart = [];
    state.promoDiscountPercent = 0;
    state.activePromoCode = '';
    state.activePromoData = null;
    safeStorage.removeItem('geeknook_promo');
    safeStorage.removeItem('geeknook_promo_meta');
    clearSelectedPvz();
    saveCart();
  }

  function recentOrders() {
    try {
      const rows = JSON.parse(safeStorage.getItem('geeknook_orders_history') || '[]');
      return Array.isArray(rows) ? rows.filter(row => row && typeof row.order_number === 'string') : [];
    } catch (_) { return []; }
  }

  function updateOrderReceipt(number, changes) {
    const rows = recentOrders();
    const previous = rows.find(row => row.order_number === number);
    const receipt = { timestamp: new Date().toISOString(), ...previous, ...changes, order_number: number };
    const next = rows.filter(row => row.order_number !== number).concat(receipt);
    safeStorage.setItem('geeknook_orders_history', JSON.stringify(next.slice(-10)));
    return receipt;
  }

  function displayStockStatus(receipt) {
    const modal = document.getElementById('successModal');
    if (!modal) return;
    const pending = receipt?.stockStatus === 'pending';
    const heading = modal.querySelector('h2');
    const description = modal.querySelector('.modal-card > p');
    if (heading) heading.textContent = pending ? 'Заказ получен' : 'Заказ успешно оформлен!';
    if (description) description.textContent = pending
      ? 'Проверяем наличие. Номер и статус сохранены в корзине. Менеджер уточнит детали.'
      : 'Менеджер проверит состав заказа и свяжется с вами для подтверждения.';
  }

  function refreshOrderReceipts() {
    const host = document.getElementById('cartScrollableBody');
    if (!host) return;
    const receipts = recentOrders().filter(row => row.tildaAccepted).slice(-5).reverse();
    if (!receipts.length) return;
    let list = document.getElementById('cartOrderReceipts');
    if (!list) {
      list = document.createElement('div');
      list.id = 'cartOrderReceipts';
      list.setAttribute('aria-live', 'polite');
      host.prepend(list);
    }
    list.replaceChildren();
    for (const receipt of receipts) {
      const line = document.createElement('p');
      line.textContent = `Заказ №${receipt.order_number} · ${receipt.stockStatus === 'pending' ? 'Проверяем наличие' : 'Наличие подтверждено'}`;
      list.append(line);
      if (receipt.stockStatus !== 'pending') continue;
      GEEKNOOK_DATA.stock.hasOrderReceipt(receipt.order_number).then(confirmed => {
        if (!confirmed) return;
        updateOrderReceipt(receipt.order_number, { stockStatus: 'confirmed' });
        line.textContent = `Заказ №${receipt.order_number} · Наличие подтверждено`;
      });
    }
  }

  const dispatchUnifiedOrder = async (orderPayload) => {
    const isQuickBuy = orderPayload.type === 'quick_buy';
    const recipientEmail = (typeof window !== 'undefined' && window.GEEKNOOK_FORMSUBMIT_EMAIL) || 'sergeykozlov20066@mail.ru';
    const tildaDispatched = Boolean(orderPayload.tildaDispatched);
    const stockAlreadyCommitted = Boolean(orderPayload.stockCommitted);

    const itemsForStock = isQuickBuy
      ? (orderPayload.product_id ? [{ id: orderPayload.product_id, option: orderPayload.product_option || 'Стандарт', quantity: 1 }] : [])
      : (Array.isArray(orderPayload.items) ? orderPayload.items : []);

    if (!tildaDispatched && !stockAlreadyCommitted && GEEKNOOK_DATA?.stock?.checkAvailability && itemsForStock.length > 0) {
      const availability = await GEEKNOOK_DATA.stock.checkAvailability(itemsForStock, [], false);
      if (!availability.ok) {
        refreshCatalogStockUI();
        const err = new Error(availability.error || 'Недостаточно товара на складе');
        err.isStockError = true;
        throw err;
      }
    }

    const std = formatOrderStandardMessage(orderPayload);

    // Anti-Bot Honeypot trap check
    const honeyVal = (document.getElementById('quickBuyHoneypot')?.value || document.getElementById('checkoutHoneypot')?.value || '').trim();
    if (honeyVal) {
      console.warn('[GeekNook Security] Automated bot detected via honeypot trap, dropping spam submission.');
      return;
    }

    // Secondary FormSubmit notification: awaited only in standalone mode; non-blocking with 3s timeout on Tilda
    const emailPayload = {
      _subject: `Заказ №${std.orderNumberStr}`,
      _template: 'box',
      _captcha: 'false',
      _honey: '',
      _autoresponse: 'false',
      'Заказ': `Заказ №${std.orderNumberStr}`,
      'Товары': std.itemsText,
      'Сумма платежа': `${std.totalPayment} RUB`,
      'Платежная система': orderPayload.payment || 'Уточнить при звонке',
      'Name': std.cleanName,
      'Email': std.cleanEmail,
      'Phone': std.cleanPhone,
      'Код_ПВЗ_СДЭК': std.pvzCode,
      'Код заявки': std.leadCode,
      'Код блока': std.blockCode,
      'Форма': std.formType,
      'URL': std.pageUrl
    };

    const sendFormSubmit = async (timeoutMs) => {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timerId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const response = await fetch(`https://formsubmit.co/ajax/${recipientEmail}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(emailPayload),
          keepalive: true,
          signal: controller ? controller.signal : undefined
        });
        const result = await response.json();
        if (!response.ok || (result.success !== true && result.success !== 'true')) {
          throw new Error('Order delivery was not acknowledged');
        }
        return true;
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    };

    const orderSummary = {
      type: isQuickBuy ? 'quick_buy' : 'cart',
      items_count: isQuickBuy ? 1 : itemsForStock.length,
      amount: isQuickBuy ? orderPayload.price : orderPayload.grand_total,
      promo_code: orderPayload.promo_code || ''
    };
    let emailAck = false;
    if (tildaDispatched) {
      const existing = recentOrders().find(row => row.order_number === std.orderNumberStr && row.tildaAccepted);
      if (existing) return existing;
      updateOrderReceipt(std.orderNumberStr, { ...orderSummary, tildaAccepted: true, stockStatus: 'pending', backupStatus: 'sending' });
      if (!isQuickBuy) clearSubmittedCart();
      const recordBackup = status => {
        updateOrderReceipt(std.orderNumberStr, { backupStatus: status });
        trackGoal('ORDER_BACKUP_RESULT', { status });
      };
      sendFormSubmit(3000).then(() => recordBackup('acknowledged'), () => recordBackup('unconfirmed'));
    } else {
      try {
        emailAck = await sendFormSubmit(8000);
      } catch (e) {
        throw new Error('Order delivery failed', { cause: e });
      }
      if (!emailAck) {
        throw new Error('Order delivery failed');
      }
    }

    // Deduct stock after delivery acknowledgement (idempotent if already committed)
    if (!stockAlreadyCommitted && GEEKNOOK_DATA?.stock?.commitOrder && itemsForStock.length > 0) {
      let commitRes;
      try {
        commitRes = await GEEKNOOK_DATA.stock.commitOrder(std.orderNumberStr, itemsForStock, orderPayload.type || 'cart');
      } catch (error) {
        if (!tildaDispatched) throw error;
        return updateOrderReceipt(std.orderNumberStr, { stockStatus: 'pending' });
      }
      if (commitRes && commitRes.ok === false) {
        refreshCatalogStockUI();
        if (tildaDispatched) return updateOrderReceipt(std.orderNumberStr, { stockStatus: 'pending' });
        const err = new Error(commitRes.error || 'Товар только что закончился на складе');
        err.isStockError = true;
        throw err;
      }
      refreshCatalogStockUI();
    }

    return updateOrderReceipt(std.orderNumberStr, { ...orderSummary, stockStatus: 'confirmed' });
  };

  const dispatchQuickBuyOrder = async (orderPayload) => {
    return dispatchUnifiedOrder({
      ...orderPayload,
      type: 'quick_buy'
    });
  };

  const handleQuickBuySubmit = withActionLock(async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!checkQuickBuyStock()) return;
    if (document.querySelector('#quickBuyModal button[type="submit"]')?.disabled) return;
    const nameInput = document.getElementById('quickBuyName');
    const phoneInput = document.getElementById('quickBuyPhone');

    // 152-FZ Personal Data Consent Validation
    const qConsentInput = document.getElementById('quickBuyConsentCheckbox');
    const qConsentErrEl = document.getElementById('quickBuyConsentError');
    if (qConsentErrEl) qConsentErrEl.style.display = 'none';

    if (qConsentInput && !qConsentInput.checked) {
      if (qConsentErrEl) {
        qConsentErrEl.textContent = 'Подтвердите согласие на обработку данных (152-ФЗ)';
        qConsentErrEl.style.display = 'block';
      }
      qConsentInput.focus();
      showToast('Подтвердите согласие на обработку персональных данных', 'error');
      return;
    }

    if (nameInput) nameInput.classList.remove('input-error');
    if (phoneInput) phoneInput.classList.remove('input-error');

    const rawName = (nameInput ? nameInput.value : '').trim();
    if (!rawName || rawName.length < 2) {
      if (nameInput) {
        nameInput.classList.add('input-error');
        nameInput.focus();
      }
      showToast('Пожалуйста, укажите ваше имя', 'error');
      return;
    }

    const rawPhone = (phoneInput ? phoneInput.value : '').trim();
    const digitsOnly = rawPhone.replace(/\D/g, '');
    const phoneDigits = (digitsOnly.startsWith('7') || digitsOnly.startsWith('8')) ? digitsOnly.slice(1) : digitsOnly;
    if (phoneDigits.length !== 10) {
      if (phoneInput) {
        phoneInput.classList.add('input-error');
        phoneInput.focus();
      }
      showToast('Введите полный номер телефона (10 цифр)', 'error');
      return;
    }

    const formattedPhone = `+7 (${phoneDigits.slice(0, 3)}) ${phoneDigits.slice(3, 6)}-${phoneDigits.slice(6, 8)}-${phoneDigits.slice(8, 10)}`;
    const safeName = escapeHTML(rawName);
    const safePhone = escapeHTML(formattedPhone);
    let prod = state.quickBuyProduct;
    if (!prod) {
      const summaryEl = document.getElementById('quickBuyProductSummary');
      const fallbackId = summaryEl?.getAttribute('data-prod-id') || 'focus-station-walnut';
      prod = GEEKNOOK_DATA?.allProducts?.find(p => p.id === fallbackId) || {
        id: 'focus-station-walnut',
        title: 'Focus Station Walnut',
        price: 19999
      };
      state.quickBuyProduct = prod;
    }

    const qbSubmitBtn = document.querySelector('#quickBuyModal button[type="submit"]');
    if (qbSubmitBtn) {
      qbSubmitBtn.disabled = true;
      qbSubmitBtn.innerHTML = '<span style="display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:8px;vertical-align:middle;"></span><span>Оформляем заказ...</span>';
    }

    let option = state.quickBuyProductOption;
    if (!option) {
      const summaryEl = document.getElementById('quickBuyProductSummary');
      option = summaryEl?.getAttribute('data-prod-opt') || 'Стандарт';
      state.quickBuyProductOption = option;
    }
    const basePrice = resolveQuickBuyBasePrice(prod, option);

    const promoInput = document.getElementById('quickBuyPromo');
    let promoCodeVal = promoInput ? promoInput.value.trim().toUpperCase() : '';
    let promoPct = 0;
    let appliedPromo = '';

    if (promoCodeVal) {
      if (PROMO_CODES[promoCodeVal]) {
        const minSub = Number(PROMO_CODES[promoCodeVal].minSubtotal) || 0;
        if (minSub > 0 && basePrice < minSub) {
          showToast(`Промокод ${promoCodeVal} действует от ${formatPrice(minSub)}`, 'error');
          if (qbSubmitBtn) { qbSubmitBtn.disabled = false; qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик'; }
          return;
        }
        promoPct = PROMO_CODES[promoCodeVal].discount;
        appliedPromo = promoCodeVal;
      } else if (state.quickBuyPromoData && state.quickBuyPromoData.code === promoCodeVal) {
        const minSub = Number(state.quickBuyPromoData.minSubtotal) || 0;
        if (minSub > 0 && basePrice < minSub) {
          showToast(`Промокод ${promoCodeVal} действует от ${formatPrice(minSub)}`, 'error');
          if (qbSubmitBtn) { qbSubmitBtn.disabled = false; qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик'; }
          return;
        }
        promoPct = Number(state.quickBuyPromoData.discount) || 0;
        appliedPromo = promoCodeVal;
      } else if (typeof GEEKNOOK_DATA?.stock?.validatePromo === 'function') {
        const res = await GEEKNOOK_DATA.stock.validatePromo(promoCodeVal, basePrice);
        if (!res || !res.ok) {
          showToast(res?.error || 'Неверный или недействительный промокод', 'error');
          if (qbSubmitBtn) { qbSubmitBtn.disabled = false; qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик'; }
          return;
        }
        promoPct = Number(res.discountPct) || 0;
        appliedPromo = res.code;
        state.quickBuyPromoData = { code: res.code, discount: promoPct, minSubtotal: Number(res.minSubtotal) || 0, source: 'server' };
      } else {
        showToast('Неверный промокод', 'error');
        if (qbSubmitBtn) { qbSubmitBtn.disabled = false; qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик'; }
        return;
      }
    }

    const sitePct = Number(state.siteDiscountPercent) || 0;
    const finalPrice = discountedUnitPrice(basePrice, sitePct, promoPct);
    const discountAmount = Math.max(0, basePrice - finalPrice);

    const safeTitle = escapeHTML(prod.title);
    const safeOpt = escapeHTML(option !== 'Стандарт' ? `(${option})` : '');
    const orderNumber = 'GN-1C-' + Math.floor(100000 + Math.random() * 900000);

    const orderPayload = {
      order_number: orderNumber,
      name: rawName,
      phone: formattedPhone,
      product_id: prod.id,
      product_title: prod.title,
      product_option: option,
      price: finalPrice,
      base_price: basePrice,
      discount_amount: discountAmount,
      discount_percent: sitePct,
      promo_discount_percent: promoPct,
      promo_code: appliedPromo,
      utm: getCapturedUtm(),
      timestamp: new Date().toISOString()
    };

    // Dispatch the order to all channels (API, Telegram, LocalStorage)
    try {
      displayStockStatus(await dispatchQuickBuyOrder(orderPayload));
    } catch(err) {
      console.warn('[GeekNook] dispatchQuickBuyOrder error:', err);
      showToast(err?.isStockError ? err.message : 'Не удалось отправить заказ. Проверьте соединение и попробуйте ещё раз.', 'error');
      if (qbSubmitBtn) { qbSubmitBtn.disabled = false; qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик'; }
      return;
    }

    modalManager.close('quickBuyModal');

    const detailsEl = document.getElementById('successOrderDetails');
    if (detailsEl) {
      const promoDesc = describeCartPromotion(sitePct, promoPct, appliedPromo, discountAmount);
      const promoHtml = discountAmount > 0
        ? `<div style="margin-bottom:8px;color:#10b981;"><strong>Скидка (${promoDesc}):</strong> -${formatPrice(discountAmount)}</div>`
        : '';

      detailsEl.innerHTML = `
        <div style="margin-bottom:8px;"><strong>Тип заказа:</strong> Быстрый заказ в 1 клик</div>
        <div style="margin-bottom:8px;"><strong>Номер заказа:</strong> #${orderNumber}</div>
        <div style="margin-bottom:8px;"><strong>Контактное лицо:</strong> ${safeName} (${safePhone})</div>
        <div style="margin-bottom:8px;"><strong>Товар:</strong> ${safeTitle} ${safeOpt}</div>
        ${promoHtml}
        <div style="margin-top:12px;padding-top:12px;border-top:1px dashed var(--border);font-weight:800;font-size:1.1rem;color:var(--primary);">
          Сумма к оплате: ${formatPrice(finalPrice)}
        </div>
        <div style="margin-top:8px;font-size:0.85rem;color:var(--text-muted);">
          Менеджер свяжется с вами по номеру ${safePhone} в течение 10 минут для подтверждения адреса доставки СДЭК.
        </div>
      `;
    }

    if (soundEngine && typeof soundEngine.play === 'function') {
      soundEngine.play('success');
    }

    // Track Analytics & Ecommerce
    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackOrderSubmit === 'function') {
      window.geekNookAnalytics.trackOrderSubmit(orderNumber, finalPrice, [{
        id: prod.id,
        name: prod.title,
        price: finalPrice,
        quantity: 1,
        option: safeOpt
      }], 'СДЭК Быстрый (1 клик)', 'Уточнить при звонке');
    }
    trackGoal('quick_buy_submit');

    modalManager.open('successModal');
    showToast('Быстрый заказ оформлен! Менеджер свяжется с вами.', 'success');

    if (qbSubmitBtn) {
      qbSubmitBtn.disabled = false;
      qbSubmitBtn.innerHTML = 'Подтвердить заказ в 1 клик';
    }
  }, 400);

  const getCapturedUtm = () => {
    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.getUtmParams === 'function') {
      return window.geekNookAnalytics.getUtmParams();
    }
    return {};
  };

  const copyToClipboard = (text) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(() => {
        fallbackCopyText(text);
      });
    }
    fallbackCopyText(text);
  };

  const fallbackCopyText = (text) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch(e) {}
  };

  const formatUtmForMessage = () => {
    const params = getCapturedUtm();
    const pairs = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid', '_openstat', 'gclid']
      .filter(k => params[k])
      .map(k => `${k}: ${params[k]}`);
    return pairs.length > 0 ? pairs.join(', ') : '';
  };

  const quickBuyViaTelegram = () => {
    modalManager.close('quickBuyModal');
    openCheckout();
    showToast('Оформите заказ через официальную корзину', 'info');
  };

  // --- OFFICIAL CHECKOUT REDIRECTION ---
  const orderViaTelegram = () => {
    openCheckout();
    showToast('Оформите заказ через официальную корзину', 'info');
  };

  const orderConfigViaTelegram = () => {
    addConfiguredBundleToCart();
    openCheckout();
    showToast('Сборка добавлена в корзину!', 'success');
  };


  // --- SHAREABLE CONFIGURATOR LINK & PERSISTENCE ---
  const shareConfiguredSetup = () => {
    const parts = [
      `finish:${state.config.finishId}`,
      `length:${state.config.lengthId}`,
      `addons:${state.config.selectedAddonIds.join(',')}`
    ];
    if (state.config.engravingEnabled) {
      parts.push(`engrave:1`);
      parts.push(`text:${encodeURIComponent(state.config.engravingText || '')}`);
      parts.push(`font:${state.config.engravingFont || 'mono'}`);
      parts.push(`mat:${state.config.engravingMaterial || 'brass'}`);
    }
    const hash = `config=${parts.join(';')}`;
    const shareUrl = `${window.location.origin}${window.location.pathname}#${hash}`;

    trackGoal('CONFIG_SHARE', {
      finish: state.config.finishId,
      length: state.config.lengthId,
      engrave: state.config.engravingEnabled ? 1 : 0
    });

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        showToast('Ссылка на сборку скопирована в буфер обмена!');
      }).catch(() => {
        prompt('Ссылка на вашу сборку:', shareUrl);
      });
    } else {
      prompt('Ссылка на вашу сборку:', shareUrl);
    }
  };

  const parseUrlConfig = () => {
    try {
      const hash = window.location.hash;
      if (!hash || !hash.includes('config=')) return;
      const match = hash.match(/config=([^&]+)/);
      if (!match || !GEEKNOOK_DATA || !GEEKNOOK_DATA.configurator) return;

      const validFinishIds = GEEKNOOK_DATA.configurator.finishes.map(f => f.id);
      const validLengthIds = GEEKNOOK_DATA.configurator.lengths.map(l => l.id);
      const validAddonIds = GEEKNOOK_DATA.configurator.addons.map(a => a.id);

      const parts = match[1].split(';');
      parts.forEach(part => {
        const [rawKey, ...valParts] = part.split(':');
        const rawVal = valParts.join(':');
        const key = String(rawKey || '').trim().toLowerCase();
        const val = String(rawVal || '').trim();

        if (key === 'finish' && validFinishIds.includes(val)) {
          state.config.finishId = val;
        } else if (key === 'length' && validLengthIds.includes(val)) {
          state.config.lengthId = val;
        } else if (key === 'addons') {
          const requested = val ? val.split(',').map(s => s.trim()).filter(Boolean) : [];
          state.config.selectedAddonIds = requested.filter(id => validAddonIds.includes(id));
        } else if (key === 'engrave') {
          state.config.engravingEnabled = val === '1' || val === 'true';
        } else if (key === 'text') {
          try {
            state.config.engravingText = decodeURIComponent(val || '').slice(0, 24);
          } catch(e) {
            state.config.engravingText = (val || '').slice(0, 24);
          }
        } else if (key === 'font' && ['mono', 'sans', 'serif'].includes(val)) {
          state.config.engravingFont = val;
        } else if (key === 'mat' && ['brass', 'black', 'wood'].includes(val)) {
          state.config.engravingMaterial = val;
        }
      });

      renderConfiguratorUI();
      if (focusStation3DStudio?.isInitialized) {
        focusStation3DStudio.updateModel();
      }
      openConfigurator();
      showToast('Сохранённая конфигурация сетапа загружена!');
    } catch (e) {
      console.warn('[Defensive] Error parsing URL config:', e);
    }
  };

  // --- INTERACTIVE SETUP FINDER QUIZ ---
  const QUIZ_DATA = {
    steps: [
      {
        id: 'setupType',
        title: '1. Какой тип вашего рабочего сетапа?',
        options: [
          { val: 'laptop_only', title: 'Один ноутбук (13–16")', desc: 'Компактное рабочее место, акцент на мобильность и минимализм', shelf: '85', shelfTitle: 'Focus Station 85 (85 см)' },
          { val: 'laptop_monitor', title: 'Ноутбук + Монитор 27–32"', desc: 'Самый популярный баланс для разработки, дизайна и аналитики', shelf: '85', shelfTitle: 'Focus Station 85 (85 см)' },
          { val: 'dual_ultrawide', title: 'Два монитора или Ultrawide 34–49"', desc: 'Широкая рабочая плоскость, требуется основание 116 см', shelf: '116', shelfTitle: 'Focus Station 116 (116 см)' },
          { val: 'creative_studio', title: 'Ноутбук + Планшет/Звуковая карта', desc: 'Сетап креатора: стриминг, аудиомонтаж или иллюстрация', shelf: '116', shelfTitle: 'Focus Station 116 (116 см)' }
        ]
      },
      {
        id: 'laptopUsage',
        title: '2. Как расположен ноутбук на вашем столе?',
        options: [
          { val: 'vertical', title: 'Вертикально (Clamshell)', desc: 'Ноутбук закрыт и подключён к монитору, экономит максимум места', addon: 'laptop-closed' },
          { val: 'raised', title: 'Открыт на кронштейне', desc: 'Используется как второй монитор на уровне глаз', addon: 'laptop-open' },
          { val: 'on_desk', title: 'На столе или стационарный ПК', desc: 'Свободное пространство под полкой для клавиатуры и трекпада', addon: 'u-shelf' }
        ]
      },
      {
        id: 'focusPriority',
        title: '3. Что важнее всего упорядочить?',
        options: [
          { val: 'audio', title: 'Полноразмерные наушники', desc: 'Подвес на алюминиевый кронштейн с мягкой силиконовой накладкой', addon: 'headphone-stand' },
          { val: 'charging', title: 'Смартфон и зарядка MagSafe', desc: 'Смартфон всегда перед глазами под удобным углом 65°', addon: 'phone-dock' },
          { val: 'desk_pad', title: 'Защита столешницы и ход мыши', desc: 'Натуральный шерстяной войлочный коврик высокой плотности', mat: 'desk-mat-light' }
        ]
      }
    ]
  };

  const openQuiz = () => {
    state.quiz.step = 1;
    state.quiz.answers = { setupType: null, laptopUsage: null, focusPriority: null };
    renderQuizStep();
    modalManager.open('quizModal');
  };

  const renderQuizStep = () => {
    const container = document.getElementById('quizContent');
    const fill = document.getElementById('quizProgressFill');
    if (!container) return;

    const currentStep = state.quiz.step;

    if (currentStep <= 3) {
      if (fill) fill.style.width = `${(currentStep / 3) * 100}%`;
      const stepData = QUIZ_DATA.steps[currentStep - 1];
      const selectedVal = state.quiz.answers[stepData.id];

      container.innerHTML = `
        <div class="quiz-step-title">${stepData.title}</div>
        <div class="quiz-options-grid">
          ${stepData.options.map(opt => `
            <div class="quiz-option-card ${selectedVal === opt.val ? 'selected' : ''}" onclick="window.geekNookApp.selectQuizOption('${stepData.id}', '${opt.val}')">
              <div class="quiz-opt-icon">${selectedVal === opt.val ? '✓' : ''}</div>
              <div class="quiz-option-title">${opt.title}</div>
              <div class="quiz-option-desc">${opt.desc}</div>
            </div>
          `).join('')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          ${currentStep > 1 ? `
            <button class="btn-secondary" onclick="window.geekNookApp.prevQuizStep()" style="padding:10px 18px;font-size:0.875rem;">← Назад</button>
          ` : `<div></div>`}
          <div style="font-family:var(--font-mono);font-size:0.8125rem;color:var(--text-muted);">Шаг ${currentStep} из 3</div>
        </div>
      `;
    } else {
      if (fill) fill.style.width = '100%';
      renderQuizResult(container);
    }
  };

  const selectQuizOption = (stepKey, val) => {
    state.quiz.answers[stepKey] = val;
    state.quiz.step += 1;
    renderQuizStep();
  };

  const prevQuizStep = () => {
    if (state.quiz.step > 1) {
      state.quiz.step -= 1;
      renderQuizStep();
    }
  };

  const renderQuizResult = (container) => {
    const step1Choice = QUIZ_DATA.steps[0].options.find(o => o.val === state.quiz.answers.setupType) || QUIZ_DATA.steps[0].options[1];
    const step2Choice = QUIZ_DATA.steps[1].options.find(o => o.val === state.quiz.answers.laptopUsage) || QUIZ_DATA.steps[1].options[0];
    const step3Choice = QUIZ_DATA.steps[2].options.find(o => o.val === state.quiz.answers.focusPriority) || QUIZ_DATA.steps[2].options[0];

    const recommendedLength = step1Choice.shelf === '116' ? '116 см' : '85 см';
    const shelfProduct = GEEKNOOK_DATA.boards.find(b => b.id === 'focus-station-oak') || GEEKNOOK_DATA.boards[0];
    const shelfPrice = (shelfProduct.optionPrices && shelfProduct.optionPrices[recommendedLength]) || (recommendedLength === '116 см' ? 24990 : 19990);

    const addonList = [];
    if (step2Choice.addon) {
      const a = GEEKNOOK_DATA.accessories.find(x => x.id === step2Choice.addon);
      if (a) addonList.push(a);
    }
    if (step3Choice.addon) {
      const a = GEEKNOOK_DATA.accessories.find(x => x.id === step3Choice.addon);
      if (a && !addonList.some(x => x.id === a.id)) addonList.push(a);
    }
    let recommendedMat = null;
    if (step3Choice.mat) {
      recommendedMat = GEEKNOOK_DATA.mats[0];
    }

    const itemsTotal = shelfPrice + addonList.reduce((s, a) => s + a.price, 0) + (recommendedMat ? recommendedMat.price : 0);

    state.quizBundle = {
      shelf: shelfProduct,
      length: recommendedLength,
      addons: addonList,
      mat: recommendedMat,
      total: itemsTotal
    };

    container.innerHTML = `
      <div style="text-align:center;margin-bottom:20px;">
        <div style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:rgba(16,185,129,0.1);color:#10b981;margin-bottom:12px;border:1px solid rgba(16,185,129,0.25);">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </div>
        <h3 style="font-size:1.35rem;font-weight:900;margin-bottom:6px;">Ваш персональный сетап готов!</h3>
        <p style="color:var(--text-muted);font-size:0.875rem;">Точный расчёт под габариты монитора и сценарии работы.</p>
      </div>

      <div class="quiz-result-box">
        <div class="quiz-result-shelf">
          <img class="quiz-result-shelf-img" src="${toAssetUrl(shelfProduct.images && shelfProduct.images[0])}" alt="${shelfProduct.title}" />
          <div>
            <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--primary);font-weight:700;text-transform:uppercase;">Базовая станция</div>
            <div style="font-weight:800;font-size:1.05rem;">${shelfProduct.title} (${recommendedLength})</div>
            <div style="font-size:0.8125rem;color:var(--text-muted);">${shelfProduct.shortDescr || ''}</div>
            <div style="font-family:var(--font-mono);font-weight:700;color:var(--text-main);margin-top:4px;">${formatPrice(shelfPrice)}</div>
          </div>
        </div>

        <div style="font-size:0.8125rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-bottom:10px;font-family:var(--font-mono);">
          Рекомендованные модули:
        </div>
        <div class="quiz-result-addons-list">
          ${addonList.map(a => `
            <div class="quiz-result-addon-row">
              <span style="font-weight:600;">+ ${a.title}</span>
              <span style="font-family:var(--font-mono);font-weight:700;color:var(--text-main);">${formatPrice(a.price)}</span>
            </div>
          `).join('')}
          ${recommendedMat ? `
            <div class="quiz-result-addon-row">
              <span style="font-weight:600;">+ ${recommendedMat.title}</span>
              <span style="font-family:var(--font-mono);font-weight:700;color:var(--text-main);">${formatPrice(recommendedMat.price)}</span>
            </div>
          ` : ''}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:14px;border-top:1px dashed var(--border);margin-top:10px;">
          <div>
            <div style="font-size:0.8125rem;color:var(--text-muted);">Стоимость комплекта:</div>
            <div style="font-family:var(--font-mono);font-size:1.4rem;font-weight:900;color:var(--text-main);">${formatPrice(itemsTotal)}</div>
          </div>
          <div class="config-modal-delivery-badge">✓ Бесплатная доставка</div>
        </div>
      </div>

      <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap;">
        <button class="btn-checkout" onclick="window.geekNookApp.addQuizBundleToCart()" style="flex:1;min-width:180px;">
          Добавить комплект в корзину
        </button>
        <button class="btn-secondary" onclick="window.geekNookApp.openQuiz()" style="padding:12px 18px;font-size:0.875rem;">
          Пройти заново
        </button>
      </div>
    `;
  };

  const addQuizBundleToCart = () => {
    if (!state.quizBundle) return;
    const { shelf, addons, mat, length } = state.quizBundle;

    const cartAdd = (window.geekNookApp && window.geekNookApp.addToCart) ? window.geekNookApp.addToCart : addToCart;
    cartAdd(shelf.id, length || '85 см', false);
    addons.forEach(a => cartAdd(a.id, 'Стандарт', false));
    if (mat) cartAdd(mat.id, 'Стандарт', false);

    saveCart();
    triggerBadgeBounce();
    closeModal('quizModal');
    showToast('Персональный комплект добавлен в корзину!', 'success');
    const openDrawerFn = (window.geekNookApp && window.geekNookApp.openCartDrawer) ? window.geekNookApp.openCartDrawer : openCartDrawer;
    openDrawerFn();
  };

  // --- LEGAL MODAL TABS ---
  const openLegalModal = (tabId = 'delivery') => {
    const modal = document.getElementById('legalModal');
    if (!modal) return;
    switchLegalTab(tabId);
    modalManager.open('legalModal');
  };

  const switchLegalTab = (tabId) => {
    state.activeLegalTab = tabId;
    const body = document.getElementById('legalModalBody');
    if (body && GEEKNOOK_DATA.legal && GEEKNOOK_DATA.legal[tabId]) {
      const legalItem = GEEKNOOK_DATA.legal[tabId];
      body.innerHTML = typeof legalItem === 'object' ? legalItem.content : legalItem;
      body.scrollTop = 0;
    }
    const extLink = document.getElementById('legalModalExtLink');
    if (extLink) {
      extLink.href = '/legal#' + tabId;
    }
    document.querySelectorAll('.legal-tab-btn').forEach(btn => {
      if (btn.getAttribute('data-tab') === tabId) {
        btn.classList.add('active');
        if (typeof btn.scrollIntoView === 'function') {
          btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      } else {
        btn.classList.remove('active');
      }
    });
  };

  // --- HERO VIDEO AUTOPLAY HELPER ---
  const initHeroVideo = () => {
    const video = document.querySelector('.hero-video-bg');
    if (!video) return;

    // Check for mobile or slow connection
    const isMobile = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || window.innerWidth < 768 || ('connection' in navigator && (navigator.connection.saveData || navigator.connection.effectiveType === '2g' || navigator.connection.effectiveType === '3g'));

    // On mobile devices, keep crisp preloaded poster image to guarantee sub-second LCP
    if (isMobile) {
      video.removeAttribute('autoplay');
      video.preload = 'none';
      return;
    }

    // 1. Mandatory attributes for iOS / Safari / Chrome autoplay policies
    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    video.loop = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('autoplay', '');

    // 2. Resolve CDN URL if running in Tilda / headless environment
    const source = video.querySelector('source');
    if (source) {
      const rawSrc = source.getAttribute('data-src') || source.getAttribute('src');
      if (rawSrc && typeof window.getGeekNookAssetUrl === 'function') {
        const resolved = window.getGeekNookAssetUrl(rawSrc);
        source.src = resolved;
        video.src = resolved;
      } else if (rawSrc && !video.src) {
        video.src = source.src || rawSrc;
      }
    }

    const startPlay = () => {
      try {
        video.load();
      } catch (e) {}

      const tryPlay = () => {
        const playPromise = video.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            const unlockPlay = () => {
              video.play().catch(() => {});
              ['click', 'touchstart', 'scroll', 'keydown', 'pointerdown'].forEach(ev => {
                window.removeEventListener(ev, unlockPlay);
              });
            };
            ['click', 'touchstart', 'scroll', 'keydown', 'pointerdown'].forEach(ev => {
              window.addEventListener(ev, unlockPlay, { once: true, passive: true });
            });
          });
        }
      };

      if (video.readyState >= 2) {
        tryPlay();
      } else {
        video.addEventListener('canplay', tryPlay, { once: true });
        tryPlay();
      }
    };

    if (document.readyState === 'complete') {
      setTimeout(startPlay, 100);
    } else {
      window.addEventListener('load', () => setTimeout(startPlay, 100), { once: true });
    }
  };

  // --- GOOGLE ANTIGRAVITY INTERACTIVE 3D PARTICLE SPHERE ---
  const initAntigravitySphere = () => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const canvas = document.getElementById('antigravityCanvas');
    const hero = document.getElementById('hero');
    if (!canvas || !hero) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let width = 0;
    let height = 0;

    const resize = () => {
      width = hero.clientWidth || window.innerWidth;
      height = hero.clientHeight || 700;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // Optimized particle distribution on 3D sphere (Fibonacci lattice)
    const isMobile = (hero.clientWidth || window.innerWidth) < 768;
    const PARTICLE_COUNT = isMobile ? 120 : 220;
    const SPHERE_RADIUS = Math.min(width, height) > 800 ? 175 : 135;
    const particles = [];
    const goldenRatio = (1 + Math.sqrt(5)) / 2;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const theta = (2 * Math.PI * i) / goldenRatio;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / PARTICLE_COUNT);

      const x = Math.sin(phi) * Math.cos(theta);
      const y = Math.cos(phi);
      const z = Math.sin(phi) * Math.sin(theta);

      // Google Antigravity / DeepMind palette: Cyan, Electric Blue, Violet, Light Pearl
      const colorType = i % 5;
      let cr = 56, cg = 189, cb = 248; // cyan
      if (colorType === 0) { cr = 37; cg = 99; cb = 235; } // electric blue
      else if (colorType === 1) { cr = 129; cg = 140; cb = 248; } // violet
      else if (colorType === 2) { cr = 224; cg = 242; cb = 254; } // pearl white
      else if (colorType === 3) { cr = 14; cg = 165; cb = 233; } // sky

      particles.push({
        origX: x * SPHERE_RADIUS,
        origY: y * SPHERE_RADIUS,
        origZ: z * SPHERE_RADIUS,
        dispX: 0,
        dispY: 0,
        dispZ: 0,
        baseSize: 1.4 + Math.random() * 1.6,
        r: cr,
        g: cg,
        b: cb,
        projX: 0,
        projY: 0,
        projZ: 0,
        projScale: 1
      });
    }

    let isVisible = true;
    let isMouseInside = false;

    // Resting target position on right side of hero
    let currentX = width * 0.72;
    let currentY = height * 0.48;
    let targetX = currentX;
    let targetY = currentY;

    // 3D rotation angles & velocities
    let rotX = 0.25;
    let rotY = 0;
    let rotVelX = 0.003;
    let rotVelY = 0.005;

    let mouseClientX = 0;
    let mouseClientY = 0;
    let prevMouseX = 0;
    let prevMouseY = 0;

    let shockwaveRadius = 0;
    let shockwaveActive = false;

    // Track mouse across the entire hero / screen without boundaries
    window.addEventListener('mousemove', (e) => {
      const rect = hero.getBoundingClientRect();
      if (e.clientY >= rect.top - 40 && e.clientY <= rect.bottom + 40) {
        const hx = e.clientX - rect.left;
        const hy = e.clientY - rect.top;

        isMouseInside = true;
        mouseClientX = hx;
        mouseClientY = hy;

        // Full freedom of movement across 100% of the screen width and height
        targetX = Math.max(0, Math.min(width, hx));
        targetY = Math.max(0, Math.min(height, hy));

        // Compute mouse velocity impulse for 3D rotation
        const dx = hx - prevMouseX;
        const dy = hy - prevMouseY;
        rotVelY += dx * 0.0004;
        rotVelX -= dy * 0.0004;
        prevMouseX = hx;
        prevMouseY = hy;
      } else {
        isMouseInside = false;
        targetX = width * 0.55;
        targetY = height * 0.48;
      }
    }, { passive: true });

    window.addEventListener('click', (e) => {
      const rect = hero.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        shockwaveActive = true;
        shockwaveRadius = 10;
      }
    });

    // Auto-pause when hero is scrolled out of viewport
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          isVisible = entry.isIntersecting;
          if (isVisible && !rafId) {
            render();
          }
        });
      }, { threshold: 0.05 });
      observer.observe(hero);
    }

    let rafId = null;
    let tick = 0;

    const render = () => {
      if (!isVisible) {
        rafId = null;
        return;
      }

      tick++;

      // Smooth spring inertia tracking towards mouse cursor
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;

      // Ambient floating levitation
      const hoverOscX = Math.sin(tick * 0.016) * 8;
      const hoverOscY = Math.cos(tick * 0.012) * 12;
      const sphereCenterX = currentX + hoverOscX;
      const sphereCenterY = currentY + hoverOscY;

      // Damped rotation with ambient drift
      rotVelX *= 0.94;
      rotVelY *= 0.94;
      rotY += rotVelY + 0.0035;
      rotX += rotVelX + 0.0016;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      // Radial shockwave on click
      if (shockwaveActive) {
        shockwaveRadius += 10;
        if (shockwaveRadius > SPHERE_RADIUS * 2.6) {
          shockwaveActive = false;
          shockwaveRadius = 0;
        }
      }

      ctx.clearRect(0, 0, width, height);

      const focalLength = 340;

      // Update and project particles
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];

        // 3D rotation Y
        const x1 = p.origX * cosY - p.origZ * sinY;
        const z1 = p.origZ * cosY + p.origX * sinY;

        // 3D rotation X
        const y2 = p.origY * cosX - z1 * sinX;
        const z2 = z1 * cosX + p.origY * sinX;
        const x2 = x1;

        const px = x2 + p.dispX;
        const py = y2 + p.dispY;
        const pz = z2 + p.dispZ;

        const scale = focalLength / (focalLength + pz + SPHERE_RADIUS * 0.8);
        const screenX = sphereCenterX + px * scale;
        const screenY = sphereCenterY + py * scale;

        // Antigravity cursor repulsion
        if (isMouseInside) {
          const mdx = screenX - mouseClientX;
          const mdy = screenY - mouseClientY;
          const distToMouse = Math.sqrt(mdx * mdx + mdy * mdy);
          const repulseDist = 135;

          if (distToMouse < repulseDist && distToMouse > 0.001) {
            const force = Math.pow(1 - distToMouse / repulseDist, 2) * 38;
            p.dispX += (mdx / distToMouse) * force;
            p.dispY += (mdy / distToMouse) * force;
          }
        }

        // Shockwave displacement
        if (shockwaveActive) {
          const distFromCenter = Math.sqrt(px * px + py * py + pz * pz);
          const waveDiff = Math.abs(distFromCenter - shockwaveRadius);
          if (waveDiff < 28) {
            const waveForce = (1 - waveDiff / 28) * 20;
            const norm = distFromCenter > 0 ? waveForce / distFromCenter : 0;
            p.dispX += px * norm;
            p.dispY += py * norm;
            p.dispZ += pz * norm;
          }
        }

        // Spring return to spherical surface
        p.dispX *= 0.88;
        p.dispY *= 0.88;
        p.dispZ *= 0.88;

        p.projX = screenX;
        p.projY = screenY;
        p.projZ = pz;
        p.projScale = scale;
      }

      // Sort by depth for correct blending
      particles.sort((a, b) => a.projZ - b.projZ);

      // Ambient radial back glow
      const auraGrad = ctx.createRadialGradient(
        sphereCenterX,
        sphereCenterY,
        SPHERE_RADIUS * 0.2,
        sphereCenterX,
        sphereCenterY,
        SPHERE_RADIUS * 1.45
      );
      auraGrad.addColorStop(0, 'rgba(43, 112, 240, 0.16)');
      auraGrad.addColorStop(0.5, 'rgba(37, 99, 235, 0.05)');
      auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(sphereCenterX, sphereCenterY, SPHERE_RADIUS * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Constellation lines for front-facing particles
      ctx.lineWidth = 0.65;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p1 = particles[i];
        if (p1.projZ < 0) continue;

        for (let j = i + 1; j < Math.min(i + 8, PARTICLE_COUNT); j++) {
          const p2 = particles[j];
          if (p2.projZ < 0) continue;

          const ddx = p1.projX - p2.projX;
          const ddy = p1.projY - p2.projY;
          const lineDist = Math.sqrt(ddx * ddx + ddy * ddy);

          if (lineDist < 36) {
            const lineAlpha = (1 - lineDist / 36) * 0.28 * (p1.projZ / SPHERE_RADIUS);
            ctx.strokeStyle = `rgba(96, 165, 250, ${Math.max(0, lineAlpha)})`;
            ctx.beginPath();
            ctx.moveTo(p1.projX, p1.projY);
            ctx.lineTo(p2.projX, p2.projY);
            ctx.stroke();
          }
        }
      }

      // Draw particles with depth-attenuated glow (zero shadowBlur overhead)
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        const zNorm = (p.projZ + SPHERE_RADIUS) / (SPHERE_RADIUS * 2);
        const alpha = Math.max(0.12, Math.min(0.95, 0.15 + zNorm * 0.8));
        const radius = Math.max(0.8, p.baseSize * p.projScale * (0.6 + zNorm * 0.7));

        if (zNorm > 0.65) {
          // Soft glowing halo for prominent front particles
          ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${alpha * 0.25})`;
          ctx.beginPath();
          ctx.arc(p.projX, p.projY, radius * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp luminous particle core
        ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${zNorm > 0.55 ? alpha : alpha * 0.55})`;
        ctx.beginPath();
        ctx.arc(p.projX, p.projY, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    render();
  };

  // --- BUNDLES RENDERER & 1-CLICK ADD ---
  const renderBundles = () => {
    const container = document.getElementById('bundlesGrid');
    if (!container || !GEEKNOOK_DATA.bundles) return;

    container.innerHTML = GEEKNOOK_DATA.bundles.map(b => {
      const bundleStock = GEEKNOOK_DATA?.stock?.getVariantStock
        ? GEEKNOOK_DATA.stock.getVariantStock(b.id, '')
        : 1;
      const outOfStock = bundleStock <= 0;
      const stockLine = outOfStock
        ? '<div class="bundle-stock-status out-of-stock">Нет в наличии • Один из товаров закончился</div>'
        : (bundleStock <= LOW_STOCK_DISPLAY_LIMIT
          ? `<div class="bundle-stock-status low-stock">Осталось комплектов: ${bundleStock} шт.</div>`
          : '<div class="bundle-stock-status">В наличии • Комплект готов к отправке</div>');

      return `
      <div class="bundle-card ${outOfStock ? 'is-out-of-stock' : ''}">
        <div class="bundle-badge-ribbon">${escapeHTML(b.badge)}</div>
        <div class="bundle-card-img-wrap">
          <img src="${toAssetUrl(b.image)}" alt="${escapeHTML(b.title)}" class="bundle-card-img" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=toAssetUrl('images/tild6138-3463-4138-b133-323262633039__2.jpg')" />
        </div>
        <div class="bundle-card-body">
          <h3 class="bundle-card-title">${escapeHTML(b.title)}</h3>
          <p class="bundle-card-sub">${escapeHTML(b.subtitle)}</p>
          ${stockLine}
          <ul class="bundle-items-checklist">
            ${b.items.map(item => `
              <li class="bundle-item-line">
                <svg class="bundle-check-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                <span>${escapeHTML(item)}</span>
              </li>
            `).join('')}
          </ul>
          <div class="bundle-footer-row">
            <div class="bundle-prices-col">
              <span class="bundle-old-price">${formatPrice(b.price)}</span>
              <span class="bundle-current-price">${formatPrice(b.price)}</span>
              <span class="bundle-savings-tag">${escapeHTML(b.savings)}</span>
            </div>
            <button type="button" class="btn-bundle-buy" ${outOfStock ? 'disabled' : ''} onclick="window.geekNookApp.addBundleToCart('${b.id}')">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>
              <span>${outOfStock ? 'Нет в наличии' : 'В корзину'}</span>
            </button>
          </div>
        </div>
      </div>
    `;
    }).join('');
  };

  const addBundleToCart = (bundleId) => {
    const bundle = GEEKNOOK_DATA.bundles?.find(b => b.id === bundleId);
    if (!bundle) {
      showToast('Комплект не найден', 'error');
      return;
    }

    soundEngine.play('cart');

    if (!checkStock([{ id: bundle.id }])) return;
    const cartKey = `bundle_${bundle.id}`;
    const existing = state.cart.find(i => i.cartKey === cartKey);

    if (existing) {
      existing.quantity = Math.min(99, (parseInt(existing.quantity, 10) || 1) + 1);
    } else {
      state.cart.push({
        cartKey,
        id: bundle.id,
        title: bundle.title,
        option: `Комплект (${bundle.items.length} предм.)`,
        price: bundle.price,
        image: bundle.image,
        quantity: 1
      });
    }

    saveCart();
    triggerBadgeBounce();
    showToast(`Комплект «${bundle.title}» добавлен в корзину со скидкой!`, 'success');
    openCartDrawer();
  };

  // --- BEFORE & AFTER TRANSFORMATION SLIDER ---
  const setTransformationSlider = (percent) => {
    const slider = document.getElementById('beforeAfterSlider');
    if (!slider) return 50;
    const clamped = Math.max(5, Math.min(95, Number(percent) || 50));
    slider.style.setProperty('--ba-pos', `${clamped}%`);
    return clamped;
  };

  const initBeforeAfterSlider = () => {
    const slider = document.getElementById('beforeAfterSlider');
    if (!slider) return;

    let isDragging = false;

    const setPositionFromEvent = (e) => {
      const rect = slider.getBoundingClientRect();
      const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : null);
      if (clientX === null) return;
      let percent = ((clientX - rect.left) / rect.width) * 100;
      setTransformationSlider(percent);
    };

    const startDrag = (e) => {
      isDragging = true;
      setPositionFromEvent(e);
      soundEngine.play('click');
    };

    const stopDrag = () => {
      isDragging = false;
    };

    const onDrag = (e) => {
      if (!isDragging) return;
      setPositionFromEvent(e);
    };

    slider.addEventListener('pointerdown', startDrag);
    window.addEventListener('pointermove', onDrag);
    window.addEventListener('pointerup', stopDrag);

    slider.addEventListener('mousedown', startDrag);
    window.addEventListener('mousemove', onDrag);
    window.addEventListener('mouseup', stopDrag);

    slider.addEventListener('touchstart', startDrag, { passive: true });
    window.addEventListener('touchmove', onDrag, { passive: true });
    window.addEventListener('touchend', stopDrag);
  };

  // --- PRODUCTION SEQUENTIAL BLOCKS & SCROLLING & EXPLODED BLUEPRINT & FEA STRESS LAB ---
  const scrollToProductionBlock = (blockId) => {
    soundEngine.play('click');
    const mapping = {
      'photos': 'productionPhotosView',
      '3d': 'production3dStudioView',
      'blueprint': 'productionExplodedView',
      'stress': 'productionStressView'
    };
    const targetId = mapping[blockId] || blockId;
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      const yOffset = -90;
      const y = targetEl.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }

    document.querySelectorAll('.production-view-tabs .prod-tab-btn').forEach(btn => {
      btn.classList.remove('active');
    });
    const activeBtn = Array.from(document.querySelectorAll('.production-view-tabs .prod-tab-btn')).find(b => {
      const fn = b.getAttribute('onclick') || '';
      return fn.includes(`'${blockId}'`);
    });
    if (activeBtn) activeBtn.classList.add('active');

    if (blockId === '3d' && !production3DStudio.isInitialized) {
      production3DStudio.init();
    } else if (blockId === 'stress') {
      initFeaLab();
    }
  };

  const switchProductionTab = (tab = 'photos') => {
    scrollToProductionBlock(tab);
  };

  const toggleHotspot = (btn) => {
    const hotspot = btn.closest('.blueprint-hotspot');
    if (!hotspot) return;
    const wasActive = hotspot.classList.contains('active');
    document.querySelectorAll('.blueprint-hotspot.active').forEach(h => h.classList.remove('active'));
    if (!wasActive) {
      hotspot.classList.add('active');
      soundEngine.play('click');
    }
  };

  // --- 1. FEA STRESS TEST & SOLID MECHANICS LAB ---
  const feaState = {
    weightKg: 25,
    isShockTesting: false,
    shockStartTime: 0
  };

  const calculateFeaPhysics = (weightKg) => {
    const mass = Math.max(0, Math.min(85, Number(weightKg) || 0));
    const g = 9.81;
    const F = mass * g;
    const Leff = 0.72; // effective span between leg brackets
    const E = 12.5e9;  // Caucasian oak modulus 12.5 GPa
    const b = 0.23;    // beam width 230mm
    const h = 0.022;   // thickness 22mm
    const I = (b * Math.pow(h, 3)) / 12;

    const deltaMeters = (F * Math.pow(Leff, 3)) / (48 * E * I);
    const deltaMm = deltaMeters * 1000;

    const Mmax = (F * Leff) / 4;
    const sigmaPa = (Mmax * (h / 2)) / I;
    const sigmaMpa = sigmaPa / 1e6;

    const yieldStrengthMpa = 85.0;
    const safetyFactor = sigmaMpa > 0.1 ? (yieldStrengthMpa / sigmaMpa) : 99.9;

    return {
      mass,
      F,
      deltaMm: Number(deltaMm.toFixed(2)),
      sigmaMpa: Number(sigmaMpa.toFixed(1)),
      safetyFactor: Number(safetyFactor.toFixed(1))
    };
  };

  let feaAnimationReq = null;
  let cachedFeaWidth = 0;
  let feaObserver = null;
  let isFeaVisible = true;

  const updateFeaDimensions = () => {
    const canvas = document.getElementById('feaStressCanvas');
    if (!canvas) return;
    cachedFeaWidth = canvas.clientWidth || canvas.parentElement?.clientWidth || 900;
  };

  const renderFeaCanvas = () => {
    const canvas = document.getElementById('feaStressCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!cachedFeaWidth) {
      cachedFeaWidth = canvas.clientWidth || 900;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cachedFeaWidth;
    const h = 260;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Technical coordinate grid (millimeter rule background)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 25) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 25) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const { mass, deltaMm } = calculateFeaPhysics(feaState.weightKg);

    const beamY = 110;
    const beamHeight = 30;
    const padL = 90;
    const padR = w - 90;
    const beamW = padR - padL;
    const legW = 36;
    const legH = 80;

    // Draw Aircraft Aluminum D16T legs with bevels and Portuguese cork pads
    const drawLeg = (lx) => {
      // Cork foot pad (Portugal granulated cork with subtle texture)
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(lx - 2, beamY + beamHeight + legH - 10, legW + 4, 10);
      ctx.fillStyle = '#b45309';
      for (let cx = lx; cx < lx + legW; cx += 5) {
        ctx.fillRect(cx + (cx % 3), beamY + beamHeight + legH - 8, 2, 2);
      }

      // Aluminum leg bracket (D16T satin anodized)
      const legGrad = ctx.createLinearGradient(lx, 0, lx + legW, 0);
      legGrad.addColorStop(0, '#1e293b');
      legGrad.addColorStop(0.25, '#475569');
      legGrad.addColorStop(0.5, '#64748b');
      legGrad.addColorStop(0.75, '#334155');
      legGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = legGrad;
      ctx.fillRect(lx, beamY + beamHeight, legW, legH - 10);

      // Chamfer stroke
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(lx, beamY + beamHeight, legW, legH - 10);

      // Hex mounting bolt M5
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(lx + legW / 2, beamY + beamHeight + 14, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    drawLeg(padL + 18);
    drawLeg(padR - 18 - legW);

    // Shock impulse vibration calculation
    let vibrationDelta = 0;
    const elapsedShock = feaState.shockStartTime ? (performance.now() - feaState.shockStartTime) / 1000 : 999;
    if (feaState.isShockTesting) {
      if (elapsedShock < 0.55) {
        // 25 Hz oscillation damped by cork with exponential decay
        vibrationDelta = Math.sin(elapsedShock * Math.PI * 2 * 25) * Math.exp(-elapsedShock * 9.2) * 20;
      } else {
        feaState.isShockTesting = false;
      }
    }

    const visualDeflection = (deltaMm * 18) + vibrationDelta;

    // Finite Elements: 56 slices along length x 8 vertical thickness layers
    const numSlices = 56;
    const numLayers = 8;
    const sliceWidth = beamW / numSlices;

    for (let i = 0; i < numSlices; i++) {
      const xNorm = (i + 0.5) / numSlices;
      const flexShape = Math.sin(xNorm * Math.PI);
      const currDeflection = visualDeflection * flexShape;

      for (let j = 0; j < numLayers; j++) {
        const yNorm = (j / (numLayers - 1)) * 2 - 1; // -1 (top compression) to +1 (bottom tension)
        const cellX = padL + i * sliceWidth;
        const cellY = beamY + (j * (beamHeight / numLayers)) + currDeflection;
        const cellH = (beamHeight / numLayers) + 0.6;

        // Stress profile: compression on top, tension on bottom
        const stressRatio = -yNorm * flexShape * Math.min(1, mass / 70);

        let color = '#10b981';
        if (stressRatio > 0.05) {
          const blueIntensity = Math.min(1, stressRatio * 1.6);
          color = `rgb(${Math.round(29 * (1 - blueIntensity))}, ${Math.round(78 + 90 * (1 - blueIntensity))}, ${Math.round(216 * blueIntensity + 100)})`;
        } else if (stressRatio < -0.05) {
          const redIntensity = Math.min(1, -stressRatio * 1.6);
          color = `rgb(${Math.round(239 * redIntensity + 16 * (1 - redIntensity))}, ${Math.round(185 * (1 - redIntensity * 0.7))}, 30)`;
        }

        ctx.fillStyle = color;
        ctx.fillRect(cellX, cellY, sliceWidth + 0.6, cellH);
      }
    }

    // Top surface curve highlight (clearcoat reflection)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= numSlices; i++) {
      const xNorm = i / numSlices;
      const flexShape = Math.sin(xNorm * Math.PI);
      const currDeflection = visualDeflection * flexShape;
      const px = padL + i * sliceWidth;
      const py = beamY + currDeflection;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Neutral axis dashed line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= numSlices; i++) {
      const xNorm = i / numSlices;
      const flexShape = Math.sin(xNorm * Math.PI);
      const currDeflection = visualDeflection * flexShape;
      const px = padL + i * sliceWidth;
      const py = beamY + (beamHeight / 2) + currDeflection;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Force vector and pulsating target ring
    if (mass > 0) {
      const centerX = w / 2;
      const centerY = beamY + visualDeflection;
      const arrowLen = 32 + Math.min(45, mass * 0.5);

      // Radar target ring on surface
      const pulseR = 9 + Math.sin(performance.now() * 0.006) * 3;
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#f59e0b';
      ctx.fillStyle = '#f59e0b';
      ctx.lineWidth = 2.5;

      ctx.beginPath();
      ctx.moveTo(centerX, centerY - arrowLen);
      ctx.lineTo(centerX, centerY - 6);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(centerX - 6, centerY - 14);
      ctx.lineTo(centerX + 6, centerY - 14);
      ctx.lineTo(centerX, centerY - 4);
      ctx.closePath();
      ctx.fill();

      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = '#f59e0b';
      ctx.textAlign = 'center';
      ctx.fillText(`F = ${(mass * 9.81).toFixed(0)} N (${mass} кг)`, centerX, centerY - arrowLen - 8);
    }

    // High-Tech Vibration Oscilloscope in top-right corner
    const oscW = 210;
    const oscH = 75;
    const oscX = w - oscW - 14;
    const oscY = 12;

    ctx.fillStyle = 'rgba(10, 15, 26, 0.9)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(oscX, oscY, oscW, oscH, 8) : ctx.rect(oscX, oscY, oscW, oscH);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Phosphor grid lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 0.75;
    for (let gx = oscX + 26; gx < oscX + oscW; gx += 26) {
      ctx.beginPath(); ctx.moveTo(gx, oscY + 18); ctx.lineTo(gx, oscY + oscH - 6); ctx.stroke();
    }
    for (let gy = oscY + 22; gy < oscY + oscH; gy += 18) {
      ctx.beginPath(); ctx.moveTo(oscX + 6, gy); ctx.lineTo(oscX + oscW - 6, gy); ctx.stroke();
    }

    // Oscilloscope Header
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.textAlign = 'left';
    ctx.fillText('OSCILLOSCOPE // 25Hz CORK DAMPING', oscX + 8, oscY + 13);
    ctx.textAlign = 'right';
    ctx.fillStyle = feaState.isShockTesting ? '#ef4444' : '#10b981';
    ctx.fillText(feaState.isShockTesting ? '● SAMPLING' : '● DAMPED', oscX + oscW - 8, oscY + 13);

    // Waveform curve
    const midY = oscY + 45;
    const oscPlotW = oscW - 20;
    ctx.beginPath();
    ctx.strokeStyle = feaState.isShockTesting ? '#38bdf8' : '#10b981';
    ctx.lineWidth = 1.5;
    for (let ox = 0; ox <= oscPlotW; ox++) {
      const tSec = (ox / oscPlotW) * 0.45;
      const amp = Math.sin(tSec * Math.PI * 2 * 25) * Math.exp(-tSec * 9.5) * 20;
      const px = oscX + 10 + ox;
      const py = midY + amp;
      if (ox === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Sweep dot cursor if shock test active
    if (feaState.isShockTesting && elapsedShock < 0.45) {
      const dotX = oscX + 10 + (elapsedShock / 0.45) * oscPlotW;
      const dotY = midY + Math.sin(elapsedShock * Math.PI * 2 * 25) * Math.exp(-elapsedShock * 9.5) * 20;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Oscilloscope footer
    ctx.font = '8px monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText('ζ = 0.38 (Пробка 2мм)', oscX + 10, oscY + oscH - 4);
    ctx.textAlign = 'right';
    ctx.fillText('Время: 0.14 с', oscX + oscW - 10, oscY + oscH - 4);

    if (feaState.isShockTesting) {
      if (isFeaVisible && activeLabTab === 'fea') {
        feaAnimationReq = requestAnimationFrame(renderFeaCanvas);
      } else {
        feaState.isShockTesting = false;
        feaAnimationReq = null;
      }
    }
  };

  const updateFeaWeight = (val) => {
    feaState.weightKg = Number(val);
    const { deltaMm, sigmaMpa, safetyFactor } = calculateFeaPhysics(feaState.weightKg);

    const weightDisplay = document.getElementById('feaWeightDisplay');
    const slider = document.getElementById('feaWeightSlider');
    const deflEl = document.getElementById('feaDeflectionVal');
    const stressEl = document.getElementById('feaStressVal');
    const safetyEl = document.getElementById('feaSafetyVal');

    if (slider && Number(slider.value) !== feaState.weightKg) slider.value = feaState.weightKg;

    if (weightDisplay) {
      let desc = 'Легкая нагрузка';
      if (feaState.weightKg <= 10) desc = 'Монитор 24"';
      else if (feaState.weightKg <= 25) desc = 'Studio Display / Два экрана';
      else if (feaState.weightKg <= 50) desc = 'Два тяжелых моноблока';
      else desc = 'Вес взрослого человека';
      weightDisplay.textContent = `${feaState.weightKg} кг (${desc})`;
    }

    if (deflEl) deflEl.textContent = `${deltaMm} мм`;
    if (stressEl) stressEl.textContent = `${sigmaMpa} МПа`;
    if (safetyEl) {
      safetyEl.textContent = `${safetyFactor}x (${safetyFactor >= 4 ? 'Авиационный' : 'Стандарт'})`;
      safetyEl.style.color = safetyFactor >= 3 ? '#10b981' : '#f59e0b';
    }

    document.querySelectorAll('#feaPresetsRow .fea-preset-chip').forEach(chip => {
      const match = chip.textContent.includes(`${feaState.weightKg} кг`);
      chip.classList.toggle('active', match);
    });

    renderFeaCanvas();
  };

  const setFeaPreset = (weight) => {
    soundEngine.play('click');
    trackGoal('FEA_RUN', { weight });
    updateFeaWeight(weight);
  };

  const runFeaShockTest = () => {
    soundEngine.play('cart');
    feaState.isShockTesting = true;
    feaState.shockStartTime = performance.now();
    showToast('Дроп-тест: импульс 10 кг погашен пробковыми демпферами за 0.14 с!');
    if (feaAnimationReq) cancelAnimationFrame(feaAnimationReq);
    renderFeaCanvas();
  };

  const initFeaLab = () => {
    updateFeaDimensions();
    window.addEventListener('resize', () => {
      updateFeaDimensions();
      renderFeaCanvas();
    }, { passive: true });

    const canvas = document.getElementById('feaStressCanvas');
    if (canvas && 'IntersectionObserver' in window && !feaObserver) {
      feaObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          isFeaVisible = entry.isIntersecting && entry.intersectionRatio > 0;
          if (!isFeaVisible && feaAnimationReq) {
            cancelAnimationFrame(feaAnimationReq);
            feaAnimationReq = null;
            feaState.isShockTesting = false;
          }
        });
      }, { threshold: [0, 0.05] });
      feaObserver.observe(canvas.parentElement || canvas);
    }

    updateFeaWeight(feaState.weightKg);
  };

  // --- 2. GEEKNOOK 360° STEALTH CABLE MANAGEMENT & DESK WORKBENCH ---
  const cableState = {
    mode: 'magnetic', // 'magnetic' (Stealth Zen), 'chaos', 'xray'
    draggedPoint: null,
    draggedCable: null,
    mousePos: { x: 0, y: 0 },
    hoveredCable: null,
    hoveredPoint: null,
    cables: [],
    isInitialized: false,
    animFrame: null,
    devices: {
      monitor: true,
      macbook: true,
      iphone: true,
      screenbar: true
    },
    stealthProgress: 1.0, // 0 = full chaos, 1 = full stealth
    xrayProgress: 0.0,    // 0 = solid wood, 1 = blueprint glass
    keyboardProgress: 1.0,// 0 = out on desk, 1 = tucked under shelf
    snapSparks: [],
    simTick: 0
  };

  const updateCableMetrics = () => {
    const mode = cableState.mode;
    const noiseVal = document.getElementById('cableMetricNoise');
    const noiseBadge = document.getElementById('cableMetricNoiseBadge');
    const noiseDesc = document.getElementById('cableMetricNoiseDesc');

    const spaceVal = document.getElementById('cableMetricSpace');
    const spaceBadge = document.getElementById('cableMetricSpaceBadge');
    const spaceDesc = document.getElementById('cableMetricSpaceDesc');

    const hiddenVal = document.getElementById('cableMetricHidden');
    const hiddenBadge = document.getElementById('cableMetricHiddenBadge');
    const hiddenDesc = document.getElementById('cableMetricHiddenDesc');

    const holdVal = document.getElementById('cableMetricHold');
    const holdBadge = document.getElementById('cableMetricHoldBadge');
    const holdDesc = document.getElementById('cableMetricHoldDesc');

    let activeDevCount = 0;
    if (cableState.devices.monitor) activeDevCount++;
    if (cableState.devices.macbook) activeDevCount++;
    if (cableState.devices.iphone) activeDevCount++;
    if (cableState.devices.screenbar) activeDevCount++;

    if (mode === 'chaos') {
      if (noiseVal) noiseVal.textContent = '94%';
      if (noiseBadge) {
        noiseBadge.textContent = 'Критический хаос';
        noiseBadge.className = 'cable-metric-badge badge-bad';
      }
      if (noiseDesc) noiseDesc.textContent = 'Провода хаотично разбросаны по столу, мешают мыши и создают визуальный шум';

      if (spaceVal) spaceVal.textContent = '-38%';
      if (spaceBadge) {
        spaceBadge.textContent = 'Захламлено';
        spaceBadge.className = 'cable-metric-badge badge-bad';
      }
      if (spaceDesc) spaceDesc.textContent = 'Провода и адаптеры отнимают рабочее место перед экраном';

      if (hiddenVal) hiddenVal.textContent = `0 из ${activeDevCount}`;
      if (hiddenBadge) {
        hiddenBadge.textContent = 'Все на виду';
        hiddenBadge.className = 'cable-metric-badge badge-bad';
      }
      if (hiddenDesc) hiddenDesc.textContent = 'Кабели свисают с торца стола без какой-либо фиксации';

      if (holdVal) holdVal.textContent = '0 кгс';
      if (holdBadge) {
        holdBadge.textContent = 'Нет замка';
        holdBadge.className = 'cable-metric-badge badge-bad';
      }
      if (holdDesc) holdDesc.textContent = 'Опасность случайно задеть шнур ногой или пролить кофе';
    } else if (mode === 'xray') {
      if (noiseVal) noiseVal.textContent = '0%';
      if (noiseBadge) {
        noiseBadge.textContent = 'Скрытая инженерия';
        noiseBadge.className = 'cable-metric-badge badge-tech';
      }
      if (noiseDesc) noiseDesc.textContent = 'Двухканальный Т-паз физически разделяет 220V и высокоскоростные линии данных';

      if (spaceVal) spaceVal.textContent = '+40%';
      if (spaceBadge) {
        spaceBadge.textContent = 'Клиренс 90 мм';
        spaceBadge.className = 'cable-metric-badge badge-good';
      }
      if (spaceDesc) spaceDesc.textContent = 'Под полку легко помещается полноразмерная клавиатура и планшет';

      if (hiddenVal) hiddenVal.textContent = `${activeDevCount} канала`;
      if (hiddenBadge) {
        hiddenBadge.textContent = 'Экранировано';
        hiddenBadge.className = 'cable-metric-badge badge-tech';
      }
      if (hiddenDesc) hiddenDesc.textContent = 'Высокочастотные экраны кабелей исключают электромагнитные наводки';

      if (holdVal) holdVal.textContent = '4× N52';
      if (holdBadge) {
        holdBadge.textContent = 'Т-паз Д16Т';
        holdBadge.className = 'cable-metric-badge badge-tech';
      }
      if (holdDesc) holdDesc.textContent = 'Неодимовые муфты удерживают корд с силой до 12 Ньютонов';
    } else {
      // Stealth Mode (Default Zen)
      if (noiseVal) noiseVal.textContent = '0%';
      if (noiseBadge) {
        noiseBadge.textContent = 'Идеальный Дзен';
        noiseBadge.className = 'cable-metric-badge badge-good';
      }
      if (noiseDesc) noiseDesc.textContent = 'Все провода скрыты под полкой в алюминиевом профиле Т-паза';

      if (spaceVal) spaceVal.textContent = '+40%';
      if (spaceBadge) {
        spaceBadge.textContent = 'Клавиатура спрятана';
        spaceBadge.className = 'cable-metric-badge badge-good';
      }
      if (spaceDesc) spaceDesc.textContent = 'Клавиатура и мышь легко убираются в нишу под подставку (90 мм)';

      if (hiddenVal) hiddenVal.textContent = `${activeDevCount} из ${activeDevCount}`;
      if (hiddenBadge) {
        hiddenBadge.textContent = '100% Stealth';
        hiddenBadge.className = 'cable-metric-badge badge-good';
      }
      if (hiddenDesc) hiddenDesc.textContent = 'Кабели питания, Thunderbolt 4 и MagSafe полностью невидимы';

      if (holdVal) holdVal.textContent = '4× N52';
      if (holdBadge) {
        holdBadge.textContent = '1.2 кг на отрыв';
        holdBadge.className = 'cable-metric-badge badge-good';
      }
      if (holdDesc) holdDesc.textContent = 'Неодимовые фиксаторы надежно удерживают кабели в желобе';
    }
  };

  const toggleCableDevice = (deviceId) => {
    if (!cableState.devices.hasOwnProperty(deviceId)) return;
    cableState.devices[deviceId] = !cableState.devices[deviceId];
    soundEngine.play('click');

    const btnIdMap = {
      monitor: 'devToggleMonitor',
      macbook: 'devToggleMacbook',
      iphone: 'devToggleIPhone',
      screenbar: 'devToggleScreenbar'
    };

    const btn = document.getElementById(btnIdMap[deviceId]);
    if (btn) {
      btn.classList.toggle('active', cableState.devices[deviceId]);
    }

    const titles = {
      monitor: 'Studio Display 5K',
      macbook: 'MacBook Pro M3',
      iphone: 'iPhone MagSafe Stand',
      screenbar: 'Лампа ScreenBar'
    };

    showToast(`${titles[deviceId]}: ${cableState.devices[deviceId] ? 'подключен к сетапу' : 'отключен'}`);
    updateCableMetrics();
  };

  const initCableSimulator = () => {
    const canvas = document.getElementById('cablePhysicsCanvas');
    if (!canvas || cableState.isInitialized) return;
    cableState.isInitialized = true;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1200;
    let height = 540;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const parentEl = canvas.parentElement || document.getElementById('cableCanvasBox');
      const parentW = parentEl ? parentEl.clientWidth : 0;
      const parentH = parentEl ? parentEl.clientHeight : 0;

      if (rect.width > 0 && rect.height > 0) {
        width = rect.width;
        height = rect.height;
      } else if (parentW > 0) {
        width = parentW;
        height = parentH > 0 ? parentH : Math.round(Math.min(580, Math.max(340, width * 0.48)));
      } else {
        const container = document.querySelector('#labTabCables .cable-physics-card') || document.querySelector('.container');
        const contW = container ? container.clientWidth : 0;
        if (contW > 0) {
          width = contW;
          height = Math.round(Math.min(580, Math.max(340, width * 0.48)));
        } else {
          width = 1200;
          height = 540;
        }
      }
      width = Math.max(320, Math.round(width));
      height = Math.max(340, Math.round(height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // 4 Authentic Setup Cables
    const cableConfigs = [
      {
        id: 'tb4',
        device: 'macbook',
        name: 'Thunderbolt 4 Pro (MacBook M3)',
        color: '#334155',
        weaveColor: '#64748b',
        sheenColor: 'rgba(56, 189, 248, 0.6)',
        photonColor: '#38bdf8',
        width: 6.5,
        ledColor: '#38bdf8',
        spec: '40 Gbps // 100W PD // Оплетка Kevlar // Ø6.5mm',
        segs: 26,
        // Relative anchors
        getChaosTargets: (w, h, sX, sW, sY) => {
          const isMob = w < 640;
          const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
          const mbW = (isMob ? 85 : 100) * sc;
          const mbX = isMob ? (sX - mbW - 8) : (sX - 85);
          const p0 = { x: mbX + mbW - 2, y: h * (isMob ? 0.54 : 0.62) };
          const pEnd = { x: w * 0.44, y: sY + 16 };
          return [p0, { x: sX + 10, y: h * 0.72 }, { x: w * 0.35, y: h * 0.80 }, { x: w * 0.40, y: h * 0.68 }, pEnd];
        },
        getStealthTargets: (w, h, sX, sW, sY) => {
          const isMob = w < 640;
          const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
          const mbW = (isMob ? 85 : 100) * sc;
          const mbX = isMob ? (sX - mbW - 8) : (sX - 85);
          const p0 = { x: mbX + mbW - 2, y: h * (isMob ? 0.54 : 0.62) };
          const p1 = { x: sX - 6, y: sY + 18 };
          const pEnd = { x: sX + sW * 0.22, y: sY + 16 };
          return [p0, p1, pEnd];
        }
      },
      {
        id: 'display',
        device: 'monitor',
        name: 'DisplayPort 2.1 (Studio Display 5K)',
        color: '#0f172a',
        weaveColor: '#1e293b',
        sheenColor: 'rgba(251, 191, 36, 0.6)',
        photonColor: '#fbbf24',
        width: 7.0,
        ledColor: '#fbbf24',
        spec: '5K Retina @ 120Hz // 80 Gbps // Экранирован // Ø7.0mm',
        segs: 24,
        getChaosTargets: (w, h, sX, sW, sY) => {
          // Drooping messily behind monitor and pooling onto tabletop
          const p0 = { x: w * 0.50, y: sY - 40 };
          const pEnd = { x: w * 0.48, y: sY + 36 };
          return [p0, { x: w * 0.53, y: sY + 12 }, { x: w * 0.55, y: h * 0.66 }, { x: w * 0.51, y: h * 0.68 }, pEnd];
        },
        getStealthTargets: (w, h, sX, sW, sY) => {
          // Perfectly straight drop behind the monitor stand into slot 2
          const p0 = { x: w * 0.50, y: sY - 40 };
          const pEnd = { x: w * 0.50, y: sY + 16 };
          return [p0, pEnd];
        }
      },
      {
        id: 'magsafe',
        device: 'iphone',
        name: 'MagSafe 3 Fast Charge (iPhone Stand)',
        color: '#e2e8f0',
        weaveColor: '#cbd5e1',
        sheenColor: 'rgba(16, 185, 129, 0.7)',
        photonColor: '#10b981',
        width: 4.8,
        ledColor: '#10b981',
        spec: '140W Qi2 Fast Charge // Силикон // Ø4.8mm',
        segs: 24,
        getChaosTargets: (w, h, sX, sW, sY) => {
          const isMob = w < 640;
          const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
          const phW = 32 * sc;
          const phX = isMob ? (sX + sW + 8 + phW / 2) : (sX + sW + 45);
          const p0 = { x: phX, y: h * (isMob ? 0.54 : 0.64) };
          const pEnd = { x: sX + sW * 0.78, y: sY + 16 };
          return [p0, { x: sX + sW + 6, y: h * 0.74 }, { x: sX + sW - 15, y: h * 0.78 }, { x: sX + sW - 30, y: h * 0.65 }, pEnd];
        },
        getStealthTargets: (w, h, sX, sW, sY) => {
          const isMob = w < 640;
          const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
          const phW = 32 * sc;
          const phX = isMob ? (sX + sW + 8 + phW / 2) : (sX + sW + 45);
          const p0 = { x: phX, y: h * (isMob ? 0.54 : 0.64) };
          const p1 = { x: sX + sW + 6, y: sY + 18 };
          const pEnd = { x: sX + sW * 0.78, y: sY + 16 };
          return [p0, p1, pEnd];
        }
      },
      {
        id: 'power',
        device: 'monitor',
        name: 'AC Mains 220V (Блок питания)',
        color: '#18181b',
        weaveColor: '#27272a',
        sheenColor: 'rgba(249, 115, 22, 0.5)',
        photonColor: '#f97316',
        width: 8.5,
        ledColor: '#f97316',
        spec: '220V 16A Заземление // Скрытый лоток-ложемент // Ø8.5mm',
        segs: 28,
        getChaosTargets: (w, h, sX, sW, sY) => {
          // Ugly dangling cord to the floor with power brick
          const p0 = { x: w * 0.08, y: h - 25 };
          const pEnd = { x: w * 0.38, y: sY + 16 };
          return [p0, { x: w * 0.16, y: h - 45 }, { x: w * 0.22, y: h * 0.70 }, { x: w * 0.30, y: sY + 35 }, pEnd];
        },
        getStealthTargets: (w, h, sX, sW, sY) => {
          // Concealed vertical run along the back leg into rear cradle
          const p0 = { x: w * 0.08, y: h - 25 };
          const p1 = { x: sX + 24, y: h * 0.58 };
          const pEnd = { x: sX + sW * 0.38, y: sY + 16 };
          return [p0, p1, pEnd];
        }
      }
    ];

    const buildCables = () => {
      const isMobile = width < 640;
      const shelfW = isMobile ? Math.min(width * 0.58, 300) : Math.min(Math.max(width * 0.60, 480), 760);
      const shelfX = (width - shelfW) / 2;
      const shelfY = height * 0.42;

      cableState.cables = cableConfigs.map(cfg => {
        const isChaos = cableState.mode === 'chaos';
        const rawPoints = isChaos
          ? cfg.getChaosTargets(width, height, shelfX, shelfW, shelfY)
          : cfg.getStealthTargets(width, height, shelfX, shelfW, shelfY);

        // Generate smooth sampled points
        const points = [];
        const n = cfg.segs;
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          const idx = t * (rawPoints.length - 1);
          const i0 = Math.floor(idx);
          const i1 = Math.min(i0 + 1, rawPoints.length - 1);
          const frac = idx - i0;

          const px = rawPoints[i0].x + (rawPoints[i1].x - rawPoints[i0].x) * frac;
          const py = rawPoints[i0].y + (rawPoints[i1].y - rawPoints[i0].y) * frac;

          points.push({
            x: px,
            y: py,
            oldX: px,
            oldY: py,
            targetX: px,
            targetY: py,
            pinned: i === 0 || i === n
          });
        }

        const constraints = [];
        for (let i = 0; i < n; i++) {
          const p1 = points[i];
          const p2 = points[i + 1];
          const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          constraints.push({ p1, p2, length: len });
        }

        return { ...cfg, points, constraints };
      });
    };
    buildCables();

    // Resize rebuild
    window.addEventListener('resize', () => {
      resize();
      buildCables();
    }, { passive: true });

    // Interactive pointer handling with cached rect (zero layout thrashing)
    let cachedCanvasRect = null;
    const updateCanvasRect = () => {
      if (canvas) cachedCanvasRect = canvas.getBoundingClientRect();
    };

    window.addEventListener('resize', () => { cachedCanvasRect = null; }, { passive: true });
    window.addEventListener('scroll', () => { cachedCanvasRect = null; }, { passive: true });

    const getPos = (e) => {
      if (!cachedCanvasRect) updateCanvasRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: clientX - (cachedCanvasRect ? cachedCanvasRect.left : 0),
        y: clientY - (cachedCanvasRect ? cachedCanvasRect.top : 0)
      };
    };

    canvas.addEventListener('mousedown', (e) => {
      updateCanvasRect();
      const pos = getPos(e);
      cableState.mousePos = pos;
      let closest = null;
      let closestCable = null;
      let minDist = 40;

      cableState.cables.forEach(c => {
        if (!cableState.devices[c.device]) return;
        c.points.forEach(p => {
          if (p.pinned) return;
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < minDist) {
            minDist = d;
            closest = p;
            closestCable = c;
          }
        });
      });

      cableState.draggedPoint = closest;
      cableState.draggedCable = closestCable;
      if (closest) soundEngine.play('click');
    });

    window.addEventListener('mousemove', (e) => {
      const pos = getPos(e);
      cableState.mousePos = pos;

      let hovered = null;
      let hoveredPt = null;
      let minHovDist = 32;

      cableState.cables.forEach(c => {
        if (!cableState.devices[c.device]) return;
        c.points.forEach(p => {
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < minHovDist) {
            minHovDist = d;
            hovered = c;
            hoveredPt = p;
          }
        });
      });

      cableState.hoveredCable = hovered;
      cableState.hoveredPoint = hoveredPt;
    }, { passive: true });

    window.addEventListener('mouseup', () => {
      if (cableState.draggedPoint && cableState.draggedCable) {
        // If pulled near shelf T-track in Stealth or X-ray, trigger magnetic SNAP
        const shelfY = height * 0.42;
        if (cableState.mode !== 'chaos' && Math.abs(cableState.draggedPoint.y - (shelfY + 18)) < 60) {
          soundEngine.play('snap');
          // Emit spark burst
          for (let s = 0; s < 8; s++) {
            cableState.snapSparks.push({
              x: cableState.draggedPoint.x,
              y: cableState.draggedPoint.y,
              vx: (Math.random() - 0.5) * 6,
              vy: (Math.random() - 0.5) * 6,
              life: 1.0,
              color: '#38bdf8'
            });
          }
          showToast(`${cableState.draggedCable.name} зафиксирован в Т-пазе N52`);
        }
      }
      cableState.draggedPoint = null;
      cableState.draggedCable = null;
    });

    canvas.addEventListener('touchstart', (e) => {
      updateCanvasRect();
      const pos = getPos(e);
      cableState.mousePos = pos;
      let closest = null;
      let closestCable = null;
      let minDist = 48;

      cableState.cables.forEach(c => {
        if (!cableState.devices[c.device]) return;
        c.points.forEach(p => {
          if (p.pinned) return;
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < minDist) {
            minDist = d;
            closest = p;
            closestCable = c;
          }
        });
      });

      cableState.draggedPoint = closest;
      cableState.draggedCable = closestCable;
      if (closest) soundEngine.play('click');
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!cableState.draggedPoint) return;
      if (e.cancelable) e.preventDefault();
      cableState.mousePos = getPos(e);
    }, { passive: false });

    window.addEventListener('touchend', () => {
      cableState.draggedPoint = null;
      cableState.draggedCable = null;
      cableState.hoveredCable = null;
      cableState.hoveredPoint = null;
    });

    // Main Simulation & Rendering Loop
    const stepPhysics = () => {
      cableState.simTick++;
      const isChaos = cableState.mode === 'chaos';
      const isXray = cableState.mode === 'xray';

      // Transition progress easing
      const targetStealth = isChaos ? 0 : 1;
      cableState.stealthProgress += (targetStealth - cableState.stealthProgress) * 0.12;

      const targetXray = isXray ? 1 : 0;
      cableState.xrayProgress += (targetXray - cableState.xrayProgress) * 0.12;

      const targetKeyboard = isChaos ? 0 : 1;
      cableState.keyboardProgress += (targetKeyboard - cableState.keyboardProgress) * 0.08;

      const isMobile = width < 640;
      const uiScale = isMobile ? Math.max(0.55, Math.min(0.85, width / 520)) : 1.0;
      const shelfW = isMobile ? Math.min(width * 0.58, 300) : Math.min(Math.max(width * 0.60, 480), 760);
      const shelfX = (width - shelfW) / 2;
      const shelfY = height * 0.42;

      // Update Cable target interpolation and physics
      cableState.cables.forEach(cable => {
        if (!cableState.devices[cable.device]) return;

        const chaosTargets = cable.getChaosTargets(width, height, shelfX, shelfW, shelfY);
        const stealthTargets = cable.getStealthTargets(width, height, shelfX, shelfW, shelfY);
        const n = cable.points.length - 1;

        cable.points.forEach((p, idx) => {
          if (p === cableState.draggedPoint) {
            p.x = cableState.mousePos.x;
            p.y = cableState.mousePos.y;
            p.oldX = p.x;
            p.oldY = p.y;
            return;
          }

          const t = idx / n;

          // Chaos target
          const cIdx = t * (chaosTargets.length - 1);
          const ci0 = Math.floor(cIdx);
          const ci1 = Math.min(ci0 + 1, chaosTargets.length - 1);
          const cFrac = cIdx - ci0;
          const cx = chaosTargets[ci0].x + (chaosTargets[ci1].x - chaosTargets[ci0].x) * cFrac;
          const cy = chaosTargets[ci0].y + (chaosTargets[ci1].y - chaosTargets[ci0].y) * cFrac;

          // Stealth target
          const sIdx = t * (stealthTargets.length - 1);
          const si0 = Math.floor(sIdx);
          const si1 = Math.min(si0 + 1, stealthTargets.length - 1);
          const sFrac = sIdx - si0;
          const sx = stealthTargets[si0].x + (stealthTargets[si1].x - stealthTargets[si0].x) * sFrac;
          const sy = stealthTargets[si0].y + (stealthTargets[si1].y - stealthTargets[si0].y) * sFrac;

          // Blend targets based on stealthProgress
          const tx = cx + (sx - cx) * cableState.stealthProgress;
          const ty = cy + (sy - cy) * cableState.stealthProgress;

          if (isChaos) {
            // In chaos: springy Verlet physics
            let vx = (p.x - p.oldX) * 0.96;
            let vy = (p.y - p.oldY) * 0.96;
            p.oldX = p.x;
            p.oldY = p.y;
            p.x += vx + (tx - p.x) * 0.08;
            p.y += vy + (ty - p.y) * 0.08 + 0.15; // gravity
          } else {
            // In stealth/x-ray: smooth magnetic rail lock
            p.x += (tx - p.x) * 0.18;
            p.y += (ty - p.y) * 0.18;
            p.oldX = p.x;
            p.oldY = p.y;
          }
        });

        // Verlet constraint relaxation (2 passes)
        if (isChaos) {
          for (let iter = 0; iter < 2; iter++) {
            cable.constraints.forEach(c => {
              const dx = c.p2.x - c.p1.x;
              const dy = c.p2.y - c.p1.y;
              const curDist = Math.hypot(dx, dy) || 1;
              const delta = (curDist - c.length) / curDist;
              if (!c.p1.pinned && c.p1 !== cableState.draggedPoint) {
                c.p1.x += dx * 0.4 * delta;
                c.p1.y += dy * 0.4 * delta;
              }
              if (!c.p2.pinned && c.p2 !== cableState.draggedPoint) {
                c.p2.x -= dx * 0.4 * delta;
                c.p2.y -= dy * 0.4 * delta;
              }
            });
          }
        }
      });

      // --- RENDERING CANVAS SCENE ---
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // 1. Studio Ambient Wall Backdrop & Grid
      const wallGrad = ctx.createLinearGradient(0, 0, 0, height);
      wallGrad.addColorStop(0, '#0c1017');
      wallGrad.addColorStop(0.45, '#131822');
      wallGrad.addColorStop(1, '#090d14');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, width, height);

      // Fine architectural grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
      }
      for (let y = 0; y < height; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
      }

      // Soft ScreenBar task light glow cone
      if (cableState.devices.screenbar) {
        const lightGrad = ctx.createRadialGradient(width * 0.50, height * 0.16, 20, width * 0.50, height * 0.55, 340);
        lightGrad.addColorStop(0, 'rgba(254, 243, 199, 0.12)');
        lightGrad.addColorStop(0.5, 'rgba(254, 243, 199, 0.04)');
        lightGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
        ctx.fillStyle = lightGrad;
        ctx.beginPath();
        ctx.moveTo(width * 0.50 - 90, height * 0.18);
        ctx.lineTo(width * 0.50 + 90, height * 0.18);
        ctx.lineTo(width * 0.50 + 320, height * 0.85);
        ctx.lineTo(width * 0.50 - 320, height * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // 2. The Executive Tabletop (Wood surface in perspective)
      const tableY = height * 0.44;
      const deskBottom = height - 20;

      // Tabletop Wood Gradient
      const deskGrad = ctx.createLinearGradient(0, tableY, 0, deskBottom);
      deskGrad.addColorStop(0, '#1c2430');
      deskGrad.addColorStop(0.3, '#222c3b');
      deskGrad.addColorStop(0.85, '#161c27');
      deskGrad.addColorStop(1, '#0e1219');
      ctx.fillStyle = deskGrad;
      ctx.beginPath();
      ctx.moveTo(0, tableY);
      ctx.lineTo(width, tableY);
      ctx.lineTo(width, deskBottom);
      ctx.lineTo(0, deskBottom);
      ctx.closePath();
      ctx.fill();

      // Front Chamfer Bevel of Desk
      ctx.fillStyle = '#0a0d13';
      ctx.fillRect(0, deskBottom, width, 20);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, deskBottom); ctx.lineTo(width, deskBottom); ctx.stroke();

      // Wood Grain Lines on Tabletop
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.lineWidth = 1;
      for (let gy = tableY + 20; gy < deskBottom; gy += 18) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(width * 0.3, gy + 3, width * 0.7, gy - 2, width, gy + 1);
        ctx.stroke();
      }

      // 3. Felt Wool Desk Mat
      const matW = Math.min(width * 0.72, 840);
      const matX = (width - matW) / 2;
      const matY = tableY + 35;
      const matH = deskBottom - matY - 14;

      // Soft drop shadow without expensive shadowBlur
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(matX, matY + 4, matW, matH + 4, 10) : ctx.rect(matX, matY + 4, matW, matH + 4);
      ctx.fill();

      // Felt mat body
      ctx.fillStyle = '#171c26';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(matX, matY, matW, matH, 8) : ctx.rect(matX, matY, matW, matH);
      ctx.fill();

      // Mat stitch line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(matX + 4, matY + 4, matW - 8, matH - 8);
      ctx.setLineDash([]);

      // 4. Wall Outlet & Power Brick (Bottom Left)
      const wallX = width * 0.08;
      const wallY = height - 28;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(wallX - 16, wallY - 12, 32, 24, 4) : ctx.rect(wallX - 16, wallY - 12, 32, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(wallX - 6, wallY, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(wallX + 6, wallY, 3, 0, Math.PI * 2); ctx.fill();

      // In Chaos mode: heavy power brick on floor
      if (isChaos) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(width * 0.16, height - 34, 46, 22);
        ctx.strokeStyle = '#334155';
        ctx.strokeRect(width * 0.16, height - 34, 46, 22);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 7px monospace';
        ctx.fillText('140W BRICK', width * 0.16 + 4, height - 20);
      }

      // 5. RENDER CABLES (Underneath the shelf in Stealth, Over desk in Chaos)
      cableState.cables.forEach(cable => {
        if (!cableState.devices[cable.device]) return;
        const pts = cable.points;
        if (pts.length < 2) return;

        // Shadow pass (crisp offset without multi-pass Gaussian blur)
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y + 4);
        for (let i = 1; i < pts.length; i++) {
          const xc = (pts[i].x + pts[i - 1].x) / 2;
          const yc = (pts[i].y + pts[i - 1].y) / 2 + 4;
          ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y + 4, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y + 4);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = cable.width + 2;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Core Cable Jacket
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          const xc = (pts[i].x + pts[i - 1].x) / 2;
          const yc = (pts[i].y + pts[i - 1].y) / 2;
          ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.strokeStyle = cable.color;
        ctx.lineWidth = cable.width;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Braided Weave Texture
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          const xc = (pts[i].x + pts[i - 1].x) / 2;
          const yc = (pts[i].y + pts[i - 1].y) / 2;
          ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.strokeStyle = cable.weaveColor;
        ctx.lineWidth = cable.width * 0.45;
        ctx.stroke();
        ctx.restore();

        // Specular Crest Light
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y - cable.width * 0.15);
        for (let i = 1; i < pts.length; i++) {
          const xc = (pts[i].x + pts[i - 1].x) / 2;
          const yc = (pts[i].y + pts[i - 1].y) / 2 - cable.width * 0.15;
          ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y - cable.width * 0.15, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y - cable.width * 0.15);
        ctx.strokeStyle = cable.sheenColor;
        ctx.lineWidth = cable.width * 0.25;
        ctx.stroke();

        // X-Ray Animated Energy & Data Photon Pulses
        if (cableState.xrayProgress > 0.05) {
          ctx.save();
          ctx.globalAlpha = cableState.xrayProgress;
          const pulseSpeed = cable.id === 'tb4' ? 0.08 : 0.05;
          const pPhase = (cableState.simTick * pulseSpeed) % 1;

          for (let k = 0; k < 3; k++) {
            const frac = (pPhase + k * 0.33) % 1;
            const ptIdx = frac * (pts.length - 1);
            const p0 = pts[Math.floor(ptIdx)];
            const p1 = pts[Math.min(Math.floor(ptIdx) + 1, pts.length - 1)];
            const sub = ptIdx - Math.floor(ptIdx);
            const px = p0.x + (p1.x - p0.x) * sub;
            const py = p0.y + (p1.y - p0.y) * sub;

            const glow = ctx.createRadialGradient(px, py, 1, px, py, 10);
            glow.addColorStop(0, cable.photonColor);
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }

        // Metal Connectors at endpoints
        const drawPlug = (pt) => {
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(pt.x - 6, pt.y - 6, 12, 12, 2) : ctx.rect(pt.x - 6, pt.y - 6, 12, 12);
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Glowing LED
          ctx.fillStyle = cable.ledColor;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2); ctx.fill();
        };
        drawPlug(pts[0]);
        drawPlug(pts[pts.length - 1]);
      });

      // 6. Mechanical Keyboard & Mouse (Slides dynamically!)
      const kbW = 150 * uiScale;
      const kbH = 48 * uiScale;
      const kbTuckedY = shelfY + 12;
      const kbOutY = tableY + 95 * uiScale;
      const kbY = kbOutY + (kbTuckedY - kbOutY) * cableState.keyboardProgress;
      const kbX = width * 0.44;

      // Keyboard shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(kbX - kbW / 2, kbY + 3, kbW, kbH, 6) : ctx.rect(kbX - kbW / 2, kbY + 3, kbW, kbH);
      ctx.fill();

      // Keyboard base
      ctx.fillStyle = '#111620';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(kbX - kbW / 2, kbY, kbW, kbH, 5) : ctx.rect(kbX - kbW / 2, kbY, kbW, kbH);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Keycap rows
      ctx.fillStyle = '#1e293b';
      const kCols = isMobile ? 8 : 12;
      const kRows = 3;
      for (let r = 0; r < kRows; r++) {
        for (let c = 0; c < kCols; c++) {
          const kx = kbX - kbW / 2 + 6 * uiScale + c * (kbW / (kCols + 0.5));
          const ky = kbY + 5 * uiScale + r * (kbH / (kRows + 0.8));
          ctx.fillRect(kx, ky, 8 * uiScale, 7 * uiScale);
        }
      }

      // Mouse on the right
      const mouseX = isMobile ? kbX + kbW / 2 + 18 : kbX + kbW / 2 + 45;
      const mouseY = kbY + 4;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(mouseX - 10 * uiScale, mouseY, 20 * uiScale, 32 * uiScale, 8) : ctx.rect(mouseX - 10 * uiScale, mouseY, 20 * uiScale, 32 * uiScale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.stroke();

      // 7. THE GEEKNOOK FOCUS STATION SHELF (Solid Oak / X-Ray Blueprint)
      const shelfThickness = 18;
      const legW = 24;
      const legH = 34;
      const leftLegX = shelfX + 24;
      const rightLegX = shelfX + shelfW - 24 - legW;

      // Aluminum D16T Legs
      const drawLeg = (lx) => {
        const legGrad = ctx.createLinearGradient(lx, shelfY + shelfThickness, lx + legW, shelfY + shelfThickness);
        legGrad.addColorStop(0, '#334155');
        legGrad.addColorStop(0.5, '#64748b');
        legGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = legGrad;
        ctx.fillRect(lx, shelfY + shelfThickness, legW, legH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.strokeRect(lx, shelfY + shelfThickness, legW, legH);

        // Hex bolt
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(lx + legW / 2, shelfY + shelfThickness + legH / 2, 3, 0, Math.PI * 2); ctx.fill();

        // Natural Cork foot pad
        ctx.fillStyle = '#b45309';
        ctx.fillRect(lx, shelfY + shelfThickness + legH - 4, legW, 4);
      };
      drawLeg(leftLegX);
      drawLeg(rightLegX);

      // Under-Shelf T-Track Aluminum Guide Rail (Revealed in X-Ray and partially in Stealth)
      const railH = 14;
      const railY = shelfY + shelfThickness;
      const railX = shelfX + 50;
      const railW = shelfW - 100;

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(railX, railY, railW, railH, 3) : ctx.rect(railX, railY, railW, railH);
      ctx.fill();
      ctx.strokeStyle = cableState.xrayProgress > 0 ? '#38bdf8' : 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 4 Neodymium N52 magnetic brackets on the T-Track
      const slotRels = [0.22, 0.44, 0.62, 0.78];
      const slotLabels = ['N52-A', 'N52-B', 'N52-C', 'N52-D'];
      slotRels.forEach((rel, sIdx) => {
        const sx = shelfX + shelfW * rel;
        ctx.fillStyle = cableState.mode === 'chaos' ? '#334155' : '#0284c7';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(sx - 12, railY + 1, 24, railH - 2, 2) : ctx.rect(sx - 12, railY + 1, 24, railH - 2);
        ctx.fill();

        if (cableState.mode !== 'chaos') {
          // Magnet cyan pulse
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath(); ctx.arc(sx, railY + railH / 2, 2, 0, Math.PI * 2); ctx.fill();
        }

        if (cableState.xrayProgress > 0.3) {
          ctx.save();
          ctx.globalAlpha = cableState.xrayProgress;
          ctx.font = 'bold 7px monospace';
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.fillText(slotLabels[sIdx].toUpperCase(), sx, railY - 4);
          ctx.restore();
        }
      });

      // The Solid Oak Wood Shelf Plank
      // Drop shadow of shelf on desk (zero blur overhead)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(shelfX, shelfY + 8, shelfW, shelfThickness + 4, 6) : ctx.rect(shelfX, shelfY + 8, shelfW, shelfThickness + 4);
      ctx.fill();

      if (cableState.xrayProgress > 0.02) {
        // X-Ray Mode: Translucent glass blueprint with glowing edge
        ctx.fillStyle = `rgba(15, 23, 42, ${1 - cableState.xrayProgress * 0.75})`;
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.4 + cableState.xrayProgress * 0.6})`;
        ctx.lineWidth = 1.5;
      } else {
        // Normal Solid Oak plank
        const oakGrad = ctx.createLinearGradient(shelfX, shelfY, shelfX, shelfY + shelfThickness);
        oakGrad.addColorStop(0, '#e5be82');
        oakGrad.addColorStop(0.3, '#d4a359');
        oakGrad.addColorStop(0.7, '#c69248');
        oakGrad.addColorStop(1, '#a6722e');
        ctx.fillStyle = oakGrad;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1;
      }

      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(shelfX, shelfY, shelfW, shelfThickness, 4) : ctx.rect(shelfX, shelfY, shelfW, shelfThickness);
      ctx.fill();
      ctx.stroke();

      // Wood Grain Lines on the shelf top (if not fully X-ray)
      if (cableState.xrayProgress < 0.8) {
        ctx.save();
        ctx.globalAlpha = 1 - cableState.xrayProgress;
        ctx.strokeStyle = 'rgba(120, 70, 20, 0.22)';
        ctx.lineWidth = 1;
        for (let gx = shelfX + 20; gx < shelfX + shelfW - 20; gx += 45) {
          ctx.beginPath();
          ctx.moveTo(gx, shelfY + 2);
          ctx.bezierCurveTo(gx + 10, shelfY + 8, gx - 8, shelfY + 12, gx + 5, shelfY + shelfThickness - 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // X-Ray center technical branding
      if (cableState.xrayProgress > 0.2) {
        ctx.save();
        ctx.globalAlpha = cableState.xrayProgress;
        ctx.font = 'bold 8px monospace';
        ctx.fillStyle = '#7dd3fc';
        ctx.textAlign = 'center';
        ctx.fillText('FOCUS STATION // INTERNAL T-TRACK CABLE TRAY & DUAL BUS', width * 0.50, shelfY + 11);
        ctx.restore();
      }

      // 8. THE DEVICES ON THE DESK

      // A. Studio Display 5K (Center, resting on Focus Station)
      if (cableState.devices.monitor) {
        const monW = 200 * uiScale;
        const monH = 125 * uiScale;
        const monX = width * 0.50 - monW / 2;
        const monY = shelfY - monH - 16 * uiScale;

        // Monitor Pedestal
        ctx.fillStyle = '#475569';
        ctx.fillRect(width * 0.50 - 14 * uiScale, shelfY - 16 * uiScale, 28 * uiScale, 16 * uiScale);
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(width * 0.50 - 28 * uiScale, shelfY - 4, 56 * uiScale, 4, 2) : ctx.rect(width * 0.50 - 28 * uiScale, shelfY - 4, 56 * uiScale, 4);
        ctx.fill();

        // Monitor Frame & Screen Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(monX, monY + 4, monW, monH + 4, 8) : ctx.rect(monX, monY + 4, monW, monH + 4);
        ctx.fill();

        // Monitor Frame & Screen Body
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(monX, monY, monW, monH, 8) : ctx.rect(monX, monY, monW, monH);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Screen Wallpaper
        const screenGrad = ctx.createLinearGradient(monX, monY, monX + monW, monY + monH);
        screenGrad.addColorStop(0, '#1e1b4b');
        screenGrad.addColorStop(0.5, '#4338ca');
        screenGrad.addColorStop(0.85, '#06b6d4');
        screenGrad.addColorStop(1, '#f43f5e');
        ctx.fillStyle = screenGrad;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(monX + 5, monY + 5, monW - 10, monH - 12, 4) : ctx.rect(monX + 5, monY + 5, monW - 10, monH - 12);
        ctx.fill();

        // Screen UI Clock & Status
        ctx.font = `bold ${Math.max(9, Math.round(11 * uiScale))}px system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.textAlign = 'center';
        ctx.fillText('10:42', width * 0.50, monY + 28 * uiScale);

        // ScreenBar Light atop Monitor
        if (cableState.devices.screenbar) {
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(width * 0.50 - 50 * uiScale, monY - 6 * uiScale, 100 * uiScale, 5 * uiScale, 2) : ctx.rect(width * 0.50 - 50 * uiScale, monY - 6 * uiScale, 100 * uiScale, 5 * uiScale);
          ctx.fill();
          ctx.strokeStyle = 'rgba(254, 243, 199, 0.6)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // B. MacBook Pro 16" (Left side on desk)
      if (cableState.devices.macbook) {
        const mbW = (isMobile ? 85 : 100) * uiScale;
        const mbH = (isMobile ? 56 : 70) * uiScale;
        const mbX = isMobile ? (shelfX - mbW - 8) : (shelfX - 85);
        const mbY = height * (isMobile ? 0.50 : 0.56);

        // Base Keyboard Deck
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(mbX, mbY + 36 * uiScale, mbW, 12 * uiScale, 3) : ctx.rect(mbX, mbY + 36 * uiScale, mbW, 12 * uiScale);
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.stroke();

        // Open Screen Lid
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(mbX + 4, mbY, mbW - 8, 36 * uiScale, 4) : ctx.rect(mbX + 4, mbY, mbW - 8, 36 * uiScale);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.stroke();

        // MacBook Screen Wallpaper
        const mbGrad = ctx.createLinearGradient(mbX, mbY, mbX + mbW, mbY + 36 * uiScale);
        mbGrad.addColorStop(0, '#0f766e');
        mbGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = mbGrad;
        ctx.fillRect(mbX + 6, mbY + 3, mbW - 12, 30 * uiScale);

        // MacBook MagSafe/TB4 Port
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(mbX + mbW - 3, mbY + 38 * uiScale, 3, 5 * uiScale);
      }

      // C. iPhone on MagSafe Stand (Right side on desk)
      if (cableState.devices.iphone) {
        const phW = 30 * uiScale;
        const phH = 46 * uiScale;
        const phX = isMobile ? (shelfX + shelfW + 8 + phW / 2) : (shelfX + shelfW + 45);
        const phY = height * (isMobile ? 0.48 : 0.54);

        // Sculpted Stand Pedestal
        ctx.fillStyle = '#475569';
        ctx.fillRect(phX - 3, phY + 32 * uiScale, 6, 22 * uiScale);
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(phX - 14 * uiScale, phY + 54 * uiScale, 28 * uiScale, 4, 2) : ctx.rect(phX - 14 * uiScale, phY + 54 * uiScale, 28 * uiScale, 4);
        ctx.fill();

        // iPhone Body shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(phX - phW / 2, phY + 4, phW, phH, 6) : ctx.rect(phX - phW / 2, phY + 4, phW, phH);
        ctx.fill();

        // iPhone Body in StandBy
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(phX - phW / 2, phY, phW, phH, 5) : ctx.rect(phX - phW / 2, phY, phW, phH);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.stroke();

        // StandBy screen
        ctx.fillStyle = '#042f2e';
        ctx.fillRect(phX - phW / 2 + 2, phY + 2, phW - 4, phH - 4);
        ctx.fillStyle = '#10b981';
        ctx.font = `bold ${Math.max(7, Math.round(8 * uiScale))}px system-ui`;
        ctx.textAlign = 'center';
        ctx.fillText('⚡ 100%', phX, phY + phH * 0.55);
      }

      // 9. Magnetic Snap Spark Particles
      for (let i = cableState.snapSparks.length - 1; i >= 0; i--) {
        const spark = cableState.snapSparks[i];
        spark.x += spark.vx;
        spark.y += spark.vy;
        spark.life -= 0.04;

        ctx.fillStyle = spark.color;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, Math.max(spark.life * 3, 0.5), 0, Math.PI * 2);
        ctx.fill();

        if (spark.life <= 0) {
          cableState.snapSparks.splice(i, 1);
        }
      }

      // 10. Callout Warning / Success Badges
      if (isChaos) {
        // Red warnings in Chaos mode
        const drawWarning = (wx, wy, text) => {
          ctx.save();
          ctx.font = 'bold 9px system-ui, sans-serif';
          const textW = ctx.measureText(text).width;
          const bw = Math.round(textW + 22);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(wx - bw / 2, wy - 12, bw, 24, 12) : ctx.rect(wx - bw / 2, wy - 12, bw, 24);
          ctx.fill();
          ctx.strokeStyle = '#fca5a5';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(text, wx, wy + 4);
          ctx.restore();
        };

        if (isMobile) {
          drawWarning(width * 0.50, height * 0.86, '⚠️ Хаос: кабели свисают со стола');
        } else {
          drawWarning(width * 0.32, height * 0.78, '⚠️ Провод лежит на мышке');
          drawWarning(width * 0.72, height * 0.76, '⚠️ Кабель цепляет чашку');
        }
      } else if (!isXray) {
        // Green Zen Success Badges in Stealth mode
        const drawZen = (zx, zy, text) => {
          ctx.save();
          ctx.font = 'bold 9px system-ui, sans-serif';
          const textW = ctx.measureText(text).width;
          const bw = Math.round(textW + 22);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.88)';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(zx - bw / 2, zy - 11, bw, 22, 11) : ctx.rect(zx - bw / 2, zy - 11, bw, 22);
          ctx.fill();
          ctx.strokeStyle = '#6ee7b7';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(text, zx, zy + 4);
          ctx.restore();
        };

        if (isMobile) {
          drawZen(width * 0.50, height * 0.86, '✓ Дзен: 100% кабелей спрятаны в лоток');
        } else {
          drawZen(width * 0.26, height * 0.78, '✓ Стол 100% свободен');
          drawZen(width * 0.74, height * 0.78, '✓ Все кабели убраны в Т-паз');
        }
      }

      // 11. Interactive Drag HUD & Telemetry Reticle
      if (cableState.draggedPoint && cableState.draggedCable) {
        const dp = cableState.draggedPoint;
        const dc = cableState.draggedCable;
        const tensionN = (Math.hypot(dp.x - dp.oldX, dp.y - dp.oldY) * 0.4).toFixed(1);

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(dp.x, dp.y, 14, 0, Math.PI * 2); ctx.stroke();

        // Tension readout card
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(dp.x + 18, dp.y - 20, 200, 40, 6) : ctx.rect(dp.x + 18, dp.y - 20, 200, 40);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        ctx.font = 'bold 9px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'left';
        ctx.fillText(dc.name.toUpperCase(), dp.x + 26, dp.y - 6);

        ctx.font = '9px monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`ТЯГА: ${tensionN} Н // СИЛА N52: 12 Н`, dp.x + 26, dp.y + 10);
      } else if (cableState.hoveredPoint && cableState.hoveredCable) {
        const hp = cableState.hoveredPoint;
        const hc = cableState.hoveredCable;

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(hp.x, hp.y, 10, 0, Math.PI * 2); ctx.stroke();

        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(hp.x - 110, hp.y - 42, 220, 36, 6) : ctx.rect(hp.x - 110, hp.y - 42, 220, 36);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.stroke();

        ctx.font = 'bold 9px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'center';
        ctx.fillText(hc.name.toUpperCase(), hp.x, hp.y - 26);

        ctx.font = '8px monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(hc.spec, hp.x, hp.y - 12);
      }

      if (!isCableVisible || activeLabTab !== 'cables') {
        cableState.animFrame = null;
        return;
      }
      cableState.animFrame = requestAnimationFrame(stepPhysics);
    };

    let isCableVisible = true;
    if ('IntersectionObserver' in window) {
      const cableObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          const inView = entry.isIntersecting && entry.intersectionRatio > 0;
          if (activeLabTab === 'cables') {
            isCableVisible = inView;
            if (inView) {
              if (!cableState.animFrame) {
                cableState.animFrame = requestAnimationFrame(stepPhysics);
              }
            } else {
              if (cableState.animFrame) {
                cancelAnimationFrame(cableState.animFrame);
                cableState.animFrame = null;
              }
            }
          } else {
            isCableVisible = false;
            if (cableState.animFrame) {
              cancelAnimationFrame(cableState.animFrame);
              cableState.animFrame = null;
            }
          }
        });
      }, { threshold: [0, 0.05] });
      cableObserver.observe(canvas.parentElement || canvas);
    }

    cableState.startAnimation = () => {
      isCableVisible = true;
      if (cableState.animFrame) {
        cancelAnimationFrame(cableState.animFrame);
        cableState.animFrame = null;
      }
      resize();
      buildCables();
      cableState.animFrame = requestAnimationFrame(stepPhysics);
      updateCableMetrics();
    };

    cableState.stopAnimation = () => {
      if (cableState.animFrame) {
        cancelAnimationFrame(cableState.animFrame);
        cableState.animFrame = null;
      }
    };

    if (activeLabTab === 'cables') {
      cableState.startAnimation();
    } else {
      cableState.animFrame = null;
    }
    updateCableMetrics();
  };

  const setCableMode = (mode) => {
    cableState.mode = mode;
    soundEngine.play(mode === 'magnetic' ? 'snap' : (mode === 'xray' ? 'whoosh' : 'toggle'));

    const chaosBtn = document.getElementById('cableModeChaosBtn');
    const magneticBtn = document.getElementById('cableModeMagneticBtn');
    const xrayBtn = document.getElementById('cableModeXrayBtn');

    if (chaosBtn) chaosBtn.classList.toggle('active', mode === 'chaos');
    if (magneticBtn) magneticBtn.classList.toggle('active', mode === 'magnetic');
    if (xrayBtn) xrayBtn.classList.toggle('active', mode === 'xray');

    const statusPill = document.getElementById('cableStatusPill');
    const statusText = document.getElementById('cableStatusText');

    if (statusPill) {
      statusPill.classList.remove('magnetic', 'xray');
      if (mode === 'magnetic') statusPill.classList.add('magnetic');
      if (mode === 'xray') statusPill.classList.add('xray');
    }

    if (mode === 'magnetic') {
      if (statusText) statusText.textContent = 'T-Track замок: 4 канала зафиксированы';
      showToast('GeekNook Stealth: Все кабели уложены в скрытый желоб');
    } else if (mode === 'xray') {
      if (statusText) statusText.textContent = 'Рентген лотка: Разделение шин 220V и данных';
      showToast('Инженерный Рентген: внутренняя архитектура Т-паза');
    } else {
      if (statusText) statusText.textContent = 'Свободное провисание (Хаос на столе)';
      showToast('Режим без GeekNook: хаос проводов на рабочей поверхности');
    }

    updateCableMetrics();
  };

  const shakeCables = () => {
    soundEngine.play('snap');
    cableState.cables.forEach(c => {
      c.points.forEach(p => {
        if (!p.pinned) {
          p.x += (Math.random() - 0.5) * 80;
          p.y += (Math.random() - 0.5) * 70;
        }
      });
    });
    // Add sparks
    if (cableState.cables.length > 0) {
      const p = cableState.cables[0].points[10];
      if (p) {
        for (let i = 0; i < 10; i++) {
          cableState.snapSparks.push({
            x: p.x + (Math.random() - 0.5) * 60,
            y: p.y + (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 8,
            life: 1.0,
            color: '#38bdf8'
          });
        }
      }
    }
    showToast('⚡ Импульс: проверка упругости оплетки и неодимовых магнитов');
  };

  // --- 2.1 GEEKNOOK ENGINEERING LAB HUB TAB CONTROLLER ---
  let activeLabTab = 'fea'; // 'fea' | 'cables' | 'blueprint'

  const switchLabTab = (tabId) => {
    if (!['fea', 'cables', 'blueprint'].includes(tabId)) return;
    activeLabTab = tabId;
    soundEngine.play('click');

    const btnFea = document.getElementById('labTabBtnFea');
    const btnCables = document.getElementById('labTabBtnCables');
    const btnBlueprint = document.getElementById('labTabBtnBlueprint');

    if (btnFea) {
      btnFea.classList.toggle('active', tabId === 'fea');
      btnFea.setAttribute('aria-selected', tabId === 'fea' ? 'true' : 'false');
    }
    if (btnCables) {
      btnCables.classList.toggle('active', tabId === 'cables');
      btnCables.setAttribute('aria-selected', tabId === 'cables' ? 'true' : 'false');
    }
    if (btnBlueprint) {
      btnBlueprint.classList.toggle('active', tabId === 'blueprint');
      btnBlueprint.setAttribute('aria-selected', tabId === 'blueprint' ? 'true' : 'false');
    }

    const panelFea = document.getElementById('labTabFea');
    const panelCables = document.getElementById('labTabCables');
    const panelBlueprint = document.getElementById('labTabBlueprint');

    if (panelFea) panelFea.style.display = tabId === 'fea' ? 'block' : 'none';
    if (panelCables) panelCables.style.display = tabId === 'cables' ? 'block' : 'none';
    if (panelBlueprint) panelBlueprint.style.display = tabId === 'blueprint' ? 'block' : 'none';

    if (tabId === 'fea') {
      if (typeof cableState.stopAnimation === 'function') {
        cableState.stopAnimation();
      }
      updateFeaDimensions();
      requestAnimationFrame(() => {
        renderFeaCanvas();
      });
    } else {
      if (feaAnimationReq) {
        cancelAnimationFrame(feaAnimationReq);
        feaAnimationReq = null;
        feaState.isShockTesting = false;
      }
      if (tabId === 'cables') {
        if (!cableState.isInitialized) {
          initCableSimulator();
        }
        requestAnimationFrame(() => {
          if (typeof cableState.startAnimation === 'function') {
            cableState.startAnimation();
          }
        });
        setTimeout(() => {
          if (activeLabTab === 'cables' && typeof cableState.startAnimation === 'function' && !cableState.animFrame) {
            cableState.startAnimation();
          }
        }, 60);
      } else if (tabId === 'blueprint') {
        if (typeof cableState.stopAnimation === 'function') {
          cableState.stopAnimation();
        }
      }
    }
  };

  // --- ERGONOMICS POSTURE CALCULATOR (ISO 9241-5) ---
  const ergoState = {
    heightCm: 178,
    deskCm: 75,
    monitorDiag: 27
  };

  const openErgonomicsCalculator = () => {
    updateErgonomicsCalc();
    modalManager.open('ergonomicsModal');
    soundEngine.play('click');
  };

  const selectErgoMonitor = (diag) => {
    ergoState.monitorDiag = Number(diag) || 27;
    document.querySelectorAll('#ergoMonitorChips .ergo-chip').forEach(chip => {
      if (Number(chip.getAttribute('data-diag')) === ergoState.monitorDiag) {
        chip.classList.add('active');
      } else {
        chip.classList.remove('active');
      }
    });
    updateErgonomicsCalc();
    soundEngine.play('click');
  };

  const updateErgonomicsCalc = () => {
    const heightEl = document.getElementById('ergoUserHeight');
    const deskEl = document.getElementById('ergoDeskHeight');
    const heightDisplay = document.getElementById('ergoUserHeightDisplay');
    const deskDisplay = document.getElementById('ergoDeskHeightDisplay');

    if (heightEl) ergoState.heightCm = Number(heightEl.value) || 178;
    if (deskEl) ergoState.deskCm = Number(deskEl.value) || 75;

    if (heightDisplay) heightDisplay.textContent = `${ergoState.heightCm} см`;
    if (deskDisplay) deskDisplay.textContent = `${ergoState.deskCm} см`;

    // Ergonomic ISO 9241 formula
    const seatedEyeLevelFromFloor = Math.round((ergoState.heightCm * 0.43) + 42);
    const monitorBaseHeights = { 24: 36, 27: 41, 32: 45, 34: 43 };
    const monitorHeightFromDesk = monitorBaseHeights[ergoState.monitorDiag] || 41;
    const currentTopBezelFromFloor = ergoState.deskCm + monitorHeightFromDesk;

    const deltaCm = seatedEyeLevelFromFloor - currentTopBezelFromFloor;
    const recommendedLift = Math.max(7, Math.min(12, Math.round(deltaCm > 0 ? deltaCm : 9)));

    const rawNeckTiltDeg = Math.round(Math.max(12, (ergoState.heightCm - 160) * 0.5 + (75 - ergoState.deskCm) * 0.4));
    const spineLoadKg = Math.round(rawNeckTiltDeg * 0.65 + 4);

    const eyeValEl = document.getElementById('ergoEyeLevelVal');
    const liftValEl = document.getElementById('ergoLiftDeltaVal');
    const neckValEl = document.getElementById('ergoNeckAngleVal');
    const textEl = document.getElementById('ergoRecommendationText');

    if (eyeValEl) eyeValEl.textContent = `${seatedEyeLevelFromFloor} см`;
    if (liftValEl) liftValEl.textContent = `+${recommendedLift}.0 см`;
    if (neckValEl) neckValEl.textContent = `0–3° (Норма)`;

    if (textEl) {
      textEl.innerHTML = `Без подставки при вашем росте (${ergoState.heightCm} см) угол наклона головы составляет <strong>${rawNeckTiltDeg}°</strong>, создавая статическое давление до <strong>${spineLoadKg} кг</strong> на шейные позвонки C1–C7. Подставка Focus Station высотой 9 см выравнивает линию взгляда строго по ISO 9241, разгружая плечевой пояс.`;
    }
  };

  const applyErgonomicsRecommendation = () => {
    closeModal('ergonomicsModal');
    openConfigurator();
    soundEngine.play('click');
    showToast('Параметры эргономики применены к конфигуратору!');
  };

  // --- 3D CAD LIBRARY & B2B ASSET DOWNLOAD ---
  const switchCadModalTab = (tabId) => {
    const calcPanel = document.getElementById('cadTabPanelCalc');
    const assetsPanel = document.getElementById('cadTabPanelAssets');
    const calcBtn = document.getElementById('cadTabBtnCalc');
    const assetsBtn = document.getElementById('cadTabBtnAssets');

    if (!calcPanel || !assetsPanel) return;

    if (tabId === 'assets') {
      calcPanel.classList.add('hidden');
      calcPanel.style.display = 'none';
      assetsPanel.classList.remove('hidden');
      assetsPanel.style.display = 'block';

      if (calcBtn) {
        calcBtn.classList.remove('active');
        calcBtn.setAttribute('aria-selected', 'false');
      }
      if (assetsBtn) {
        assetsBtn.classList.add('active');
        assetsBtn.setAttribute('aria-selected', 'true');
      }
    } else {
      assetsPanel.classList.add('hidden');
      assetsPanel.style.display = 'none';
      calcPanel.classList.remove('hidden');
      calcPanel.style.display = 'block';

      if (assetsBtn) {
        assetsBtn.classList.remove('active');
        assetsBtn.setAttribute('aria-selected', 'false');
      }
      if (calcBtn) {
        calcBtn.classList.add('active');
        calcBtn.setAttribute('aria-selected', 'true');
      }
    }
    if (typeof soundEngine !== 'undefined' && soundEngine.play) {
      soundEngine.play('click');
    }
  };

  const openCadModal = (defaultTab = 'calc') => {
    renderB2bCalculatorUI();
    switchCadModalTab(defaultTab);
    modalManager.open('cadLibraryModal');
    if (typeof soundEngine !== 'undefined' && soundEngine.play) {
      soundEngine.play('click');
    }
  };

  const downloadCadAsset = (filename) => {
    soundEngine.play('click');
    const reqTypeSelect = document.getElementById('b2bRequestType');
    if (reqTypeSelect) reqTypeSelect.value = 'cad_library';
    const emailInput = document.getElementById('b2bEmail') || document.getElementById('b2bLandingEmail');
    if (emailInput) {
      emailInput.focus();
    }
    showToast(`Запрос CAD «${filename}»: укажите рабочий email студии — мы вышлем архив с текстурами и условиями агентской программы.`, 'info');
  };

  // --- B2B OFFICE PACK CONFIGURATOR & OFFICIAL PROPOSAL (FEATURE 4) ---
  const b2bCalcState = {
    workplaces: 15,
    selectedTierId: 'growth',
    addonBranding: false,
    addonMatBranding: false,
    clientCompany: '',
    clientInn: '',
    clientContactName: '',
    clientEmail: ''
  };

  const getPlacesPlural = (n) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 19) return 'мест';
    if (mod10 === 1) return 'место';
    if (mod10 >= 2 && mod10 <= 4) return 'места';
    return 'мест';
  };

  const calculateB2bPricing = () => {
    const places = b2bCalcState.workplaces;
    const tiers = (GEEKNOOK_DATA.b2b && GEEKNOOK_DATA.b2b.tiers) ? GEEKNOOK_DATA.b2b.tiers : [];
    const tier = tiers.find(t => t.id === b2bCalcState.selectedTierId) || tiers[1] || tiers[0] || {
      id: 'growth',
      name: 'Growth Team',
      subtitle: 'Оптимальный сетап для продуктовой разработки',
      discountPercent: 15,
      itemsPerPlace: [
        { name: "Focus Station 85 / 116 (Дуб / Орех)", price: 21999 },
        { name: "Держатель ноутбука Laptop Stand Open", price: 4999 },
        { name: "Кронштейн для наушников Headphone Stand", price: 2999 }
      ]
    };

    const basePlaceCost = tier.itemsPerPlace.reduce((sum, item) => sum + item.price, 0);

    let discountPercent = 10;
    if (places >= 51) discountPercent = 25;
    else if (places >= 26) discountPercent = 20;
    else if (places >= 11) discountPercent = 15;
    else discountPercent = 10;

    const brandingPerPlace = (places >= 25) ? 0 : 600;
    const brandingTotal = b2bCalcState.addonBranding ? (brandingPerPlace * places) : 0;
    const matBrandingTotal = b2bCalcState.addonMatBranding ? (400 * places) : 0;

    const retailSubtotal = (basePlaceCost * places) + (b2bCalcState.addonBranding ? (600 * places) : 0) + matBrandingTotal;
    const discountAmount = Math.round((basePlaceCost * places) * (discountPercent / 100));
    const brandingSavings = (b2bCalcState.addonBranding && places >= 25) ? (600 * places) : 0;
    const grandTotal = (basePlaceCost * places - discountAmount) + brandingTotal + matBrandingTotal;
    const totalSavings = discountAmount + brandingSavings;

    return {
      tier,
      places,
      basePlaceCost,
      discountPercent,
      retailSubtotal,
      discountAmount,
      brandingTotal,
      matBrandingTotal,
      brandingSavings,
      grandTotal,
      totalSavings
    };
  };

  const renderB2bCalculatorUI = () => {
    const pricing = calculateB2bPricing();
    const tiers = (GEEKNOOK_DATA.b2b && GEEKNOOK_DATA.b2b.tiers) ? GEEKNOOK_DATA.b2b.tiers : [];

    const badge = document.getElementById('b2bWorkplacesCountBadge') || document.getElementById('b2bPlacesCount');
    if (badge) badge.textContent = `${pricing.places} ${getPlacesPlural(pricing.places)}`;
    const slider = document.getElementById('b2bWorkplacesSlider') || document.getElementById('b2bSliderInput');
    if (slider && Number(slider.value) !== pricing.places) slider.value = pricing.places;

    document.querySelectorAll('#b2bQuickChipsRow .b2b-quick-chip, .b2b-quick-chips-row .b2b-quick-chip').forEach(btn => {
      const count = Number(btn.getAttribute('data-count') || btn.getAttribute('data-places'));
      btn.classList.toggle('active', count === pricing.places);
    });

    const tierGrid = document.getElementById('b2bTierGrid');
    if (tierGrid && tiers.length) {
      tierGrid.innerHTML = tiers.map(t => {
        const isActive = t.id === b2bCalcState.selectedTierId;
        const placeSum = t.itemsPerPlace.reduce((s, i) => s + i.price, 0);
        return `
          <div class="b2b-tier-card ${isActive ? 'active' : ''}" onclick="window.geekNookApp.selectB2bTier('${t.id}')">
            <div class="b2b-tier-header">
              <span class="b2b-tier-name">${escapeHTML(t.name)}</span>
              <span class="b2b-tier-badge">${escapeHTML(t.badge)}</span>
            </div>
            <div class="b2b-tier-desc">${escapeHTML(t.subtitle)}</div>
            <ul class="b2b-tier-items-list">
              ${t.itemsPerPlace.map(item => `<li>${escapeHTML(item.name)}</li>`).join('')}
            </ul>
            <div class="b2b-tier-price-unit">
              ${formatPrice(placeSum)} / место
            </div>
          </div>
        `;
      }).join('');
    }

    const brandingCost = document.getElementById('b2bBrandingCost');
    if (brandingCost) {
      brandingCost.textContent = pricing.places >= 25 ? 'Бесплатно (от 25 мест)' : '+600 ₽ / место';
      brandingCost.style.color = pricing.places >= 25 ? '#10b981' : 'var(--primary)';
    }

    const subtotalEl = document.getElementById('b2bSubtotalVal') || document.getElementById('b2bRetailTotal');
    if (subtotalEl) subtotalEl.textContent = formatPrice(pricing.retailSubtotal);

    const discPercEl = document.getElementById('b2bDiscountPercentVal');
    if (discPercEl) discPercEl.textContent = `${pricing.discountPercent}%`;

    const discAmtEl = document.getElementById('b2bDiscountAmountVal');
    if (discAmtEl) discAmtEl.textContent = `-${formatPrice(pricing.discountAmount)}`;

    const totalEl = document.getElementById('b2bTotalAmountVal') || document.getElementById('b2bGrandTotal');
    if (totalEl) totalEl.textContent = formatPrice(pricing.grandTotal);

    const savingsBadge = document.getElementById('b2bSavingsBadge');
    if (savingsBadge) {
      savingsBadge.textContent = `-${pricing.discountPercent}% • Экономия ${formatPrice(pricing.totalSavings)}`;
    }
  };

  const updateB2bWorkplaces = (val) => {
    b2bCalcState.workplaces = Math.max(5, Math.min(100, parseInt(val, 10) || 15));
    renderB2bCalculatorUI();
  };

  const setB2bWorkplacesPreset = (count) => {
    b2bCalcState.workplaces = count;
    trackGoal('B2B_CALC', { count: b2bCalcState.workplaces, tier: b2bCalcState.selectedTierId });
    soundEngine.play('click');
    renderB2bCalculatorUI();
  };
  const setB2bWorkplaces = setB2bWorkplacesPreset;

  const selectB2bTier = (tierId) => {
    b2bCalcState.selectedTierId = tierId;
    soundEngine.play('click');
    renderB2bCalculatorUI();
  };

  const toggleB2bAddon = (key, checked) => {
    if (key === 'branding') b2bCalcState.addonBranding = Boolean(checked);
    if (key === 'matBranding') b2bCalcState.addonMatBranding = Boolean(checked);
    soundEngine.play('toggle');
    renderB2bCalculatorUI();
  };

  const rublesToWordsRu = (amount) => {
    const unitsM = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
    const unitsF = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
    const teens = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
    const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    const hundreds = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

    const triad = (num, isFemale) => {
      let res = '';
      const h = Math.floor(num / 100);
      const rem = num % 100;
      const t = Math.floor(rem / 10);
      const u = rem % 10;
      if (h > 0) res += hundreds[h] + ' ';
      if (rem >= 10 && rem <= 19) {
        res += teens[rem - 10] + ' ';
      } else {
        if (t > 0) res += tens[t] + ' ';
        if (u > 0) res += (isFemale ? unitsF[u] : unitsM[u]) + ' ';
      }
      return res.trim();
    };

    const n = Math.floor(amount);
    if (n === 0) return 'Ноль рублей 00 копеек';

    const millions = Math.floor(n / 1000000);
    const thousands = Math.floor((n % 1000000) / 1000);
    const ones = n % 1000;
    const parts = [];

    if (millions > 0) {
      const str = triad(millions, false);
      const mRem = millions % 10;
      const mRem100 = millions % 100;
      let word = 'миллионов';
      if (mRem100 < 10 || mRem100 > 20) {
        if (mRem === 1) word = 'миллион';
        else if (mRem >= 2 && mRem <= 4) word = 'миллиона';
      }
      parts.push(str + ' ' + word);
    }

    if (thousands > 0) {
      const str = triad(thousands, true);
      const tRem = thousands % 10;
      const tRem100 = thousands % 100;
      let word = 'тысяч';
      if (tRem100 < 10 || tRem100 > 20) {
        if (tRem === 1) word = 'тысяча';
        else if (tRem >= 2 && tRem <= 4) word = 'тысячи';
      }
      parts.push(str + ' ' + word);
    }

    if (ones > 0) {
      const str = triad(ones, false);
      const oRem = ones % 10;
      const oRem100 = ones % 100;
      let word = 'рублей';
      if (oRem100 < 10 || oRem100 > 20) {
        if (oRem === 1) word = 'рубль';
        else if (oRem >= 2 && oRem <= 4) word = 'рубля';
      }
      parts.push(str + ' ' + word);
    } else {
      parts.push('рублей');
    }

    let fullStr = parts.join(' ').trim();
    fullStr = fullStr.charAt(0).toUpperCase() + fullStr.slice(1);
    return `${fullStr} 00 копеек`;
  };

  const getB2bSealSvg = () => `
    <svg class="b2b-kp-stamp-svg" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <path id="sealCircleOuter" d="M 100, 100 m -85, 0 a 85,85 0 1,1 170,0 a 85,85 0 1,1 -170,0"/>
        <path id="sealCircleInner" d="M 100, 100 m -62, 0 a 62,62 0 1,1 124,0 a 62,62 0 1,1 -124,0"/>
      </defs>
      <circle cx="100" cy="100" r="95" fill="none" stroke="#1d4ed8" stroke-width="2.5" stroke-dasharray="8 2"/>
      <circle cx="100" cy="100" r="88" fill="none" stroke="#1d4ed8" stroke-width="1.5"/>
      <circle cx="100" cy="100" r="66" fill="none" stroke="#1d4ed8" stroke-width="1.2"/>
      <text fill="#1d4ed8" font-size="8.8" font-weight="bold" font-family="Arial, sans-serif" letter-spacing="1">
        <textPath href="#sealCircleOuter" startOffset="0%">
          * ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ * «ГИК НУК»
        </textPath>
      </text>
      <text fill="#1d4ed8" font-size="7.8" font-family="Arial, sans-serif" letter-spacing="0.8">
        <textPath href="#sealCircleInner" startOffset="0%">
          * ОГРН 1247700620265 * МОСКВА * ИНН 9723239478 *
        </textPath>
      </text>
      <circle cx="100" cy="100" r="48" fill="none" stroke="#1d4ed8" stroke-width="1" stroke-dasharray="3 3"/>
      <text x="100" y="88" text-anchor="middle" fill="#1d4ed8" font-size="11" font-weight="900" font-family="Arial, sans-serif" letter-spacing="2">GEEK NOOK</text>
      <text x="100" y="104" text-anchor="middle" fill="#1d4ed8" font-size="7.5" font-weight="bold" font-family="Arial, sans-serif">ДЛЯ ДОКУМЕНТОВ</text>
      <text x="100" y="118" text-anchor="middle" fill="#1d4ed8" font-size="7" font-family="Arial, sans-serif">№ 1</text>
    </svg>
  `;

  const getB2bSignatureSvg = () => `
    <svg width="120" height="50" viewBox="0 0 120 50" fill="none" xmlns="http://www.w3.org/2000/svg" style="position:absolute;left:20px;bottom:10px;pointer-events:none;">
      <path d="M10 32C22 18 28 8 36 24C44 40 40 48 54 28C68 8 62 38 78 22C86 14 96 28 112 18" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M42 36C56 32 80 34 105 26" stroke="#1e3a8a" stroke-width="1.8" stroke-linecap="round"/>
    </svg>
  `;

  const generateB2bKp = () => {
    soundEngine.play('cart');
    const company = document.getElementById('b2bCompany')?.value.trim() || 'ООО «Заказчик»';
    const inn = document.getElementById('b2bInn')?.value.trim() || '';
    const contact = document.getElementById('b2bContactName')?.value.trim() || 'Руководитель департамента';
    const email = document.getElementById('b2bEmail')?.value.trim() || 'procurement@company.ru';

    b2bCalcState.clientCompany = company;
    b2bCalcState.clientInn = inn;
    b2bCalcState.clientContactName = contact;
    b2bCalcState.clientEmail = email;

    const pricing = calculateB2bPricing();
    const sheet = document.getElementById('b2bKpSheet');
    if (!sheet) return;

    const today = new Date();
    const dateFormatted = today.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
    const kpNumber = `КП-ГН-${today.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    let tableRowsHtml = pricing.tier.itemsPerPlace.map((item, idx) => {
      const lineRetail = item.price * pricing.places;
      const lineDisc = Math.round(lineRetail * (pricing.discountPercent / 100));
      const lineTotal = lineRetail - lineDisc;
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${escapeHTML(item.name)}</strong></td>
          <td style="text-align:center;">${pricing.places} шт.</td>
          <td style="text-align:right;">${formatPrice(item.price)}</td>
          <td style="text-align:center;color:#10b981;font-weight:700;">-${pricing.discountPercent}%</td>
          <td style="text-align:right;font-weight:700;">${formatPrice(lineTotal)}</td>
        </tr>
      `;
    }).join('');

    let itemCounter = pricing.tier.itemsPerPlace.length + 1;

    if (b2bCalcState.addonBranding) {
      const isFree = pricing.places >= 25;
      tableRowsHtml += `
        <tr>
          <td style="text-align:center;">${itemCounter++}</td>
          <td><strong>Фирменная лазерная гравировка логотипа компании на металлическом шильдике</strong></td>
          <td style="text-align:center;">${pricing.places} шт.</td>
          <td style="text-align:right;">${isFree ? '0 ₽' : '600 ₽'}</td>
          <td style="text-align:center;color:#10b981;font-weight:700;">${isFree ? '100%' : '0%'}</td>
          <td style="text-align:right;font-weight:700;">${isFree ? '0 ₽ (Бонус)' : formatPrice(600 * pricing.places)}</td>
        </tr>
      `;
    }

    if (b2bCalcState.addonMatBranding) {
      tableRowsHtml += `
        <tr>
          <td style="text-align:center;">${itemCounter++}</td>
          <td><strong>Фирменное блинтовое тиснение корпоративной айдентики на ковриках</strong></td>
          <td style="text-align:center;">${pricing.places} шт.</td>
          <td style="text-align:right;">400 ₽</td>
          <td style="text-align:center;">0%</td>
          <td style="text-align:right;font-weight:700;">${formatPrice(400 * pricing.places)}</td>
        </tr>
      `;
    }

    sheet.innerHTML = `
      <div class="b2b-kp-header-row">
        <div class="b2b-kp-logo-area">
          <div class="b2b-kp-logo-title">GEEK NOOK</div>
          <div class="b2b-kp-logo-sub">Engineering Workspace Solutions</div>
        </div>
        <div class="b2b-kp-requisites-block">
          <strong>Общество с ограниченной ответственностью «ГИК НУК»</strong><br>
          ОГРН: 1247700620265 | ИНН: 9723239478 | КПП: 772301001<br>
          115193, г. Москва, ул. Петра Романова, д. 7, стр. 1, пом. 20/5<br>
          Р/с: 40702810938000123456 в ПАО Сбербанк | БИК: 044525225<br>
          Тел: +7 (000) 000-00-00 | Email: b2b@geeknook.ru | Сайт: geeknook.ru
        </div>
      </div>

      <div class="b2b-kp-doc-meta">
        <div>
          <div class="b2b-kp-doc-number">КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ № ${kpNumber}</div>
          <div class="b2b-kp-doc-date">от ${dateFormatted} • Срок действия: 30 календарных дней</div>
        </div>
        <div style="font-size:0.8rem;color:#1e293b;text-align:right;">
          Пакет: <strong>${escapeHTML(pricing.tier.name)}</strong> (${pricing.places} рабочих мест)
        </div>
      </div>

      <div class="b2b-kp-recipient-box">
        <strong>Заказчик:</strong> ${escapeHTML(company)}${inn ? ` (ИНН: ${escapeHTML(inn)})` : ''}<br>
        <strong>Контактное лицо:</strong> ${escapeHTML(contact)} | <strong>Email:</strong> ${escapeHTML(email)}
      </div>

      <div class="b2b-kp-table-wrap">
        <table class="b2b-kp-table">
          <thead>
            <tr>
              <th style="width:36px;text-align:center;">№</th>
              <th>Наименование оборудования и спецификация</th>
              <th style="width:70px;text-align:center;">Кол-во</th>
              <th style="width:90px;text-align:right;">Цена, руб</th>
              <th style="width:75px;text-align:center;">Скидка</th>
              <th style="width:110px;text-align:right;">Сумма, руб</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>
      </div>

      <div class="b2b-kp-total-summary">
        <div class="b2b-kp-summary-line">Базовая розничная стоимость: ${formatPrice(pricing.retailSubtotal)}</div>
        <div class="b2b-kp-summary-line" style="color:#10b981;font-weight:700;">Корпоративная скидка (${pricing.discountPercent}%): -${formatPrice(pricing.discountAmount)}</div>
        <div class="b2b-kp-grand-total">ИТОГО К ОПЛАТЕ: ${formatPrice(pricing.grandTotal)}</div>
        <div class="b2b-kp-words-sum">(${rublesToWordsRu(pricing.grandTotal)})</div>
        <div style="font-size:0.75rem;color:#64748b;margin-top:4px;">НДС не облагается в связи с применением упрощенной системы налогообложения (УСН)</div>
      </div>

      <div class="b2b-kp-conditions">
        <h4>Условия поставки и гарантийные обязательства:</h4>
        <ol style="padding-left:18px;margin:0;">
          <li><strong>Порядок расчетов:</strong> Безналичный расчет в рублях РФ по выставленному счету. Предоставляется полный комплект закрывающих документов (УПД).</li>
          <li><strong>Электронный документооборот (ЭДО):</strong> Диадок (АО «ПФ «СКБ Контур») или СБИС (ООО «Компания «Тензор»).</li>
          <li><strong>Сроки производства и комплектации:</strong> 3–7 рабочих дней с даты зачисления денежных средств на расчетный счет.</li>
          <li><strong>Логистика:</strong> Прямая доставка логистической службой СДЭК / Деловые Линии до офиса заказчика с обязательным страхованием груза.</li>
          <li><strong>Гарантия производителя:</strong> 12 месяцев на все несущие алюминиевые кронштейны Д16Т, массив древесины и систему T-Track. Замена любых элементов при рекламации за счет производителя.</li>
        </ol>
      </div>

      <div class="b2b-kp-signatures-row">
        <div class="b2b-kp-sign-info">
          <strong>Поставщик:</strong> ООО «ГИК НУК»<br>
          Генеральный директор / Затовка С. В.
        </div>
        <div class="b2b-kp-stamp-wrap">
          ${getB2bSignatureSvg()}
          ${getB2bSealSvg()}
        </div>
      </div>
    `;

    modalManager.open('b2bKpModal');
    showToast(`✓ Официальное КП № ${kpNumber} сформировано!`, 'success');

    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackB2bLead === 'function') {
      window.geekNookAnalytics.trackB2bLead(company, email, `${pricing.places} мест, сумма ${pricing.grandTotal}`);
    }

    if (email || (company && company !== 'ООО «Корпорация»')) {
      submitB2bLeadData({
        company: company || 'Клиент B2B (Генерация КП)',
        email: email || '',
        workplaces: pricing.places,
        package_tier: pricing.tier.name,
        request_type: 'kp_calculation',
        comment: `Сформировано КП № ${kpNumber} на сумму ${pricing.grandTotal} руб.`
      }).catch(() => {});
    }
  };

  const printB2bKp = () => {
    soundEngine.play('click');
    window.print();
  };

  const copyB2bKpLink = () => {
    soundEngine.play('click');
    const pricing = calculateB2bPricing();
    const text = `Коммерческое предложение GeekNook для ${b2bCalcState.clientCompany || 'компании'}\nПакет: ${pricing.tier.name} (${pricing.places} мест)\nСумма со скидкой: ${formatPrice(pricing.grandTotal)}\nЭкономия: ${formatPrice(pricing.totalSavings)}\nКонтакты: b2b@geeknook.ru | https://geeknook.ru`;
    copyToClipboard(text);
    showToast('Спецификация КП скопирована в буфер обмена!', 'success');
  };

  const submitB2bLeadData = async (payload) => {
    const response = await fetch(`${(window.GEEKNOOK_API_BASE_URL || '').replace(/\/$/, '')}/api/b2b-lead.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw new Error('Lead delivery failed');
    const result = await response.json();
    if (result.success !== true) throw new Error('Lead delivery was not acknowledged');
    return result;
  };

  const handleB2bSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    soundEngine.play('cart');

    const form = e?.target || document.getElementById('b2bLeadForm');
    const submitBtn = form?.querySelector('button[type="submit"]') || document.getElementById('b2bSubmitBtn');
    const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';

    const company = document.getElementById('b2bCompany')?.value.trim() || document.getElementById('b2bLandingCompany')?.value.trim() || '';
    const inn = document.getElementById('b2bInn')?.value.trim() || document.getElementById('b2bLandingInn')?.value.trim() || '';
    const contactName = document.getElementById('b2bContactName')?.value.trim() || document.getElementById('b2bLandingContact')?.value.trim() || '';
    const email = document.getElementById('b2bEmail')?.value.trim() || document.getElementById('b2bLandingEmail')?.value.trim() || '';
    const phone = document.getElementById('b2bPhone')?.value.trim() || document.getElementById('b2bLandingPhone')?.value.trim() || '';
    const workplaces = b2bCalcState.workplaces || document.getElementById('b2bLandingPlaces')?.value || 15;
    const requestType = document.getElementById('b2bRequestType')?.value || 'test_drive';
    const comment = document.getElementById('b2bComment')?.value?.trim() || '';

    if (!company) {
      showToast('Пожалуйста, укажите название компании', 'warning');
      return;
    }
    if (!email && !phone) {
      showToast('Укажите корпоративный email или телефон для связи', 'warning');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Отправка заявки...</span>';
    }

    const payload = {
      company: company || 'Компания',
      inn,
      contact_name: contactName,
      email,
      phone,
      workplaces,
      package_tier: b2bCalcState.selectedTierId || 'growth',
      request_type: requestType,
      comment
    };

    try {
      await submitB2bLeadData(payload);

      if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackB2bLead === 'function') {
        window.geekNookAnalytics.trackB2bLead(company, email, `${workplaces} мест, ${requestType}`);
      }

      closeModal('cadLibraryModal');
      showToast(`✓ Заявка для «${escapeHTML(company)}» успешно принята! Мы свяжемся с вами.`, 'success');

      if (form && typeof form.reset === 'function') {
        form.reset();
      }
    } catch (err) {
      showToast('Не удалось отправить заявку. Попробуйте ещё раз или напишите на b2b@geeknook.ru.', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
    }
  };

  // --- COMMAND PALETTE (Cmd+K / Ctrl+K) ---
  let cmdPaletteActiveIdx = 0;
  let cmdFilteredItems = [];

  const getCommandItems = () => {
    const items = [
      {
        id: 'action-theme-toggle',
        category: 'Настройки',
        title: 'Сменить тему: Тёмная / Светлая',
        sub: `Сейчас: ${themeManager.currentTheme === 'dark' ? 'Тёмная тема' : 'Светлая тема'} (горячая клавиша: T)`,
        badge: 'Тема (T)',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"></path></svg>',
        action: () => { closeCommandPalette(); themeManager.toggleTheme(true); }
      },
      {
        id: 'action-theme-system',
        category: 'Настройки',
        title: 'Синхронизировать тему с системой (Auto)',
        sub: 'Автоматически следовать системной теме устройства (тёмная / светлая)',
        badge: 'Системная',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>',
        action: () => { closeCommandPalette(); themeManager.resetToSystem(true); }
      },
      {
        id: 'action-sound-toggle',
        category: 'Настройки',
        title: 'Тактильный звук (Micro-Haptics)',
        sub: `Сейчас: ${soundEngine.enabled ? 'Включен' : 'Выключен'} (горячая клавиша: S)`,
        badge: 'Звук (S)',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>',
        action: () => { closeCommandPalette(); toggleSound(); }
      },
      {
        id: 'action-open-promo',
        category: 'Корзина',
        title: 'Ввести промокод',
        sub: 'Применить скидку к заказу',
        badge: 'Скидка',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>',
        action: () => {
          closeCommandPalette();
          openCartDrawer();
          setTimeout(() => {
            const inp = document.getElementById('promoInput');
            if (inp) inp.focus();
          }, 300);
        }
      },
      ...(state.activePromoCode ? [{
        id: 'action-promo-remove',
        category: 'Корзина',
        title: `Сбросить промокод: ${state.activePromoCode}`,
        sub: `Текущая скидка: ${state.promoDiscountPercent}%`,
        badge: 'Сбросить',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
        action: () => {
          closeCommandPalette();
          removePromoCode();
        }
      }] : []),
      {
        id: 'action-bundles',
        category: 'Инструменты',
        title: 'Готовые инженерные комплекты (-15%)',
        sub: 'Developer Pro, Creator Studio, Minimalist Focus',
        badge: 'Скидки',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"></polyline><line x1="1" y1="3" x2="23" y2="3"></line><path d="M10 12h4"></path></svg>',
        action: () => {
          closeCommandPalette();
          const el = document.getElementById('bundles');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }
      },
      {
        id: 'action-transformation',
        category: 'Инструменты',
        title: 'Сравнение До / После (Трансформация)',
        sub: 'Интерактивный слайдер организации рабочего места',
        badge: 'Сравнение',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>',
        action: () => {
          closeCommandPalette();
          const el = document.getElementById('transformation');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }
      },
      {
        id: 'action-ergo',
        category: 'Инструменты',
        title: 'Калькулятор эргономики осанки (ISO 9241)',
        sub: 'Расчет высоты монитора и разгрузка шеи под ваш рост',
        badge: 'ISO-9241',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"></path></svg>',
        action: () => { closeCommandPalette(); openErgonomicsCalculator(); }
      },
      {
        id: 'action-b2b',
        category: 'B2B & Опт',
        title: 'B2B Оснащение IT-офисов & Тест-драйв',
        sub: 'Оснащение офисов 5–100+ мест, скидки до 20%, бесплатный тест-драйв 14 дней',
        badge: 'B2B -20%',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path></svg>',
        action: () => {
          closeCommandPalette();
          if (window.location.pathname.endsWith('b2b.html') || window.location.pathname.endsWith('/b2b') || window.location.pathname.includes('/b2b')) {
            const el = document.getElementById('calculator');
            if (el) el.scrollIntoView({ behavior: 'smooth' });
          } else {
            window.location.href = '/b2b';
          }
        }
      },
      {
        id: 'action-cad',
        category: 'Инструменты',
        title: '3D CAD-библиотека (.STEP / .GLB / .DWG)',
        sub: 'Файлы для дизайнеров и архитекторов',
        badge: 'CAD Models',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.3 15.3l-6.6 6.6c-.4.4-1 .4-1.4 0l-9.9-9.9c-.4-.4-.4-1 0-1.4l6.6-6.6c.4-.4 1-.4 1.4 0l9.9 9.9c.4.4.4 1 0 1.4z"></path></svg>',
        action: () => { closeCommandPalette(); openCadModal(); }
      },
      {
        id: 'action-blueprint',
        category: 'Инструменты',
        title: 'Взрыв-схема Focus Station (Blueprint)',
        sub: 'Интерактивные узлы: Д16Т, каленые винты 8.8, пробка 2 мм',
        badge: 'Чертеж',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 18h8"></path><path d="M3 22h18"></path><path d="M14 22a7 7 0 1 0-14 0"></path></svg>',
        action: () => {
          closeCommandPalette();
          switchLabTab('blueprint');
          const el = document.getElementById('production');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
          switchProductionTab('blueprint');
        }
      },
      {
        id: 'action-fea-lab',
        category: 'Инструменты',
        title: 'FEA Лаборатория сопромата & Краш-тест',
        sub: 'Интерактивная тепловая карта деформации и тест прочности 5–85 кг',
        badge: 'Сопромат',
        icon: '⚙️',
        action: () => {
          closeCommandPalette();
          switchLabTab('fea');
          const el = document.getElementById('production');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
          switchProductionTab('stress');
        }
      },
      {
        id: 'action-cable-physics',
        category: 'Инструменты',
        title: 'Симулятор кабель-менеджмента 360° (Verlet)',
        sub: 'Интерактивная физика кабелей и магнитная укладка T-Track',
        badge: 'Физика',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 14a8 8 0 0 1 16 0v4a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-4a2 2 0 0 0-4 0v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4z"></path></svg>',
        action: () => {
          closeCommandPalette();
          switchLabTab('cables');
          const el = document.getElementById('cableSimulatorCard');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }
      },
      {
        id: 'action-3d-studio',
        category: 'Инструменты',
        title: '3D Студия Focus Station (WebGL Three.js)',
        sub: 'Орбитальная 3D-модель, монтаж в Т-паз и 3D взрыв-схема',
        badge: 'WebGL 3D',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>',
        action: () => {
          closeCommandPalette();
          openConfigurator();
          setConfigViewMode('3d');
        }
      },
      {
        id: 'action-config',
        category: 'Инструменты',
        title: '3D-Конструктор Focus Station',
        sub: 'Собрать индивидуальный сетап подставки',
        badge: 'Инструмент',
        icon: '⚙️',
        action: () => { closeCommandPalette(); openConfigurator(); }
      },
      {
        id: 'action-matcher',
        category: 'Инструменты',
        title: 'Примерщик мониторов (Setup Matcher)',
        sub: 'Проверить размер подставки под 24", 27", 34" Ultrawide',
        badge: 'Калькулятор',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.3 15.3l-6.6 6.6c-.4.4-1 .4-1.4 0l-9.9-9.9c-.4-.4-.4-1 0-1.4l6.6-6.6c.4-.4 1-.4 1.4 0l9.9 9.9c.4.4.4 1 0 1.4z"></path></svg>',
        action: () => { closeCommandPalette(); openSetupMatcher(); }
      },
      {
        id: 'action-quiz',
        category: 'Инструменты',
        title: 'Квиз подбора сетапа',
        sub: 'Ответьте на 3 вопроса для идеальной станции',
        badge: 'Квиз',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>',
        action: () => { closeCommandPalette(); openQuiz(); }
      },
      {
        id: 'action-cart',
        category: 'Действия',
        title: 'Открыть корзину',
        sub: `В корзине: ${state.cart.reduce((s, i) => s + (parseInt(i.quantity, 10) || 1), 0)} шт.`,
        badge: 'Корзина',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>',
        action: () => { closeCommandPalette(); openCartDrawer(); }
      },
      {
        id: 'action-clear-cart',
        category: 'Действия',
        title: 'Очистить всю корзину',
        sub: 'Удалить все добавленные товары',
        badge: 'Корзина',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
        action: () => { closeCommandPalette(); clearCart(); }
      },
      {
        id: 'action-telegram',
        category: 'Действия',
        title: 'Связаться с инженером в Telegram',
        sub: 'Быстрая консультация по сетапу и размерам',
        badge: 'Чат',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',
        action: () => { closeCommandPalette(); window.open('https://t.me/GEEKNOOK_bot', '_blank'); }
      },
      {
        id: 'action-legal',
        category: 'Информация',
        title: 'Доставка и гарантия 6 месяцев',
        sub: 'СДЭК по всей России, оплата при осмотре',
        badge: 'Сервис',
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
        action: () => { closeCommandPalette(); openLegalModal('delivery'); }
      }
    ];

    (GEEKNOOK_DATA.bundles || []).forEach(b => {
      items.push({
        id: `bundle-${b.id}`,
        category: 'Готовые комплекты',
        title: b.title,
        sub: `${formatPrice(b.price)} • ${b.badge} • ${b.savings}`,
        badge: `${formatPrice(b.price)}`,
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"></polyline><line x1="1" y1="3" x2="23" y2="3"></line><path d="M10 12h4"></path></svg>',
        action: () => { closeCommandPalette(); addBundleToCart(b.id); }
      });
    });

    (GEEKNOOK_DATA.allProducts || []).forEach(p => {
      items.push({
        id: `product-${p.id}`,
        category: p.category === 'boards' ? 'Доски Focus Station' : (p.category === 'accessories' ? 'Модули T-Track' : 'Коврики'),
        title: p.title,
        sub: `${formatPrice(p.price)} • ${p.materials ? p.materials.split(',')[0] : 'Массив дерева'}`,
        badge: `${formatPrice(p.price)}`,
        icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 16 21 21 3 21 3 16"></polyline><line x1="12" y1="1" x2="12" y2="16"></line><line x1="8" y1="12" x2="12" y2="16"></line><line x1="16" y1="12" x2="12" y2="16"></line></svg>',
        action: () => { closeCommandPalette(); openQuickView(p.id); }
      });
    });

    return items;
  };

  const openCommandPalette = () => {
    trackGoal('COMMAND_PALETTE');
    modalManager.open('commandPaletteModal');
    const input = document.getElementById('cmdPaletteInput');
    if (input) {
      input.value = '';
      setTimeout(() => input.focus(), 50);
    }
    cmdPaletteActiveIdx = 0;
    renderCommandResults('');
  };

  const closeCommandPalette = () => {
    modalManager.close('commandPaletteModal');
  };

  const renderCommandResults = (query = '') => {
    const container = document.getElementById('cmdPaletteResults');
    if (!container) return;

    const allItems = getCommandItems();
    const cleanQ = query.trim().toLowerCase();

    cmdFilteredItems = cleanQ
      ? allItems.filter(item =>
          item.title.toLowerCase().includes(cleanQ) ||
          item.sub.toLowerCase().includes(cleanQ) ||
          item.category.toLowerCase().includes(cleanQ)
        )
      : allItems;

    if (cmdFilteredItems.length === 0) {
      container.innerHTML = `
        <div style="padding: 32px 16px; text-align: center; color: rgba(255, 255, 255, 0.4); font-size: 0.9375rem;">
          Ничего не найдено по запросу «${escapeHTML(cleanQ)}»
        </div>
      `;
      return;
    }

    if (cmdPaletteActiveIdx >= cmdFilteredItems.length) {
      cmdPaletteActiveIdx = 0;
    }

    const groups = {};
    cmdFilteredItems.forEach((item, idx) => {
      if (!groups[item.category]) groups[item.category] = [];
      groups[item.category].push({ item, globalIdx: idx });
    });

    let html = '';
    Object.entries(groups).forEach(([cat, list]) => {
      html += `<div class="cmd-group-title">${escapeHTML(cat)}</div>`;
      list.forEach(({ item, globalIdx }) => {
        const isActive = globalIdx === cmdPaletteActiveIdx;
        html += `
          <div class="cmd-item ${isActive ? 'active' : ''}" onclick="window.geekNookApp.executeCommand(${globalIdx})">
            <div class="cmd-item-left">
              <span class="cmd-item-icon">${item.icon}</span>
              <div>
                <span class="cmd-item-title">${escapeHTML(item.title)}</span>
                <span class="cmd-item-sub">${escapeHTML(item.sub)}</span>
              </div>
            </div>
            <span class="cmd-item-badge">${escapeHTML(item.badge)}</span>
          </div>
        `;
      });
    });

    container.innerHTML = html;
  };

  const executeCommand = (idx) => {
    if (cmdFilteredItems[idx] && typeof cmdFilteredItems[idx].action === 'function') {
      cmdFilteredItems[idx].action();
    }
  };

  const initCommandPalette = () => {
    const input = document.getElementById('cmdPaletteInput');
    if (input) {
      input.addEventListener('input', (e) => {
        cmdPaletteActiveIdx = 0;
        renderCommandResults(e.target.value);
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (cmdFilteredItems.length > 0) {
            cmdPaletteActiveIdx = (cmdPaletteActiveIdx + 1) % cmdFilteredItems.length;
            renderCommandResults(input.value);
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (cmdFilteredItems.length > 0) {
            cmdPaletteActiveIdx = (cmdPaletteActiveIdx - 1 + cmdFilteredItems.length) % cmdFilteredItems.length;
            renderCommandResults(input.value);
          }
        } else if (e.key === 'Enter') {
          e.preventDefault();
          executeCommand(cmdPaletteActiveIdx);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeCommandPalette();
        }
      });
    }

    // Global shortcut Cmd+K / Ctrl+K
    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const modal = document.getElementById('commandPaletteModal');
        if (modal && modal.classList.contains('active')) {
          closeCommandPalette();
        } else {
          openCommandPalette();
        }
      }
    });
  };

  // --- SETUP MATCHER (Инженерный примерщик мониторов) ---
  const matcherState = {
    deskWidth: 140,
    deskDepth: 70,
    monitorSetup: 'single-27'
  };

  const MONITOR_SETUPS = {
    'single-24': { label: '1x 24"', widthMm: 540, count: 1, desc: 'Компактный монитор' },
    'single-27': { label: '1x 27"', widthMm: 610, count: 1, desc: 'Золотой стандарт' },
    'single-34': { label: '1x 34" UW', widthMm: 810, count: 1, desc: 'Ultrawide' },
    'dual-24': { label: '2x 24" Dual', widthMm: 1080, count: 2, desc: 'Два монитора 24"' },
    'dual-27': { label: '2x 27" Dual', widthMm: 1220, count: 2, desc: 'Два монитора 27"' },
    'mac-27': { label: 'MacBook + 27"', widthMm: 930, count: 2, desc: 'Ноутбук + 27" дисплей' }
  };

  const initSetupMatcher = () => {
    try {
      const saved = safeStorage.getItem('geeknook_matcher_state');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          if (parsed.deskWidth) matcherState.deskWidth = parsed.deskWidth;
          if (parsed.deskDepth) matcherState.deskDepth = parsed.deskDepth;
          if (parsed.monitorSetup && MONITOR_SETUPS[parsed.monitorSetup]) matcherState.monitorSetup = parsed.monitorSetup;
          document.querySelectorAll('#deskWidthChips .matcher-chip').forEach(btn => {
            btn.classList.toggle('active', parseInt(btn.dataset.width, 10) === matcherState.deskWidth);
          });
          document.querySelectorAll('#deskDepthChips .matcher-chip').forEach(btn => {
            btn.classList.toggle('active', parseInt(btn.dataset.depth, 10) === matcherState.deskDepth);
          });
          document.querySelectorAll('#monitorSetupChips .matcher-chip').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.setup === matcherState.monitorSetup);
          });
        }
      }
    } catch (e) {}

    const svgWrap = document.getElementById('matcherSvgWrap');
    if (svgWrap) {
      renderMatcherVisualizer();
    }
  };

  const openSetupMatcher = () => {
    modalManager.open('setupMatcherModal');
    renderMatcherVisualizer();
  };

  const selectMatcherDeskWidth = (widthCm) => {
    matcherState.deskWidth = parseInt(widthCm, 10) || 140;
    document.querySelectorAll('#deskWidthChips .matcher-chip').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.width, 10) === matcherState.deskWidth);
    });
    safeStorage.setItem('geeknook_matcher_state', JSON.stringify({
      deskWidth: matcherState.deskWidth,
      deskDepth: matcherState.deskDepth,
      monitorSetup: matcherState.monitorSetup
    }));
    renderMatcherVisualizer();
  };

  const selectMatcherDeskDepth = (depthCm) => {
    soundEngine.play('click');
    matcherState.deskDepth = parseInt(depthCm, 10) || 70;
    document.querySelectorAll('#deskDepthChips .matcher-chip').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.depth, 10) === matcherState.deskDepth);
    });
    safeStorage.setItem('geeknook_matcher_state', JSON.stringify({
      deskWidth: matcherState.deskWidth,
      deskDepth: matcherState.deskDepth,
      monitorSetup: matcherState.monitorSetup
    }));
    renderMatcherVisualizer();
  };

  const selectMatcherMonitor = (setupKey) => {
    if (!MONITOR_SETUPS[setupKey]) return;
    matcherState.monitorSetup = setupKey;
    document.querySelectorAll('#monitorSetupChips .matcher-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.setup === setupKey);
    });
    safeStorage.setItem('geeknook_matcher_state', JSON.stringify({
      deskWidth: matcherState.deskWidth,
      deskDepth: matcherState.deskDepth,
      monitorSetup: matcherState.monitorSetup
    }));
    renderMatcherVisualizer();
  };

  const renderMatcherVisualizer = () => {
    const svgWrap = document.getElementById('matcherSvgWrap');
    const specsRow = document.getElementById('matcherSpecsRow');
    const recEl = document.getElementById('matcherRecommendation');
    if (!svgWrap || !specsRow) return;

    const deskWidthMm = matcherState.deskWidth * 10;
    const deskDepthCm = matcherState.deskDepth || 70;
    const freeDepthCm = deskDepthCm - 23;
    const mon = MONITOR_SETUPS[matcherState.monitorSetup];
    const monWidthMm = mon.widthMm;

    const recommendedShelfMm = monWidthMm >= 800 ? 1160 : 850;
    const recommendedShelfName = recommendedShelfMm === 1160 ? 'Focus Station 116 (116 см)' : 'Focus Station 85 (85 см)';
    const remainingSideCm = Math.max(0, Math.round(((deskWidthMm - Math.max(recommendedShelfMm, monWidthMm)) / 2) / 10));

    const svgW = 860;
    const svgH = 200;
    const padX = 40;
    const availableW = svgW - padX * 2;
    const scale = availableW / deskWidthMm;

    const deskPx = deskWidthMm * scale;
    const deskX = padX;
    const deskY = 158;
    const deskH = 22;

    const shelfPx = recommendedShelfMm * scale;
    const shelfX = deskX + (deskPx - shelfPx) / 2;
    const shelfY = 120;
    const shelfH = 14;
    const legsH = 24;

    const monPx = monWidthMm * scale;
    const monX = deskX + (deskPx - monPx) / 2;
    const monY = 28;
    const monH = 80;

    let monitorsSvg = '';
    if (mon.count === 1) {
      monitorsSvg = `
        <rect x="${monX + monPx / 2 - 10}" y="${monY + monH}" width="20" height="${shelfY - (monY + monH)}" fill="#334155" rx="2"/>
        <rect x="${monX + monPx / 2 - 35}" y="${shelfY - 4}" width="70" height="6" fill="#1e293b" rx="2"/>
        <rect x="${monX}" y="${monY}" width="${monPx}" height="${monH}" rx="6" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
        <rect x="${monX + 4}" y="${monY + 4}" width="${monPx - 8}" height="${monH - 8}" rx="4" fill="#1e293b" opacity="0.8"/>
        <text x="${monX + monPx / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">${mon.label}</text>
      `;
    } else if (matcherState.monitorSetup === 'mac-27') {
      const macW = 280 * scale;
      const screen27W = 610 * scale;
      const gap = 12 * scale;
      const totalW = macW + gap + screen27W;
      const startX = deskX + (deskPx - totalW) / 2;

      monitorsSvg = `
        <rect x="${startX}" y="${monY + 24}" width="${macW}" height="${monH - 24}" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.8"/>
        <text x="${startX + macW / 2}" y="${monY + 60}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">MacBook</text>
        <rect x="${startX + macW + gap + screen27W / 2 - 10}" y="${monY + monH}" width="20" height="${shelfY - (monY + monH)}" fill="#334155"/>
        <rect x="${startX + macW + gap}" y="${monY}" width="${screen27W}" height="${monH}" rx="6" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
        <text x="${startX + macW + gap + screen27W / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">27" Display</text>
      `;
    } else {
      const singleW = (monPx - 10 * scale) / 2;
      const m1X = monX;
      const m2X = monX + singleW + 10 * scale;
      monitorsSvg = `
        <rect x="${m1X + singleW / 2 - 8}" y="${monY + monH}" width="16" height="${shelfY - (monY + monH)}" fill="#334155"/>
        <rect x="${m1X}" y="${monY}" width="${singleW}" height="${monH}" rx="5" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
        <text x="${m1X + singleW / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">${mon.label.split(' ')[0]}</text>
        <rect x="${m2X + singleW / 2 - 8}" y="${monY + monH}" width="16" height="${shelfY - (monY + monH)}" fill="#334155"/>
        <rect x="${m2X}" y="${monY}" width="${singleW}" height="${monH}" rx="5" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
        <text x="${m2X + singleW / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">${mon.label.split(' ')[0]}</text>
      `;
    }

    svgWrap.innerHTML = `
      <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="190" preserveAspectRatio="xMidYMid meet">
        <!-- Desk Top Plate -->
        <rect x="${deskX}" y="${deskY}" width="${deskPx}" height="${deskH}" rx="4" fill="#1e2532" stroke="#334155" stroke-width="1.5"/>
        <text x="${deskX + 16}" y="${deskY + 15}" fill="#64748b" font-family="monospace" font-size="10" font-weight="bold">СТОЛ ${matcherState.deskWidth}×${deskDepthCm} СМ</text>

        <!-- Monitors -->
        ${monitorsSvg}

        <!-- GeekNook Focus Station Shelf -->
        <rect x="${shelfX + 22}" y="${shelfY + shelfH}" width="14" height="${legsH}" rx="2" fill="#0f172a" stroke="#475569" stroke-width="1.2"/>
        <rect x="${shelfX + shelfPx - 36}" y="${shelfY + shelfH}" width="14" height="${legsH}" rx="2" fill="#0f172a" stroke="#475569" stroke-width="1.2"/>
        <rect x="${shelfX}" y="${shelfY}" width="${shelfPx}" height="${shelfH}" rx="3" fill="#2563eb" stroke="#60a5fa" stroke-width="1.5"/>
        <text x="${shelfX + shelfPx / 2}" y="${shelfY + 11}" fill="#ffffff" font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle">GEEKNOOK ${recommendedShelfMm} ММ</text>

        <!-- Dimension Arrow lines -->
        <line x1="${shelfX}" y1="${shelfY - 6}" x2="${shelfX + shelfPx}" y2="${shelfY - 6}" stroke="#60a5fa" stroke-width="1.2" stroke-dasharray="3 3"/>
        <text x="${shelfX + shelfPx / 2}" y="${shelfY - 10}" fill="#60a5fa" font-family="monospace" font-size="10" text-anchor="middle">↔ ${recommendedShelfMm} мм</text>

        <line x1="${deskX}" y1="${deskY + deskH + 10}" x2="${deskX + deskPx}" y2="${deskY + deskH + 10}" stroke="#94a3b8" stroke-width="1.2"/>
        <text x="${deskX + deskPx / 2}" y="${deskY + deskH + 22}" fill="#94a3b8" font-family="monospace" font-size="10" text-anchor="middle">Столешница: ширина ${matcherState.deskWidth} см • глубина ${deskDepthCm} см</text>
      </svg>
    `;

    let depthTip = '';
    if (deskDepthCm === 60) {
      depthTip = ' 💡 Стол 60 см: Focus Station экономит +40% площади стола благодаря 90 мм нише под клавиатуру.';
    } else if (deskDepthCm === 70) {
      depthTip = ' 💡 Стол 70 см: идеальная глубина, свободно помещается коврик Desk Mat 80×40 см.';
    } else {
      depthTip = ` 💡 Стол ${deskDepthCm} см: профессиональный простор, комфортная дистанция до монитора (65–75 см до глаз).`;
    }

    specsRow.innerHTML = `
      <div class="matcher-spec-col">
        <div class="matcher-spec-title">Ширина столешницы</div>
        <div class="matcher-spec-val">${matcherState.deskWidth} см</div>
      </div>
      <div class="matcher-spec-col">
        <div class="matcher-spec-title">Глубина столешницы</div>
        <div class="matcher-spec-val highlight">${deskDepthCm} см (зона перед полкой: ${freeDepthCm} см)</div>
      </div>
      <div class="matcher-spec-col">
        <div class="matcher-spec-title">Размах мониторов</div>
        <div class="matcher-spec-val">${Math.round(monWidthMm / 10)} см</div>
      </div>
      <div class="matcher-spec-col">
        <div class="matcher-spec-title">Свободно по бокам</div>
        <div class="matcher-spec-val highlight">${remainingSideCm} см с каждой стороны</div>
      </div>
      <div class="matcher-spec-col">
        <div class="matcher-spec-title">Ниша под клавиатуру</div>
        <div class="matcher-spec-val">90 мм (прячет кейборд до 48 см)</div>
      </div>
    `;

    if (recEl) {
      recEl.innerHTML = `Рекомендуемая модель: <strong>${recommendedShelfName}</strong> — оптимальная посадка под ваш сетап.${depthTip}`;
    }
  };

  const applyMatcherToConfigurator = () => {
    const mon = MONITOR_SETUPS[matcherState.monitorSetup];
    const targetLen = (mon && mon.widthMm >= 800) ? '116' : '85';
    closeModal('setupMatcherModal');
    openConfigurator();
    selectConfigLength(targetLen);
    showToast(`Выбрана длина подставки ${targetLen} см под ваш сетап!`, 'success');
  };

  // --- TELEPHONE NUMBER AUTO-FORMATTING MASK ---
  const initPhoneMasks = () => {
    const attachMask = (el) => {
      if (!el || el.dataset.maskAttached) return;
      el.dataset.maskAttached = 'true';
      el.addEventListener('input', () => {
        let val = el.value.replace(/\D/g, '');
        if (!val) {
          el.value = '';
          return;
        }
        if (val.startsWith('7') || val.startsWith('8')) {
          val = val.substring(1);
        }
        val = val.substring(0, 10);
        let formatted = '+7';
        if (val.length > 0) formatted += ' (' + val.substring(0, 3);
        if (val.length >= 3) formatted += ') ' + val.substring(3, 6);
        if (val.length >= 6) formatted += '-' + val.substring(6, 8);
        if (val.length >= 8) formatted += '-' + val.substring(8, 10);
        el.value = formatted;
      });
    };

    attachMask(document.getElementById('checkoutPhone'));
    attachMask(document.getElementById('quickBuyPhone'));

    // Attach error clear listeners
    const nameInp = document.getElementById('checkoutName');
    if (nameInp && !nameInp.dataset.errListenerAttached) {
      nameInp.dataset.errListenerAttached = 'true';
      nameInp.addEventListener('input', () => {
        nameInp.classList.remove('input-error');
        const err = document.getElementById('checkoutNameError');
        if (err) err.style.display = 'none';
      });
    }

    const phoneInp = document.getElementById('checkoutPhone');
    if (phoneInp && !phoneInp.dataset.errListenerAttached) {
      phoneInp.dataset.errListenerAttached = 'true';
      phoneInp.addEventListener('input', () => {
        phoneInp.classList.remove('input-error');
        const err = document.getElementById('checkoutPhoneError');
        if (err) err.style.display = 'none';
      });
    }

    const emailInp = document.getElementById('checkoutEmail');
    if (emailInp && !emailInp.dataset.errListenerAttached) {
      emailInp.dataset.errListenerAttached = 'true';
      emailInp.addEventListener('input', () => {
        emailInp.classList.remove('input-error');
        const err = document.getElementById('checkoutEmailError');
        if (err) err.style.display = 'none';
      });
    }

    const addrInp = document.getElementById('checkoutAddressInput');
    if (addrInp && !addrInp.dataset.errListenerAttached) {
      addrInp.dataset.errListenerAttached = 'true';
      addrInp.addEventListener('input', () => {
        addrInp.classList.remove('input-error');
        const err = document.getElementById('checkoutAddressError');
        if (err) err.style.display = 'none';
      });
    }
  };

  const initPromoListeners = () => {
    const pInp = document.getElementById('promoInput');
    if (pInp && !pInp.dataset.listenerAttached) {
      pInp.dataset.listenerAttached = 'true';
      pInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyPromoCode();
        }
      });
    }

    const cInp = document.getElementById('checkoutPromoInput');
    if (cInp && !cInp.dataset.listenerAttached) {
      cInp.dataset.listenerAttached = 'true';
      cInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyCheckoutPromo();
        }
      });
    }

    const qInp = document.getElementById('quickBuyPromo');
    if (qInp && !qInp.dataset.listenerAttached) {
      qInp.dataset.listenerAttached = 'true';
      qInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyQuickBuyPromo();
        }
      });
    }
  };

  // --- SNAKE MINI-GAME (5% PROMO REWARD) ---
  const scrollToSnakeGame = () => {
    closeCartDrawer();
    const sec = document.getElementById('snake-challenge');
    if (sec) {
      sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => document.getElementById('gnSnakeCanvas')?.focus({ preventScroll: true }), 450);
    }
  };

  const applySnakePromo = async () => {
    const ok = await applyPromoCode('SNAKE5');
    if (ok && state.cart.length > 0) {
      openCartDrawer();
    }
  };

  const initSnakeChallenge = () => {
    const canvas = document.getElementById('gnSnakeCanvas');
    const wrap = document.getElementById('snakeCanvasWrap');
    if (!canvas || !wrap) return;
    if (canvas.dataset.snakeReady === '1') return;
    canvas.dataset.snakeReady = '1';

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const scoreEl = document.getElementById('snakeScoreVal');
    const bestEl = document.getElementById('snakeBestVal');
    const badgeEl = document.getElementById('snakeStatusBadge');
    const rewardPanel = document.getElementById('snakeRewardPanel');
    const startBtn = document.getElementById('snakeStartBtn');
    const overlay = document.getElementById('snakeOverlayMsg');
    const overlayTitle = document.getElementById('snakeOverlayTitle');
    const overlaySub = document.getElementById('snakeOverlaySub');
    const overlayBtn = document.getElementById('snakeOverlayBtn');

    const GRID = 16;
    const TARGET_SCORE = 5;
    const STEP_MS = 145;

    let canvasCssSize = 320;
    let cellSize = 20;
    let snake = [];
    let dir = { x: 1, y: 0 };
    let dirQueue = [];
    let food = { x: 10, y: 8 };
    let score = 0;
    let bestScore = parseInt(safeStorage.getItem('geeknook_snake_best') || '0', 10) || 0;
    let wonBefore = safeStorage.getItem('geeknook_snake_won') === '1';
    let status = 'idle'; // idle | running | paused | won | lost
    let inViewport = true;
    let rafId = null;
    let lastTickTs = 0;

    const syncRewardUI = () => {
      if (bestEl) bestEl.textContent = String(bestScore);
      if (wonBefore) {
        if (badgeEl) badgeEl.textContent = 'SNAKE5 (−5%)';
        if (rewardPanel) rewardPanel.hidden = false;
      } else {
        if (badgeEl) badgeEl.textContent = 'Закрыта';
      }
    };

    const resizeCanvas = () => {
      const w = wrap.clientWidth || 320;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasCssSize = w;
      cellSize = w / GRID;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(w * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const spawnFood = () => {
      const free = [];
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
          if (!snake.some(seg => seg.x === x && seg.y === y)) {
            free.push({ x, y });
          }
        }
      }
      food = free.length ? free[Math.floor(Math.random() * free.length)] : { x: 0, y: 0 };
    };

    const resetRound = () => {
      snake = [
        { x: 5, y: 8 },
        { x: 4, y: 8 },
        { x: 3, y: 8 }
      ];
      dir = { x: 1, y: 0 };
      dirQueue = [];
      score = 0;
      if (scoreEl) scoreEl.textContent = '0';
      spawnFood();
    };

    const showOverlay = (title, sub, btnText) => {
      if (overlayTitle) overlayTitle.textContent = title;
      if (overlaySub) overlaySub.textContent = sub;
      if (overlayBtn) overlayBtn.textContent = btnText;
      if (overlay) overlay.hidden = false;
    };

    const hideOverlay = () => {
      if (overlay) overlay.hidden = true;
    };

    const draw = () => {
      ctx.fillStyle = '#090b0e';
      ctx.fillRect(0, 0, canvasCssSize, canvasCssSize);

      // Subtle CAD grid lines (no shadowBlur for crisp 60fps mobile perf)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < GRID; i++) {
        const pos = Math.round(i * cellSize) + 0.5;
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, canvasCssSize);
        ctx.moveTo(0, pos);
        ctx.lineTo(canvasCssSize, pos);
      }
      ctx.stroke();

      // Target module (warm amber square)
      const pad = Math.max(2, cellSize * 0.16);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(food.x * cellSize + pad, food.y * cellSize + pad, cellSize - pad * 2, cellSize - pad * 2);
      ctx.fillStyle = '#fbbf24';
      const innerPad = Math.max(4, cellSize * 0.34);
      ctx.fillRect(food.x * cellSize + innerPad, food.y * cellSize + innerPad, Math.max(2, cellSize - innerPad * 2), Math.max(2, cellSize - innerPad * 2));

      // Snake segments
      for (let i = snake.length - 1; i >= 0; i--) {
        const seg = snake[i];
        const segPad = Math.max(1.5, cellSize * 0.1);
        ctx.fillStyle = i === 0 ? '#2b70f0' : (i % 2 === 0 ? '#4f8df7' : '#3566c9');
        ctx.fillRect(
          seg.x * cellSize + segPad,
          seg.y * cellSize + segPad,
          cellSize - segPad * 2,
          cellSize - segPad * 2
        );
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const startGame = () => {
      resetRound();
      status = 'running';
      lastTickTs = performance.now();
      hideOverlay();
      if (startBtn) startBtn.textContent = 'Сбросить';
      window.geekNookAnalytics?.reachGoal?.('GAME_START', { game: 'snake' });
      try { soundEngine?.play?.('click'); } catch (_) {}
      draw();
      canvas.focus({ preventScroll: true });
      stopLoop();
      rafId = requestAnimationFrame(loop);
    };

    const finishGame = (didWin) => {
      stopLoop();
      status = didWin ? 'won' : 'lost';
      if (score > bestScore) {
        bestScore = score;
        safeStorage.setItem('geeknook_snake_best', String(bestScore));
      }
      if (didWin) {
        wonBefore = true;
        safeStorage.setItem('geeknook_snake_won', '1');
        window.geekNookAnalytics?.reachGoal?.('GAME_WIN', { game: 'snake', score });
        try { soundEngine?.play?.('success'); } catch (_) {}
        syncRewardUI();
        showOverlay('Промокод SNAKE5 открыт', 'Скидка 5% разблокирована. Нажмите кнопку слева или под экраном.', 'Сыграть ещё');
      } else {
        syncRewardUI();
        showOverlay('Столкновение', `Собрано модулей: ${score} из ${TARGET_SCORE}. Попробуйте ещё раз.`, 'Повторить');
      }
      if (startBtn) startBtn.textContent = 'Начать игру';
    };

    const step = () => {
      if (dirQueue.length) {
        dir = dirQueue.shift();
      }
      const next = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      const hitWall = next.x < 0 || next.y < 0 || next.x >= GRID || next.y >= GRID;
      const eating = next.x === food.x && next.y === food.y;
      const bodyToCheck = eating ? snake : snake.slice(0, -1);
      const hitSelf = bodyToCheck.some(seg => seg.x === next.x && seg.y === next.y);
      if (hitWall || hitSelf) {
        finishGame(false);
        return;
      }
      snake.unshift(next);
      if (eating) {
        score += 1;
        if (scoreEl) scoreEl.textContent = String(score);
        if (score > bestScore) {
          bestScore = score;
          if (bestEl) bestEl.textContent = String(bestScore);
          safeStorage.setItem('geeknook_snake_best', String(bestScore));
        }
        try { soundEngine?.play?.('snap'); } catch (_) {}
        if (score >= TARGET_SCORE) {
          draw();
          finishGame(true);
          return;
        }
        spawnFood();
      } else {
        snake.pop();
      }
    };

    const loop = (ts) => {
      if (status !== 'running' || !inViewport) {
        rafId = null;
        return;
      }
      if (ts - lastTickTs >= STEP_MS) {
        lastTickTs = ts;
        step();
        draw();
      }
      if (status === 'running' && inViewport) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = null;
      }
    };

    const queueDirection = (nextName) => {
      const map = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 }
      };
      const candidate = map[nextName];
      if (!candidate) return;
      if (status !== 'running') {
        startGame();
      }
      const prev = dirQueue.length ? dirQueue[dirQueue.length - 1] : dir;
      if (candidate.x === -prev.x && candidate.y === -prev.y) return;
      if (candidate.x === prev.x && candidate.y === prev.y) return;
      if (dirQueue.length < 2) dirQueue.push(candidate);
    };

    const onKeyDown = (e) => {
      const k = e.key;
      const lower = String(k || '').toLowerCase();
      let mapped = '';
      if (k === 'ArrowUp' || lower === 'w' || lower === 'ц') mapped = 'up';
      else if (k === 'ArrowDown' || lower === 's' || lower === 'ы') mapped = 'down';
      else if (k === 'ArrowLeft' || lower === 'a' || lower === 'ф') mapped = 'left';
      else if (k === 'ArrowRight' || lower === 'd' || lower === 'в') mapped = 'right';
      if (!mapped) return;
      const activeEl = document.activeElement;
      const focusedHere = wrap.contains(activeEl) || document.getElementById('snakeConsoleCard')?.contains(activeEl);
      if (status === 'running' || focusedHere) {
        e.preventDefault();
        queueDirection(mapped);
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });

    wrap.querySelectorAll('[data-dir]').forEach(() => {});
    document.querySelectorAll('.snake-dpad-btn[data-dir]').forEach(btn => {
      btn.addEventListener('click', () => queueDirection(btn.getAttribute('data-dir')));
    });

    let touchStartX = 0;
    let touchStartY = 0;
    wrap.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    }, { passive: true });
    wrap.addEventListener('touchmove', (e) => {
      if (status === 'running') e.preventDefault();
    }, { passive: false });
    wrap.addEventListener('touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        queueDirection(dx > 0 ? 'right' : 'left');
      } else {
        queueDirection(dy > 0 ? 'down' : 'up');
      }
    }, { passive: true });

    if (startBtn) startBtn.addEventListener('click', startGame);
    if (overlayBtn) overlayBtn.addEventListener('click', startGame);

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          inViewport = entry.isIntersecting;
          if (inViewport && status === 'running' && rafId === null) {
            lastTickTs = performance.now();
            rafId = requestAnimationFrame(loop);
          } else if (!inViewport) {
            stopLoop();
          }
        });
      }, { threshold: 0.15 });
      obs.observe(wrap);
    }

    window.addEventListener('resize', resizeCanvas, { passive: true });
    resetRound();
    syncRewardUI();
    resizeCanvas();
  };

  // --- COOKIE CONSENT BANNER (152-ФЗ) ---
  const initCookieConsent = () => {
    try {
      if (safeStorage.getItem('geeknook_cookie_consent') === 'true') {
        return;
      }
    } catch (e) {}

    const banner = document.getElementById('cookieBanner');
    if (!banner) return;

    setTimeout(() => {
      banner.classList.add('visible');
    }, 900);
  };

  const acceptCookies = () => {
    try {
      safeStorage.setItem('geeknook_cookie_consent', 'true');
    } catch (e) {}
    const banner = document.getElementById('cookieBanner');
    if (banner) {
      banner.classList.remove('visible');
      setTimeout(() => {
        banner.style.display = 'none';
      }, 400);
    }
  };

  // --- INITIALIZE APPLICATION ---
  const init = () => {
    // 0. Enforce sticky discipline across all viewports & platforms
    try {
      document.documentElement.style.setProperty('overflow-x', 'clip', 'important');
      document.body.style.setProperty('overflow-x', 'clip', 'important');
      ['allrecords', 'geeknook-mount-point'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
          el.style.setProperty('overflow-x', 'clip', 'important');
          el.style.setProperty('overflow', 'visible', 'important');
        }
      });
    } catch (_) {}

    // 1. Global image fallback (Capture phase handles non-bubbling img error events)
    window.addEventListener('error', (e) => {
      if (e.target && e.target.tagName === 'IMG') {
        const img = e.target;
        if (!img.dataset.hasFallback) {
          img.dataset.hasFallback = 'true';
          img.src = toAssetUrl('images/tild6138-3463-4138-b133-323262633039__2.jpg');
        }
      }
    }, true);

    // 2. Global Unhandled Promise Rejection Boundary
    window.addEventListener('unhandledrejection', (event) => {
      console.warn('[Defensive] Handled unhandled Promise rejection:', event.reason);
    });

    // 2.0. Header Navigation Sanitizer (cache-safe protection)
    // Ensures desktop header nav-links never contains legacy/overflowing items even with cached HTML
    const sanitizeHeaderNav = () => {
      const headerNavLinks = document.querySelectorAll('.site-header .nav-links li');
      headerNavLinks.forEach(li => {
        const a = li.querySelector('a');
        if (a) {
          const href = a.getAttribute('href');
          if (href === '#accessories' || href === '#bundles' || href === '#advantages' || href === '#production') {
            li.remove();
          }
        }
      });
    };
    sanitizeHeaderNav();
    // Also re-run after short delays in case of asynchronous Tilda DOM replacement
    setTimeout(sanitizeHeaderNav, 100);
    setTimeout(sanitizeHeaderNav, 500);

    // 2.1. Global Navigation Guard for Headless Tilda deployment:
    // Intercepts any relative links to journal.html, legal.html or journal/ articles so they never 404 on Tilda
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;
      const href = link.getAttribute('href');
      if (!href) return;
      
      const isTilda = window.location.hostname.includes('geeknook.ru') || window.location.hostname.includes('tilda');
      if (!isTilda) return;

      const baseCdn = (typeof window !== 'undefined' && window.GEEKNOOK_CDN_URL) || 'https://ggrk52.github.io/geeknook-web/';
      
      if (href === 'journal.html' || href === '/journal.html' || href === 'journal' || href === '/journal') {
        e.preventDefault();
        window.location.href = '/journal';
      } else if (href.startsWith('journal/')) {
        e.preventDefault();
        const slug = href.replace(/^journal\//, '').replace(/\.html$/, '');
        window.location.href = '/journal?article=' + encodeURIComponent(slug);
      } else if (href === 'legal.html' || href.startsWith('legal.html#') || href === '/legal' || href.startsWith('/legal#') || href === 'legal' || href.startsWith('legal#')) {
        // If it doesn't already have an in-page modal handler
        if (!link.getAttribute('onclick')) {
          e.preventDefault();
          const hash = href.includes('#') ? href.substring(href.indexOf('#')) : '';
          window.open('/legal' + hash, '_blank', 'noopener');
        }
      }
    }, true);

    // 3. Developer Console Easter Egg
    console.log(
      `%c  ____ _____ _____ _  ___   _  ___   ___  _  __\n / ___| ____| ____| |/ / \\ | |/ _ \\ / _ \\| |/ /\n| |  _|  _| |  _| | ' /|  \\| | | | | | | | ' / \n| |_| | |___| |___| . \\| |\\  | |_| | |_| | . \\ \n \\____|_____|_____|_|\\_\\_| \\_|\\___/ \\___/|_|\\_\\ \n\n%cCrafted with pure Vanilla ES6+ & 60 FPS Canvas. Zero bloatware.\nSecret developer promo code: %cDEVTOOLS10%c (10% off in cart)`,
      'color: #2b70f0; font-weight: bold; font-family: monospace;',
      'color: #94a3b8; font-size: 11px; font-family: monospace;',
      'color: #10b981; font-weight: bold; background: #064e3b; padding: 2px 6px; border-radius: 4px; font-family: monospace;',
      'color: #94a3b8; font-family: monospace;'
    );

    themeManager.init();
    initHeroVideo();
    // The particle canvas is hidden; do not run its animation loop.
    initCommandPalette();
    initSetupMatcher();
    initPhoneMasks();
    initPromoListeners();
    initSnakeChallenge();
    initCookieConsent();

    initHeaderScroll();
    renderBoards();
    renderAccessories();
    renderMats();
    renderCatalogStructuredData();
    renderBundles();
    if (GEEKNOOK_DATA?.stock?.subscribe) {
      GEEKNOOK_DATA.stock.subscribe((detail) => {
        refreshCatalogStockUI({ skipReconcile: detail?.source === 'order' });
      });
    }
    initBeforeAfterSlider();
    // Cards use CSS hover feedback without a pointer-driven animation loop.
    renderAdvantages();
    renderProduction();
    renderClientSetups();
    renderGallery();
    renderAbout();
    renderJournal();
    renderFAQ();
    updateCartUI();
    initMobileStickyBuyBar();
    initScrollReveals();
    initAnatomyScroll();
    initScrollAssembly();
    initNumberCounters();
    initTickerObserver();
    initMagneticButtons();
    initCableSimulator();
    initFeaLab();
    initProduction3DStudio();
    renderB2bCalculatorUI();
    if ('IntersectionObserver' in window) {
      const configSec = document.getElementById('configurator') || document.getElementById('configuratorModal') || document.getElementById('prod3dViewport');
      if (configSec) {
        const obs = new IntersectionObserver((entries, o) => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              o.disconnect();
              ensureThreeLoaded();
            }
          });
        }, { rootMargin: '600px 0px' });
      }
    }
    parseUrlConfig();

    // Deep linking for products via URL hash (#product-id) or ?product= query param
    const checkProductDeepLink = () => {
      const rawHash = window.location.hash ? window.location.hash.substring(1) : '';
      const queryProd = new URLSearchParams(window.location.search).get('product');
      const allP = (GEEKNOOK_DATA && GEEKNOOK_DATA.allProducts) ? GEEKNOOK_DATA.allProducts : [];
      const targetProdId = queryProd || (rawHash && allP.some(p => p.id === rawHash) ? rawHash : null);
      if (targetProdId) {
        setTimeout(() => {
          const cardEl = document.getElementById(targetProdId);
          if (cardEl) {
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          openQuickView(targetProdId);
        }, 250);
      }
    };
    checkProductDeepLink();
    window.addEventListener('hashchange', checkProductDeepLink);

    // Deep linking for Cart Drawer via URL param (?openCart=1 / ?cart=1) or URL hash (#cart) or storage flag
    const checkCartDeepLink = () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const shouldOpenCart = urlParams.get('openCart') === '1' ||
                               urlParams.get('cart') === '1' ||
                               window.location.hash === '#cart' ||
                               safeStorage.getItem('gn_open_cart_on_load') === '1';
        if (shouldOpenCart) {
          safeStorage.removeItem('gn_open_cart_on_load');
          setTimeout(() => {
            updateCartUI();
            openCartDrawer();
          }, 350);
        }
      } catch (err) {
        console.warn('[Cart DeepLink] Error checking deep link:', err);
      }
    };
    checkCartDeepLink();
    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#cart') {
        updateCartUI();
        openCartDrawer();
      }
    });

    // 4. Global ESC key listener to close all active modals & drawers seamlessly
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        modalManager.closeAll();
      }
    });

    // 5. Close support widget dropdown on outside click
    document.addEventListener('click', (e) => {
      const widget = document.getElementById('supportWidget');
      const dropdown = document.getElementById('supportWidgetDropdown');
      if (widget && dropdown && dropdown.style.display === 'block') {
        if (!widget.contains(e.target)) {
          toggleSupportWidget();
        }
      }
    });
  };

  const toggleSupportWidget = () => {
    const dropdown = document.getElementById('supportWidgetDropdown');
    const trigger = document.getElementById('supportTriggerBtn');
    if (!dropdown || !trigger) return;
    
    const isHidden = dropdown.style.display === 'none' || !dropdown.style.display;
    dropdown.style.display = isHidden ? 'block' : 'none';
    
    const chatIcon = trigger.querySelector('.support-icon-chat');
    const closeIcon = trigger.querySelector('.support-icon-close');
    const ping = trigger.querySelector('.support-btn-ping');
    
    if (chatIcon && closeIcon) {
      chatIcon.style.display = isHidden ? 'none' : 'block';
      closeIcon.style.display = isHidden ? 'block' : 'none';
    }
    if (ping) {
      ping.style.display = isHidden ? 'none' : 'block';
    }
    if (soundEngine && typeof soundEngine.play === 'function') {
      soundEngine.play('click');
    }
  };


  // --- 2.1. HARDWARE-ACCELERATED PINNED ANATOMY SHOWCASE MODULE ---
  let anatomyState = {
    activeIndex: 0,
    totalSlides: 5,
    isDesktop: false
  };

  const jumpToAnatomyStep = (index) => {
    const idx = Math.max(0, Math.min(anatomyState.totalSlides - 1, index));
    anatomyState.activeIndex = idx;
    if (typeof soundEngine !== 'undefined' && soundEngine.play) {
      soundEngine.play('click');
    }
    trackGoal('ANATOMY_STEP', { step: idx + 1 });

    const pills = document.querySelectorAll('.anatomy-step-pill');
    pills.forEach((p, i) => {
      const isActive = i === idx;
      p.classList.toggle('active', isActive);
      p.setAttribute('aria-selected', isActive ? 'true' : 'false');
      if (isActive) {
        const pillsWrap = p.parentElement;
        if (pillsWrap && pillsWrap.scrollTo) {
          const targetLeft = p.offsetLeft - (pillsWrap.clientWidth - p.offsetWidth) / 2;
          pillsWrap.scrollTo({ left: targetLeft, behavior: 'smooth' });
        }
      }
    });

    const counterEl = document.getElementById('anatomyCounterDisplay');
    if (counterEl) {
      counterEl.textContent = `0${idx + 1} / 05`;
    }

    const progressFill = document.getElementById('anatomyProgressFill');
    if (progressFill) {
      progressFill.style.width = `${((idx + 1) / anatomyState.totalSlides) * 100}%`;
    }

    const section = document.getElementById('anatomy');
    if (section) {
      const rect = section.getBoundingClientRect();
      const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
      const sectionTop = rect.top + scrollTop;
      const scrollRange = Math.max(1, section.offsetHeight - window.innerHeight);
      const DWELL_START = 0.85;
      const targetRatio = (idx / Math.max(1, anatomyState.totalSlides - 1)) * DWELL_START;
      const targetScroll = sectionTop + (targetRatio * scrollRange);
      window.scrollTo({ top: targetScroll, behavior: 'smooth' });
    }
  };

  const stepAnatomySlide = (delta) => {
    jumpToAnatomyStep(anatomyState.activeIndex + delta);
  };

  const initAnatomyScroll = () => {
    const section = document.getElementById('anatomy');
    const stickyContainer = section ? section.querySelector('.anatomy-sticky-container') : null;
    const track = document.getElementById('anatomyTrack');
    const viewport = document.getElementById('anatomyViewport');
    const progressFill = document.getElementById('anatomyProgressFill');
    const counterEl = document.getElementById('anatomyCounterDisplay');
    const pills = document.querySelectorAll('.anatomy-step-pill');

    if (!section || !track) return;

    let ticking = false;
    let maxTranslate = 0;
    const DWELL_START = 0.85;

    const measure = () => {
      const trackWidth = track.scrollWidth;
      const viewportWidth = viewport ? viewport.clientWidth : window.innerWidth;
      maxTranslate = Math.max(0, trackWidth - viewportWidth + 32);
    };

    measure();
    window.addEventListener('resize', measure, { passive: true });

    // Touch Swipe gesture support on mobile viewport
    if (viewport) {
      let touchStartX = 0;
      let touchStartY = 0;
      let touchStartTime = 0;

      viewport.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
          touchStartTime = Date.now();
        }
      }, { passive: true });

      viewport.addEventListener('touchend', (e) => {
        if (e.changedTouches && e.changedTouches.length === 1) {
          const deltaX = e.changedTouches[0].clientX - touchStartX;
          const deltaY = e.changedTouches[0].clientY - touchStartY;
          const deltaTime = Date.now() - touchStartTime;
          if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3 && deltaTime < 600) {
            if (deltaX < 0) {
              stepAnatomySlide(1);
            } else {
              stepAnatomySlide(-1);
            }
          }
        }
      }, { passive: true });
    }

    const updateScroll = () => {
      const rect = section.getBoundingClientRect();
      const scrollRange = Math.max(1, section.offsetHeight - window.innerHeight);
      const currentScroll = -rect.top;
      const rawProgress = Math.max(0, Math.min(1, currentScroll / scrollRange));
      const slideProgress = Math.min(1, rawProgress / DWELL_START);
      const currentX = slideProgress * maxTranslate;

      track.style.transform = `translate3d(-${currentX}px, 0, 0)`;

      if (progressFill) {
        progressFill.style.width = `${Math.round(20 + slideProgress * 80)}%`;
      }

      const activeIdx = Math.min(anatomyState.totalSlides - 1, Math.floor(slideProgress * anatomyState.totalSlides));
      if (activeIdx !== anatomyState.activeIndex) {
        anatomyState.activeIndex = activeIdx;
        pills.forEach((p, i) => {
          const isActive = i === activeIdx;
          p.classList.toggle('active', isActive);
          p.setAttribute('aria-selected', isActive ? 'true' : 'false');
          if (isActive) {
            const pillsWrap = p.parentElement;
            if (pillsWrap && pillsWrap.scrollTo) {
              const targetLeft = p.offsetLeft - (pillsWrap.clientWidth - p.offsetWidth) / 2;
              pillsWrap.scrollTo({ left: targetLeft, behavior: 'smooth' });
            }
          }
        });
        if (counterEl) {
          counterEl.textContent = `0${activeIdx + 1} / 05`;
        }
      }

      // Defensive Pinning Fallback (ensures smooth pinning across WebKit/Safari/Tilda)
      if (stickyContainer) {
        if (rect.top <= 1 && rect.bottom >= window.innerHeight - 2) {
          stickyContainer.style.position = 'fixed';
          stickyContainer.style.top = '0';
          stickyContainer.style.left = '0';
          stickyContainer.style.width = '100%';
          stickyContainer.style.bottom = '';
        } else if (rect.bottom < window.innerHeight - 2) {
          stickyContainer.style.position = 'absolute';
          stickyContainer.style.top = 'auto';
          stickyContainer.style.bottom = '0';
          stickyContainer.style.left = '0';
          stickyContainer.style.width = '100%';
        } else {
          stickyContainer.style.position = 'absolute';
          stickyContainer.style.top = '0';
          stickyContainer.style.bottom = 'auto';
          stickyContainer.style.left = '0';
          stickyContainer.style.width = '100%';
        }
      }

      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateScroll);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    updateScroll();
  };

  // --- 2.1.5. INTERACTIVE SCROLL ASSEMBLY BLOCK ---
  const initScrollAssembly = () => {
    // Enforce clip on html/body and Tilda wrappers to prevent sticky breakage
    try {
      document.documentElement.style.setProperty('overflow-x', 'clip', 'important');
      document.body.style.setProperty('overflow-x', 'clip', 'important');
      const wrappers = document.querySelectorAll(
        '.t-records, #allrecords, .r.t-rec, .r, .t123, .t-container_100, .t-width, .t-col, .t-col_100, #geeknook-mount-point, .geeknook-tilda-wrapper'
      );
      wrappers.forEach(el => {
        if (el) {
          el.style.setProperty('overflow', 'visible', 'important');
          el.style.setProperty('overflow-x', 'clip', 'important');
          el.style.setProperty('overflow-y', 'visible', 'important');
          el.style.setProperty('max-width', '100%', 'important');
        }
      });
    } catch (_) {}

    const track = document.getElementById('assemblyTrack');
    if (!track) return;

    const sticky = track.querySelector('.scroll-assembly-sticky');

    const slider = document.getElementById('assemblySlider');
    const percentLbl = document.getElementById('percentLbl');
    const badgeText = document.getElementById('badgeText');
    const assemblyTitle = document.getElementById('assemblyTitle');
    const assemblySub = document.getElementById('assemblySub');

    const svgDeck = document.getElementById('svgGroupDeck');
    const svgLegs = document.getElementById('svgGroupLegs');
    const svgCork = document.getElementById('svgGroupCork');
    const svgTray = document.getElementById('svgGroupTray');
    const assemblySvg = document.getElementById('assemblySvg');
    const realImg = document.getElementById('assemblyRealImg');
    const floorShadow = document.getElementById('floorShadow');

    const calloutDeck = document.getElementById('calloutDeck');
    const calloutTtrack = document.getElementById('calloutTtrack');
    const calloutLegs = document.getElementById('calloutLegs');
    const calloutCork = document.getElementById('calloutCork');

    const snapLegL = document.getElementById('snapLegL');
    const snapLegR = document.getElementById('snapLegR');
    const snapDeck = document.getElementById('snapDeck');
    const ctaRow = document.getElementById('ctaRow');

    const navPills = track.querySelectorAll('.assembly-nav-pill');

    let userIsScrubbing = false;
    let hasSnappedLegs = false;
    let hasSnappedDeck = false;

    const STAGES = [
      {
        threshold: 0.0,
        badge: '01 // ВЗРЫВ-СХЕМА (EXPLODED CAD VIEW)',
        title: 'Разобранный вид компонентов',
        sub: 'Каждая деталь спроектирована по стандарту ISO-9241 для максимальной жесткости и нулевого люфта.'
      },
      {
        threshold: 0.25,
        badge: '02 // КАРКАС ИЗ АЛЮМИНИЯ Д16Т',
        title: 'Монтаж силовых опор шасси',
        sub: 'Цельнофрезерованные стойки Д16Т толщиной 25 мкм матового анодирования выдерживают 50+ кг.'
      },
      {
        threshold: 0.50,
        badge: '03 // МАССИВ АМЕРИКАНСКОГО ОРЕХА',
        title: 'Посадка столешницы и фаска 45°',
        sub: 'Отборные цельные ламели твёрдых пород с 11 слоями немецкого экологичного масла Osmo.'
      },
      {
        threshold: 0.75,
        badge: '04 // T-TRACK & КАБЕЛЬ-КАНАЛ',
        title: 'Интеграция модулей и скрытой разводки',
        sub: 'Направляющий паз под углом 45° для крепления держателей без единого винта за 1 секунду.'
      },
      {
        threshold: 0.95,
        badge: '05 // ГОТОВЫЙ МОНОЛИТНЫЙ СЕТАП',
        title: 'Focus Station готов к работе',
        sub: 'Идеальный визуальный дзен, эргономичный подъём экрана на 9 см и 100% защита от царапин.'
      }
    ];

    const clamp = (val, min = 0, max = 1) => Math.min(max, Math.max(min, val));

    const updateAssembly = (p, syncSlider = true) => {
      p = clamp(p);

      if (syncSlider && slider) {
        slider.value = Math.round(p * 100);
      }
      if (percentLbl) {
        percentLbl.textContent = Math.round(p * 100) + '%';
      }

      const pDeck = clamp(p / 0.65);
      const deckY = (1 - pDeck) * -90;
      if (svgDeck) svgDeck.style.transform = `translateY(${deckY}px)`;

      const pLegs = clamp(p / 0.45);
      const legsY = (1 - pLegs) * 80;
      if (svgLegs) svgLegs.style.transform = `translateY(${legsY}px)`;

      const pCork = clamp(p / 0.40);
      const corkY = (1 - pCork) * 130;
      if (svgCork) svgCork.style.transform = `translateY(${corkY}px)`;

      const pTray = clamp(p / 0.75);
      const trayY = (1 - pTray) * 160;
      if (svgTray) svgTray.style.transform = `translateY(${trayY}px)`;

      if (p >= 0.42 && !hasSnappedLegs) {
        hasSnappedLegs = true;
        if (snapLegL && snapLegR) {
          snapLegL.classList.remove('is-snapping');
          snapLegR.classList.remove('is-snapping');
          void snapLegL.offsetWidth;
          snapLegL.classList.add('is-snapping');
          snapLegR.classList.add('is-snapping');
        }
      } else if (p < 0.35) {
        hasSnappedLegs = false;
      }

      if (p >= 0.62 && !hasSnappedDeck) {
        hasSnappedDeck = true;
        if (snapDeck) {
          snapDeck.classList.remove('is-snapping');
          void snapDeck.offsetWidth;
          snapDeck.classList.add('is-snapping');
        }
      } else if (p < 0.55) {
        hasSnappedDeck = false;
      }

      const pCrossfade = clamp((p - 0.65) / 0.28);
      if (assemblySvg) assemblySvg.style.opacity = String(1 - pCrossfade * 0.92);
      if (realImg) {
        realImg.style.opacity = String(pCrossfade);
        realImg.style.transform = `scale(${0.96 + 0.04 * pCrossfade})`;
      }

      if (floorShadow) {
        floorShadow.style.opacity = String(0.3 + 0.65 * p);
        floorShadow.style.transform = `scale(${0.85 + 0.15 * p})`;
      }

      if (calloutDeck) {
        calloutDeck.style.opacity = String(p < 0.7 ? 1 : clamp((0.85 - p) / 0.15));
        calloutDeck.style.transform = `translateY(${deckY * 0.5}px)`;
      }
      if (calloutLegs) {
        calloutLegs.style.opacity = String(p < 0.7 ? 1 : clamp((0.85 - p) / 0.15));
        calloutLegs.style.transform = `translateY(${legsY * 0.5}px)`;
      }
      if (calloutCork) {
        calloutCork.style.opacity = String(p < 0.6 ? 1 : clamp((0.75 - p) / 0.15));
        calloutCork.style.transform = `translateY(${corkY * 0.5}px)`;
      }
      if (calloutTtrack) {
        calloutTtrack.style.opacity = String(p < 0.8 ? 1 : clamp((0.9 - p) / 0.1));
      }

      if (ctaRow) {
        if (p >= 0.92) {
          ctaRow.classList.add('is-visible');
        } else {
          ctaRow.classList.remove('is-visible');
        }
      }

      let currentStage = STAGES[0];
      for (let i = STAGES.length - 1; i >= 0; i--) {
        if (p >= STAGES[i].threshold - 0.05) {
          currentStage = STAGES[i];
          break;
        }
      }
      if (badgeText) badgeText.textContent = currentStage.badge;
      if (assemblyTitle) assemblyTitle.textContent = currentStage.title;
      if (assemblySub) assemblySub.textContent = currentStage.sub;

      navPills.forEach(pill => {
        const pillP = parseFloat(pill.dataset.progress);
        if (Math.abs(p - pillP) < 0.15) {
          pill.classList.add('active');
        } else {
          pill.classList.remove('active');
        }
      });
    };

    const updatePinning = () => {
      if (!sticky) return;
      const rect = track.getBoundingClientRect();
      if (rect.top <= 0 && rect.bottom >= window.innerHeight) {
        sticky.style.position = 'fixed';
        sticky.style.top = '0';
        sticky.style.left = '0';
        sticky.style.width = '100%';
        sticky.style.bottom = '';
      } else if (rect.bottom < window.innerHeight) {
        sticky.style.position = 'absolute';
        sticky.style.top = 'auto';
        sticky.style.bottom = '0';
        sticky.style.left = '0';
        sticky.style.width = '100%';
      } else {
        sticky.style.position = 'absolute';
        sticky.style.top = '0';
        sticky.style.bottom = 'auto';
        sticky.style.left = '0';
        sticky.style.width = '100%';
      }
    };

    const onScroll = () => {
      updatePinning();
      if (userIsScrubbing) return;
      const rect = track.getBoundingClientRect();
      const totalScrollable = track.offsetHeight - window.innerHeight;
      if (totalScrollable <= 0) return;

      const currentScroll = -rect.top;
      const p = clamp(currentScroll / totalScrollable);
      updateAssembly(p, true);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    if (slider) {
      slider.addEventListener('input', (e) => {
        userIsScrubbing = true;
        const p = parseFloat(e.target.value) / 100;
        updateAssembly(p, false);
      });

      slider.addEventListener('change', (e) => {
        userIsScrubbing = false;
        const p = parseFloat(e.target.value) / 100;
        const totalScrollable = track.offsetHeight - window.innerHeight;
        const trackTop = track.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop);
        window.scrollTo({ top: trackTop + p * totalScrollable, behavior: 'auto' });
      });
    }

    navPills.forEach(pill => {
      pill.addEventListener('click', () => {
        const targetP = parseFloat(pill.dataset.progress);
        const totalScrollable = track.offsetHeight - window.innerHeight;
        const trackTop = track.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop);
        const targetScrollTop = trackTop + targetP * totalScrollable;
        window.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
        updateAssembly(targetP, true);
      });
    });

    updateAssembly(0);
    onScroll();
  };

  // --- 2.2. LIVE NUMBER COUNTER ROLLERS ---
  const initNumberCounters = () => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const counters = document.querySelectorAll('[data-counter]');
    if (!counters.length) return;

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        obs.unobserve(entry.target);

        const el = entry.target;
        const target = parseFloat(el.getAttribute('data-counter'));
        if (isNaN(target)) return;

        const suffix = el.getAttribute('data-counter-suffix') || '';
        const prefix = el.getAttribute('data-counter-prefix') || '';
        const decimals = parseInt(el.getAttribute('data-counter-decimals') || '0', 10);
        const duration = 1200;
        const startTime = performance.now();

        const animate = (currentTime) => {
          const elapsed = currentTime - startTime;
          const progress = Math.min(1, elapsed / duration);
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = (target * eased).toFixed(decimals);
          el.textContent = `${prefix}${current}${suffix}`;

          if (progress < 1) {
            requestAnimationFrame(animate);
          } else {
            el.textContent = `${prefix}${target.toFixed(decimals)}${suffix}`;
          }
        };

        requestAnimationFrame(animate);
      });
    }, { threshold: 0.15 });

    counters.forEach(c => observer.observe(c));
  };

  // --- 2.3. CAD SPECS TICKER INTERSECTION OBSERVER (Off-screen Culling) ---
  const initTickerObserver = () => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const tickerWrap = document.getElementById('heroSpecsTicker');
    if (!tickerWrap) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          tickerWrap.classList.remove('paused');
        } else {
          tickerWrap.classList.add('paused');
        }
      });
    }, { threshold: 0.05 });

    observer.observe(tickerWrap);
  };

  // --- 2.4. MAGNETIC BUTTON HOVER (Desktop Micro-Pull) ---
  const initMagneticButtons = () => {
    if (typeof window === 'undefined') return;
    const isFinePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!isFinePointer) return;

    const selectors = [
      '.btn-hero-primary',
      '.btn-checkout',
      '.btn-bundle-buy',
      '.btn-cad-download',
      '.btn-kp-action',
      '.anatomy-arrow-btn',
      '.btn-header-catalog',
      '.btn-journal-cta'
    ];

    const elements = document.querySelectorAll(selectors.join(', '));
    elements.forEach(btn => {
      // Dynamic boosted magnetic travel specifically for journal CTA button (user requested ONLY for this button)
      const isJournalBtn = btn.classList.contains('btn-journal-cta') || btn.id === 'journalCtaBtn';
      let rect = null;

      btn.addEventListener('mouseenter', () => {
        rect = btn.getBoundingClientRect();
        btn.style.transition = isJournalBtn
          ? 'transform 0.1s cubic-bezier(0.16, 1, 0.3, 1)'
          : 'transform 0.12s cubic-bezier(0.16, 1, 0.3, 1)';
      }, { passive: true });

      btn.addEventListener('mousemove', (e) => {
        if (!rect) return;
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        let dx, dy;
        if (isJournalBtn) {
          // Boosted magnetic travel: high-response displacement horizontally (dx) and vertically (dy)
          dx = (e.clientX - centerX) * 0.45;
          dy = (e.clientY - centerY) * 0.75;
          // Fluid bounding clamp to prevent drifting outside visual layout
          dx = Math.max(-55, Math.min(55, dx));
          dy = Math.max(-28, Math.min(28, dy));
        } else {
          dx = (e.clientX - centerX) * 0.24;
          dy = (e.clientY - centerY) * 0.24;
        }

        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }, { passive: true });

      btn.addEventListener('mouseleave', () => {
        rect = null;
        btn.style.transition = isJournalBtn
          ? 'transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)'
          : 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
        btn.style.transform = 'translate3d(0, 0, 0)';
      }, { passive: true });
    });
  };

  // Public API
  window.geekNookApp = {
    showToast,
    dismissToasts,
    jumpToAnatomyStep,
    stepAnatomySlide,
    init,
    toggleSupportWidget,
    addToCart,
    quickAddWithFeedback,
    updateCartQuantity,
    removeCartItem,
    clearCart,
    openCartDrawer,
    closeCartDrawer,
    openMobileNav,
    closeMobileNav,
    applyPromoCode,
    applyCheckoutPromo,
    applyQuickBuyPromo,
    applySnakePromo,
    scrollToSnakeGame,
    removePromoCode,
    updateCheckoutPromoUI,
    openQuickView,
    switchQvImage,
    addFromQuickView,
    openConfigurator,
    selectConfigFinish,
    selectConfigLength,
    toggleConfigAddon,
    toggleConfigEngraving,
    updateConfigEngravingText,
    selectEngravingFont,
    selectEngravingMaterial,
    setEngravingPreset,
    addConfiguredBundleToCart,
    openCheckout,
    handleCheckoutSubmit,
    openLightbox,
    openArticle,
    openModal,
    closeModal,
    renderFAQ,
    toggleFAQ,
    openQuickBuy,
    handleQuickBuySubmit,
    dispatchQuickBuyOrder,
    dispatchUnifiedOrder,
    displayStockStatus,
    quickBuyViaTelegram,
    orderViaTelegram,
    orderConfigViaTelegram,
    openCdekMap,
    closeCdekMap,
    applySelectedPvz,
    clearSelectedPvz,
    handleDeliveryChange,
    shareConfiguredSetup,
    openQuiz,
    renderQuizStep,
    selectQuizOption,
    prevQuizStep,
    addQuizBundleToCart,
    openLegalModal,
    switchLegalTab,
    openCommandPalette,
    closeCommandPalette,
    executeCommand,
    openSetupMatcher,
    selectMatcherDeskWidth,
    selectMatcherDeskDepth,
    selectMatcherMonitor,
    applyMatcherToConfigurator,
    toggleTheme,
    setTheme,
    resetThemeToSystem,
    getTheme,
    toggleSound,
    soundEngine,
    renderBundles,
    addBundleToCart,
    initBeforeAfterSlider,
    setTransformationSlider,
    scrollToProductionBlock,
    switchProductionTab,
    toggleHotspot,
    openErgonomicsCalculator,
    selectErgoMonitor,
    updateErgonomicsCalc,
    applyErgonomicsRecommendation,
    openCadModal,
    downloadCadAsset,
    switchCadModalTab,
    // B2B Configurator & Commercial Proposal (КП)
    b2bCalcState,
    calculateB2bPricing,
    renderB2bCalculatorUI,
    updateB2bWorkplaces,
    setB2bWorkplacesPreset,
    setB2bWorkplaces,
    selectB2bTier,
    toggleB2bAddon,
    generateB2bKp,
    printB2bKp,
    copyB2bKpLink,
    handleB2bSubmit,
    // Hardcore Engineering Suite (Features 1-3 & Production 3D)
    calculateFeaPhysics,
    renderFeaCanvas,
    updateFeaWeight,
    setFeaPreset,
    runFeaShockTest,
    initFeaLab,
    initCableSimulator,
    switchLabTab,
    initMobileStickyBuyBar,
    updateStickyBuyBarUI,
    handleStickyBuyAction,
    cableState,
    setCableMode,
    shakeCables,
    toggleCableDevice,
    updateCableMetrics,
    setConfigViewMode,
    toggle3dExplode,
    set3dLighting,
    update3dModulePosition,
    focusStation3DStudio,
    production3DStudio,
    initProduction3DStudio,
    initScrollAssembly,
    ensureThreeLoaded,
    setProduction3dFinish,
    setProduction3dLength,
    setProduction3dLighting,
    set3dMonitorPreset,
    setProduction3dMonitorPreset,
    switchShelfTo116FromWarning,
    selectBundleMatVariant,
    addBundleMatToCart,
    toggleCardXRay,
    toggleProduction3dExplode,
    toggleProduction3dAutoRotate,
    toggleProduction3dAddon,
    themeManager,
    modalManager,
    safeStorage,
    escapeHTML,
    checkStock,
    checkQuickBuyStock,
    refreshCatalogStockUI,
    acceptCookies,
    initCookieConsent,
    state
  };
  window.geekNookApp.state = state;
  if (typeof GEEKNOOK_DATA !== 'undefined') {
    window.geekNookApp.GEEKNOOK_DATA = GEEKNOOK_DATA;
  }

  let isAppInitialized = false;
  const safeInit = () => {
    if (isAppInitialized) return;
    isAppInitialized = true;
    init();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', safeInit);
  } else {
    safeInit();
  }
})();
