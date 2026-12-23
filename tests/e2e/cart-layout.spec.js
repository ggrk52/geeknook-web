// @ts-check
const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');

const VIEWPORTS = [[320, 568], [390, 650], [844, 390], [1440, 900]];
const finishDrawerAnimations = (page) => page.evaluate(() => Promise.all(
  document.querySelector('.cart-drawer').getAnimations().map((a) => a.finished.catch(() => {}))
));

async function openSnakeCart(page) {
  await setupPageRoutes(page);
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA?.allProducts);
  await page.evaluate(() => {
    const app = window.geekNookApp;
    app.clearCart();
    app.addToCart('focus-station-oak', '85 см', false);
    app.openCartDrawer();
  });
  await expect(page.locator('#cartDrawerOverlay')).toHaveClass(/active/);
  await expect(page.locator('.cart-drawer .cart-item-row')).toHaveCount(1);
  await finishDrawerAnimations(page);
  await page.evaluate(() => window.geekNookApp.applySnakePromo());
  await expect(page.locator('#cartDiscountLabel')).toContainText('SNAKE5');
  await expect(page.locator('#cartGrandTotal')).toContainText(/9\s?491/);
  await finishDrawerAnimations(page);
}

const measure = (page) => page.evaluate(() => {
  const rect = (s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const drawer = document.querySelector('.cart-drawer');
  const offenders = [...drawer.querySelectorAll('*')].filter((el) => {
    const st = getComputedStyle(el), r = el.getBoundingClientRect();
    return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0' && r.width > 0 && r.height > 0
      && (r.right > innerWidth + 0.5 || r.left < -0.5);
  }).length;
  return { body: rect('#cartScrollableBody'), first: rect('.cart-drawer .cart-item-row'),
    checkout: rect('.cart-drawer .btn-checkout'), total: rect('#cartGrandTotal'), footer: rect('.cart-footer'),
    drawer: rect('.cart-drawer'), docW: document.documentElement.scrollWidth,
    drawerW: drawer.scrollWidth, drawerClientW: drawer.clientWidth, offenders };
});

for (const [width, height] of VIEWPORTS) {
  test(`SNAKE5 drawer fits ${width}x${height} and removes promo`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSnakeCart(page);
    const m = await measure(page);
    const inside = (r) => {
      expect(r.left).toBeGreaterThanOrEqual(-0.5);
      expect(r.right).toBeLessThanOrEqual(width + 0.5);
      expect(r.top).toBeGreaterThanOrEqual(-0.5);
      expect(r.bottom).toBeLessThanOrEqual(height + 0.5);
    };
    expect(m.body.height).toBeGreaterThan(height / 2);
    expect(m.first.top).toBeGreaterThanOrEqual(m.body.top - 0.5);
    expect(m.first.bottom).toBeLessThanOrEqual(Math.min(m.body.bottom, height) + 0.5);
    inside(m.first);
    inside(m.checkout);
    inside(m.drawer);
    expect(m.docW).toBeLessThanOrEqual(width + 0.5);
    expect(m.drawerW).toBeLessThanOrEqual(m.drawerClientW + 1);
    expect(m.offenders).toBe(0);
    if (width <= 480) {
      expect(m.footer.height).toBeLessThanOrEqual(72.5);
      await expect(page.locator('.cart-checkout-short')).toBeVisible();
      await expect(page.locator('.cart-checkout-full')).toBeHidden();
      const rowDelta = Math.abs((m.checkout.top + m.checkout.bottom - m.total.top - m.total.bottom) / 2);
      expect(rowDelta).toBeLessThanOrEqual(12);
    }
    await page.locator('.cart-drawer .promo-remove-btn:visible').click();
    await expect(page.locator('#cartDiscountRow')).toBeHidden();
    await expect(page.locator('#cartGrandTotal')).toContainText(/9\s?990/);
    await expect(page.locator('#cartSubtotal')).toContainText(/9\s?990/);
    await expect(page.locator('#promoInput')).toHaveValue('');
    expect(await page.evaluate(() => localStorage.getItem('geeknook_promo'))).toBeNull();
    await expect(page.locator('.cart-drawer .cart-item-row')).toHaveCount(1);
  });
}
