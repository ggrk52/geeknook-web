/**
 * GeekNook Tilda Headless E-commerce & CRM Adapter
 * Connects GeekNook frontend with Tilda's native backend:
 * - Tilda Cart (tcart / ST100)
 * - Tilda Payments (YooKassa / Tinkoff / Sber / SBP / Dolame)
 * - Tilda Delivery (CDEK / Boxberry)
 * - Tilda CRM / Leads database
 * - Telegram / Email order dispatches
 */
(function() {
  'use strict';

  const paperDesk = document.querySelector('#geeknook-mount-point [data-paper-desk]');
  if (paperDesk && !document.querySelector('link[data-paper-desk-styles]')) {
    const assetBase = new URL('../../', document.currentScript.src);
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = new URL('css/papercraft.css', assetBase).href;
    styles.dataset.paperDeskStyles = '';
    styles.addEventListener('load', () => {
      const script = document.createElement('script');
      script.src = new URL('js/modules/papercraft.js', assetBase).href;
      document.head.appendChild(script);
    }, { once: true });
    document.head.appendChild(styles);
  }

  function isTildaActive() {
    return (
      typeof window.tcart__addProduct === 'function' ||
      typeof window.tcart !== 'undefined' ||
      Boolean(document.querySelector('.t706, .t-cart, [data-block-type="706"]')) ||
      Boolean(document.getElementById('allrecords')) ||
      Boolean(document.querySelector('.t-records, [data-tilda-project-id], form.t-form, .r.t-rec')) ||
      Boolean(window.GEEKNOOK_FORCE_TILDA) ||
      Boolean(window.location && window.location.hostname && (window.location.hostname.includes('geeknook.ru') || window.location.hostname.includes('tilda')))
    );
  }

  // --- 10. CART BADGE SYNC (Available globally) ---
  function syncTildaCartBadge() {
    const badge = document.getElementById('cartBadge');
    const mobileBadge = document.getElementById('mobileNavCartCount');
    const t706Counter = document.querySelector('.t706__carticon-counter');
    const t706Icon = document.querySelector('.t706__carticon');

    const cartItems = (window.geekNookApp && window.geekNookApp.state && Array.isArray(window.geekNookApp.state.cart))
      ? window.geekNookApp.state.cart
      : [];
    const count = cartItems.reduce((acc, p) => acc + (parseInt(p.quantity, 10) || 1), 0);

    if (badge) {
      badge.textContent = count;
      badge.style.display = count > 0 ? 'inline-flex' : 'none';
    }
    if (mobileBadge) {
      mobileBadge.textContent = count;
      mobileBadge.style.display = count > 0 ? 'inline-flex' : 'none';
    }
    if (t706Counter) {
      t706Counter.textContent = count;
    }
    if (t706Icon) {
      if (count > 0) {
        t706Icon.classList.add('t706__carticon_showed');
        document.body.classList.add('has-tilda-cart');
        t706Icon.style.display = 'block';
        t706Icon.style.opacity = '1';
        t706Icon.style.visibility = 'visible';
        t706Icon.style.pointerEvents = 'auto';
      } else {
        t706Icon.classList.remove('t706__carticon_showed');
        document.body.classList.remove('has-tilda-cart');
        t706Icon.style.display = 'none';
        t706Icon.style.opacity = '0';
        t706Icon.style.visibility = 'hidden';
        t706Icon.style.pointerEvents = 'none';
      }
    }
  }

  function getNativeCartForm() {
    return document.querySelector('form#form3929429901, form[name="form3929429901"]')
      || document.querySelector('.t706 form, .t706__orderform form, form.t706__orderform');
  }

  function newOrderNumber(prefix = 'GN-') {
    const values = crypto.getRandomValues(new Uint32Array(2));
    return prefix + Array.from(values, value => String(value).padStart(10, '0')).join('');
  }

  function resolvePromoMeta(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return null;
    const localInfo = window.GEEKNOOK_DATA?.getPromoInfo?.(clean);
    if (localInfo && Number(localInfo.discount) > 0) {
      return {
        code: String(localInfo.code || clean).trim().toUpperCase(),
        discount: Number(localInfo.discount) || 0,
        minSubtotal: Number(localInfo.minSubtotal) || 0
      };
    }
    const appMeta = window.geekNookApp?.state?.activePromoData;
    if (appMeta && String(appMeta.code || '').trim().toUpperCase() === clean && Number(appMeta.discount) > 0) {
      return {
        code: clean,
        discount: Number(appMeta.discount) || 0,
        minSubtotal: Number(appMeta.minSubtotal) || 0
      };
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const stored = JSON.parse(localStorage.getItem('geeknook_promo_meta') || 'null');
        if (stored && String(stored.code || '').trim().toUpperCase() === clean && Number(stored.discount) > 0) {
          return {
            code: clean,
            discount: Number(stored.discount) || 0,
            minSubtotal: Number(stored.minSubtotal) || 0
          };
        }
      } catch (_) {}
    }
    return null;
  }

  function resolveEligibleCartPromo(cartItems = []) {
    const savedPromo = (typeof localStorage !== 'undefined' ? localStorage.getItem('geeknook_promo') : '') || '';
    const rawPromoCode = (window.geekNookApp?.state?.activePromoCode || savedPromo).trim().toUpperCase();
    const promoInfo = resolvePromoMeta(rawPromoCode);
    if (!promoInfo) return { code: '', discount: 0 };
    const rawSubtotal = cartItems.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 1)), 0);
    const minSubtotal = Number(promoInfo.minSubtotal) || 0;
    if (minSubtotal > 0 && rawSubtotal < minSubtotal) return { code: '', discount: 0 };
    return { code: promoInfo.code, discount: promoInfo.discount };
  }

  function formatPromoCommentTag(code, discount) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const pct = Number(discount) || 0;
    if (!cleanCode) return '';
    return pct > 0 ? `[ПРОМОКОД: ${cleanCode} (-${pct}%)]` : `[ПРОМОКОД: ${cleanCode}]`;
  }

  function syncPaymentPromoField(paymentObj, promoCode) {
    if (!paymentObj || typeof paymentObj !== 'object') return;
    if (promoCode) {
      paymentObj.promo_code = promoCode;
    } else {
      delete paymentObj.promo_code;
    }
  }

  async function verifyOrderAvailability(items) {
    const result = await window.GEEKNOOK_DATA?.stock?.checkAvailability?.(items, [], false);
    if (result?.ok !== false) return true;
    window.geekNookApp.refreshCatalogStockUI?.();
    window.geekNookApp.showToast?.(result.error || 'Недостаточно товара на складе', 'error');
    return false;
  }

  function submitTildaOrder(form, button) {
    return new Promise(resolve => {
      const success = form.querySelector('.js-successbox');
      const visible = () => success && getComputedStyle(success).display !== 'none';
      let wasVisible = visible();
      const observer = new MutationObserver(() => {
        const nowVisible = visible();
        if (nowVisible && !wasVisible) finish(true);
        wasVisible = nowVisible;
      });
      const timer = setTimeout(() => finish(false), 12000);
      function finish(accepted) {
        observer.disconnect();
        clearTimeout(timer);
        form.removeEventListener('tildaform:aftersuccess', onSuccess);
        resolve(accepted);
      }
      function onSuccess(event) {
        if (event.target === form) finish(true);
      }
      form.addEventListener('tildaform:aftersuccess', onSuccess);
      observer.observe(form, { attributes: true, childList: true, subtree: true });
      try {
        button.click();
      } catch (_) {
        finish(false);
      }
    });
  }

  const PENDING_TILDA_STORAGE_KEY = 'geeknook_pending_tilda_v1';
  const PENDING_TILDA_TTL_MS = 24 * 60 * 60 * 1000;

  function buildCartItemsKey(cartItems = [], promoCode = '') {
    return JSON.stringify([
      String(promoCode || '').trim().toUpperCase(),
      cartItems.map(item => [item.id, item.option || '', parseInt(item.quantity, 10) || 1, Number(item.price) || 0])
    ]);
  }

  function buildQuickBuyItemsKey(productId, option, promoCode, finalPrice) {
    return JSON.stringify([
      String(productId || ''),
      String(option || 'Стандарт'),
      String(promoCode || '').trim().toUpperCase(),
      Number(finalPrice) || 0
    ]);
  }

  function readPendingTildaOrders() {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = JSON.parse(localStorage.getItem(PENDING_TILDA_STORAGE_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      const cutoff = Date.now() - PENDING_TILDA_TTL_MS;
      return raw.filter(entry =>
        entry &&
        typeof entry.order_number === 'string' &&
        (entry.type === 'cart' || entry.type === 'quick_buy') &&
        typeof entry.itemsKey === 'string' &&
        (!entry.ts || Number(entry.ts) >= cutoff)
      );
    } catch (_) {
      return [];
    }
  }

  function findPendingTildaOrder(type, itemsKey) {
    return readPendingTildaOrders().find(entry => entry.type === type && entry.itemsKey === itemsKey) || null;
  }

  function savePendingTildaOrder(orderNumber, type, itemsKey) {
    if (typeof localStorage === 'undefined' || !orderNumber) return;
    try {
      const next = readPendingTildaOrders()
        .filter(entry => entry.order_number !== orderNumber && !(entry.type === type && entry.itemsKey === itemsKey))
        .concat({ order_number: orderNumber, type, itemsKey, ts: Date.now() })
        .slice(-5);
      localStorage.setItem(PENDING_TILDA_STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  }

  function clearPendingTildaOrder(orderNumber) {
    if (typeof localStorage === 'undefined' || !orderNumber) return;
    try {
      const next = readPendingTildaOrders().filter(entry => entry.order_number !== orderNumber);
      if (next.length) {
        localStorage.setItem(PENDING_TILDA_STORAGE_KEY, JSON.stringify(next));
      } else {
        localStorage.removeItem(PENDING_TILDA_STORAGE_KEY);
      }
    } catch (_) {}
  }

  function recordPendingReceiptHistory(orderNumber, type, itemsCount) {
    if (typeof localStorage === 'undefined' || !orderNumber) return;
    try {
      const rows = JSON.parse(localStorage.getItem('geeknook_orders_history') || '[]');
      const list = Array.isArray(rows) ? rows.filter(row => row && typeof row.order_number === 'string') : [];
      const prev = list.find(row => row.order_number === orderNumber);
      const entry = {
        timestamp: new Date().toISOString(),
        ...prev,
        order_number: orderNumber,
        type: type === 'quick_buy' ? 'quick_buy' : 'cart',
        items_count: parseInt(itemsCount, 10) || 1,
        tildaAccepted: Boolean(prev?.tildaAccepted),
        tildaPending: !prev?.tildaAccepted,
        stockStatus: prev?.stockStatus === 'confirmed' ? 'confirmed' : 'pending'
      };
      const next = list.filter(row => row.order_number !== orderNumber).concat(entry).slice(-10);
      localStorage.setItem('geeknook_orders_history', JSON.stringify(next));
    } catch (_) {}
  }

  function updatePendingStatusBanner(formEl, message) {
    if (!formEl) return;
    let banner = formEl.querySelector('.tilda-pending-status');
    if (!message) {
      if (banner) banner.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.className = 'tilda-pending-status';
      banner.setAttribute('role', 'status');
      banner.setAttribute('aria-live', 'polite');
      banner.style.cssText = 'margin:10px 0 12px;padding:10px 12px;border-radius:8px;border:1px solid rgba(245,158,11,0.45);background:rgba(245,158,11,0.12);color:#fbbf24;font-size:0.84rem;line-height:1.45;';
      const submitBtn = formEl.querySelector('button[type="submit"]');
      if (submitBtn && submitBtn.parentNode) {
        submitBtn.parentNode.insertBefore(banner, submitBtn);
      } else {
        formEl.appendChild(banner);
      }
    }
    banner.textContent = message;
  }

  async function confirmTildaOrder(orderNumber, submit, meta = {}) {
    if (submit && meta.type && meta.itemsKey) {
      savePendingTildaOrder(orderNumber, meta.type, meta.itemsKey);
    }
    if (submit && await submit()) {
      clearPendingTildaOrder(orderNumber);
      updatePendingStatusBanner(meta.formEl, '');
      return true;
    }
    const confirmed = await window.GEEKNOOK_DATA?.stock?.hasOrderReceipt?.(orderNumber);
    if (confirmed) {
      clearPendingTildaOrder(orderNumber);
      updatePendingStatusBanner(meta.formEl, '');
      return true;
    }
    if (meta.type && meta.itemsKey) {
      savePendingTildaOrder(orderNumber, meta.type, meta.itemsKey);
      recordPendingReceiptHistory(orderNumber, meta.type, meta.itemsCount);
    }
    const msg = `Отправка заказа ${orderNumber} пока не подтверждена. Нажмите кнопку оформления, чтобы проверить статус, или сообщите этот номер в поддержку.`;
    updatePendingStatusBanner(meta.formEl, msg);
    window.geekNookApp.showToast?.(msg, 'warning');
    return false;
  }

  let isTildaAdapterInitialized = false;

  function initTildaAdapter() {
    if (isTildaAdapterInitialized) {
      return;
    }

    if (!window.geekNookApp || typeof window.geekNookApp.openCartDrawer !== 'function') {
      setTimeout(initTildaAdapter, 50);
      return;
    }

    if (!isTildaActive()) {
      console.log('[GeekNook] Tilda environment not detected, using native standalone cart.');
      return;
    }

    console.log('[GeekNook] ⚡ Tilda Headless Adapter activated! Connecting cart & CRM...');

    // SAFELY CAPTURE NATIVE FUNCTIONS BY VALUE TO PREVENT ANY RECURSION
    const nativeAddToCart = window.geekNookApp.addToCart;
    const nativeQuickAddWithFeedback = window.geekNookApp.quickAddWithFeedback;
    const nativeAddFromQuickView = window.geekNookApp.addFromQuickView;
    const nativeOpenCartDrawer = window.geekNookApp.openCartDrawer;
    const nativeOpenCheckout = window.geekNookApp.openCheckout;
    const nativeOpenQuickBuy = window.geekNookApp.openQuickBuy;
    const nativeAddConfiguredBundleToCart = window.geekNookApp.addConfiguredBundleToCart;
    const nativeHandleCheckoutSubmit = window.geekNookApp.handleCheckoutSubmit;
    const nativeHandleQuickBuySubmit = window.geekNookApp.handleQuickBuySubmit;
    const nativeHandleB2bSubmit = window.geekNookApp.handleB2bSubmit;

    const cdnBase = window.GEEKNOOK_CDN_URL || 'https://ggrk52.github.io/geeknook-web/';

    function toFullCdnUrl(path) {
      if (!path) return '';
      if (path.startsWith('http://') || path.startsWith('https://')) return path;
      const clean = path.replace(/^\.?\//, '');
      return cdnBase.endsWith('/') ? cdnBase + clean : cdnBase + '/' + clean;
    }

    // Official warehouse SKU map for Focus Station variants (85 cm and 116 cm)
    const FOCUS_STATION_SKUS = {
      'walnut_85': { sku: '1000830012', part: '202404201', barcode: '460042888801', name: 'Подставка под монитор GEEK NOOK Focus Station 85x9x23 см, Орех', price: 19999, dimensions: '85 × 9 × 23 см' },
      'walnut_116': { sku: '1000830013', part: '202404202', barcode: '460042888804', name: 'Подставка под монитор GEEK NOOK Focus Station 116x9x23 см, Орех', price: 24999, dimensions: '116 × 9 × 23 см' },
      'oak_85': { sku: '1000830014', part: '2024042003', barcode: '460042888802', name: 'Подставка под монитор GEEK NOOK Focus Station 85x9x23 см, Дуб', price: 19999, dimensions: '85 × 9 × 23 см' },
      'oak_116': { sku: '1000830015', part: '2024042004', barcode: '460042888805', name: 'Подставка под монитор GEEK NOOK Focus Station 116x9x23 см, Дуб', price: 24999, dimensions: '116 × 9 × 23 см' },
      'black_85': { sku: '1000830016', part: '202404205', barcode: '460042888803', name: 'Подставка под монитор GEEK NOOK Focus Station 85x9x23 см, Чёрный', price: 19999, dimensions: '85 × 9 × 23 см' },
      'black_116': { sku: '1000830017', part: '2024042006', barcode: '460042888806', name: 'Подставка под монитор GEEK NOOK Focus Station 116x9x23 см, Чёрный', price: 24999, dimensions: '116 × 9 × 23 см' }
    };

    // Helper: Map GeekNook product to Tilda Cart format
    function mapProductToTilda(productId, optionName) {
      if (!window.GEEKNOOK_DATA) return null;
      const p = window.GEEKNOOK_DATA.getProduct?.(productId)
        ?? (window.GEEKNOOK_DATA.allProducts || []).find(item => item.id === productId);
      if (!p) {
        // Check if bundle
        const b = (window.GEEKNOOK_DATA.bundles || []).find(item => item.id === productId);
        if (b) {
          const bSku = b.sku || `GN-BDL-${b.id}`;
          return {
            name: b.title,
            price: b.price,
            sku: bSku,
            uid: bSku,
            img: toFullCdnUrl(b.image),
            options: [
              { option: 'Артикул', name: 'Артикул', variant: b.part || bSku },
              { option: 'SKU', name: 'SKU', variant: bSku },
              { option: 'Комплектация', name: 'Комплектация', variant: (b.items || []).join(', ') }
            ]
          };
        }
        return null;
      }

      const imgPath = (p.images && p.images[0]) ? p.images[0] : (p.image || '');
      let opt = optionName;
      if (p.id !== productId && opt === 'Модуль T-Track' && p.skus) {
        opt = window.GEEKNOOK_DATA.getDefaultOption?.(p) || opt;
      }
      if (!opt || opt === 'Стандарт') {
        if (window.GEEKNOOK_DATA?.getFirstAvailableOption) {
          opt = window.GEEKNOOK_DATA.getFirstAvailableOption(p);
        } else if (p.options && p.options.lengths && p.options.lengths.length) {
          opt = p.options.lengths[0];
        } else if (p.options && p.options.sizes && p.options.sizes.length) {
          opt = p.options.sizes[0];
        } else if (p.options && p.options.variants && p.options.variants.length) {
          opt = p.options.variants[0];
        } else {
          opt = 'Стандарт';
        }
      }

      let resolvedPrice = p.price;
      if (p.optionPrices && p.optionPrices[opt]) {
        resolvedPrice = p.optionPrices[opt];
      }

      let resolvedSku = p.sku || '';
      const itemOptions = [];

      const hasRealVariants = (p.options && p.options.lengths && p.options.lengths.length) || (p.options && p.options.sizes && p.options.sizes.length) || (p.options && p.options.variants && p.options.variants.length) || (opt !== 'Стандарт');
      if (hasRealVariants) {
        itemOptions.push({ option: 'Вариант', name: 'Вариант', variant: opt });
      }

      const skuInfo = window.GEEKNOOK_DATA.getVariant?.(productId, opt) || p.skus?.[opt];
      if (skuInfo && skuInfo !== p && skuInfo.part) {
        resolvedSku = skuInfo.sku || resolvedSku;
        if (skuInfo.dimensions) {
          itemOptions.push({ option: 'Габариты', name: 'Габариты', variant: skuInfo.dimensions });
        }
        itemOptions.push({ option: 'Артикул', name: 'Артикул', variant: skuInfo.part });
        itemOptions.push({ option: 'SKU', name: 'SKU', variant: skuInfo.sku });
        if (skuInfo.barcode) {
          itemOptions.push({ option: 'Штрихкод', name: 'Штрихкод', variant: skuInfo.barcode });
        }
      } else {
        if (p.part) {
          itemOptions.push({ option: 'Артикул', name: 'Артикул', variant: p.part });
        }
        if (p.barcode) {
          itemOptions.push({ option: 'Штрихкод', name: 'Штрихкод', variant: p.barcode });
        }
        if (resolvedSku) {
          itemOptions.push({ option: 'SKU', name: 'SKU', variant: resolvedSku });
        }
      }

      let finalName = p.title;
      if (p.category === 'boards') {
        let woodRu = 'Орех';
        if (p.title.includes('Oak') || p.id.includes('oak')) woodRu = 'Дуб';
        else if (p.title.includes('Black') || p.id.includes('black')) woodRu = 'Чёрный';
        finalName = `Focus Station ${opt} (${woodRu})`;
      }

      return {
        name: finalName,
        price: resolvedPrice,
        sku: resolvedSku,
        img: toFullCdnUrl(imgPath),
        options: itemOptions
      };
    }

    // Helper: Synchronize Tilda's in-memory cart with GeekNook's cart state
    function syncTildaInMemory() {
      if (!window.tcart) return;
      const cartItems = (window.geekNookApp.state && Array.isArray(window.geekNookApp.state.cart))
        ? window.geekNookApp.state.cart
        : [];

      const { code: promoCode, discount: promoDiscount } = resolveEligibleCartPromo(cartItems);
      const siteDiscount = (typeof window.geekNookApp?.state?.siteDiscountPercent === 'number')
        ? window.geekNookApp.state.siteDiscountPercent
        : (window.GEEKNOOK_DATA?.SITE_DISCOUNT_PERCENT ?? 0);
      const badgeStr = window.GEEKNOOK_DATA?.formatDiscountBadge
        ? window.GEEKNOOK_DATA.formatDiscountBadge(siteDiscount, promoDiscount)
        : (promoDiscount > 0 ? `−${promoDiscount}%` : (siteDiscount > 0 ? `-${siteDiscount}%` : ''));

      let subTotal = 0;

      window.tcart.products = cartItems.map(i => {
        const mapped = mapProductToTilda(i.id, i.option);
        const itemCatalogPrice = Number(i.price) || 0;
        const itemQty = i.quantity || 1;
        subTotal += itemCatalogPrice * itemQty;

        // Discounted unit price: base site discount + extra promo discount on top
        const calcPrice = window.GEEKNOOK_DATA?.calcDiscountedUnitPrice;
        const unitPrice = typeof calcPrice === 'function'
          ? calcPrice(itemCatalogPrice, siteDiscount, promoDiscount)
          : Math.round((siteDiscount > 0 ? Math.round(itemCatalogPrice * (100 - siteDiscount) / 100) : itemCatalogPrice) * (100 - promoDiscount) / 100);

        const itemOpts = mapped ? [...(mapped.options || [])] : [];
        if (siteDiscount > 0 || promoDiscount > 0) {
          itemOpts.push({ option: 'РРЦ', name: 'РРЦ', variant: `${itemCatalogPrice} ₽` });
          if (badgeStr) itemOpts.push({ option: 'Скидка на сайте', name: 'Скидка', variant: badgeStr });
        }
        if (promoCode && promoDiscount > 0) {
          itemOpts.push({ option: 'Промокод', name: 'Промокод', variant: `${promoCode} (-${promoDiscount}%)` });
        }

        return {
          ...(mapped || { name: i.title }),
          price: unitPrice,
          catalogPrice: itemCatalogPrice,
          quantity: itemQty,
          amount: unitPrice * itemQty,
          options: itemOpts
        };
      });

      const grandTotal = window.tcart.products.reduce((sum, item) => sum + item.amount, 0);
      const discountSum = subTotal - grandTotal;

      window.tcart.amount = grandTotal;
      window.tcart.total = grandTotal;
      window.tcart.prodamount = subTotal;
      window.tcart.prodamount_discountsum = discountSum;
      window.tcart.prodamount_withdiscount = grandTotal;
      window.tcart.currency = 'RUB';
      window.tcart.system = 'cash';

      if (typeof window.tcart__saveLocalObj === 'function') {
        try { window.tcart__saveLocalObj(); } catch(e) {}
      }
    }

    // --- 1. OVERRIDE: addToCart ---
    window.geekNookApp.addToCart = function(productId, optionName = 'Стандарт', openDrawer = false) {
      if (typeof nativeAddToCart === 'function') {
        nativeAddToCart(productId, optionName, openDrawer);
      }
      syncTildaInMemory();
      syncTildaCartBadge();

      // Track Analytics & Ecommerce
      if (typeof nativeAddToCart !== 'function' && window.geekNookAnalytics && typeof window.geekNookAnalytics.trackAddToCart === 'function') {
        const prod = (window.GEEKNOOK_DATA?.allProducts || []).find(p => p.id === productId);
        const item = mapProductToTilda(productId, optionName);
        window.geekNookAnalytics.trackAddToCart({
          sku: item ? (item.sku || item.uid) : productId,
          name: prod ? prod.title : (item ? item.name : productId),
          price: item ? item.price : 0,
          option: optionName,
          quantity: 1
        });
      }
    };

    // --- 2. OVERRIDE: quickAddWithFeedback ---
    window.geekNookApp.quickAddWithFeedback = function(btnEl, productId, optionName = 'Стандарт') {
      if (typeof nativeQuickAddWithFeedback === 'function') {
        nativeQuickAddWithFeedback(btnEl, productId, optionName);
      } else {
        window.geekNookApp.addToCart(productId, optionName, false);
      }
      syncTildaInMemory();
      syncTildaCartBadge();
    };

    // --- 3. OVERRIDE: addFromQuickView ---
    window.geekNookApp.addFromQuickView = function(productId) {
      if (typeof nativeAddFromQuickView === 'function') {
        nativeAddFromQuickView(productId);
      }
      syncTildaInMemory();
      syncTildaCartBadge();
    };

    // Keep Tilda cart & badge synced whenever GeekNook cart or promo code changes
    window.addEventListener('geeknook:cart-updated', () => {
      syncTildaInMemory();
      syncTildaCartBadge();
    });

    // --- 4. OVERRIDE: openCartDrawer ---
    window.geekNookApp.openCartDrawer = function() {
      if (typeof nativeOpenCartDrawer === 'function') {
        nativeOpenCartDrawer();
      }
      syncTildaInMemory();
      syncTildaCartBadge();
      if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackCartOpen === 'function') {
        window.geekNookAnalytics.trackCartOpen();
      }
    };

    // --- 4.1. OVERRIDE: openCheckout ---
    window.geekNookApp.openCheckout = function() {
      if (typeof nativeOpenCheckout === 'function') {
        nativeOpenCheckout();
      }
      const checkoutForm = document.getElementById('checkoutForm');
      const cartItems = Array.isArray(window.geekNookApp.state?.cart) ? window.geekNookApp.state.cart : [];
      const { code: promoCode } = resolveEligibleCartPromo(cartItems);
      const pending = findPendingTildaOrder('cart', buildCartItemsKey(cartItems, promoCode));
      if (checkoutForm) {
        updatePendingStatusBanner(
          checkoutForm,
          pending ? `Отправка заказа ${pending.order_number} пока не подтверждена. Нажмите кнопку оформления, чтобы проверить статус, или сообщите этот номер в поддержку.` : ''
        );
      }
      syncTildaInMemory();
      syncTildaCartBadge();
    };

    // --- 5. OVERRIDE: openQuickBuy ---
    window.geekNookApp.openQuickBuy = function(productId) {
      if (typeof nativeOpenQuickBuy === 'function') {
        nativeOpenQuickBuy(productId);
      }
      const qbForm = document.querySelector('#quickBuyModal form');
      if (qbForm) {
        const prod = window.geekNookApp?.state?.quickBuyProduct;
        const opt = window.geekNookApp?.state?.quickBuyProductOption || 'Стандарт';
        const siteDiscount = (typeof window.geekNookApp?.state?.siteDiscountPercent === 'number')
          ? window.geekNookApp.state.siteDiscountPercent
          : (window.GEEKNOOK_DATA?.SITE_DISCOUNT_PERCENT ?? 0);
        const basePrice = (opt !== 'Стандарт' && prod?.optionPrices?.[opt]) ? prod.optionPrices[opt] : (prod?.price || 19999);
        const finalPrice = window.GEEKNOOK_DATA?.calcDiscountedUnitPrice
          ? window.GEEKNOOK_DATA.calcDiscountedUnitPrice(basePrice, siteDiscount, 0)
          : (siteDiscount > 0 ? Math.round(basePrice * (100 - siteDiscount) / 100) : basePrice);
        const pending = prod ? findPendingTildaOrder('quick_buy', buildQuickBuyItemsKey(prod.id, opt, '', finalPrice)) : null;
        updatePendingStatusBanner(
          qbForm,
          pending ? `Отправка заказа ${pending.order_number} пока не подтверждена. Нажмите кнопку оформления, чтобы проверить статус, или сообщите этот номер в поддержку.` : ''
        );
      }
      syncTildaInMemory();
      syncTildaCartBadge();
    };

    // --- 6. OVERRIDE: addConfiguredBundleToCart ---
    window.geekNookApp.addConfiguredBundleToCart = function() {
      if (typeof nativeAddConfiguredBundleToCart === 'function') {
        nativeAddConfiguredBundleToCart();
      }
      syncTildaInMemory();
      syncTildaCartBadge();
    };

    // --- 7. OVERRIDE: handleCheckoutSubmit (Atomic stock commit + Tilda CRM, TG & Email) ---
    let isTildaCheckoutSubmitting = false;
    const checkoutFingerprints = new WeakMap();
    window.geekNookApp.handleCheckoutSubmit = async function(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (isTildaCheckoutSubmitting) return false;
      window.GEEKNOOK_DATA?.stock?.applyAllToCatalog?.();
      const form = e.target;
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
        window.geekNookApp.showToast?.('Подтвердите согласие на обработку персональных данных', 'error');
        return false;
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
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Укажите Имя и Фамилию для получения в СДЭК', 'error');
        }
        return false;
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
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Введите полный номер телефона (10 цифр)', 'error');
        }
        return false;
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
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Укажите корректный email для отправки чека', 'error');
        }
        return false;
      }

      // 4. CDEK PVZ Validation
      const rawAddress = (formData.get('address') || '').trim();
      const currentPvz = window.geekNookApp.state?.selectedPvz;
      if (!rawAddress && !currentPvz) {
        if (addressInput) {
          addressInput.classList.add('input-error');
          addressInput.setAttribute('aria-invalid', 'true');
        }
        if (addressErrEl) {
          addressErrEl.textContent = 'Пожалуйста, выберите пункт выдачи СДЭК на карте или укажите код ПВЗ';
          addressErrEl.style.display = 'block';
        }
        addressInput?.focus();
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Выберите пункт выдачи СДЭК для доставки', 'error');
        }
        return false;
      }

      const name = rawName;
      const phone = rawPhone;
      const email = formData.get('email') || '';
      const address = formData.get('address') || '';
      const cartItems = Array.isArray(window.geekNookApp.state?.cart) ? window.geekNookApp.state.cart : [];
      const { code: checkoutPromo, discount: checkoutPromoPct } = resolveEligibleCartPromo(cartItems);
      const cartItemsKey = buildCartItemsKey(cartItems, checkoutPromo);
      const pvz = window.geekNookApp.state?.selectedPvz;
      const fingerprint = JSON.stringify([
        name, phone, email, rawAddress, currentPvz?.code, checkoutPromo,
        cartItems.map(item => [item.id, item.option, item.quantity, item.price])
      ]);
      const storedPending = (!form.dataset.orderNumber || form.dataset.tildaPending !== 'true')
        ? findPendingTildaOrder('cart', cartItemsKey)
        : null;
      if (storedPending) {
        form.dataset.orderNumber = storedPending.order_number;
        form.dataset.tildaPending = 'true';
        delete form.dataset.tildaDispatched;
        checkoutFingerprints.set(form, fingerprint);
      } else if (!form.dataset.orderNumber || checkoutFingerprints.get(form) !== fingerprint) {
        form.dataset.orderNumber = newOrderNumber();
        delete form.dataset.tildaDispatched;
        delete form.dataset.tildaPending;
        checkoutFingerprints.set(form, fingerprint);
      }

      const uiSubmitBtn = form.querySelector('button[type="submit"]');
      const origUiBtnHtml = uiSubmitBtn ? uiSubmitBtn.innerHTML : '';
      isTildaCheckoutSubmitting = true;
      form.dataset.tildaSubmitting = '1';
      if (uiSubmitBtn) {
        uiSubmitBtn.disabled = true;
        uiSubmitBtn.innerHTML = '<span style="display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:8px;vertical-align:middle;"></span><span>Оформляем заказ...</span>';
      }

      try {
        const tildaCartForm = getNativeCartForm();
        const tildaSubmitBtn = tildaCartForm ? tildaCartForm.querySelector('button[type="submit"], .t-submit') : null;

        if (form.dataset.tildaPending === 'true') {
          if (!await confirmTildaOrder(form.dataset.orderNumber, null, { type: 'cart', itemsKey: cartItemsKey, itemsCount: cartItems.length, formEl: form })) return false;
          delete form.dataset.tildaPending;
          form.dataset.tildaDispatched = 'true';
        }

        const tildaAlreadyAccepted = form.dataset.tildaDispatched === 'true';
        if (!tildaAlreadyAccepted && window.geekNookApp.checkStock?.() === false) return false;
        if (!tildaAlreadyAccepted && tildaSubmitBtn && !await verifyOrderAvailability(window.geekNookApp.state.cart)) return false;

        // 1. Sync Tilda's background tcart products object & grand total
        syncTildaInMemory();

        // 2. Populate Tilda's hidden background order form to trigger Tilda CRM, TG & Email
        if (tildaCartForm) {
          // Force payment system to 'cash' (Оплата при получении в СДЭК)
          const pmRadios = tildaCartForm.querySelectorAll('input[name="paymentsystem"]');
          const cashRadio = tildaCartForm.querySelector('input[name="paymentsystem"][value="cash"]');
          if (cashRadio) {
            pmRadios.forEach(r => { r.checked = false; });
            cashRadio.checked = true;
            try {
              cashRadio.dispatchEvent(new Event('change', { bubbles: true }));
            } catch(err) {}
          }

          if (window.tcart) {
            window.tcart.system = 'cash';
          }

          // Invoke Tilda's payment info builder to serialize exact amount & system into form
          if (window.tildaForm && typeof window.tildaForm.addPaymentInfoToForm === 'function') {
            try {
              window.tildaForm.addPaymentInfoToForm(tildaCartForm);
            } catch(err) {}
          }

          // Direct guarantee on tildaForm payment metadata
          const finalAmount = window.tcart ? window.tcart.amount : 0;
          if (window.tildaForm) {
            window.tildaForm.amountForStat = finalAmount;
            if (window.tildaForm.tildapayment) {
              window.tildaForm.tildapayment.amount = finalAmount;
              window.tildaForm.tildapayment.system = 'cash';
              window.tildaForm.tildapayment.currency = 'RUB';
              syncPaymentPromoField(window.tildaForm.tildapayment, checkoutPromo);
            }
          }

          // Guarantee hidden payment payload input value
          let paymentInput = tildaCartForm.querySelector('input.js-tilda-payment, input[name="tildapayment"]');
          if (!paymentInput) {
            paymentInput = document.createElement('input');
            paymentInput.type = 'hidden';
            paymentInput.name = 'tildapayment';
            paymentInput.className = 'js-tilda-payment';
            tildaCartForm.appendChild(paymentInput);
          }
          try {
            let pData = {};
            if (paymentInput.value) {
              try { pData = JSON.parse(paymentInput.value); } catch(err) { pData = {}; }
            }
            pData.amount = finalAmount;
            pData.system = 'cash';
            pData.currency = 'RUB';
            if (window.tcart && Array.isArray(window.tcart.products)) {
              pData.products = window.tcart.products;
            }
            syncPaymentPromoField(pData, checkoutPromo);
            paymentInput.value = JSON.stringify(pData);
          } catch(err) {}

          const hiddenAmountInps = tildaCartForm.querySelectorAll('input[name="amount"], input[name="tcart_amount"], input[name="tcart_total"], input[name="payment[amount]"]');
          hiddenAmountInps.forEach(inp => { inp.value = finalAmount; });

          const inpName = tildaCartForm.querySelector('input[name="Name"], input[name="name"]');
          const inpEmail = tildaCartForm.querySelector('input[type="email"], input[name="Email"], input[name="email"]');
          const inpPhone = tildaCartForm.querySelector('input[name="Phone"], input[name="phone"]');
          const inpPvz = tildaCartForm.querySelector('#input_1790269790207, input[name="Код ПВЗ СДЭК"], input[name="Код_ПВЗ_СДЭК"]')
            || tildaCartForm.querySelector('input[name*="ПВЗ"], input[name*="CDEK"], input[name*="cdek"], input[name="Address"], input[name="address"]');
          const inpComment = tildaCartForm.querySelector('textarea, input[name="Comment"], input[name="comment"]');

          if (inpName) {
            inpName.value = name;
            try { inpName.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
            try { inpName.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
          }
          if (inpEmail) {
            inpEmail.value = email;
            try { inpEmail.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
            try { inpEmail.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
          }
          if (inpPhone) {
            inpPhone.value = phone;
            try { inpPhone.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
            try { inpPhone.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
            if (window.jQuery) {
              try { window.jQuery(inpPhone).val(phone).trigger('change').trigger('input'); } catch(_) {}
            }
          }

          const pvzCode = pvz ? pvz.code : (address.match(/\[([A-Z0-9_-]+)\]/i)?.[1] || address.match(/^[A-Z0-9_-]+/i)?.[0] || '');
          const pvzString = pvz ? `ПВЗ СДЭК: [${pvz.code}] ${pvz.address} (${pvz.city})` : address;
          [['Номер заказа сайта', form.dataset.orderNumber], ['Пункт выдачи полностью', pvzString], ['Стоимость доставки', '0 ₽ (бесплатно)']].forEach(([fName, value]) => {
            let input = Array.from(tildaCartForm.elements).find(el => el.name === fName);
            if (!input) {
              input = document.createElement('input');
              input.type = 'hidden';
              input.name = fName;
              tildaCartForm.appendChild(input);
            }
            input.value = value;
          });
          if (inpPvz) {
            inpPvz.value = pvzCode;
            try { inpPvz.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
            try { inpPvz.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
          }

          const utmParams = (window.geekNookAnalytics && typeof window.geekNookAnalytics.getUtmParams === 'function')
            ? window.geekNookAnalytics.getUtmParams()
            : {};
          const utmEntries = Object.entries(utmParams).filter(([k]) => k.startsWith('utm_') || k === 'yclid' || k === '_openstat' || k === 'gclid');
          const utmStr = utmEntries.length > 0 ? ` | UTM: ${utmEntries.map(([k, v]) => `${k}=${v}`).join(', ')}` : '';

          if (inpComment) {
            const promoTag = formatPromoCommentTag(checkoutPromo, checkoutPromoPct);
            const promoSegment = promoTag ? ` ${promoTag}` : '';
            inpComment.value = `${pvzString}. Доставка: СДЭК (ПВЗ). Оплата: при получении в ПВЗ.${promoSegment}${utmStr}`;
            try { inpComment.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
            try { inpComment.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
          }

          // Attach UTM hidden inputs to Tilda form
          ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid', '_openstat', 'gclid'].forEach(key => {
            if (utmParams[key]) {
              let utmInp = tildaCartForm.querySelector(`input[name="${key}"]`);
              if (!utmInp) {
                utmInp = document.createElement('input');
                utmInp.type = 'hidden';
                utmInp.name = key;
                tildaCartForm.appendChild(utmInp);
              }
              utmInp.value = utmParams[key];
            }
          });

          // Clean all validation rules so Tilda internal validator never blocks background dispatch
          tildaCartForm.querySelectorAll('input, textarea, select').forEach(inp => {
            inp.removeAttribute('data-tilda-req');
            inp.removeAttribute('data-tilda-rule');
            inp.removeAttribute('aria-required');
            inp.classList.remove('js-tilda-rule', 'js-phonemask-input', 'js-tilda-rule-error');
          });
          tildaCartForm.querySelectorAll('.js-error-rule-wa, .t-form__errorbox-wrapper, .js-errorbox-all').forEach(el => { el.style.display = 'none'; });
          document.body.classList.add('t706__body_cartwinshowed');
          const cartWin = document.querySelector('.t706__cartwin');
          if (cartWin) cartWin.classList.add('t706__cartwin_showed');

          // Submit once; Tilda's own handler processes this button.
          if (tildaSubmitBtn && !tildaAlreadyAccepted) {
            form.dataset.tildaPending = 'true';
            if (!await confirmTildaOrder(form.dataset.orderNumber, () => submitTildaOrder(tildaCartForm, tildaSubmitBtn), { type: 'cart', itemsKey: cartItemsKey, itemsCount: cartItems.length, formEl: form })) return false;
            delete form.dataset.tildaPending;
            form.dataset.tildaDispatched = 'true';
          }
        }

        // 3. Complete checkout in our UI (shows confirmation modal GN-XXXXXX & runs best-effort email backup)
        if (typeof nativeHandleCheckoutSubmit === 'function') {
          if (uiSubmitBtn) {
            uiSubmitBtn.disabled = false;
            if (origUiBtnHtml) uiSubmitBtn.innerHTML = origUiBtnHtml;
          }
          await nativeHandleCheckoutSubmit(e);
        }
      } finally {
        isTildaCheckoutSubmitting = false;
        delete form.dataset.tildaSubmitting;
        if (uiSubmitBtn && uiSubmitBtn.textContent && uiSubmitBtn.textContent.includes('Оформляем')) {
          uiSubmitBtn.disabled = false;
          uiSubmitBtn.innerHTML = origUiBtnHtml || 'Подтвердить заказ';
        }
      }
    };

    // --- 7.1. OVERRIDE: handleQuickBuySubmit (Sync 1-Click Buy with Tilda Forms, Telegram Bot & Email) ---
    let isTildaQuickBuySubmitting = false;
    let pendingQuickOrder;
    window.geekNookApp.handleQuickBuySubmit = async function(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (isTildaQuickBuySubmitting) return false;
      window.GEEKNOOK_DATA?.stock?.applyAllToCatalog?.();

      const nameInput = document.getElementById('quickBuyName');
      const phoneInput = document.getElementById('quickBuyPhone');

      // 152-FZ Personal Data Consent Check
      const qConsentInput = document.getElementById('quickBuyConsentCheckbox');
      const qConsentErrEl = document.getElementById('quickBuyConsentError');
      if (qConsentErrEl) qConsentErrEl.style.display = 'none';

      if (qConsentInput && !qConsentInput.checked) {
        if (qConsentErrEl) {
          qConsentErrEl.textContent = 'Подтвердите согласие на обработку данных (152-ФЗ)';
          qConsentErrEl.style.display = 'block';
        }
        qConsentInput.focus();
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Подтвердите согласие на обработку персональных данных', 'error');
        }
        return false;
      }

      if (nameInput) nameInput.classList.remove('input-error');
      if (phoneInput) phoneInput.classList.remove('input-error');

      const rawName = (nameInput ? nameInput.value : '').trim();
      if (!rawName || rawName.length < 2) {
        if (nameInput) {
          nameInput.classList.add('input-error');
          nameInput.focus();
        }
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Пожалуйста, укажите ваше имя', 'error');
        }
        return false;
      }

      const rawPhone = (phoneInput ? phoneInput.value : '').trim();
      const digitsOnly = rawPhone.replace(/\D/g, '');
      const phoneDigits = (digitsOnly.startsWith('7') || digitsOnly.startsWith('8')) ? digitsOnly.slice(1) : digitsOnly;
      if (phoneDigits.length !== 10) {
        if (phoneInput) {
          phoneInput.classList.add('input-error');
          phoneInput.focus();
        }
        if (typeof window.geekNookApp.showToast === 'function') {
          window.geekNookApp.showToast('Введите полный номер телефона (10 цифр)', 'error');
        }
        return false;
      }

      // Robust fallback for prod and opt
      let prod = window.geekNookApp?.state?.quickBuyProduct;
      if (!prod) {
        const summaryEl = document.getElementById('quickBuyProductSummary');
        const fallbackId = summaryEl?.getAttribute('data-prod-id') || 'focus-station-walnut';
        prod = (typeof GEEKNOOK_DATA !== 'undefined' && GEEKNOOK_DATA?.allProducts)
          ? GEEKNOOK_DATA.allProducts.find(p => p.id === fallbackId)
          : null;
        if (!prod && window.geekNookApp?.state?.cart && window.geekNookApp.state.cart.length > 0) {
          prod = window.geekNookApp.state.cart[0];
        }
        if (!prod) {
          prod = { id: 'focus-station-walnut', title: 'Focus Station Walnut', price: 19999 };
        }
      }

      isTildaQuickBuySubmitting = true;
      const qbSubmitBtn = document.querySelector('#quickBuyModal button[type="submit"]');
      const origQbBtnHtml = qbSubmitBtn ? qbSubmitBtn.innerHTML : 'Подтвердить заказ в 1 клик';
      if (qbSubmitBtn) {
        qbSubmitBtn.disabled = true;
        qbSubmitBtn.innerHTML = '<span style="display:inline-block;width:14px;height:14px;border:2px solid #fff;border-top-color:transparent;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:8px;vertical-align:middle;"></span><span>Оформляем заказ...</span>';
      }

      try {
        const formattedPhone = `+7 (${phoneDigits.slice(0, 3)}) ${phoneDigits.slice(3, 6)}-${phoneDigits.slice(6, 8)}-${phoneDigits.slice(8, 10)}`;
        const cleanName = rawName.replace(/[^a-zA-Zа-яА-ЯёЁ\s\-]/g, '').trim() || 'Покупатель';

        let opt = window.geekNookApp?.state?.quickBuyProductOption;
        if (!opt) {
          const summaryEl = document.getElementById('quickBuyProductSummary');
          opt = summaryEl?.getAttribute('data-prod-opt') || 'Стандарт';
        }

        let basePrice = prod.price || 19999;
        if (opt !== 'Стандарт' && prod.optionPrices && prod.optionPrices[opt]) {
          basePrice = prod.optionPrices[opt];
        }

        const promoInput = document.getElementById('quickBuyPromo');
        const promoCodeVal = promoInput ? promoInput.value.trim().toUpperCase() : '';
        let promoInfo = null;
        if (promoCodeVal) {
          promoInfo = window.GEEKNOOK_DATA?.getPromoInfo?.(promoCodeVal);
          if (!promoInfo && window.geekNookApp?.state?.quickBuyPromoData?.code === promoCodeVal) {
            promoInfo = window.geekNookApp.state.quickBuyPromoData;
          }
          if (!promoInfo && typeof window.GEEKNOOK_DATA?.stock?.validatePromo === 'function') {
            const res = await window.GEEKNOOK_DATA.stock.validatePromo(promoCodeVal, basePrice);
            if (!res || !res.ok) {
              alert(res?.error || 'Неверный или недействительный промокод');
              return false;
            }
            promoInfo = { code: res.code, discount: res.discountPct, minSubtotal: Number(res.minSubtotal) || 0 };
          } else if (!promoInfo) {
            alert('Неверный промокод');
            return false;
          }
          const minSub = Number(promoInfo.minSubtotal) || 0;
          if (minSub > 0 && basePrice < minSub) {
            alert(`Промокод ${promoInfo.code} действует от ${minSub} ₽`);
            return false;
          }
        }
        const promoPct = promoInfo ? (Number(promoInfo.discount) || 0) : 0;
        const appliedPromo = promoInfo ? promoInfo.code : '';

        const siteDiscount = (typeof window.geekNookApp?.state?.siteDiscountPercent === 'number')
          ? window.geekNookApp.state.siteDiscountPercent
          : (window.GEEKNOOK_DATA?.SITE_DISCOUNT_PERCENT ?? 0);
        const discountPct = siteDiscount;
        const badgeStr = window.GEEKNOOK_DATA?.formatDiscountBadge
          ? window.GEEKNOOK_DATA.formatDiscountBadge(siteDiscount, promoPct)
          : (promoPct > 0 ? `−${promoPct}%` : (siteDiscount > 0 ? `-${siteDiscount}%` : ''));
        const finalPrice = window.GEEKNOOK_DATA?.calcDiscountedUnitPrice
          ? window.GEEKNOOK_DATA.calcDiscountedUnitPrice(basePrice, siteDiscount, promoPct)
          : Math.round((siteDiscount > 0 ? Math.round(basePrice * (100 - siteDiscount) / 100) : basePrice) * (100 - promoPct) / 100);
        const discountAmount = Math.max(0, basePrice - finalPrice);
        const optText = (opt && opt !== 'Стандарт') ? ` (${opt})` : '';
        const fullProdTitle = `${prod.title}${optText}`;
        const qbForm = document.querySelector('#quickBuyModal form');
        const qbItemsKey = buildQuickBuyItemsKey(prod.id, opt, appliedPromo, finalPrice);
        const fingerprint = JSON.stringify([rawName, phoneDigits, prod.id, opt, appliedPromo, finalPrice]);
        const memPending = pendingQuickOrder?.fingerprint === fingerprint ? pendingQuickOrder : null;
        const storedPending = memPending ? null : findPendingTildaOrder('quick_buy', qbItemsKey);
        const pending = Boolean(memPending || storedPending);
        const orderNumber = memPending?.orderNumber || storedPending?.order_number || newOrderNumber('GN-1C-');
        if (pending && !await confirmTildaOrder(orderNumber, null, { type: 'quick_buy', itemsKey: qbItemsKey, itemsCount: 1, formEl: qbForm })) return false;
        if (!pending && window.geekNookApp.checkQuickBuyStock?.() === false) return false;

        // Retrieve captured UTM params
        const utmParams = (window.geekNookAnalytics && typeof window.geekNookAnalytics.getUtmParams === 'function')
          ? window.geekNookAnalytics.getUtmParams()
          : {};

        const tildaCartForm = getNativeCartForm();
        const tildaSubmitBtn = tildaCartForm ? tildaCartForm.querySelector('button[type="submit"], .t-submit') : null;
        if (!pending && tildaSubmitBtn && !await verifyOrderAvailability([{ id: prod.id, option: opt, quantity: 1 }])) return false;

        // 1. BACKGROUND TILDA CART FORM DISPATCH FIRST (Sends to Tilda Forms Telegram Bot & Email)
        let tildaDispatched = pending;
        try {
          const mapped = mapProductToTilda(prod.id, opt);
          const itemCatalogPrice = (mapped && mapped.price) ? mapped.price : basePrice;
          const itemOpts = mapped ? [...(mapped.options || [])] : [];
          if (siteDiscount > 0 || promoPct > 0) {
            itemOpts.push({ option: 'РРЦ', name: 'РРЦ', variant: `${itemCatalogPrice} ₽` });
            if (badgeStr) itemOpts.push({ option: 'Скидка на сайте', name: 'Скидка', variant: badgeStr });
          }
          if (appliedPromo) itemOpts.push({ option: 'Промокод', name: 'Промокод', variant: `${appliedPromo} (-${promoPct}%)` });

          const tildaProduct = {
            ...(mapped || { name: fullProdTitle }),
            price: finalPrice,
            catalogPrice: itemCatalogPrice,
            quantity: 1,
            amount: finalPrice,
            options: itemOpts
          };

          const tildaPaymentData = {
            amount: finalPrice,
            system: 'cash',
            currency: 'RUB',
            products: [tildaProduct]
          };
          syncPaymentPromoField(tildaPaymentData, appliedPromo);

          if (!pending && tildaCartForm) {
            if (window.tcart) {
              window.tcart.products = [tildaProduct];
              window.tcart.amount = finalPrice;
              window.tcart.total = finalPrice;
              window.tcart.prodamount = itemCatalogPrice;
              window.tcart.prodamount_discountsum = discountAmount;
              window.tcart.prodamount_withdiscount = finalPrice;
              window.tcart.currency = 'RUB';
              window.tcart.system = 'cash';
              if (typeof window.tcart__saveLocalObj === 'function') {
                try { window.tcart__saveLocalObj(); } catch(_) {}
              }
            }

            // Strip all validation rules so Tilda internal validator never blocks background dispatch
            tildaCartForm.querySelectorAll('input, textarea, select').forEach(inp => {
              inp.removeAttribute('data-tilda-req');
              inp.removeAttribute('data-tilda-rule');
              inp.removeAttribute('aria-required');
              inp.classList.remove('js-tilda-rule', 'js-phonemask-input', 'js-tilda-rule-error');
            });
            tildaCartForm.querySelectorAll('.js-error-rule-wa, .t-form__errorbox-wrapper, .js-errorbox-all').forEach(el => { el.style.display = 'none'; });

            const inpName = tildaCartForm.querySelector('#input_1811158466360, input[name="Name"], input[name="name"]');
            const inpPhone = tildaCartForm.querySelector('#input_1811158466362, input[name="Phone"], input[name="phone"]');
            const inpEmail = tildaCartForm.querySelector('#input_1811158466361, input[type="email"], input[name="Email"], input[name="email"]');
            const inpPvz = tildaCartForm.querySelector('#input_1790269790207, input[name="Код ПВЗ СДЭК"], input[name*="ПВЗ"], input[name*="CDEK"]');
            const inpComment = tildaCartForm.querySelector('textarea, input[name="Comment"], input[name="comment"]');

            if (inpName) {
              inpName.value = cleanName;
              try { inpName.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
              try { inpName.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
            }
            if (inpPhone) {
              inpPhone.value = formattedPhone;
              try { inpPhone.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
              try { inpPhone.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
              if (window.jQuery) {
                try { window.jQuery(inpPhone).val(formattedPhone).trigger('change').trigger('input'); } catch(_) {}
              }
            }
            if (inpEmail) {
              inpEmail.value = window.GEEKNOOK_QUICKBUY_EMAIL || 'quickbuy@geeknook.ru';
              try { inpEmail.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
              try { inpEmail.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
            }
            if (inpPvz) {
              inpPvz.value = 'Уточнить при подтверждении';
              try { inpPvz.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
              try { inpPvz.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
            }
            if (inpComment) {
              const promoTag = formatPromoCommentTag(appliedPromo, promoPct);
              inpComment.value = `Быстрый заказ ${orderNumber}. ${fullProdTitle}. К оплате при получении: ${finalPrice} ₽. Пункт выдачи уточнить при подтверждении.${promoTag ? ' ' + promoTag : ''}`;
              try { inpComment.dispatchEvent(new Event('input', { bubbles: true })); } catch(_) {}
              try { inpComment.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
            }

            let paymentInput = tildaCartForm.querySelector('input.js-tilda-payment, input[name="tildapayment"]');
            if (!paymentInput) {
              paymentInput = document.createElement('input');
              paymentInput.type = 'hidden';
              paymentInput.name = 'tildapayment';
              paymentInput.className = 'js-tilda-payment';
              tildaCartForm.appendChild(paymentInput);
            }
            paymentInput.value = JSON.stringify(tildaPaymentData);

            // Force cash payment system
            const pmRadios = tildaCartForm.querySelectorAll('input[name="paymentsystem"]');
            const cashRadio = tildaCartForm.querySelector('input[name="paymentsystem"][value="cash"]');
            if (cashRadio) {
              pmRadios.forEach(r => { r.checked = false; });
              cashRadio.checked = true;
              try { cashRadio.dispatchEvent(new Event('change', { bubbles: true })); } catch(_) {}
            }

            document.body.classList.add('t706__body_cartwinshowed');
            const cartWin = document.querySelector('.t706__cartwin');
            if (cartWin) cartWin.classList.add('t706__cartwin_showed');

            let orderReference = tildaCartForm.querySelector('input[name="Номер заказа сайта"]');
            if (!orderReference) {
              orderReference = document.createElement('input');
              orderReference.type = 'hidden';
              orderReference.name = 'Номер заказа сайта';
              tildaCartForm.appendChild(orderReference);
            }
            orderReference.value = orderNumber;
            if (tildaSubmitBtn) {
              pendingQuickOrder = { fingerprint, itemsKey: qbItemsKey, orderNumber };
              if (!await confirmTildaOrder(orderNumber, () => submitTildaOrder(tildaCartForm, tildaSubmitBtn), { type: 'quick_buy', itemsKey: qbItemsKey, itemsCount: 1, formEl: qbForm })) return false;
              tildaDispatched = true;
            }
          }
        } catch(tildaErr) {
          console.warn('[GeekNook 1-Click] Tilda background form error:', tildaErr);
          if (tildaSubmitBtn) return false;
        }

        // 2. UNIFIED DISPATCH (Commit stock if standalone + best-effort FormSubmit email + LocalStorage)
        const unifiedOrderPayload = {
          order_number: orderNumber,
          name: cleanName,
          phone: formattedPhone,
          product_id: prod.id,
          product_title: prod.title,
          product_option: opt,
          price: finalPrice,
          base_price: basePrice,
          discount_amount: discountAmount,
          discount_percent: discountPct,
          promo_code: appliedPromo,
          utm: utmParams,
          tildaDispatched,
          type: 'quick_buy',
          timestamp: new Date().toISOString()
        };

        try {
          if (!window.geekNookApp || typeof window.geekNookApp.dispatchUnifiedOrder !== 'function') {
            throw new Error('Order dispatch unavailable');
          }
          const receipt = await window.geekNookApp.dispatchUnifiedOrder(unifiedOrderPayload);
          window.geekNookApp.displayStockStatus(receipt);
          if (pendingQuickOrder?.orderNumber === orderNumber) pendingQuickOrder = undefined;
        } catch(dispErr) {
          console.warn('[GeekNook 1-Click] dispatchUnifiedOrder error:', dispErr);
          window.geekNookApp.showToast(dispErr?.isStockError ? dispErr.message : 'Не удалось подтвердить отправку. Свяжитесь с нами перед повторным заказом.', 'error');
          return false;
        }

        // 3. IMMEDIATE UI CONFIRMATION & FEEDBACK
        try {
          if (window.geekNookApp?.modalManager && typeof window.geekNookApp.modalManager.close === 'function') {
            window.geekNookApp.modalManager.close('quickBuyModal');
          } else {
            const qm = document.getElementById('quickBuyModal');
            if (qm) qm.classList.remove('active');
          }

          const detailsEl = document.getElementById('successOrderDetails');
          if (detailsEl) {
            const promoHtml = discountAmount > 0
              ? `<div style="margin-bottom:8px;color:#10b981;"><strong>Скидка на сайте (-${discountPct}%):</strong> -${discountAmount} ₽ ${appliedPromo ? `(Промокод: ${appliedPromo})` : ''}</div>`
              : '';
            detailsEl.innerHTML = `
              <div style="margin-bottom:8px;"><strong>Тип заказа:</strong> Быстрый заказ в 1 клик</div>
              <div style="margin-bottom:8px;"><strong>Номер заказа:</strong> #${orderNumber}</div>
              <div style="margin-bottom:8px;"><strong>Контактное лицо:</strong> ${cleanName} (${formattedPhone})</div>
              <div style="margin-bottom:8px;"><strong>Товар:</strong> ${fullProdTitle}</div>
              ${promoHtml}
              <div style="margin-top:12px;padding-top:12px;border-top:1px dashed var(--border);font-weight:800;font-size:1.1rem;color:var(--primary);">
                Сумма к оплате: ${finalPrice} ₽
              </div>
              <div style="margin-top:8px;font-size:0.85rem;color:var(--text-muted);">
                Менеджер свяжется с вами по номеру ${formattedPhone} в течение 10 минут для подтверждения адреса доставки СДЭК.
              </div>
            `;
          }

          if (window.geekNookApp?.soundEngine && typeof window.geekNookApp.soundEngine.play === 'function') {
            window.geekNookApp.soundEngine.play('success');
          }
          if (window.geekNookApp?.modalManager && typeof window.geekNookApp.modalManager.open === 'function') {
            window.geekNookApp.modalManager.open('successModal');
          } else {
            const sm = document.getElementById('successModal');
            if (sm) sm.classList.add('active');
          }
          if (typeof window.geekNookApp?.showToast === 'function') {
            window.geekNookApp.showToast(`Заказ ${orderNumber} получен.`, 'success');
          }
          window.geekNookAnalytics?.reachGoal?.('quick_buy_submit');
        } catch(uiErr) {
          console.warn('[GeekNook 1-Click] UI confirmation error:', uiErr);
        }
      } finally {
        isTildaQuickBuySubmitting = false;
        if (qbSubmitBtn) {
          qbSubmitBtn.disabled = false;
          qbSubmitBtn.innerHTML = origQbBtnHtml;
        }
      }
    };

    // --- 8. ENHANCEMENT: handleB2bSubmit (Bridge directly to native Tilda form for Telegram notifications) ---
    function hideBackgroundTildaBlocks() {
      const mount = document.getElementById('geeknook-mount-point');
      if (!mount) return;
      document.querySelectorAll('.r.t-rec').forEach(rec => {
        if (!rec.contains(mount) && !rec.classList.contains('t706') && !rec.querySelector('.t706, [data-block-type="706"], form[name*="3929429901"], #form3929429901')) {
          rec.style.cssText = 'position:absolute !important; left:-9999px !important; top:-9999px !important; width:1px !important; height:1px !important; opacity:0 !important; pointer-events:none !important; overflow:hidden !important; z-index:-9999 !important; margin:0 !important; padding:0 !important;';
        }
      });
    }
    hideBackgroundTildaBlocks();
    setInterval(hideBackgroundTildaBlocks, 300);

    window.geekNookApp.handleB2bSubmit = async function(e) {
      if (e && e.preventDefault) e.preventDefault();
      const source = e && e.target;
      const button = source && source.querySelector('button[type="submit"]');
      if (button && button.disabled) return;
      const nativeForm = document.getElementById('form4749392701');
      const success = nativeForm && nativeForm.querySelector('.js-successbox');
      const field = id => (document.getElementById(id)?.value || '').trim();
      const company = field('b2bLandingCompany') || field('b2bCompany');
      const contact = field('b2bLandingContact') || field('b2bContactName');
      const email = field('b2bLandingEmail') || field('b2bEmail');
      const phone = field('b2bLandingPhone') || field('b2bPhone');
      const comment = field('b2bComment');
      const inn = field('b2bLandingInn') || field('b2bInn');
      const places = field('b2bLandingPlaces') || field('b2bWorkplaces');
      const requestType = field('b2bRequestType') || 'test_drive';
      if (!company || !email) {
        window.geekNookApp.showToast('Укажите компанию и email для отправки заявки.', 'error');
        return;
      }
      const fields = nativeForm && {
        email: nativeForm.querySelector('[name="Email"]'),
        name: nativeForm.querySelector('[name="Name"]'),
        phone: nativeForm.querySelector('[name="Phone"]'),
        comments: nativeForm.querySelector('[name="Comments"]'),
        submit: nativeForm.querySelector('button[type="submit"]')
      };
      if (!success || !fields || !fields.email || !fields.comments || !fields.submit || getComputedStyle(success).display !== 'none') {
        window.geekNookApp.showToast('Форма временно недоступна. Напишите нам на b2b@geeknook.ru.', 'error');
        return;
      }
      const assign = (input, value) => {
        if (!input) return;
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      assign(fields.email, email);
      assign(fields.name, contact);
      // The native phone field is a mask result; B2B also accepts Telegram handles.
      // The complete contact is always included in Comments below.
      if (fields.phone && fields.phone.classList.contains('js-phonemask-result')) {
        fields.phone.classList.remove('js-tilda-rule');
      }
      assign(fields.phone, phone);
      assign(fields.comments, [
        `Компания: ${company}`, inn && `ИНН: ${inn}`, contact && `Контакт: ${contact}`,
        phone && `Телефон: ${phone}`, places && `Рабочих мест: ${places}`,
        `Тип запроса: ${requestType}`, comment && `Комментарий: ${comment}`
      ].filter(Boolean).join('\n'));
      if (button) button.disabled = true;
      try {
        await new Promise((resolve, reject) => {
          let done = false;
          const finish = ok => {
            if (done) return;
            done = true;
            observer.disconnect();
            clearTimeout(timer);
            ok ? resolve() : reject(new Error('Tilda did not confirm submission'));
          };
          const observer = new MutationObserver(() => {
            if (getComputedStyle(success).display !== 'none') finish(true);
          });
          observer.observe(nativeForm, { attributes: true, childList: true, subtree: true });
          const timer = setTimeout(() => finish(false), 15000);
          fields.submit.click();
        });
        if (source && typeof source.reset === 'function') source.reset();
        window.geekNookApp.showToast('Заявка отправлена. Мы свяжемся с вами.', 'success');
      } catch (_) {
        window.geekNookApp.showToast('Не удалось подтвердить отправку. Свяжитесь с нами: b2b@geeknook.ru.', 'error');
      } finally {
        if (button) button.disabled = false;
      }
    };

    // --- 9. INTERCEPT CLICKS ON FLOATING CART ICON ---
    document.addEventListener('click', function(e) {
      const icon = e.target.closest('.t706__carticon, .t706__carticon-wrapper, .t706__carticon-text');
      if (icon) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        window.geekNookApp.openCartDrawer();
      }
    }, true);

    setInterval(syncTildaCartBadge, 800);
    syncTildaCartBadge();

    // Export global helper
    window.geekNookTilda = {
      init: initTildaAdapter,
      isTildaActive,
      isActive: isTildaActive,
      syncBadge: syncTildaCartBadge
    };

    isTildaAdapterInitialized = true;
  }

  // --- IMMEDIATE TILDA DOM ENHANCEMENTS (Runs independently of geekNookApp) ---
  function initTildaDomEnhancements() {
    // 0. ENFORCE ZERO OVERFLOW & CLIP DISCIPLINE FOR STICKY BLOCKS
    function enforceStickyDiscipline() {
      try {
        document.documentElement.style.setProperty('overflow-x', 'clip', 'important');
        document.body.style.setProperty('overflow-x', 'clip', 'important');
        const parents = document.querySelectorAll(
          '.t-records, #allrecords, .r.t-rec, .r, .t123, .t-container_100, .t-width, .t-col, .t-col_100, #geeknook-mount-point, .geeknook-tilda-wrapper'
        );
        parents.forEach(el => {
          if (el) {
            el.style.setProperty('overflow', 'visible', 'important');
            el.style.setProperty('overflow-x', 'clip', 'important');
            el.style.setProperty('overflow-y', 'visible', 'important');
            el.style.setProperty('max-width', '100%', 'important');
          }
        });
      } catch (_) {}
    }
    enforceStickyDiscipline();
    setInterval(enforceStickyDiscipline, 800);

    // Dynamic Mutation Observer to defeat any inline style overflow injected by Tilda runtime
    try {
      if (typeof MutationObserver !== 'undefined') {
        const recObserver = new MutationObserver((mutations) => {
          mutations.forEach(m => {
            if (m.type === 'attributes' && m.attributeName === 'style' && m.target) {
              const el = m.target;
              if (el.style && (el.style.overflow === 'auto' || el.style.overflow === 'hidden' || el.style.overflow === 'scroll' ||
                  el.style.overflowX === 'auto' || el.style.overflowX === 'hidden' || el.style.overflowX === 'scroll')) {
                el.style.setProperty('overflow', 'visible', 'important');
                el.style.setProperty('overflow-x', 'clip', 'important');
                el.style.setProperty('overflow-y', 'visible', 'important');
              }
            }
          });
        });
        document.querySelectorAll('.r.t-rec, .r, .t-records, #allrecords').forEach(el => {
          recObserver.observe(el, { attributes: true, attributeFilter: ['style'] });
        });
      }
    } catch (_) {}

    // 0.1. SUPPRESS TILDA AUTO OPEN ON PRODUCT ADD (Keeps catalog browsing uninterrupted)
    function suppressTildaAutoOpen() {
      const t706 = document.querySelector('.t706');
      if (t706 && t706.getAttribute('data-opencart-onorder') === 'yes') {
        t706.setAttribute('data-opencart-onorder', 'no');
      }
    }
    suppressTildaAutoOpen();
    setInterval(suppressTildaAutoOpen, 800);

    // 1. SMART CDEK PVZ SANITIZER & MAP HELPER
    const translitMap = {
      'А': 'A', 'Б': 'B', 'В': 'B', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'E', 'Ж': 'ZH', 'З': 'Z',
      'И': 'I', 'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M', 'Н': 'H', 'О': 'O', 'П': 'P', 'Р': 'P',
      'С': 'C', 'Т': 'T', 'У': 'Y', 'Ф': 'F', 'Х': 'X', 'Ц': 'TS', 'Ч': 'CH', 'Ш': 'SH', 'Щ': 'SHCH',
      'Ы': 'Y', 'Э': 'E', 'Ю': 'YU', 'Я': 'YA'
    };

    function sanitizeCdekVal(raw) {
      if (!raw) return '';
      let s = raw.toString().toUpperCase().trim();
      let res = '';
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        res += translitMap[ch] || ch;
      }
      return res.replace(/[^A-Z0-9]/g, '').slice(0, 8);
    }

    function syncTildaOrderPvz(code, fullText) {
      const commentInputs = document.querySelectorAll(
        '.t706__orderform input[name="comments"], .t706__orderform textarea[name="comments"], ' +
        '.t706__orderform input[name="comment"], .t706__orderform textarea[name="comment"]'
      );
      commentInputs.forEach(inp => {
        let curr = inp.value || '';
        curr = curr.replace(/\s*\[ПВЗ СДЭК:.*?\]/g, '').trim();
        if (code) {
          curr = (curr ? curr + ' ' : '') + `[ПВЗ СДЭК: ${code} (${fullText})]`;
        }
        inp.value = curr;
      });
    }

    function openCdekPickerForTilda(onSelected) {
      if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.open === 'function') {
        window.geekNookCdekPicker.open(onSelected);
        return;
      }

      const base = window.GEEKNOOK_CDN_URL || 'https://ggrk52.github.io/geeknook-web/';
      const cleanBase = base.endsWith('/') ? base : base + '/';

      const s1 = document.createElement('script');
      s1.src = cleanBase + 'js/data/cdek-popular.js?v=' + Date.now();
      document.head.appendChild(s1);

      const s2 = document.createElement('script');
      s2.src = cleanBase + 'js/modules/cdek-picker.js?v=' + Date.now();
      s2.onload = function() {
        if (window.geekNookCdekPicker && typeof window.geekNookCdekPicker.open === 'function') {
          window.geekNookCdekPicker.open(onSelected);
        }
      };
      document.head.appendChild(s2);
    }

    function attachListenerToCdekInput() {
      const inp = document.querySelector('input[name="Доставка СДЕК"], #input_1790269790207, input[name*="СДЕК"], input[name*="сдек"], input[name*="cdek"], input[name*="CDEK"]');
      if (!inp || inp.dataset.cdekSanitizerAttached) return;

      inp.dataset.cdekSanitizerAttached = 'true';
      inp.setAttribute('autocomplete', 'off');
      inp.setAttribute('autocapitalize', 'characters');

      inp.addEventListener('input', function() {
        const clean = sanitizeCdekVal(this.value);
        if (this.value !== clean) {
          this.value = clean;
        }
      });

      const parent = inp.closest('.t-input-group');
      if (parent) {
        const oldLink = parent.querySelector('.cdek-map-helper-link');
        if (oldLink) oldLink.remove();

        if (!parent.querySelector('.cdek-map-helper-wrap')) {
        const helper = document.createElement('div');
        helper.className = 'cdek-map-helper-wrap';
        helper.style.cssText = 'margin-top: 8px; width: 100%; box-sizing: border-box;';
        helper.innerHTML = `
          <button type="button" class="btn-tilda-cdek-picker" style="width: 100%; min-height: 42px; background: #2b70f0; border: none; border-radius: 6px; color: #ffffff; font-size: 13px; font-weight: 600; padding: 8px 14px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; font-family: inherit; transition: background 0.2s; box-shadow: 0 2px 8px rgba(43,112,240,0.35);">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>
            <span>Выбрать пункт выдачи СДЭК на карте</span>
          </button>
          <div class="tilda-cdek-selected-box" style="display: none; margin-top: 8px; padding: 10px 12px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.35); border-radius: 6px; align-items: center; justify-content: space-between;">
            <div style="min-width: 0; padding-right: 8px;">
              <div class="tilda-cdek-selected-code" style="color: #10b981; font-weight: 700; font-family: monospace; font-size: 13px;"></div>
              <div class="tilda-cdek-selected-address" style="color: rgba(255,255,255,0.85); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
            </div>
            <button type="button" class="btn-tilda-cdek-change" style="background: none; border: none; color: #60a5fa; text-decoration: underline; font-size: 12px; font-weight: 600; cursor: pointer; padding: 2px 6px; flex-shrink: 0;">Изменить</button>
          </div>
        `;

        const pickBtn = helper.querySelector('.btn-tilda-cdek-picker');
        const selectedBox = helper.querySelector('.tilda-cdek-selected-box');
        const codeEl = helper.querySelector('.tilda-cdek-selected-code');
        const addrEl = helper.querySelector('.tilda-cdek-selected-address');
        const changeBtn = helper.querySelector('.btn-tilda-cdek-change');

        function handleSelect(point) {
          inp.value = point.code;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));

          if (codeEl) codeEl.textContent = `✓ ПВЗ: ${point.code}`;
          if (addrEl) addrEl.textContent = `${point.city}, ${point.address}`;
          if (selectedBox) selectedBox.style.display = 'flex';
          if (pickBtn) pickBtn.style.display = 'none';

          syncTildaOrderPvz(point.code, `${point.city}, ${point.address}`);
        }

        if (pickBtn) {
          pickBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            openCdekPickerForTilda(handleSelect);
          });
        }

        if (changeBtn) {
          changeBtn.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            openCdekPickerForTilda(handleSelect);
          });
        }

        parent.appendChild(helper);
      }
    }
  }

  // 2. ENSURE RUSSIAN BUTTON TEXT ("Оформить заказ")
    function ensureRussianButtonText() {
      const texts = document.querySelectorAll('.t706 .t-btnflex__text, .t706 .t-submit, .t-form__submit .t-btnflex__text, .t-form__submit .t-submit');
      texts.forEach(el => {
        if (el.tagName === 'INPUT' && (el.value.toLowerCase().includes('check') || el.value.toLowerCase().includes('order'))) {
          el.value = 'Оформить заказ';
        } else if (el.classList.contains('t-btnflex__text') && (el.textContent.trim().toLowerCase() === 'checkout' || el.textContent.trim().toLowerCase() === 'order')) {
          el.textContent = 'Оформить заказ';
        } else if (el.tagName === 'BUTTON' && !el.querySelector('.t-btnflex__text') && (el.textContent.trim().toLowerCase().includes('check') || el.textContent.trim().toLowerCase().includes('order'))) {
          el.textContent = 'Оформить заказ';
        }
      });
    }

    // 3. SETUP CDEK PAYMENT OPTIONS LABELS
    function setupCdekPaymentLabels() {
      const pmGroup = document.querySelector('.t706__orderform .t-input-group_pm, .t-input-group_pm');
      if (!pmGroup) return;

      const labels = pmGroup.querySelectorAll('.t-radio__control');
      labels.forEach(label => {
        const input = label.querySelector('input[type="radio"]');
        if (!input) return;

        if (!label.dataset.cdekRenamed) {
          label.dataset.cdekRenamed = 'true';
          const indicator = label.querySelector('.t-radio__indicator');
          label.innerHTML = '';
          label.appendChild(input);
          if (indicator) label.appendChild(indicator);

          const span = document.createElement('span');
          span.style.cssText = 'color: #ffffff; font-weight: 500; font-size: 13px; line-height: 1.4; display: block;';

          if (input.value === 'cash') {
            span.innerHTML = '<strong>Оплата в СДЭК при получении</strong><br><span style="color: rgba(255,255,255,0.55); font-size: 11px; font-weight: 400;">Картой или наличными в пункте выдачи после проверки товара</span>';
            input.checked = true;
          } else if (input.value === 'banktransfer') {
            span.innerHTML = '<strong>Онлайн-оплата через СДЭК</strong><br><span style="color: rgba(255,255,255,0.55); font-size: 11px; font-weight: 400;">По безопасной ссылке СДЭК Pay перед отправкой заказа</span>';
            input.checked = false;
          } else {
            span.textContent = input.value;
          }
          label.appendChild(span);
        }
      });
    }

    // 4. SETUP LEGAL CONSENT NOTICE ABOVE SUBMIT BUTTON
    function setupLegalCartNotice() {
      const form = document.querySelector('.t706__orderform, .t-form__inputsbox');
      if (!form || form.querySelector('.t-cart-legal-notice')) return;
      const submitWrap = form.querySelector('.t-form__submit, .t706__submit');
      if (!submitWrap) return;

      const notice = document.createElement('div');
      notice.className = 't-cart-legal-notice';
      notice.style.cssText = 'font-size: 11.5px; line-height: 1.45; color: rgba(255, 255, 255, 0.55); margin: 12px 0 10px; text-align: center;';
      notice.innerHTML = `Нажимая «Оформить заказ», вы соглашаетесь с <a href="https://geeknook.ru/legal.html#offer" target="_blank" rel="noopener" style="color: #2b70f0; text-decoration: underline;">Публичной офертой</a> и <a href="https://geeknook.ru/legal.html#privacy" target="_blank" rel="noopener" style="color: #2b70f0; text-decoration: underline;">Политикой конфиденциальности</a> ООО «ГИК НУК»`;
      submitWrap.parentNode.insertBefore(notice, submitWrap);
    }

    // 4.1 SETUP PROMO CODE BOX IN TILDA CART
    function setupTildaPromoCodeBox() {
      const cartBottom = document.querySelector('.t706__cartwin-bottom');
      if (!cartBottom || cartBottom.querySelector('.t706-promo-box')) return;

      const promoWrap = document.createElement('div');
      promoWrap.className = 't706-promo-box';
      promoWrap.style.cssText = 'margin: 14px 0; padding: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.12); border-radius: 8px; font-family: "Onest", sans-serif;';

      const savedCode = (localStorage.getItem('geeknook_promo') || '').trim().toUpperCase();
      const savedPromoInfo = resolvePromoMeta(savedCode);
      const isApplied = Boolean(savedPromoInfo);

      promoWrap.innerHTML = `
        <div style="font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.85); margin-bottom: 8px;">
          Промокод на скидку:
        </div>
        <div class="t706-promo-input-row" style="display: ${isApplied ? 'none' : 'flex'}; gap: 8px;">
          <input type="text" class="t706-promo-input" placeholder="Промокод" autocomplete="off" autocorrect="off" autocapitalize="characters" style="flex: 1; min-height: 40px; padding: 8px 12px; background: rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; color: #fff; font-size: 13px; text-transform: uppercase;" />
          <button type="button" class="t706-promo-btn" style="min-height: 40px; padding: 0 16px; background: #2b70f0; color: #fff; border: none; border-radius: 6px; font-weight: 600; font-size: 13px; cursor: pointer; transition: background 0.2s;">Применить</button>
        </div>
        <div class="t706-promo-applied" style="display: ${isApplied ? 'flex' : 'none'}; align-items: center; justify-content: space-between; padding: 8px 12px; background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.3); border-radius: 6px;">
          <span class="t706-promo-applied-text" style="color: #10b981; font-size: 13px; font-weight: 700; font-family: monospace;">✓ ${isApplied ? `${savedPromoInfo.code} (-${savedPromoInfo.discount}%)` : ''}</span>
          <button type="button" class="t706-promo-remove" style="background: none; border: none; color: rgba(255,255,255,0.6); cursor: pointer; font-size: 16px; padding: 2px 8px; line-height: 1;">✕</button>
        </div>
      `;

      const prodAmount = cartBottom.querySelector('.t706__cartwin-prodamount-wrap, .t706__cartwin-prodamount');
      if (prodAmount) {
        cartBottom.insertBefore(promoWrap, prodAmount);
      } else {
        cartBottom.prepend(promoWrap);
      }

      const input = promoWrap.querySelector('.t706-promo-input');
      const btn = promoWrap.querySelector('.t706-promo-btn');
      const row = promoWrap.querySelector('.t706-promo-input-row');
      const appliedBox = promoWrap.querySelector('.t706-promo-applied');
      const appliedText = promoWrap.querySelector('.t706-promo-applied-text');
      const removeBtn = promoWrap.querySelector('.t706-promo-remove');

      function syncTildaOrderComment(code, pct) {
        const commentInputs = document.querySelectorAll('.t706__orderform input[name="comments"], .t706__orderform textarea[name="comments"], .t706__orderform input[name="comment"], .t706__orderform textarea[name="comment"]');
        const promoTag = formatPromoCommentTag(code, pct);
        commentInputs.forEach(inp => {
          let curr = inp.value || '';
          curr = curr.replace(/\s*\[ПРОМОКОД:.*?\]/g, '').trim();
          if (promoTag) {
            curr = (curr ? curr + ' ' : '') + promoTag;
          }
          inp.value = curr;
        });
      }

      async function applyCode() {
        const val = (input.value || '').trim().toUpperCase();
        if (!val) { alert('Введите промокод'); return; }
        let found = window.GEEKNOOK_DATA?.getPromoInfo?.(val);
        let meta = found ? { code: found.code, discount: found.discount, label: found.label, minSubtotal: Number(found.minSubtotal) || 0, source: 'local' } : null;
        const subtotal = (window.geekNookApp?.state?.cart || []).reduce((s, i) => s + ((Number(i.price) || 0) * (parseInt(i.quantity, 10) || 1)), 0);
        if (!meta && typeof window.GEEKNOOK_DATA?.stock?.validatePromo === 'function') {
          const res = await window.GEEKNOOK_DATA.stock.validatePromo(val, subtotal > 0 ? subtotal : null);
          if (!res || !res.ok) {
            alert(res?.error || 'Неверный промокод');
            return;
          }
          meta = { code: res.code, discount: res.discountPct, label: res.label, minSubtotal: Number(res.minSubtotal) || 0, source: 'server' };
        }
        if (meta) {
          localStorage.setItem('geeknook_promo', meta.code);
          localStorage.setItem('geeknook_promo_meta', JSON.stringify(meta));
          row.style.display = 'none';
          appliedBox.style.display = 'flex';
          appliedText.textContent = `✓ ${meta.code} (-${meta.discount}%)`;
          syncTildaOrderComment(meta.code, meta.discount);
          window.dispatchEvent(new CustomEvent('geeknook:cart-updated'));
        } else {
          alert('Неверный промокод');
        }
      }

      btn.addEventListener('click', applyCode);
      input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyCode();
        }
      });

      removeBtn.addEventListener('click', function() {
        localStorage.removeItem('geeknook_promo');
        localStorage.removeItem('geeknook_promo_meta');
        row.style.display = 'flex';
        appliedBox.style.display = 'none';
        input.value = '';
        syncTildaOrderComment('', 0);
        syncPaymentPromoField(window.tildaForm?.tildapayment, '');
        const paymentInput = getNativeCartForm()?.querySelector('input.js-tilda-payment, input[name="tildapayment"]');
        if (paymentInput && paymentInput.value) {
          try {
            const pData = JSON.parse(paymentInput.value);
            syncPaymentPromoField(pData, '');
            paymentInput.value = JSON.stringify(pData);
          } catch (_) {}
        }
        window.dispatchEvent(new CustomEvent('geeknook:cart-updated'));
      });

      if (isApplied) {
        syncTildaOrderComment(savedPromoInfo.code, savedPromoInfo.discount);
      }
    }

    // 5. AUTO-SANITIZE EXISTING CART ITEMS (Clears any stale 0-stock catalog collisions from user localStorage)
    function sanitizeExistingCartItems() {
      if (typeof window.tcart !== 'undefined' && window.tcart && Array.isArray(window.tcart.products)) {
        let changed = false;
        window.tcart.products.forEach(item => {
          if (!item || !item.name) return;
          if (item.name === 'Focus Station Oak' || item.name === 'Focus Station Walnut' || item.name === 'Focus Station Black') {
            let opt = '85 см';
            if (Array.isArray(item.options)) {
              const optObj = item.options.find(o => o && (o.option === 'Вариант' || o.name === 'Вариант'));
              if (optObj && optObj.variant) opt = optObj.variant;
            }
            const wood = item.name.replace('Focus Station', '').trim();
            const woodRu = wood === 'Oak' ? 'Дуб' : (wood === 'Black' ? 'Черный ясень' : 'Орех');
            item.name = `Focus Station ${opt} (${woodRu})`;
            if (item.uid) delete item.uid;
            changed = true;
          } else if (item.uid && (item.name.startsWith('Focus Station') || item.sku)) {
            delete item.uid;
            changed = true;
          }
        });

        if (changed) {
          if (typeof window.tcart__saveLocalObj === 'function') window.tcart__saveLocalObj();
          if (typeof window.tcart__reDrawProducts === 'function') window.tcart__reDrawProducts();
          if (typeof window.tcart__reDrawTotal === 'function') window.tcart__reDrawTotal();
          if (typeof window.tcart__reDrawCartIcon === 'function') window.tcart__reDrawCartIcon();
        }
      }
    }

    // 6. AUTO-CLEAR OBSOLETE OUT-OF-STOCK ERROR BANNERS
    function clearOutOfStockErrors() {
      const errBoxes = document.querySelectorAll('.t706 .js-errorbox-all, .t706 .t-form__errorbox-wrapper, .t-form__errorbox-middle .t-form__errorbox-text');
      errBoxes.forEach(b => {
        if (b.textContent && b.textContent.includes('нет в наличии')) {
          b.style.display = 'none';
          if (b.classList.contains('t-form__errorbox-text')) b.innerHTML = '';
          const parentWrap = b.closest('.js-errorbox-all, .t-form__errorbox-wrapper');
          if (parentWrap) parentWrap.style.display = 'none';
        }
      });
    }

    document.addEventListener('focusin', attachListenerToCdekInput);
    setInterval(attachListenerToCdekInput, 800);
    setInterval(ensureRussianButtonText, 300);
    setInterval(setupCdekPaymentLabels, 400);
    setInterval(setupLegalCartNotice, 500);
    setInterval(setupTildaPromoCodeBox, 500);
    setInterval(sanitizeExistingCartItems, 1000);
    setInterval(clearOutOfStockErrors, 600);

    attachListenerToCdekInput();
    ensureRussianButtonText();
    setupCdekPaymentLabels();
    setupLegalCartNotice();
    setupTildaPromoCodeBox();
    sanitizeExistingCartItems();
    clearOutOfStockErrors();
  }

  initTildaDomEnhancements();

  window.geekNookTilda = {
    init: initTildaAdapter,
    isTildaActive: isTildaActive,
    isActive: isTildaActive,
    syncBadge: syncTildaCartBadge
  };

  // Auto-init main adapter when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTildaAdapter);
  } else {
    initTildaAdapter();
  }

})();
