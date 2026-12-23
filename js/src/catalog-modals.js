// GeekNook module: catalog-modals.js
import { escapeHTML, formatPrice, modalManager, saveCart, showToast, state, toAssetUrl, trackGoal, triggerBadgeBounce } from './core.js';
import { LOW_STOCK_DISPLAY_LIMIT, addToCart, checkStock, discountedUnitPrice, formatStockBadgeInfo, formatVariantAvailabilityText, getProductTotalStock, openCartDrawer } from './cart-checkout.js';
import { focusStation3DStudio } from './three-studio.js';

const focusDetails = product => {
  const finish = /^focus-station-(walnut|oak|black)$/.exec(product.id)?.[1];
  if (!finish) return '';
  return `<a class="focus-details" href="/focus-station/?finish=${finish}" aria-label="Рассмотреть в деталях — ${escapeHTML(product.title)}">Рассмотреть в деталях <span aria-hidden="true">↗</span></a>`;
};

const resolveDisplayOldPrice = (product, optionLabel, basePrice) => {
  const sitePct = Number(state.siteDiscountPercent) || 0;
  if (sitePct > 0) return Number(basePrice) || 0;
  const skuOld = optionLabel ? product?.skus?.[optionLabel]?.oldPrice : null;
  const optOld = optionLabel ? product?.optionOldPrices?.[optionLabel] : null;
  const candidate = Number(skuOld ?? optOld ?? product?.oldPrice) || 0;
  return candidate > (Number(basePrice) || 0) ? candidate : 0;
};

// --- PRODUCT CARD COMPONENT ---
export const renderProductCard = (p, idx = 0) => {
  const totalStock = getProductTotalStock(p);
  const unavailable = totalStock <= 0;
  const stockBadgeInfo = formatStockBadgeInfo(totalStock);
  const availability = stockBadgeInfo.text;
  const optionLabels = p.options?.lengths || p.options?.sizes || p.options?.variants || [''];
  const optionPrices = optionLabels.map(label => Number(p.optionPrices?.[label] ?? p.price) || 0);
  const startingPrice = Math.min(...optionPrices);
  const hasPriceRange = new Set(optionPrices).size > 1;
  const priceOption = Object.keys(p.optionPrices || {}).find(key => Number(p.optionPrices[key]) === startingPrice);
  const oldPrice = resolveDisplayOldPrice(p, priceOption, startingPrice);
  const badgeHtml = p.badge ? `<span class="card-badge">${p.badge}</span>` : '';
  const materialTag = p.materials ? p.materials.split(',')[0].trim() : 'Инженерный массив';
  const hasHoverImg = p.images && p.images.length > 1;
  const rawMainImg = p.images && p.images[0] ? p.images[0] : (p.image || 'images/products/202404201-01.webp');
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
      <div class="card-meta-tag">${materialTag}${p.options?.lengths ? ' • 2 размера: 85 и 116 см' : (p.options?.sizes ? ` • ${p.options.sizes.length} размера` : (p.options?.variants ? ` • ${p.options.variants.length} варианта` : ''))}</div>
      ${p.catalogUrl
        ? `<h4 class="product-card-title"><a href="${escapeHTML(p.catalogUrl)}" style="color:inherit;text-decoration:none">${escapeHTML(p.title)}</a></h4>`
        : `<h4 class="product-card-title"><a href="#${p.id}" onclick="window.geekNookApp.openQuickView('${p.id}'); return false;">${escapeHTML(p.title)}</a></h4>`}

      <div class="product-card-sub">${p.subtitle || p.shortDescr || ''}</div>
      <div class="product-card-price">
        <div class="price-primary-row">
          <span class="price-current">${hasPriceRange ? 'от ' : ''}${formatPrice(discountedUnitPrice(startingPrice, Number(state.siteDiscountPercent) || 0))}</span>
          ${(Number(state.siteDiscountPercent) || 0) > 0
            ? `<span class="old-price">${formatPrice(startingPrice)}</span><span class="card-discount-pill"><span class="discount-pill-tag">−${Number(state.siteDiscountPercent)}%</span></span>`
            : (oldPrice > 0 ? `<span class="old-price">${formatPrice(oldPrice)}</span>` : '')}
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
        <button class="btn-card-quick-add" ${unavailable ? 'disabled' : ''} onclick="window.geekNookApp.quickAddWithFeedback(this, '${p.id}'); event.stopPropagation();" title="Добавить в корзину" aria-label="Добавить «${escapeHTML(p.title)}» в корзину">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        </button>
      </div>
      ${focusDetails(p)}
    </div>
  `;
};

// Only verified article identities/dimensions are described. No fabricated
// ratings, availability or offers; existing discount calculations stay intact.
export const renderCatalogStructuredData = () => {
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
export const renderBoards = () => {
  const wrap = document.getElementById('boardsGrid');
  if (!wrap) return;
  wrap.innerHTML = GEEKNOOK_DATA.boards.map((p, idx) => renderProductCard(p, idx)).join('');
};

export const renderAccessories = () => {
  const wrap = document.getElementById('accessoriesGrid');
  if (!wrap) return;
  // Show all 8 verified accessories in two clean 4-column rows
  wrap.innerHTML = GEEKNOOK_DATA.accessories.map((p, idx) => renderProductCard(p, idx)).join('');
};

export const renderMats = () => {
  const wrap = document.getElementById('matsGrid');
  if (!wrap) return;
  wrap.innerHTML = GEEKNOOK_DATA.mats.map((p, idx) => renderProductCard(p, idx)).join('');
};

// --- SUBTLE 3D TILT & MAGNETIC SPOTLIGHT INTERACTION (Option 2) ---
export const initCardTiltInteraction = () => {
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
export const ADVANTAGE_ICONS = {
  cnc: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
  wood: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`,
  felt: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>`,
  track: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>`,
  warranty: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`,
  ruler: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 8.7l-5-5a1 1 0 0 0-1.4 0l-12 12a1 1 0 0 0 0 1.4l5 5a1 1 0 0 0 1.4 0l12-12a1 1 0 0 0 0-1.4z"></path><line x1="7.5" y1="10.5" x2="9.5" y2="12.5"></line><line x1="10.5" y1="7.5" x2="12.5" y2="9.5"></line><line x1="13.5" y1="4.5" x2="15.5" y2="6.5"></line></svg>`
};

export const ABOUT_ICONS = {
  russia: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`,
  design: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>`,
  materials: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`,
  quality: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>`
};

export const renderAdvantages = () => {
  const wrap = document.getElementById('advantagesGrid');
  if (!wrap) return;
  wrap.innerHTML = GEEKNOOK_DATA.advantages.map((adv, idx) => `
    <div class="advantage-col reveal-card" style="--stagger-delay: ${idx * 0.06}s;">
      <span class="advantage-idx">${String(idx + 1).padStart(2, '0')}</span>
      <h3 class="advantage-title">${adv.title}</h3>
      <p class="advantage-descr">${adv.descr}</p>
    </div>
  `).join('');
};

export const renderProduction = () => {
  const photosWrap = document.getElementById('productionPhotosRow');
  if (!photosWrap) return;
  photosWrap.innerHTML = GEEKNOOK_DATA.production.photos.map((p, idx) => `
    <div class="prod-photo-item reveal-card" style="--stagger-delay: ${idx * 0.1}s;" onclick="window.geekNookApp.openLightbox('${toAssetUrl(p.src)}', '${p.caption}')">
      <img src="${toAssetUrl(p.src)}" alt="${p.caption}" loading="lazy" />
      <div class="prod-photo-caption">${p.caption}</div>
    </div>
  `).join('');
};

export const renderClientSetups = () => {
  const wrap = document.getElementById('clientSetupsRow');
  if (!wrap || !GEEKNOOK_DATA.clientSetups) return;
  wrap.innerHTML = GEEKNOOK_DATA.clientSetups.map((s, idx) => `
    <div class="setup-review-card reveal-card" style="--stagger-delay: ${idx * 0.08}s;">
      <div class="setup-review-img-wrap" onclick="window.geekNookApp.openLightbox('${toAssetUrl(s.src)}', '${s.title} • ${s.author}')">
        <img src="${toAssetUrl(s.src)}" alt="${s.title}" loading="lazy" decoding="async" />
        <div class="setup-review-badge">Сетап 0${idx + 1} · ${s.tag}</div>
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

export const renderGallery = () => {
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

export const renderAbout = () => {
  const badgesWrap = document.getElementById('aboutBadgesGrid');
  if (!badgesWrap) return;
  badgesWrap.innerHTML = GEEKNOOK_DATA.about.badges.map(b => `
    <div class="about-badge-card">
      <span class="about-badge-icon">${ABOUT_ICONS[b.icon] || ""}</span>
      <span>${b.title}</span>
    </div>
  `).join('');
};

export const renderJournal = () => {
  const wrap = document.getElementById('journalGrid');
  if (!wrap || !GEEKNOOK_DATA.articles) return;
  wrap.innerHTML = GEEKNOOK_DATA.articles.map((art, idx) => `
    <div class="journal-card-item reveal-card" style="--stagger-delay: ${idx * 0.1}s;" onclick="window.geekNookApp.openArticle('${art.id}')">
      <div class="journal-img-wrap">
        <span class="journal-badge">Статья · ${art.readTime}</span>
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
export const initScrollReveals = () => {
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
export const openQuickView = (productId) => {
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

  const optionGroups = [
    { values: product.options?.lengths, label: 'Размер основания', showLengthHint: true },
    { values: product.options?.sizes, label: 'Размер коврика' },
    { values: product.options?.variants, label: 'Вариант исполнения' }
  ];
  const optionGroup = optionGroups.find(group => group.values?.length);
  const optionsHtml = optionGroup ? `
    <div style="margin-bottom:18px;">
      <div id="qvOptionGroupLabel" style="font-size:0.8125rem;font-weight:600;color:var(--text-muted);margin-bottom:8px;">${optionGroup.label}:</div>
      <div role="group" aria-labelledby="qvOptionGroupLabel" style="display:flex;gap:8px;flex-wrap:wrap;">
        ${optionGroup.values.map((option, index) => {
          const hint = optionGroup.showLengthHint ? (option.includes('85') ? ' (Компакт)' : ' (Простор)') : '';
          return `<button type="button" class="option-chip ${index === 0 ? 'active' : ''}"
                   data-val="${escapeHTML(option)}" aria-pressed="${index === 0}">
                   ${escapeHTML(option)}${hint}${renderChipStockTag(option)}</button>`;
        }).join('')}
      </div>
    </div>
  ` : '';

  const defaultOption = optionGroup?.values[0];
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
                    : (resolveDisplayOldPrice(product, length, variant.price) > 0
                      ? `<span><del aria-label="РРЦ ${formatPrice(resolveDisplayOldPrice(product, length, variant.price))}">${formatPrice(resolveDisplayOldPrice(product, length, variant.price))}</del> <strong>${formatPrice(variant.price)}</strong></span>`
                      : `<span><strong>${formatPrice(variant.price)}</strong></span>`)) : ''}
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
          <img src="${toAssetUrl('images/products/20240403-06.webp')}" alt="" loading="lazy" decoding="async">
          <figcaption>Монитор и ноутбук на рабочем месте</figcaption>
        </figure>
        <figure>
          <img src="${toAssetUrl('images/products/202404203-08.webp')}" alt="" loading="lazy" decoding="async">
          <figcaption>Кромка панели и крепление аксессуаров</figcaption>
        </figure>
      </div>
      <p>Фирменные фотографии. Аксессуары показаны как пример оформления рабочего места.</p>
    </details>
  ` : '';

  const defaultPrice = Number((defaultOption && product.optionPrices?.[defaultOption]) ?? product.price) || 0;
  const defaultOldPrice = resolveDisplayOldPrice(product, defaultOption, defaultPrice);
  const siteDiscountPct = Number(state.siteDiscountPercent) || 0;
  const defaultSkuImages = defaultOption && product.skus?.[defaultOption]?.images?.length
    ? product.skus[defaultOption].images
    : (defaultOption && product.skus?.[defaultOption]?.image
      ? [product.skus[defaultOption].image, ...(product.images || []).filter(i => i !== product.skus[defaultOption].image)]
      : (product.images || []));
  const qvImages = defaultSkuImages.length ? defaultSkuImages : ['images/products/202404201-01.webp'];
  const renderQvThumbsHtml = (imgs) => imgs.map((img, idx) => `
            <button type="button" class="quick-thumb ${idx === 0 ? 'active' : ''}" aria-label="Фото ${idx + 1}: ${escapeHTML(product.title)}" aria-pressed="${idx === 0}" onclick="window.geekNookApp.switchQvImage('${escapeHTML(toAssetUrl(img))}', this)"><img src="${escapeHTML(toAssetUrl(img))}" alt="" loading="lazy" /></button>
          `).join('');

  content.innerHTML = `
    <div class="quick-view-grid">
      <div>
        <div class="quick-gallery-main">
          <img id="qvMainImg" src="${escapeHTML(toAssetUrl(qvImages[0]))}" alt="${escapeHTML(product.title)}" />
        </div>
        <div class="quick-gallery-thumbs">
          ${renderQvThumbsHtml(qvImages)}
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
          <span id="qvPriceCurrent" style="font-family:var(--font-mono);font-size:1.85rem;font-weight:800;letter-spacing:-0.02em;color:var(--text-main);">${formatPrice(discountedUnitPrice(defaultPrice, siteDiscountPct))}</span>
          ${defaultOldPrice > 0 ? `<span id="qvPriceOld" style="font-family:var(--font-mono);font-size:1.1rem;color:var(--text-subtle);text-decoration:line-through;">${formatPrice(defaultOldPrice)}</span>` : ''}
          ${siteDiscountPct > 0 ? `<span id="qvDiscountBadge" style="background:rgba(16,185,129,0.12);color:#10b981;font-size:0.75rem;font-weight:700;padding:3px 8px;border-radius:4px;border:1px solid rgba(16,185,129,0.3);">Акция −${siteDiscountPct}%</span>` : ''}
        </div>

        <p style="font-size:0.9375rem;line-height:1.65;color:var(--text-main);margin-bottom:20px;">${product.category === 'boards' ? 'Полка для монитора высотой 9 см. Держатели для устройств можно закрепить в верхнем и нижнем пазах T-Track.' : (product.fullDescr || product.shortDescr || '')}</p>

        ${optionsHtml}
        <div id="qvVariantStatus" aria-live="polite" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0;"></div>
        ${canCompareStand ? `<div class="qv-fit-guide">${standComparison}</div>` : ''}

        <div class="qv-purchase-actions">
          <button class="btn-checkout" onclick="window.geekNookApp.addFromQuickView('${product.id}')">Добавить в корзину</button>
        </div>
        ${focusDetails(product)}

        ${product.category === 'boards' ? `<div class="qv-fit-guide"><p>Держатели T-Track и коврик выбираются отдельно.</p></div>` : ''}

        <p class="qv-order-terms">Бесплатно в ПВЗ СДЭК. Осмотрите товар до оплаты. <a href="/legal#warranty" onclick="window.geekNookApp.openLegalModal('warranty'); return false;">Гарантия 6 месяцев</a></p>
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
      btn.parentElement.querySelectorAll('.option-chip').forEach(chip => {
        chip.classList.toggle('active', chip === btn);
        chip.setAttribute('aria-pressed', String(chip === btn));
      });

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
          const oldOptPrice = resolveDisplayOldPrice(product, val, optPrice);
          oldEl.textContent = oldOptPrice > 0 ? formatPrice(oldOptPrice) : '';
          oldEl.style.display = oldOptPrice > 0 ? '' : 'none';
        }
      }

      const verifiedVariant = product.catalogVariants?.find(v => v.option === val);
      if (verifiedVariant) {
        content.querySelector('.qv-verified-article').textContent = verifiedVariant.article;
        content.querySelector('.qv-verified-dimensions').textContent = verifiedVariant.dimensions.join(' × ') + ' см';
      }

      // Dynamic dimensions & image gallery update in specs table and QuickView
      if (product.skus && product.skus[val]) {
        const skuInfo = product.skus[val];
        const dimRow = content.querySelector('tr[data-spec-key="Габариты"] .spec-val-cell, tr[data-spec-key="Размер"] .spec-val-cell');
        if (dimRow && skuInfo.dimensions) {
          dimRow.textContent = skuInfo.dimensions;
        }
        const nextImages = skuInfo.images?.length
          ? skuInfo.images
          : (skuInfo.image ? [skuInfo.image, ...(product.images || []).filter(i => i !== skuInfo.image)] : null);
        if (nextImages && nextImages.length) {
          const mainImg = document.getElementById('qvMainImg');
          if (mainImg) mainImg.src = toAssetUrl(nextImages[0]);
          const thumbsWrap = content.querySelector('.quick-gallery-thumbs');
          if (thumbsWrap) thumbsWrap.innerHTML = renderQvThumbsHtml(nextImages);
        }
      }
      const liveStatusEl = document.getElementById('qvVariantStatus');
      if (liveStatusEl) {
        const priceText = document.getElementById('qvPriceCurrent')?.textContent?.trim() || '';
        const stockText = content.querySelector('.qv-live-stock-badge span:last-child')?.textContent?.trim() || '';
        liveStatusEl.textContent = `Выбрано: ${val}${priceText ? ', ' + priceText : ''}${stockText ? '. ' + stockText : ''}`;
      }
    });
  });

  modalManager.open('quickViewModal');
  window.geekNookAnalytics?.trackProductView?.(product);
};

export const switchQvImage = (src, thumbEl) => {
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

export const addFromQuickView = (productId) => {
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
export const openConfigurator = () => {
  trackGoal('CONFIG_OPEN');
  renderConfiguratorUI();
  modalManager.open('configuratorModal');
};

export const triggerPricePulse = () => {
  const priceEl = document.getElementById('modalConfigTotalPrice');
  if (!priceEl) return;
  priceEl.classList.remove('price-pulse');
  void priceEl.offsetWidth;
  priceEl.classList.add('price-pulse');
};

export const renderConfiguratorUI = () => {
  if (focusStation3DStudio?.isInitialized) {
    focusStation3DStudio.updateModel();
  }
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

export const selectConfigFinish = (id) => {
  if (state.config.finishId === id) return;
  state.config.finishId = id;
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

export const selectConfigLength = (id) => {
  state.config.lengthId = id;
  renderConfiguratorUI();
  triggerPricePulse();
};

export const toggleConfigAddon = (id) => {
  const idx = state.config.selectedAddonIds.indexOf(id);
  if (idx >= 0) {
    state.config.selectedAddonIds.splice(idx, 1);
  } else {
    state.config.selectedAddonIds.push(id);
  }
  renderConfiguratorUI();
  triggerPricePulse();
};

export const toggleConfigEngraving = (enabled) => {
  state.config.engravingEnabled = Boolean(enabled);
  if (enabled) {
    trackGoal('CONFIG_ENGRAVE', { material: state.config.engravingMaterial });
  }
  renderConfiguratorUI();
  triggerPricePulse();
};

export const updateConfigEngravingText = (text) => {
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

export const selectEngravingFont = (fontId) => {
  state.config.engravingFont = fontId;
  renderConfiguratorUI();
};

export const selectEngravingMaterial = (matId) => {
  state.config.engravingMaterial = matId;
  renderConfiguratorUI();
};

export const setEngravingPreset = (text) => {
  const input = document.getElementById('configEngravingInput');
  if (input) input.value = text;
  updateConfigEngravingText(text);
};

// --- LIGHTBOX GALLERY ---
export const openLightbox = (src, caption = '') => {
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
export const openArticle = (articleId) => {
  const article = GEEKNOOK_DATA?.articles?.find(a => a.id === articleId);
  if (!article) return;

  const content = document.getElementById('articleModalContent');
  if (!content) return;

  content.innerHTML = `
    <div style="padding:clamp(24px, 4vw, 48px);max-width:860px;margin:0 auto;">
      <div style="font-size:0.8125rem;color:var(--primary);font-weight:700;margin-bottom:8px;font-family:var(--font-mono);letter-spacing:0.06em;">ЖУРНАЛ GEEKNOOK • ${escapeHTML(article.readTime)}</div>
      <h2 style="font-size:clamp(1.6rem,2.8vw,2.4rem);font-weight:900;margin-bottom:18px;line-height:1.25;letter-spacing:-0.02em;">${escapeHTML(article.title)}</h2>
      <img src="${article.image}" alt="${escapeHTML(article.title)}" onerror="this.onerror=null;this.src='images/products/202404201-01.webp'" style="border-radius:12px;margin:20px 0;width:100%;max-height:420px;object-fit:cover;box-shadow:0 12px 32px rgba(0,0,0,0.08);" />
      <div style="font-size:1.05rem;line-height:1.8;color:var(--text-main);">
        ${article.content}
      </div>
    </div>
  `;

  modalManager.open('articleModal');
};

export const openModal = (modalId, options) => {
  modalManager.open(modalId, options);
};

export const closeModal = (modalId) => {
  modalManager.close(modalId);
};

// --- FAQ ACCORDION ---
export const renderFAQ = () => {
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

export const toggleFAQ = (idx) => {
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

// --- SHAREABLE CONFIGURATOR LINK & PERSISTENCE ---
export const shareConfiguredSetup = () => {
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

export const parseUrlConfig = () => {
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
        state.config.selectedAddonIds = [...new Set(requested.filter(id => validAddonIds.includes(id)))];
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

    openConfigurator();
    showToast('Сохранённая конфигурация сетапа загружена!');
  } catch (e) {
    console.warn('[Defensive] Error parsing URL config:', e);
  }
};

// --- INTERACTIVE SETUP FINDER QUIZ ---
export const QUIZ_DATA = {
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

export const openQuiz = () => {
  state.quiz.step = 1;
  state.quiz.answers = { setupType: null, laptopUsage: null, focusPriority: null };
  renderQuizStep();
  modalManager.open('quizModal');
};

export const renderQuizStep = () => {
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

export const selectQuizOption = (stepKey, val) => {
  state.quiz.answers[stepKey] = val;
  state.quiz.step += 1;
  renderQuizStep();
};

export const prevQuizStep = () => {
  if (state.quiz.step > 1) {
    state.quiz.step -= 1;
    renderQuizStep();
  }
};

export const renderQuizResult = (container) => {
  const step1Choice = QUIZ_DATA.steps[0].options.find(o => o.val === state.quiz.answers.setupType) || QUIZ_DATA.steps[0].options[1];
  const step2Choice = QUIZ_DATA.steps[1].options.find(o => o.val === state.quiz.answers.laptopUsage) || QUIZ_DATA.steps[1].options[0];
  const step3Choice = QUIZ_DATA.steps[2].options.find(o => o.val === state.quiz.answers.focusPriority) || QUIZ_DATA.steps[2].options[0];

  const recommendedLength = step1Choice.shelf === '116' ? '116 см' : '85 см';
  const shelfProduct = GEEKNOOK_DATA.boards.find(b => b.id === 'focus-station-oak') || GEEKNOOK_DATA.boards[0];
  const shelfPrice = (shelfProduct.optionPrices && shelfProduct.optionPrices[recommendedLength]) || (recommendedLength === '116 см' ? 11990 : 9990);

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

export const addQuizBundleToCart = () => {
  if (!state.quizBundle) return;
  const { shelf, addons, mat, length } = state.quizBundle;

  const selection = [
    { id: shelf.id, option: length || '85 см' },
    ...addons.map(a => ({ id: a.id })),
    ...(mat ? [{ id: mat.id }] : [])
  ];
  if (!checkStock(selection)) return;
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

// --- LEGAL MODAL TABS (Lazy-loaded js/data/legal-data.json) ---
export let legalDataPromise = null;
export const ensureLegalData = () => {
  if (GEEKNOOK_DATA.legal && Object.keys(GEEKNOOK_DATA.legal).length > 0) {
    return Promise.resolve(GEEKNOOK_DATA.legal);
  }
  if (!legalDataPromise) {
    legalDataPromise = fetch(toAssetUrl('js/data/legal-data.json?v=2.9.28'))
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status))))
      .then((data) => {
        if (data && typeof data === 'object') GEEKNOOK_DATA.legal = data;
        return GEEKNOOK_DATA.legal || {};
      })
      .catch((err) => {
        legalDataPromise = null;
        throw err;
      });
  }
  return legalDataPromise;
};

export const openLegalModal = (tabId = 'delivery') => {
  const modal = document.getElementById('legalModal');
  if (!modal) return;
  switchLegalTab(tabId);
  modalManager.open('legalModal');
};

export const switchLegalTab = (tabId) => {
  state.activeLegalTab = tabId;
  const body = document.getElementById('legalModalBody');
  const renderTabContent = () => {
    if (body && GEEKNOOK_DATA.legal && GEEKNOOK_DATA.legal[tabId]) {
      const legalItem = GEEKNOOK_DATA.legal[tabId];
      body.innerHTML = typeof legalItem === 'object' ? legalItem.content : legalItem;
      body.scrollTop = 0;
    }
  };
  if (GEEKNOOK_DATA.legal && GEEKNOOK_DATA.legal[tabId]) {
    renderTabContent();
  } else if (body) {
    body.innerHTML = '<div style="padding:32px 16px;text-align:center;color:var(--text-muted,#94a3b8);">Загрузка документа...</div>';
    ensureLegalData()
      .then(() => {
        if (state.activeLegalTab === tabId) renderTabContent();
      })
      .catch(() => {
        if (state.activeLegalTab === tabId && body) {
          body.innerHTML = `<div style="padding:24px 16px;">Не удалось загрузить документ. <a href="/legal#${encodeURIComponent(tabId)}">Открыть на отдельной странице ↗</a></div>`;
        }
      });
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

// --- BUNDLES RENDERER & 1-CLICK ADD ---
export const renderBundles = () => {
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
        <img src="${toAssetUrl(b.image)}" alt="${escapeHTML(b.title)}" class="bundle-card-img" loading="lazy" decoding="async" onerror="this.onerror=null;this.src=toAssetUrl('images/products/202404201-01.webp')" />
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
            <span class="bundle-old-price">${formatPrice(b.oldPrice)}</span>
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

export const addBundleToCart = (bundleId) => {
  const bundle = GEEKNOOK_DATA.bundles?.find(b => b.id === bundleId);
  if (!bundle) {
    showToast('Комплект не найден', 'error');
    return;
  }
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
export const setTransformationSlider = (percent) => {
  const slider = document.getElementById('beforeAfterSlider');
  if (!slider) return 50;
  const clamped = Math.max(5, Math.min(95, Number(percent) || 50));
  slider.style.setProperty('--ba-pos', `${clamped}%`);
  return clamped;
};

export const initBeforeAfterSlider = () => {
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

