// GeekNook module: cart-checkout.js
import { PROMO_CODES, cartFlags, clampItemsToStock, dismissToasts, escapeHTML, formatPrice, modalManager, safeStorage, saveCart, showToast, soundEngine, state, toAssetUrl, trackGoal, triggerBadgeBounce, withActionLock } from './core.js';
import { closeModal, renderBundles, renderConfiguratorUI } from './catalog-modals.js';


export const discountedUnitPrice = (price, sitePercent = 0, promoPercent = 0) => {
  if (typeof GEEKNOOK_DATA !== 'undefined' && typeof GEEKNOOK_DATA.calcDiscountedUnitPrice === 'function') {
    return GEEKNOOK_DATA.calcDiscountedUnitPrice(price, sitePercent, promoPercent);
  }
  const afterSite = sitePercent > 0 ? Math.round((Number(price) || 0) * (100 - sitePercent) / 100) : Math.round(Number(price) || 0);
  return promoPercent > 0 ? Math.round(afterSite * (100 - promoPercent) / 100) : afterSite;
};

export const cartDiscount = (sitePercent = 0, promoPercent = 0) => state.cart.reduce((sum, item) => {
  const price = Number(item.price) || 0;
  return sum + (price - discountedUnitPrice(price, sitePercent, promoPercent)) * (Number(item.quantity) || 1);
}, 0);

export const getActivePromoData = () => {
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

export const getCartPricing = () => {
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

export const describeCartPromotion = (sitePercent, promoPercent, code, totalDiscount) => {
  if (sitePercent > 0 && promoPercent > 0) {
    const siteAmount = cartDiscount(sitePercent);
    return `Акция −${sitePercent}% (−${formatPrice(siteAmount)}), ${code} — ещё ${promoPercent}% от акционной цены (−${formatPrice(totalDiscount - siteAmount)})`;
  }
  if (promoPercent > 0 && code) {
    return `Промокод ${code} (−${promoPercent}%)`;
  }
  return sitePercent > 0 ? `Акция −${sitePercent}%` : 'Скидка';
};

export const stockRequirements = (item) =>
  GEEKNOOK_DATA.bundles.find(bundle => bundle.id === item.id)?.components || [item];

export const getProductTotalStock = (product) => {
  if (!product) return 0;
  if (GEEKNOOK_DATA?.stock?.getProductTotalStock) {
    return GEEKNOOK_DATA.stock.getProductTotalStock(product);
  }
  const variants = product.skus ? Object.values(product.skus) : [product];
  return variants.reduce((sum, v) => sum + (Number.isInteger(v?.stock) ? Math.max(0, v.stock) : 0), 0);
};

export const LOW_STOCK_DISPLAY_LIMIT = 5;

export const formatVariantAvailabilityText = (stock) => {
  if (stock === 0) return 'Нет в наличии';
  if (!Number.isInteger(stock)) return 'Наличие уточняется';
  if (stock <= LOW_STOCK_DISPLAY_LIMIT) return `Осталось: ${stock} шт. • Отправка до 2 рабочих дней`;
  return 'В наличии • Отправка до 2 рабочих дней';
};

export const formatStockBadgeInfo = (totalStock) => {
  if (totalStock <= 0) {
    return { cls: 'out-of-stock', text: 'Нет в наличии' };
  }
  if (totalStock <= LOW_STOCK_DISPLAY_LIMIT) {
    return { cls: 'in-stock low-stock', text: `Осталось: ${totalStock} шт. • Отправка до 2 раб. дней` };
  }
  return { cls: 'in-stock', text: 'В наличии • Отправка до 2 рабочих дней' };
};

export const resolveOptionForProduct = (product, optionName = 'Стандарт') => {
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

export const checkStock = (additions = [], includeCart = true) => {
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

export const checkQuickBuyStock = () => state.quickBuyProduct &&
  checkStock([{ id: state.quickBuyProduct.id, option: state.quickBuyProductOption }], false);

export const reconcileCartWithStock = (notify = false) => {
  const { items, adjusted } = clampItemsToStock(state.cart);
  if (adjusted) {
    state.cart = items;
    saveCart();
    if (notify) {
      showToast('Часть товаров в корзине закончилась на складе и была скорректирована.', 'warning');
    }
  }
};

export const refreshCatalogStockUI = (opts = {}) => {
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
export const addToCart = (productId, optionName = 'Стандарт', openDrawer = true) => {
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
export const quickAddWithFeedback = withActionLock((btnEl, productId, optionName = 'Стандарт') => {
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

export const updateCartQuantity = (itemRef, delta) => {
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

export const removeCartItem = (itemRef) => {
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

export const clearCart = () => {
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

export const updateCartUI = () => {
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

export const updateStickyBuyBarUI = () => {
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

export const handleStickyBuyAction = () => {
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

export const initMobileStickyBuyBar = () => {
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

export const selectBundleMatVariant = (matId) => {
  state.selectedBundleMatId = matId;
  soundEngine.play('click');
  updateCartUI();
};

export const addBundleMatToCart = (matId, sizeStr, customPrice) => {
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

export const openCartDrawer = () => {
  refreshOrderReceipts();
  reconcileCartWithStock(false);
  if (cartFlags.savedCartStockAdjusted) {
    cartFlags.savedCartStockAdjusted = false;
    showToast('Часть товаров в сохранённой корзине закончилась на складе и была скорректирована.', 'warning');
  }
  if (cartFlags.savedCartPriceChanged) {
    cartFlags.savedCartPriceChanged = false;
    showToast('Цены в сохранённой корзине обновились. Проверьте итог заказа.', 'warning');
  }
  const drawer = document.getElementById('cartDrawerOverlay');
  if (drawer) {
    modalManager.open(drawer.id, { initialFocus: '.mobile-close-btn' });
  }
  if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackCartOpen === 'function') {
    window.geekNookAnalytics.trackCartOpen();
  }
};

export const closeCartDrawer = () => {
  const drawer = document.getElementById('cartDrawerOverlay');
  if (drawer) {
    modalManager.close(drawer.id);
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

export const openMobileNav = () => {
  const nav = document.getElementById('mobileNavOverlay');
  if (nav) {
    modalManager.open(nav.id, { initialFocus: '.mobile-close-btn' });
    soundEngine.updateButtonUI();
    const mobileCartBadge = document.getElementById('mobileNavCartCount');
    if (mobileCartBadge) {
      mobileCartBadge.textContent = state.cart.reduce((sum, i) => sum + (parseInt(i.quantity, 10) || 0), 0);
    }
  }
};

export const closeMobileNav = () => {
  const nav = document.getElementById('mobileNavOverlay');
  if (nav) {
    modalManager.close(nav.id);
  }
};

export const CDEK_KNOWN_CITIES = {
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

export const estimateCdekDelivery = (cityName) => {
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

let activeCdekQuote;

export const calculateCdekDelivery = async (city) => {
  if (!city) return;
  activeCdekQuote?.abort();
  const controller = new AbortController();
  activeCdekQuote = controller;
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
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  try {
    const apiBase = (window.GEEKNOOK_API_BASE_URL || '').replace(/\/$/, '');
    const url = `${apiBase}/api/cdek-calc.php?to_city=${encodeURIComponent(cleanCity)}${cityCode ? `&to_code=${cityCode}` : ''}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const json = await res.json();
      if (activeCdekQuote !== controller) return;
      const { delivery_sum: deliverySum, period_min: minDays = 1, period_max: maxDays = 3 } = json ?? {};
      if (json?.success === true && Number.isFinite(deliverySum) && deliverySum >= 0 &&
          Number.isSafeInteger(minDays) && Number.isSafeInteger(maxDays) && minDays >= 0 && maxDays >= minDays) {
        state.cdekDelivery.calculated = true;
        state.cdekDelivery.calculating = false;
        state.cdekDelivery.cost = Math.round(deliverySum);
        state.cdekDelivery.periodMin = minDays;
        state.cdekDelivery.periodMax = maxDays;
        state.cdekDelivery.daysText = minDays === maxDays ? `${minDays} раб. дн.` : `${minDays}–${maxDays} раб. дня`;
        applied = true;
      }
    }
  } catch (e) {
    // Graceful fallback to calibrated calculation
  } finally {
    clearTimeout(timeoutId);
  }

  if (activeCdekQuote !== controller) return;
  activeCdekQuote = null;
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
    const days = document.createElement('strong');
    days.textContent = state.cdekDelivery.daysText;
    const label = applied ? 'Срок доставки СДЭК' : 'Предварительная оценка доставки';
    badgeCalc.replaceChildren(`${label}: `, days, ' (доставка бесплатно)');
    badgeCalc.style.color = '#10b981';
  }

  updateCheckoutPromoUI();
};

export const setPromoStatusMessage = (msg = '', type = '') => {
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

export const updateCheckoutPromoUI = () => {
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

export const commitActivatedPromo = (promoMeta) => {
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

export const applyPromoCode = async (customCode) => {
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

export const applyCheckoutPromo = () => {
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

export const removePromoCode = () => {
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

export const toggleCardXRay = (productId, event) => {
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

export const addConfiguredBundleToCart = () => {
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
export const openCheckout = () => {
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

export const openCdekMap = () => {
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

export const closeCdekMap = () => {
  if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.close === 'function') {
    window.geekNookCdekPicker.close();
  }
};

export const applySelectedPvz = (point) => {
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
  addrInput?.classList.remove('input-error');
  addrInput?.removeAttribute('aria-invalid');
  if (addrErr) {
    addrErr.textContent = '';
    addrErr.style.display = 'none';
  }

  // Calculate live delivery cost & timeline
  calculateCdekDelivery(point.city);

  showToast(`✓ Выбран ПВЗ СДЭК: ${point.code} (${point.city})`, 'success');
};

export const clearSelectedPvz = ({ preserveAddress = false } = {}) => {
  const quote = activeCdekQuote;
  activeCdekQuote = null;
  quote?.abort();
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
  if (addrInput && !preserveAddress) addrInput.value = '';
  const badge = document.getElementById('checkoutPvzBadge');
  if (badge) badge.style.display = 'none';
  const badgeCalc = document.getElementById('checkoutPvzBadgeCalc');
  if (badgeCalc) badgeCalc.textContent = '';
  updateCheckoutPromoUI();
};

export const handleDeliveryChange = (val) => {
  if (val === 'СДЭК — пункт самовывоза' && !state.selectedPvz) {
    showToast('Нажмите «Выбрать ПВЗ на карте» для удобного выбора', 'info');
  }
};

export const handleCheckoutSubmit = withActionLock(async (e) => {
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

  const consentInput = document.getElementById('checkoutConsentCheckbox');
  const consentErrEl = document.getElementById('checkoutConsentError');
  for (const input of [nameInput, phoneInput, emailInput, addressInput, consentInput]) {
    input?.classList.remove('input-error');
    input?.removeAttribute('aria-invalid');
  }
  for (const error of [nameErrEl, phoneErrEl, emailErrEl, addressErrEl, consentErrEl]) {
    if (!error) continue;
    error.textContent = '';
    error.style.display = 'none';
  }

  if (consentInput && !consentInput.checked) {
    if (consentErrEl) {
      consentErrEl.textContent = 'Пожалуйста, подтвердите согласие на обработку персональных данных (152-ФЗ)';
      consentErrEl.style.display = 'block';
    }
    consentInput.setAttribute('aria-invalid', 'true');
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
      nameInput.setAttribute('aria-invalid', 'true');
    }
    if (nameErrEl) {
      nameErrEl.textContent = 'Пожалуйста, укажите Имя и Фамилию для получения в СДЭК';
      nameErrEl.style.display = 'block';
    }
    nameInput?.focus();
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
      phoneInput.setAttribute('aria-invalid', 'true');
    }
    if (phoneErrEl) {
      phoneErrEl.textContent = 'Введите полный номер телефона: +7 (XXX) XXX-XX-XX';
      phoneErrEl.style.display = 'block';
    }
    phoneInput?.focus();
    showToast('Введите полный номер телефона (10 цифр)', 'error');
    return;
  }

  // 3. Email Validation
  const rawEmail = (formData.get('email') || '').trim();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!rawEmail || !emailRegex.test(rawEmail)) {
    if (emailInput) {
      emailInput.classList.add('input-error');
      emailInput.setAttribute('aria-invalid', 'true');
    }
    if (emailErrEl) {
      emailErrEl.textContent = 'Пожалуйста, укажите корректный email (например, name@example.com)';
      emailErrEl.style.display = 'block';
    }
    emailInput?.focus();
    showToast('Укажите корректный email для отправки чека', 'error');
    return;
  }

  // 4. CDEK PVZ Validation
  const rawAddress = (formData.get('address') || '').trim();
  if (!rawAddress && !state.selectedPvz) {
    if (addressInput) {
      addressInput.classList.add('input-error');
      addressInput.setAttribute('aria-invalid', 'true');
    }
    if (addressErrEl) {
      addressErrEl.textContent = 'Пожалуйста, выберите пункт выдачи СДЭК на карте или укажите код ПВЗ';
      addressErrEl.style.display = 'block';
    }
    addressInput?.focus();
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

    const deliveryInfoHtml = `<div style="margin-bottom:8px;"><strong>Доставка${state.cdekDelivery?.estimated && !isFreeShipping ? ' (предварительно)' : ''}:</strong> ${isFreeShipping ? '<span style="color:#10b981;">0 ₽ (Бесплатно)</span>' : formatPrice(shippingCost)} ${state.cdekDelivery && state.cdekDelivery.daysText ? `(Срок: ${escapeHTML(state.cdekDelivery.daysText)})` : ''}</div>`;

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

// --- 1-CLICK QUICK BUY ---
export const resolveQuickBuyBasePrice = (product, chosenOption) => {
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

export const renderQuickBuySummary = (product, chosenOption, promoMeta = null) => {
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

export const applyQuickBuyPromo = async () => {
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

export const openQuickBuy = (productId) => {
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

export const getProductMeta = (prodId, optionStr = '') => {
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

export const formatOrderStandardMessage = (orderPayload) => {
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

export function clearSubmittedCart() {
  state.cart = [];
  state.promoDiscountPercent = 0;
  state.activePromoCode = '';
  state.activePromoData = null;
  safeStorage.removeItem('geeknook_promo');
  safeStorage.removeItem('geeknook_promo_meta');
  clearSelectedPvz();
  saveCart();
}

export function recentOrders() {
  try {
    const rows = JSON.parse(safeStorage.getItem('geeknook_orders_history') || '[]');
    return Array.isArray(rows) ? rows.filter(row => row && typeof row.order_number === 'string') : [];
  } catch (_) { return []; }
}

export function updateOrderReceipt(number, changes) {
  const rows = recentOrders();
  const previous = rows.find(row => row.order_number === number);
  const receipt = { timestamp: new Date().toISOString(), ...previous, ...changes, order_number: number };
  const next = rows.filter(row => row.order_number !== number).concat(receipt);
  safeStorage.setItem('geeknook_orders_history', JSON.stringify(next.slice(-10)));
  return receipt;
}

export function displayStockStatus(receipt) {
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

export function removePendingTildaOrder(orderNumber) {
  if (!orderNumber) return;
  try {
    const raw = JSON.parse(safeStorage.getItem('geeknook_pending_tilda_v1') || '[]');
    if (!Array.isArray(raw)) return;
    const next = raw.filter(entry => entry && entry.order_number !== orderNumber);
    if (next.length) safeStorage.setItem('geeknook_pending_tilda_v1', JSON.stringify(next));
    else safeStorage.removeItem('geeknook_pending_tilda_v1');
  } catch (_) {}
}

export function refreshOrderReceipts() {
  const host = document.getElementById('cartScrollableBody');
  if (!host) return;
  const receipts = recentOrders().filter(row => row.tildaAccepted || row.tildaPending).slice(-5).reverse();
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
    const pendingLabel = receipt.tildaPending && !receipt.tildaAccepted
      ? 'Ожидает подтверждения'
      : 'Проверяем наличие';
    line.textContent = `Заказ №${receipt.order_number} · ${receipt.stockStatus === 'pending' ? pendingLabel : 'Наличие подтверждено'}`;
    list.append(line);
    if (receipt.stockStatus !== 'pending') continue;
    GEEKNOOK_DATA.stock.hasOrderReceipt(receipt.order_number).then(confirmed => {
      if (!confirmed) return;
      const wasUnacceptedCart = Boolean(receipt.tildaPending && !receipt.tildaAccepted && receipt.type === 'cart');
      updateOrderReceipt(receipt.order_number, { tildaAccepted: true, tildaPending: false, stockStatus: 'confirmed' });
      removePendingTildaOrder(receipt.order_number);
      if (wasUnacceptedCart && state.cart.length > 0) {
        clearSubmittedCart();
      }
      line.textContent = `Заказ №${receipt.order_number} · Наличие подтверждено`;
    });
  }
}

export const dispatchUnifiedOrder = async (orderPayload) => {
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
    updateOrderReceipt(std.orderNumberStr, { ...orderSummary, tildaAccepted: true, tildaPending: false, stockStatus: 'pending', backupStatus: 'sending' });
    removePendingTildaOrder(std.orderNumberStr);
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

export const dispatchQuickBuyOrder = async (orderPayload) => {
  return dispatchUnifiedOrder({
    ...orderPayload,
    type: 'quick_buy'
  });
};

export const handleQuickBuySubmit = withActionLock(async (e) => {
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

export const getCapturedUtm = () => {
  if (window.geekNookAnalytics && typeof window.geekNookAnalytics.getUtmParams === 'function') {
    return window.geekNookAnalytics.getUtmParams();
  }
  return {};
};

export const copyToClipboard = (text) => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => {
      fallbackCopyText(text);
    });
  }
  fallbackCopyText(text);
};

export const fallbackCopyText = (text) => {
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

export const formatUtmForMessage = () => {
  const params = getCapturedUtm();
  const pairs = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid', '_openstat', 'gclid']
    .filter(k => params[k])
    .map(k => `${k}: ${params[k]}`);
  return pairs.length > 0 ? pairs.join(', ') : '';
};

export const quickBuyViaTelegram = () => {
  modalManager.close('quickBuyModal');
  openCheckout();
  showToast('Оформите заказ через официальную корзину', 'info');
};

// --- OFFICIAL CHECKOUT REDIRECTION ---
export const orderViaTelegram = () => {
  openCheckout();
  showToast('Оформите заказ через официальную корзину', 'info');
};

export const orderConfigViaTelegram = () => {
  addConfiguredBundleToCart();
  openCheckout();
  showToast('Сборка добавлена в корзину!', 'success');
};


