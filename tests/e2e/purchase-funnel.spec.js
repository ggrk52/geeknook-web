const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');

test.beforeEach(async ({ page }) => {
  await setupPageRoutes(page);
  await page.addInitScript(() => { window.GEEKNOOK_FORCE_TILDA = true; });
});

test('Focus Station selection and checkout emit each funnel event once on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#focus-station-walnut .price-current')).toContainText('19 999');
  await expect(page.locator('#focus-station-walnut .old-price')).toHaveCount(0);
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
  await expect(page.locator('#cartSubtotal')).toContainText('24 999');
  await expect(page.locator('#cartDiscountRow')).toBeHidden();
  await page.getByRole('button', { name: 'Перейти к оформлению' }).click();
  await expect(page.locator('#checkoutItemsSummary')).toContainText('116 см');
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('24 999');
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
  expect(cart[1]).toMatchObject({ id: 'desk-mat-light', option: '100 × 50 см', price: 2499, quantity: 1 });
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
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('7 497');
  expect(await page.evaluate(() => window.tcart.amount)).toBe(7497);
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

  // Clean RRP 1 499 ₽ without 20% sitewide markdown
  await expect(page.locator('#cartDiscountRow')).toBeHidden();
  await expect(page.locator('#cartGrandTotal')).toContainText('1 499');

  // Personal 25% code rejected below 7000 RUB
  await page.locator('#promoInput').fill('GN-25-TEST');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.locator('#cartPromoStatus')).toContainText('7 000');

  // Earn & apply Snake 5% promo -> 1 499 -> 1 424
  await page.evaluate(() => window.geekNookApp.applySnakePromo());
  await expect(page.locator('#cartDiscountLabel')).toContainText('SNAKE5 (−5%)');
  await expect(page.locator('#cartGrandTotal')).toContainText('1 424');
  expect(await page.evaluate(() => window.tcart.amount)).toBe(1424);

  // Replace with 24 999 stand and apply personal 25% promo -> 18 749
  await page.evaluate(() => {
    window.geekNookApp.removePromoCode();
    window.geekNookApp.removeCartItem(0);
    window.geekNookApp.addToCart('focus-station-walnut', '116 см', false);
  });
  await page.locator('#promoInput').fill('GN-25-TEST');
  await page.getByRole('button', { name: 'Применить', exact: true }).click();
  await expect(page.locator('#cartDiscountLabel')).toContainText('GN-25-TEST (−25%)');
  await expect(page.locator('#cartGrandTotal')).toContainText('18 749');
  expect(await page.evaluate(() => window.tcart.amount)).toBe(18749);

  await page.getByRole('button', { name: 'Перейти к оформлению' }).click();
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('18 749');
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
  await expect(modal.locator('#qvVariantStatus')).toContainText('24 999');

  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(openDetails).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
