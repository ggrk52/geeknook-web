// GeekNook module: main.js
import { app, dismissToasts, ensureThreeLoaded, escapeHTML, getTheme, initHeaderScroll, modalManager, resetThemeToSystem, safeStorage, setTheme, showToast, soundEngine, state, themeManager, toAssetUrl, toggleSound, toggleTheme } from './core.js';
import { addBundleMatToCart, addConfiguredBundleToCart, addToCart, applyCheckoutPromo, applyPromoCode, applyQuickBuyPromo, applySelectedPvz, checkQuickBuyStock, checkStock, clearCart, clearSelectedPvz, closeCartDrawer, closeCdekMap, closeMobileNav, dispatchQuickBuyOrder, dispatchUnifiedOrder, displayStockStatus, handleCheckoutSubmit, handleDeliveryChange, handleQuickBuySubmit, handleStickyBuyAction, initMobileStickyBuyBar, openCartDrawer, openCdekMap, openCheckout, openMobileNav, openQuickBuy, orderConfigViaTelegram, orderViaTelegram, quickAddWithFeedback, quickBuyViaTelegram, refreshCatalogStockUI, removeCartItem, removePromoCode, selectBundleMatVariant, toggleCardXRay, updateCartQuantity, updateCartUI, updateCheckoutPromoUI, updateStickyBuyBarUI } from './cart-checkout.js';
import { addBundleToCart, addFromQuickView, addQuizBundleToCart, closeModal, initBeforeAfterSlider, initScrollReveals, openArticle, openConfigurator, openLegalModal, openLightbox, openModal, openQuickView, openQuiz, parseUrlConfig, prevQuizStep, renderAbout, renderAccessories, renderAdvantages, renderBoards, renderBundles, renderCatalogStructuredData, renderClientSetups, renderFAQ, renderGallery, renderJournal, renderMats, renderProduction, renderQuizStep, selectConfigFinish, selectConfigLength, selectEngravingFont, selectEngravingMaterial, selectQuizOption, setEngravingPreset, setTransformationSlider, shareConfiguredSetup, switchLegalTab, switchQvImage, toggleConfigAddon, toggleConfigEngraving, toggleFAQ, updateConfigEngravingText } from './catalog-modals.js';
import { focusStation3DStudio, initHeroVideo, initProduction3DStudio, production3DStudio, set3dLighting, set3dMonitorPreset, setConfigViewMode, setProduction3dFinish, setProduction3dLength, setProduction3dLighting, setProduction3dMonitorPreset, switchShelfTo116FromWarning, toggle3dExplode, toggleProduction3dAddon, toggleProduction3dAutoRotate, toggleProduction3dExplode, update3dModulePosition } from './three-studio.js';
import { applyErgonomicsRecommendation, b2bCalcState, cableState, calculateB2bPricing, calculateFeaPhysics, copyB2bKpLink, downloadCadAsset, generateB2bKp, handleB2bSubmit, initAnatomyScroll, initCableSimulator, initFeaLab, initMagneticButtons, initNumberCounters, initScrollAssembly, initTickerObserver, jumpToAnatomyStep, openCadModal, openErgonomicsCalculator, printB2bKp, renderB2bCalculatorUI, renderFeaCanvas, runFeaShockTest, scrollToProductionBlock, selectB2bTier, selectErgoMonitor, setB2bWorkplaces, setB2bWorkplacesPreset, setCableMode, setFeaPreset, shakeCables, stepAnatomySlide, switchCadModalTab, switchLabTab, switchProductionTab, toggleB2bAddon, toggleCableDevice, toggleHotspot, toggleSupportWidget, updateB2bWorkplaces, updateCableMetrics, updateErgonomicsCalc, updateFeaWeight } from './engineering-labs.js';
import { acceptCookies, applyMatcherToConfigurator, applySnakePromo, closeCommandPalette, executeCommand, initCommandPalette, initCookieConsent, initPhoneMasks, initPromoListeners, initSetupMatcher, initSnakeChallenge, openCommandPalette, openSetupMatcher, scrollToSnakeGame, selectMatcherDeskDepth, selectMatcherDeskWidth, selectMatcherMonitor } from './interactive.js';
import { holidaySnowManager, initHolidaySnow, toggleHolidaySnow } from './holiday-snow.js';

// --- INITIALIZE APPLICATION ---
const init = () => {
  document.getElementById('checkoutAddressInput')?.addEventListener('input', () => {
    if (state.selectedPvz) clearSelectedPvz({ preserveAddress: true });
  });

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
    } else if (href === 'lab.html' || href.startsWith('lab.html#') || href === '/lab' || href.startsWith('/lab#')) {
      e.preventDefault();
      const hash = href.includes('#') ? href.substring(href.indexOf('#')) : '';
      window.location.href = '/lab' + hash;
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
  initHolidaySnow();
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
  if (window.location.hash === '#labTabCables') switchLabTab('cables');
  else if (window.location.hash === '#labTabBlueprint') switchLabTab('blueprint');
  else if (window.location.hash === '#labTabFea') switchLabTab('fea');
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
    if (e.key === 'Escape' && !e.defaultPrevented) {
      const current = [...modalManager.activeModals].at(-1);
      if (current === 'cdekMapModal') closeCdekMap();
      else if (current === 'cartDrawerOverlay') closeCartDrawer();
      else if (current === 'mobileNavOverlay') closeMobileNav();
      else modalManager.closeAll();
    } else if (e.key === 'Tab' && !e.defaultPrevented) {
      modalManager.keepTabInside(e);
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
// Public API
Object.assign(app, {
  showToast,
  dismissToasts,
  jumpToAnatomyStep,
  stepAnatomySlide,
  init,
  toggleSupportWidget,
  addToCart,
  quickAddWithFeedback,
  updateCartQuantity,
  updateCartUI,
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
  holidaySnowManager,
  initHolidaySnow,
  toggleHolidaySnow,
  state
});
window.geekNookApp = app;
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
