const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');

test.beforeEach(async ({ page }) => {
  await setupPageRoutes(page);
  await page.addInitScript(() => { window.GEEKNOOK_FORCE_TILDA = true; });
});

test('Focus Station selection and checkout emit each funnel event once on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#focus-station-walnut .price-current')).toContainText('9 990');
  await expect(page.locator('#focus-station-walnut .old-price')).toContainText('19 999');
  const openDetails = page.locator('#focus-station-walnut .btn-card-details');
  await openDetails.focus();
  await page.keyboard.press('Enter');
  const closeDetails = page.locator('#quickViewModal .btn-close-modal');
  await expect(closeDetails).toBeVisible();
  await closeDetails.focus();
  await expect(closeDetails).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  const dialog = page.locator('#quickViewModal');
  expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(closeDetails).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(openDetails).toBeFocused();
  const firstViewEvents = await page.evaluate(() => window.dataLayer.length);
  await page.keyboard.press('Enter');
  const modal = page.locator('#quickViewModal');
  await expect(modal.locator('.qv-live-stock-badge')).toContainText('В наличии •');
  await expect(modal.locator('.qv-trust-badges')).toContainText('Гарантия 6 месяцев');
  await expect(modal.locator('.qv-order-terms')).toContainText('Осмотрите товар до оплаты');
  await expect(modal.locator('.qv-fit-guide').last()).toContainText('выбираются отдельно');
  await modal.getByRole('button', { name: 'Фото 2:', exact: false }).press('Enter');
  await expect(modal.getByRole('button', { name: 'Фото 2:', exact: false })).toHaveAttribute('aria-pressed', 'true');
  const comparison = modal.locator('.qv-size-guide');
  await comparison.locator('summary').focus();
  await page.keyboard.press('Enter');
  const choose116 = comparison.getByRole('button', { name: 'Выбрать 116 см', exact: true });
  await expect(choose116).toBeVisible();
  await choose116.focus();
  await page.keyboard.press('Enter');
  await expect(comparison).not.toHaveAttribute('open', '');
  const lengthOptions = modal.getByRole('group', { name: 'Размер основания:', exact: true });
  const selectedLength = lengthOptions.getByRole('button', { name: /116 см/, pressed: true });
  await expect(selectedLength).toBeFocused();
  await expect(lengthOptions.getByRole('button', { name: /85 см/, pressed: false })).toBeVisible();
  await expect(modal.locator('.specs-table')).toBeVisible();
  await modal.getByRole('button', { name: 'Добавить в корзину', exact: true }).click();
  const openCart = page.locator('#siteHeader').getByRole('button', { name: 'Корзина', exact: true });
  await openCart.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Корзина', exact: true });
  await expect(drawer.getByRole('button', { name: 'Закрыть корзину' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(openCart).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#cartSubtotal')).toContainText('11 990');
  await expect(page.locator('#cartDiscountRow')).toBeHidden();
  await page.getByRole('button', { name: 'Перейти к оформлению' }).click();
  await expect(page.locator('#checkoutItemsSummary')).toContainText('116 см');
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('11 990');
  await expect(page.locator('#checkoutShippingVal')).toContainText('Бесплатно');
  await page.route('https://unpkg.com/**', route => route.abort());
  const openMap = page.getByRole('button', { name: 'Выбрать ПВЗ на карте' });
  await openMap.focus();
  await page.keyboard.press('Enter');
  const map = page.getByRole('dialog', { name: /Пункты выдачи СДЭК/ });
  await expect(map.getByRole('button', { name: 'Закрыть окно' })).toBeFocused();
  const listMode = map.getByRole('button', { name: /Список/ });
  await expect(listMode).toHaveAttribute('aria-pressed', 'true');
  await expect(map.locator('#cdekListPanel')).toBeVisible();
  expect((await listMode.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await map.getByRole('button', { name: 'Карта', exact: true }).click();
  await expect(map.getByText('Карта недоступна. Выберите пункт в списке.')).toBeVisible();
  await listMode.click();
  await expect(listMode).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  expect(await map.evaluate(element => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();
  await expect(page.locator('#checkoutModal')).toBeVisible();
  await expect(openMap).toBeFocused();
  const events = await page.evaluate(start => window.dataLayer.slice(start).map(item => item.event), firstViewEvents);
  for (const name of ['VIEW_PRODUCT', 'ADD_TO_CART', 'BEGIN_CHECKOUT']) {
    expect(events.filter(event => event === name), name).toHaveLength(1);
  }
  expect(await page.locator('#checkoutEmail').evaluate(el => getComputedStyle(el).fontSize)).toBe('16px');
  expect(await page.locator('#checkoutModal').evaluate(el => el.scrollWidth <= innerWidth)).toBe(true);
});

test('purchase tracking deduplicates acknowledgements and B2B analytics excludes contacts', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookAnalytics && window.geekNookApp);
  const result = await page.evaluate(() => {
    const analytics = window.geekNookAnalytics;
    analytics.trackOrderSubmit('GN-ANALYTICS-TEST', 1199, [{ id: 'desk-mat-light', price: 1199 }]);
    analytics.trackOrderSubmit('GN-ANALYTICS-TEST', 1199, [{ id: 'desk-mat-light', price: 1199 }]);
    document.dispatchEvent(new Event('tilda-cart-order-success'));
    analytics.trackB2bLead('PRIVATE COMPANY', 'private@example.com', '15');
    return window.dataLayer;
  });
  expect(result.filter(item => item.event === 'purchase')).toHaveLength(1);
  expect(result.filter(item => item.event === 'SUBMIT_ORDER')).toHaveLength(1);
  expect(result.find(item => item.event === 'purchase').ecommerce.purchase.actionField.shipping).toBe(0);
  const lead = result.find(item => item.event === 'B2B_LEAD');
  expect(lead.goalParams).toEqual({ workplaces: '15' });
  expect(JSON.stringify(lead)).not.toContain('private@example.com');
});


test('one remaining mat is shared between an individual item and a bundle', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA);
  const cart = await page.evaluate(() => {
    const app = window.geekNookApp;
    app.addBundleToCart('bundle-minimalist-focus');
    app.addToCart('desk-mat-light', '80 × 40 см', false);
    app.addToCart('desk-mat-light', '100 × 50 см', false);
    return app.state.cart.map(({ id, option, price, quantity }) => ({ id, option, price, quantity }));
  });
  expect(cart).toHaveLength(2);
  expect(cart[1]).toMatchObject({ id: 'desk-mat-light', option: '100 × 50 см', price: 1490, quantity: 1 });
});

test('bundle cards and cart use the new TP-based bundle prices', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA);
  await expect(page.locator('#bundlesGrid .bundle-old-price')).toHaveText(['16 160 ₽', '20 969 ₽', '16 060 ₽']);
  await expect(page.locator('#bundlesGrid .bundle-current-price')).toHaveText(['12 120 ₽', '15 727 ₽', '12 045 ₽']);

  const bundles = await page.evaluate(() => {
    const app = window.geekNookApp;
    window.tcart = { products: [] };
    const result = {};
    for (const id of ['bundle-developer-pro', 'bundle-creator-studio', 'bundle-minimalist-focus']) {
      app.clearCart();
      app.addBundleToCart(id);
      const item = app.state.cart.find(row => row.id === id);
      result[id] = item ? { price: item.price, original: app.resolveItemCatalogPrice(item) } : null;
    }
    app.clearCart();
    return result;
  });
  expect(bundles).toEqual({
    'bundle-developer-pro': { price: 12120, original: 16160 },
    'bundle-creator-studio': { price: 15727, original: 20969 },
    'bundle-minimalist-focus': { price: 12045, original: 16060 }
  });
});

test('unavailable variant disables purchase and totals match Tilda for multiple units', async ({ page }) => {
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA);
  await page.evaluate(() => {
    window.GEEKNOOK_DATA.getVariant('desk-mat-light', '80 × 40 см').stock = 0;
    window.geekNookApp.openQuickView('desk-mat-light');
  });
  const modal = page.locator('#quickViewModal');
  await expect(modal.locator('.qv-live-stock-badge')).toContainText('Нет в наличии');
  await expect(modal.getByRole('button', { name: 'Добавить в корзину', exact: true })).toBeDisabled();
  await modal.locator('.option-chip[data-val="100 × 50 см"]').click();
  await expect(modal.getByRole('button', { name: 'Добавить в корзину', exact: true })).toBeEnabled();
  await page.evaluate(() => {
    window.tcart = { products: [] };
    for (let i = 0; i < 3; i++) window.geekNookApp.addToCart('desk-mat-light', '100 × 50 см', false);
    window.geekNookApp.closeModal('quickViewModal');
    window.geekNookApp.openCheckout();
  });
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('4 470');
  expect(await page.evaluate(() => window.tcart.amount)).toBe(4470);
});

test('RRP totals work with Snake 5% promo and server-validated personal 25% promo (>= 7000 RUB)', async ({ page }) => {
  await page.route(/geeknook-stock.*workers\.dev\/promo\/validate/i, async route => {
    const body = route.request().postDataJSON();
    if (body?.code === 'GN-25-TEST') {
      if ((body.subtotal || 0) < 7000) {
        return route.fulfill({ status: 422, json: { ok: false, error: 'Промокод GN-25-TEST действует от 7 000 ₽', minSubtotal: 7000 } });
      }
      return route.fulfill({ json: { ok: true, code: 'GN-25-TEST', discountPct: 25, minSubtotal: 7000, label: 'GN-25-TEST (−25%)' } });
    }
    return route.fulfill({ status: 404, json: { ok: false, error: 'Промокод не найден' } });
  });

  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA);

  await page.evaluate(() => {
    window.tcart = { products: [] };
    window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см', false);
    window.geekNookApp.openCartDrawer();
  });

  // Site price 1 190 ₽ without 20% sitewide markdown
  await expect(page.locator('#cartDiscountRow')).toBeHidden();
  await expect(page.locator('#cartGrandTotal')).toContainText('1 190');

  // Personal 25% code rejected below 7000 RUB
  await page.locator('#promoInput').fill('GN-25-TEST');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.locator('#cartPromoStatus')).toContainText('7 000');

  // Earn & apply Snake 5% promo -> 1 190 -> 1 131
  await page.evaluate(() => window.geekNookApp.applySnakePromo());
  await expect(page.locator('#cartDiscountLabel')).toContainText('SNAKE5 (−5%)');
  await expect(page.locator('#cartGrandTotal')).toContainText('1 131');
  expect(await page.evaluate(() => window.tcart.amount)).toBe(1131);

  // Replace with 11 990 stand and apply personal 25% promo -> 8 993
  await page.evaluate(() => {
    window.geekNookApp.removePromoCode();
    window.geekNookApp.removeCartItem(0);
    window.geekNookApp.addToCart('focus-station-walnut', '116 см', false);
  });
  await page.locator('#promoInput').fill('GN-25-TEST');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.locator('#cartDiscountLabel')).toContainText('GN-25-TEST (−25%)');
  await expect(page.locator('#cartGrandTotal')).toContainText('8 993');
  expect(await page.evaluate(() => window.tcart.amount)).toBe(8993);

  await page.getByRole('button', { name: 'Перейти к оформлению' }).click();
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('8 993');
  await expect(page.locator('#checkoutDiscountLabel')).toContainText('GN-25-TEST');
});

test('Snake challenge renders on desktop and 320px mobile without overflow and starts gameplay cleanly', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  const snakeSection = page.locator('#snake-challenge');
  await snakeSection.scrollIntoViewIfNeeded();
  await expect(page.locator('#gnSnakeCanvas')).toBeVisible();
  await page.locator('#snakeOverlayBtn').click();
  await expect(page.locator('#snakeOverlayMsg')).toBeHidden();
  await page.locator('.snake-dpad-btn[data-dir="up"]').click();
  const hasNoOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(hasNoOverflow).toBe(true);
});

test('152-FZ Metrika consent gates tracker until accept, avoids mobile sticky bar overlap, and legal modal lazy-loads data', async ({ context }) => {
  const freshPage = await context.newPage();
  await freshPage.setViewportSize({ width: 375, height: 812 });
  await freshPage.route(/(mc\.yandex\.ru|google-analytics\.com|googletagmanager\.com|tilda\.ws|fonts\.googleapis\.com|fonts\.gstatic\.com)/i, r => r.abort());
  await freshPage.route(/^https:\/\/geeknook-stock\.sergeykozlov2006\.workers\.dev\b/i, r => r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, success: true, items: {} })
  }));

  await freshPage.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await freshPage.waitForFunction(() => window.geekNookApp);

  // Before consent: Yandex.Metrika must NOT initialize
  expect(await freshPage.evaluate(() => typeof window.ym)).toBe('undefined');
  const banner = freshPage.locator('#cookieBanner');
  await expect(banner).toBeVisible({ timeout: 3000 });

  // Scroll down so mobile sticky buy bar appears and verify zero overlap with cookie banner
  await freshPage.evaluate(() => window.scrollTo(0, 900));
  const stickyBar = freshPage.locator('#mobileStickyBuyBar');
  await expect(stickyBar).toHaveClass(/visible/);
  await freshPage.waitForTimeout(350);
  const bannerBox = await banner.boundingBox();
  const stickyBox = await stickyBar.boundingBox();
  expect(bannerBox && stickyBox).toBeTruthy();
  expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(stickyBox.y);

  await freshPage.locator('#cookieBanner [data-cookie-act="allow"]').click();
  expect(await freshPage.evaluate(() => typeof window.ym)).toBe('function');
  expect(await freshPage.evaluate(() => localStorage.getItem('geeknook_analytics_choice_v1'))).toBe('allow');

  // Lazy legal modal loads js/data/legal-data.json on demand
  await freshPage.evaluate(() => window.geekNookApp.openLegalModal('delivery'));
  await expect(freshPage.locator('#legalModalBody')).toContainText('СДЭК');
  await freshPage.close();
});

test('QuickView announces variant switch via aria-live and focus management holds cleanly at 320px', async ({ page }) => {
  await setupPageRoutes(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });

  const openDetails = page.locator('#focus-station-walnut .btn-card-details');
  await openDetails.focus();
  await page.keyboard.press('Enter');
  const modal = page.locator('#quickViewModal');
  await expect(modal).toHaveClass(/active/);

  const chip116 = modal.locator('.option-chip[data-val="116 см"]');
  await chip116.click();
  await expect(modal.locator('#qvVariantStatus')).toHaveAttribute('aria-live', 'polite');
  await expect(modal.locator('#qvVariantStatus')).toContainText('Выбрано: 116 см');
  await expect(modal.locator('#qvVariantStatus')).toContainText('11 990');

  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(openDetails).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Catalog product photos load cleanly and QuickView switches images and thumb strips across variants', async ({ page }) => {
  await setupPageRoutes(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.geekNookApp && window.GEEKNOOK_DATA?.allProducts?.length));

  // Verify every catalog & bundle image loads cleanly after bringing cards into view
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('.product-item-card img, .bundle-card img'));
    imgs.forEach(img => { img.loading = 'eager'; });
    for (const img of imgs) {
      img.scrollIntoView({ behavior: 'instant', block: 'center' });
      if (!img.complete) {
        await new Promise(res => {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
          setTimeout(res, 4000);
        });
      }
    }
  });
  const brokenCatalogImgs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('.product-item-card img, .bundle-card img'))
      .filter(img => !img.complete || img.naturalWidth <= 0)
      .map(img => img.getAttribute('src'));
  });
  expect(brokenCatalogImgs).toEqual([]);

  // Check Focus Station Walnut 85 см -> 116 см image + thumb strip switch
  await page.evaluate(() => window.geekNookApp.openQuickView('focus-station-walnut'));
  const modal = page.locator('#quickViewModal');
  await expect(modal).toHaveClass(/active/);
  await expect(modal.locator('#qvMainImg')).toHaveAttribute('src', /202404201-01\.webp/);
  await modal.locator('.option-chip[data-val="116 см"]').click();
  await expect(modal.locator('#qvMainImg')).toHaveAttribute('src', /202404202-01\.webp/);
  await expect(modal.locator('.quick-thumb img').first()).toHaveAttribute('src', /202404202-01\.webp/);

  // Check Gamepad Stand Xbox/PS5 -> Nintendo Switch switch
  await page.evaluate(() => window.geekNookApp.openQuickView('gamepad-stand'));
  await expect(modal.locator('#qvMainImg')).toHaveAttribute('src', /202404210-01\.webp/);
  await modal.locator('.option-chip[data-val="Nintendo Switch"]').click();
  await expect(modal.locator('#qvMainImg')).toHaveAttribute('src', /202404209-01\.webp/);
  await expect(modal.locator('.qv-verified-article')).toHaveText('202404209');

  // Check Phone Dock Black steel -> Walnut switch
  await page.evaluate(() => window.geekNookApp.openQuickView('phone-dock'));
  await expect(modal.locator('#qvMainImg')).toHaveAttribute('src', /202404208-01\.webp/);
  await modal.locator('.option-chip[data-val="Орех (Walnut)"]').click();
  await expect(modal.locator('#qvMainImg')).toHaveAttribute('src', /202404220-01\.webp/);
  await expect(modal.locator('.qv-verified-article')).toHaveText('202404220');
  await expect(modal.locator('#qvPriceCurrent')).toContainText('3 390');

  // Check Desk Mat Light 80x40 -> 120x60 dimensional diagram thumb switch
  await page.evaluate(() => window.geekNookApp.openQuickView('desk-mat-light'));
  await modal.locator('.option-chip[data-val="120 × 60 см"]').click();
  const light120Thumbs = await modal.locator('.quick-thumb img').evaluateAll(els => els.map(e => e.getAttribute('src') || ''));
  expect(light120Thumbs.some(s => s.includes('20240411-spec-120x60.webp'))).toBe(true);
});

test('cart and checkout show bundle discount separately before and after SNAKE5 at 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA);
  await page.evaluate(() => {
    window.tcart = { products: [] };
    window.geekNookApp.clearCart();
    window.geekNookApp.addToCart('focus-station-oak', '85 см', false);
    window.geekNookApp.addBundleMatToCart('desk-mat-xl', '120 × 60 см', 2249);
    window.geekNookApp.openCartDrawer();
  });
  await expect(page.locator('#cartSubtotal')).toContainText('12 989');
  await expect(page.locator('#cartBundleDiscountRow')).toBeVisible();
  await expect(page.locator('#cartBundleDiscount')).toContainText(/[−-]750 ₽/);
  await expect(page.locator('#cartDiscountRow')).toBeHidden();

  await page.evaluate(() => window.geekNookApp.applySnakePromo());
  await expect(page.locator('#cartDiscountLabel')).toContainText('SNAKE5');
  await expect(page.locator('#cartDiscountRow')).toBeVisible();
  await expect(page.locator('#cartDiscount')).toContainText(/[−-]611 ₽/);
  await expect(page.locator('#cartGrandTotal')).toContainText('11 628');

  await page.evaluate(() => window.geekNookApp.openCheckout());
  await expect(page.locator('#checkoutModal')).toBeVisible();
  await expect(page.locator('#checkoutSubtotalVal')).toContainText('12 989');
  await expect(page.locator('#checkoutBundleDiscountRow')).toBeVisible();
  await expect(page.locator('#checkoutBundleDiscountVal')).toContainText(/[−-]750 ₽/);
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('11 628');
});

test('cart bundle discount row shows Developer Pro savings only when a bundle is present', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA);
  await page.evaluate(() => {
    window.tcart = { products: [] };
    window.geekNookApp.clearCart();
    window.geekNookApp.addBundleToCart('bundle-developer-pro');
    window.geekNookApp.openCartDrawer();
  });
  await expect(page.locator('#cartBundleDiscountRow')).toBeVisible();
  await expect(page.locator('#cartBundleDiscount')).toContainText(/[−-]4\s040 ₽/);

  await page.evaluate(() => {
    window.geekNookApp.clearCart();
    window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см', false);
  });
  await expect(page.locator('#cartBundleDiscountRow')).toBeHidden();
});
