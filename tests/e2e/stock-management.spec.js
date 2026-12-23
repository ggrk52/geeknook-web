// @ts-check
const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { setupPageRoutes, checkZeroOverflow } = require('./test-helpers');

const WORKER_TEST_URL = 'http://127.0.0.1:18787/api/stock';
const ADMIN_SECRET = 'gn-worker-secret-2026';

async function attachRealWorkerMock(page, overrides = {}, additionalItems = {}) {
  const workerMod = await import(pathToFileURL(path.resolve(process.cwd(), 'cloudflare-worker/test-worker.mjs')).href);
  const stockDoc = workerMod.stockFixture;
  const harness = workerMod.createWorkerHarness({ STOCK_ADMIN_KEY: ADMIN_SECRET, ...overrides });

  await harness.fetch(new Request(WORKER_TEST_URL + '/admin/seed', {
    method: 'POST',
    headers: {
      Origin: 'https://geeknook.ru',
      'Content-Type': 'application/json',
      'X-Admin-Key': ADMIN_SECRET
    },
    body: JSON.stringify({
      stockDate: stockDoc.stockDate,
      snapshotHash: stockDoc.snapshotHash,
      items: { ...stockDoc.items, ...additionalItems }
    })
  }));

  await page.addInitScript((workerUrl) => {
    window.GEEKNOOK_STOCK_API_URL = workerUrl;
  }, WORKER_TEST_URL);

  await page.route('http://127.0.0.1:18787/**', async (route) => {
    const req = route.request();
    const res = await harness.fetch(new Request(req.url(), {
      method: req.method(),
      headers: req.headers(),
      body: req.postData() || undefined
    }));
    const bodyText = await res.text();
    const headersObj = {};
    res.headers.forEach((v, k) => { headersObj[k] = v; });
    await route.fulfill({ status: res.status, headers: headersObj, body: bodyText });
  });
  return harness;
}

test.describe('Live Stock Management & Cloudflare Worker Security', () => {
  test.beforeEach(async ({ page }) => {
    await setupPageRoutes(page);
  });

  test('public catalog hides real warehouse depth behind capped public view and blocks unavailable items', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GEEKNOOK_DATA?.stock);

    const publicSummary = await page.evaluate(() => {
      const api = window.GEEKNOOK_DATA.stock;
      const htmlSrc = document.documentElement.innerHTML;
      return {
        skuCount: api.getAllInventory().length,
        light80: api.getByCode('20240408'),
        light100: api.getByCode('20240410'),
        switchPad: api.getByCode('202404209'),
        iphoneWalnut: api.getByCode('202404220'),
        doubleMatStock: api.getVariantStock('desk-mat-double', '90 × 45 см'),
        magCatchStock: api.getVariantStock('magnetic-catch', ''),
        stealthKitStock: api.getVariantStock('stealth-kit', ''),
        hasAdminHashLeak: htmlSrc.includes('fea6984cbeec1cc07a77f91fd43dfc97')
      };
    });

    expect(publicSummary.skuCount).toBe(28);
    expect(publicSummary.light80).toMatchObject({ stock: 1, capped: false });
    // Large stock counts must be capped at 6 in public products-data.js
    expect(publicSummary.light100).toMatchObject({ stock: 6, capped: true });
    expect(publicSummary.switchPad).toMatchObject({ stock: 6, capped: true, price: 1990 });
    expect(publicSummary.iphoneWalnut).toMatchObject({ stock: 6, capped: true, price: 3390 });
    expect(publicSummary.doubleMatStock).toBe(0);
    expect(publicSummary.magCatchStock).toBe(0);
    expect(publicSummary.stealthKitStock).toBe(0);
    expect(publicSummary.hasAdminHashLeak).toBe(false);

    // Public navigation / footers must NOT expose links to stock.html
    await expect(page.locator('a[href*="stock.html"]')).toHaveCount(0);

    // Out-of-stock card removes 1-click buy and disables quick-add button
    const doubleCard = page.locator('#desk-mat-double');
    await expect(doubleCard.locator('.card-stock-indicator')).toHaveClass(/out-of-stock/);
    await expect(doubleCard.locator('.stock-text')).toContainText('Нет в наличии');
    await expect(page.locator('.btn-card-one-click')).toHaveCount(0);
    await expect(page.locator('#quickBuyModal')).toHaveCount(0);
    await expect(doubleCard.locator('.btn-card-quick-add')).toBeDisabled();

    // QuickView & category pages hide large stock numbers and allow >6 when capped
    await page.evaluate(() => window.geekNookApp.openQuickView('phone-dock'));
    const qv = page.locator('#quickViewModal');
    await expect(qv.locator('.qv-live-stock-badge')).toContainText('В наличии');
    await qv.locator('.option-chip[data-val="Орех (Walnut)"]').click();
    await expect(qv.locator('.qv-verified-article')).toHaveText('202404220');
    await qv.locator('.btn-close-modal').click();

    await page.goto('/kovriki-dlya-stola.html', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#desk-mat-double .btn-buy')).toBeDisabled();
    await expect(page.locator('#desk-mat-light .cat-stock-line')).toContainText('Осталось: 1 шт.');
    await page.locator('#desk-mat-light .size-btn').nth(1).click();
    await expect(page.locator('#desk-mat-light .cat-stock-line')).toContainText('В наличии');

    await page.goto('/kabel-menedzhment.html', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#magnetic-cable-catch .btn-card-buy')).toBeDisabled();
    await expect(page.locator('#stealth-cable-kit .btn-card-buy')).toBeDisabled();
  });

  test('stock sync keeps the catalog price for the current snapshot hash and accepts price and stock for a new hash', async ({ page }) => {
    let phase = 'old';
    await page.route('http://127.0.0.1:18788/stock', async route => {
      const payload = phase === 'old'
        ? { snapshotHash: '70393d1f9c89dacb', price: 12499, stock: 3 }
        : { snapshotHash: 'f0e1d2c3b4a59687', price: 13499, stock: 5 };
      await route.fulfill({
        json: {
          ok: true,
          success: true,
          mode: 'public',
          capped: true,
          snapshotHash: payload.snapshotHash,
          items: { '202404201': { code: '202404201', price: payload.price, stock: payload.stock, capped: false } }
        }
      });
    });
    await page.addInitScript((url) => {
      window.GEEKNOOK_STOCK_API_URL = url;
    }, 'http://127.0.0.1:18788/stock');

    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GEEKNOOK_DATA?.stock?.getMeta().serverConnected);
    const variant = () => page.evaluate(() => {
      const v = window.GEEKNOOK_DATA.getVariant('focus-station-walnut', '85 см');
      return { price: v.price, stock: v.stock };
    });

    // The stale price from the already-deployed snapshot must not overwrite the new TP price.
    await expect.poll(variant).toEqual({ price: 9990, stock: 3 });

    phase = 'new';
    const synced = await page.evaluate(() => window.GEEKNOOK_DATA.stock.syncWithServer());
    expect(synced?.snapshotHash).toBe('f0e1d2c3b4a59687');
    await expect.poll(variant).toEqual({ price: 13499, stock: 5 });
  });

  test('Cloudflare Worker deducts stock atomically across reloads and authenticates stock.html server-side', async ({ page }) => {
    await attachRealWorkerMock(page);
    await page.route('https://formsubmit.co/ajax/**', route => route.fulfill({ json: { success: true } }));

    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA?.stock?.getMeta().serverConnected);

    // Buy the single remaining 80x40 Light Grey mat (20240408) via cart checkout
    await page.locator('#desk-mat-light .btn-card-details').click();
    const modal = page.locator('#quickViewModal');
    await expect(modal.locator('.qv-live-stock-badge')).toContainText('Осталось: 1 шт.');
    await expect(modal.getByRole('button', { name: 'Купить в 1 клик' })).toHaveCount(0);
    await modal.getByRole('button', { name: 'Добавить в корзину', exact: true }).click();
    await expect(page.locator('#cartDrawerOverlay')).toHaveClass(/active/);
    await page.getByRole('button', { name: 'Перейти к оформлению' }).click();

    await page.locator('#checkoutName').fill('Иван Иванов');
    await page.locator('#checkoutPhone').fill('9990001122');
    await page.locator('#checkoutEmail').fill('ivan@example.com');
    await page.locator('#checkoutAddressInput').fill('MSK2181');
    await page.locator('#checkoutConsentCheckbox').check();
    await page.locator('#checkoutForm button[type="submit"]').click();

    await expect(page.locator('#successModal')).toHaveClass(/active/);

    // Bundle using 20240408 immediately disables itself after server commit
    await expect(page.locator('#bundlesGrid .bundle-card').nth(2).locator('.btn-bundle-buy')).toBeDisabled();

    // Even a fresh context / reload reading only from Worker sees 0 stock
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.geekNookApp && window.GEEKNOOK_DATA?.stock?.getMeta().serverConnected);
    await page.evaluate(() => window.geekNookApp.openQuickView('desk-mat-light'));
    await expect(modal.locator('.qv-live-stock-badge')).toContainText('Нет в наличии');
    await expect(modal.getByRole('button', { name: 'Добавить в корзину', exact: true })).toBeDisabled();

    // Open stock.html: verify zero secrets/hashes in HTML and strict server-side password check
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') {
        const loc = msg.location()?.url || '';
        const text = msg.text();
        if (/fonts\.googleapis\.com|fonts\.gstatic\.com|mc\.yandex\.ru|google-analytics\.com|googletagmanager\.com/i.test(loc)) return;
        if (text.includes('status of 401')) return; // expected negative auth check below
        errors.push(`${text}${loc ? ` (${loc})` : ''}`);
      }
    });
    page.on('pageerror', err => errors.push(`[pageerror] ${err.message}`));

    await page.goto('/stock.html', { waitUntil: 'domcontentloaded' });
    const stockPageHtml = await page.content();
    expect(stockPageHtml).not.toContain(ADMIN_SECRET);
    expect(stockPageHtml).not.toContain('STOCK_ADMIN_HASH');

    await expect(page.locator('#stockAuthGate')).toBeVisible();
    await expect(page.locator('#stockProtectedContent')).toBeHidden();

    // Wrong password rejected by Worker with 401
    await page.locator('#stockPasswordInput').fill('wrong-password');
    await page.locator('#stockAuthSubmitBtn').click();
    await expect(page.locator('#stockAuthError')).toContainText('неверный пароль');
    await expect(page.locator('#stockProtectedContent')).toBeHidden();

    // Valid password opens real un-capped inventory from Worker (437 for 20240410, 0 & 3 spent for 20240408)
    await page.locator('#stockPasswordInput').fill(ADMIN_SECRET);
    await page.locator('#stockAuthSubmitBtn').click();
    await expect(page.locator('#stockProtectedContent')).toBeVisible();

    const row20240408 = page.locator('tr[data-code="20240408"]');
    await expect(row20240408).toContainText('3 шт.');
    await expect(row20240408).toContainText('0 шт.');
    await expect(row20240408).toContainText('Нет в наличии');
    await expect(page.locator('tr[data-code="20240410"]')).toContainText('42 шт.');
    await expect(page.locator('#movementsList')).toContainText('20240408: −1 шт.');

    // Admin +1 adjustment persists via Worker
    await row20240408.locator('button[data-adj="1"]').click();
    await expect(row20240408).toContainText('1 шт.');

    const exportedCsv = await page.evaluate(() => window.geekNookStockAdmin.exportCsv());
    expect(exportedCsv.split('\n')[0]).toBe('Code;Description;Free Stock;РРЦ;Расход');
    expect(exportedCsv).toContain('20240408;Тестовый коврик;1;1499;3');

    const overflow1440 = await checkZeroOverflow(page);
    expect(overflow1440.hasOverflow).toBe(false);

    await page.setViewportSize({ width: 320, height: 640 });
    const overflow320 = await checkZeroOverflow(page);
    expect(overflow320.hasOverflow).toBe(false);

    await page.locator('#stockLogoutBtn').click();
    await expect(page.locator('#stockAuthGate')).toBeVisible();
    await expect(page.locator('#stockTableBody tr')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('Tilda checkout deducts Worker stock and opens successModal even when formsubmit.co hangs/fails', async ({ page }) => {
    await attachRealWorkerMock(page);
    await page.addInitScript(() => { window.GEEKNOOK_FORCE_TILDA = true; });
    await page.route('https://formsubmit.co/ajax/**', route => route.abort('timedout'));

    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.geekNookApp && window.geekNookTilda && window.GEEKNOOK_DATA?.stock?.getMeta().serverConnected);

    // Inject mock hidden Tilda .t706 order form matching geeknook.ru
    await page.evaluate(() => {
      window.__tildaSubmittedCount = 0;
      window.tcart = { products: [] };
      const wrap = document.createElement('div');
      wrap.className = 't706';
      wrap.style.display = 'none';
      wrap.innerHTML = `
        <form name="form3929429901">
          <input name="Name" />
          <input name="Email" type="email" />
          <input name="Phone" />
          <input name="Код ПВЗ СДЭК" />
          <textarea name="Comment"></textarea>
          <input type="radio" name="paymentsystem" value="cash" />
          <button type="submit" class="t-submit">Checkout</button>
        </form>
      `;
      wrap.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        window.__tildaSubmittedCount++;
        ev.target.dispatchEvent(new Event('tildaform:aftersuccess'));
      });
      document.body.appendChild(wrap);

      window.geekNookApp.addToCart('gamepad-stand', 'Xbox / PS5', false);
      window.geekNookApp.openCheckout();
    });

    await page.locator('#checkoutForm input[name="name"]').fill('Сергей Козлов');
    await page.locator('#checkoutForm input[name="phone"]').fill('9991112233');
    await page.locator('#checkoutForm input[name="email"]').fill('test@example.com');
    await page.locator('#checkoutForm input[name="address"]').fill('[MSK2181] Москва');
    await page.locator('#checkoutConsentCheckbox').check();
    await page.locator('#checkoutForm button[type="submit"]').click();

    await expect(page.locator('#successModal')).toHaveClass(/active/, { timeout: 8000 });
    expect(await page.evaluate(() => window.__tildaSubmittedCount)).toBe(1);

    // Confirm Worker actually deducted 202404210 by 1 unit
    const workerRes = await page.evaluate(async (url) => {
      const r = await fetch(url + '/admin/list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Key': 'gn-worker-secret-2026' },
        body: JSON.stringify({})
      });
      return r.json();
    }, WORKER_TEST_URL);
    const row = workerRes.items['202404210'];
    expect(row.orderSpent).toBe(1);
    expect(row.stock).toBe(row.initialStock - row.initialSpent - 1);
  });

  test('Tilda passes configurator SKU and quantities to the active stock webhook', async ({ page }) => {
    const secret = 'fixture-webhook-secret'.repeat(2);
    const parts = ['2024042003', '202404207', '20240403'];
    const additionalItems = Object.fromEntries(parts.map((part, index) => [part, { code: part, stock: 5, price: index === 0 ? 19999 : 2999 }]));
    const worker = await attachRealWorkerMock(page, { STOCK_WEBHOOK_MODE: 'active', STOCK_WEBHOOK_SECRET: secret }, additionalItems);
    const deliveries = [];
    await page.route('https://formsubmit.co/ajax/**', route => route.fulfill({ json: { success: true } }));
    await page.addInitScript(() => {
      window.GEEKNOOK_FORCE_TILDA = true;
      window.tcart = { products: [] };
    });
    await page.exposeFunction('deliverTildaFixture', async ({ orderNumber, payment }) => {
      const body = new URLSearchParams({ 'Номер_заказа_сайта': orderNumber, 'payment[amount]': String(payment.amount) });
      payment.products.forEach((product, index) => {
        for (const field of ['sku', 'quantity']) {
          if (product[field] !== undefined) body.set(`payment[products][${index}][${field}]`, String(product[field]));
        }
      });
      const response = await worker.fetch(new Request(`http://127.0.0.1:18787/webhooks/tilda/${secret}`, { method: 'POST', body }));
      deliveries.push({ products: payment.products, status: response.status });
    });

    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.geekNookTilda && window.GEEKNOOK_DATA?.stock?.getMeta().serverConnected);
    await page.evaluate(() => {
      const native = document.createElement('form');
      native.id = 'form3929429901';
      native.hidden = true;
      native.innerHTML = '<input name="Name"><input name="Phone"><input name="Email"><button type="submit">Send</button>';
      native.addEventListener('submit', async event => {
        event.preventDefault();
        const fields = new FormData(native);
        await window.deliverTildaFixture({
          orderNumber: fields.get('Номер заказа сайта'),
          payment: JSON.parse(fields.get('tildapayment'))
        });
        native.dispatchEvent(new Event('tildaform:aftersuccess'));
      });
      document.body.append(native);
      Object.assign(window.geekNookApp.state.config, {
        finishId: 'oak', lengthId: '85', engravingEnabled: false, selectedAddonIds: ['addon-headphones', 'addon-mat']
      });
      window.geekNookApp.addConfiguredBundleToCart();
      window.geekNookApp.addConfiguredBundleToCart();
      window.geekNookApp.openCheckout();
    });

    const checkout = page.locator('#checkoutForm');
    await checkout.locator('#checkoutName').fill('Тест Тестов');
    await checkout.locator('#checkoutPhone').fill('+79990000000');
    await checkout.locator('#checkoutEmail').fill('test@example.com');
    await checkout.locator('#checkoutAddressInput').fill('MSK2181');
    await checkout.locator('#checkoutConsentCheckbox').check();
    await checkout.locator('button[type="submit"]').click();

    await expect.poll(() => deliveries[0]?.status).toBe(200);
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].products).toMatchObject([
      { sku: '1000830014', quantity: 2 },
      { sku: 'GN-ACC-001', quantity: 2 },
      { sku: 'GN-MAT-003', quantity: 2, options: expect.arrayContaining([{ option: 'Вариант', name: 'Вариант', variant: '120 × 60 см' }]) }
    ]);
    await expect(page.locator('#successModal')).toHaveClass(/active/);
    await expect(page.locator('#successModal h2')).toHaveText('Заказ успешно оформлен!');
    const response = await worker.fetch(new Request(WORKER_TEST_URL + '/admin/list', {
      method: 'POST', headers: { 'X-Admin-Key': ADMIN_SECRET }, body: '{}'
    }));
    const { items } = await response.json();
    expect(parts.map(part => items[part].orderSpent)).toEqual([2, 2, 2]);
  });

  test('active webhook handles mixed cart sizes, replay, last-unit competition, and out-of-stock acceptance cleanly', async ({ page }) => {
    const secret = 'fixture-webhook-secret'.repeat(2);
    const additionalItems = {
      '20240410': { code: '20240410', name: 'Mat 100x50', stock: 3, price: 2499 },
      '20240408': { code: '20240408', name: 'Mat 80x40', stock: 1, price: 1499 },
      '2024042003': { code: '2024042003', name: 'Focus 85 Oak', stock: 4, price: 19999 },
      '202404207': { code: '202404207', name: 'Headphone Stand', stock: 4, price: 2999 },
      '20240403': { code: '20240403', name: 'Desk Mat XL', stock: 4, price: 2999 }
    };
    const worker = await attachRealWorkerMock(page, { STOCK_WEBHOOK_MODE: 'active', STOCK_WEBHOOK_SECRET: secret }, additionalItems);
    const deliveries = [];
    const checkPayloads = [];
    await page.route('https://formsubmit.co/ajax/**', route => route.fulfill({ json: { success: true } }));
    await page.route('http://127.0.0.1:18787/**', async (route) => {
      const req = route.request();
      if (req.method() === 'POST') {
        try {
          const parsed = JSON.parse(req.postData() || '{}');
          if (parsed.action === 'check') checkPayloads.push(parsed.items);
        } catch (_) {}
      }
      return route.fallback();
    });
    await page.addInitScript(() => {
      window.GEEKNOOK_FORCE_TILDA = true;
      window.tcart = { products: [] };
    });
    await page.exposeFunction('deliverTildaMixed', async ({ orderNumber, payment }) => {
      const payload = { 'Номер_заказа_сайта': orderNumber, payment };
      const r1 = await worker.fetch(new Request(`http://127.0.0.1:18787/webhooks/tilda/${secret}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      }));
      // Simulate duplicate Tilda webhook replay
      const r2 = await worker.fetch(new Request(`http://127.0.0.1:18787/webhooks/tilda/${secret}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      }));
      deliveries.push({ orderNumber, products: payment.products, statuses: [r1.status, r2.status] });
    });

    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.geekNookTilda && window.GEEKNOOK_DATA?.stock?.getMeta().serverConnected);
    await page.evaluate(() => {
      const native = document.createElement('form');
      native.id = 'form3929429901';
      native.hidden = true;
      native.innerHTML = '<input name="Name"><input name="Phone"><input name="Email"><button type="submit">Send</button>';
      native.addEventListener('submit', async event => {
        event.preventDefault();
        const fields = new FormData(native);
        await window.deliverTildaMixed({
          orderNumber: fields.get('Номер заказа сайта'),
          payment: JSON.parse(fields.get('tildapayment'))
        });
        native.dispatchEvent(new Event('tildaform:aftersuccess'));
      });
      document.body.append(native);

      // Mixed cart: two sizes of desk-mat-light (100x50 qty 2, 80x40 last 1 unit) + configurator (oak 85 + addon-headphones)
      window.geekNookApp.addToCart('desk-mat-light', '100 × 50 см', false);
      window.geekNookApp.addToCart('desk-mat-light', '100 × 50 см', false);
      window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см', false);
      Object.assign(window.geekNookApp.state.config, {
        finishId: 'oak', lengthId: '85', engravingEnabled: false, selectedAddonIds: ['addon-headphones']
      });
      window.geekNookApp.addConfiguredBundleToCart();
      window.geekNookApp.openCheckout();
    });

    const checkout = page.locator('#checkoutForm');
    await checkout.locator('#checkoutName').fill('Тест Склад');
    await checkout.locator('#checkoutPhone').fill('+79990000000');
    await checkout.locator('#checkoutEmail').fill('stock-test@example.com');
    await checkout.locator('#checkoutAddressInput').fill('MSK2181');
    await checkout.locator('#checkoutConsentCheckbox').check();
    await checkout.locator('button[type="submit"]').click();

    await expect(page.locator('#successModal')).toHaveClass(/active/);
    await expect(page.locator('#successModal h2')).toHaveText('Заказ успешно оформлен!');
    expect(deliveries[0].statuses).toEqual([200, 200]);
    expect(deliveries[0].products).toEqual(expect.arrayContaining([
      expect.objectContaining({ sku: 'GN-MAT-001-M', quantity: 2 }),
      expect.objectContaining({ sku: 'GN-MAT-001-S', quantity: 1 }),
      expect.objectContaining({ sku: '1000830014', quantity: 1 }),
      expect.objectContaining({ sku: 'GN-ACC-001', quantity: 1 })
    ]));
    expect(checkPayloads.at(-1)).toEqual(expect.arrayContaining([
      { code: '20240410', quantity: 2 },
      { code: '20240408', quantity: 1 },
      { code: '2024042003', quantity: 1 },
      { code: '202404207', quantity: 1 }
    ]));

    // Competing webhook order for already-sold-out 20240408 fails atomically with 409 shortage & records review
    const competeRes = await worker.fetch(new Request(`http://127.0.0.1:18787/webhooks/tilda/${secret}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        'Номер_заказа_сайта': 'GN-COMPETE-1',
        payment: { amount: '1499' },
        products: [{ sku: 'GN-MAT-001-S', quantity: 1 }]
      })
    }));
    expect(competeRes.status).toBe(409);

    // Separate test: Tilda accepts order via UI while Worker rejects shortage -> UI must show pending ("Заказ получен"), NOT confirmed
    await worker.fetch(new Request(WORKER_TEST_URL + '/admin/adjust', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_SECRET },
      body: JSON.stringify({ code: '2024042003', delta: -10 })
    }));
    await page.evaluate(() => {
      window.geekNookApp.closeModal('successModal');
      // Force UI cart bypass via state so Tilda submits an already exhausted item
      window.geekNookApp.state.cart = [{ cartKey: 'focus-station-oak_85 см', id: 'focus-station-oak', title: 'Focus Station Oak', option: '85 см', price: 19999, quantity: 1 }];
      window.GEEKNOOK_DATA.getVariant('focus-station-oak', '85 см').stock = 1;
      window.geekNookApp.openCheckout();
    });
    // Stub check -> ok so Tilda fires, while webhook rejects 409 shortage inside deliverTildaMixed
    await page.route('http://127.0.0.1:18787/**', async (route) => {
      const body = route.request().postData() || '';
      if (body.includes('"action":"check"')) {
        return route.fulfill({ json: { ok: true, items: {} } });
      }
      return route.fallback();
    });
    await checkout.locator('#checkoutName').fill('Тест Дефицит');
    await checkout.locator('#checkoutPhone').fill('+79990000001');
    await checkout.locator('#checkoutEmail').fill('shortage@example.com');
    await checkout.locator('#checkoutAddressInput').fill('MSK2181');
    await checkout.locator('#checkoutConsentCheckbox').check();
    await page.waitForTimeout(450);
    await checkout.locator('button[type="submit"]').click();

    await expect(page.locator('#successModal')).toHaveClass(/active/);
    await expect(page.locator('#successModal h2')).toHaveText('Заказ получен');
    expect(deliveries[1].statuses[0]).toBe(409);

    const adminState = await (await worker.fetch(new Request(WORKER_TEST_URL + '/admin/list', {
      method: 'POST', headers: { 'X-Admin-Key': ADMIN_SECRET }, body: '{}'
    }))).json();
    expect(adminState.items['20240408'].stock).toBe(0);
    expect(adminState.items['20240410'].stock).toBe(1);
    expect(adminState.unresolvedOrders).toEqual(expect.arrayContaining([
      expect.objectContaining({ orderNumber: 'GN-COMPETE-1', reason: 'shortage' }),
      expect.objectContaining({ orderNumber: deliveries[1].orderNumber, reason: 'shortage' })
    ]));
  });

  test('stock.html CSV import shows preview, rejects invalid CSV atomically, enforces revision conflict, and restores accounting for post-import orders', async ({ page }) => {
    const worker = await attachRealWorkerMock(page);
    await page.goto('/stock.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#stockPasswordInput').fill(ADMIN_SECRET);
    await page.locator('#stockAuthSubmitBtn').click();
    await expect(page.locator('#stockProtectedContent')).toBeVisible();

    // 1. Invalid CSV rejected atomically without mutating server stock
    await page.locator('#csvUploadInput').setInputFiles({
      name: 'bad.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Code;Description;Free Stock;РРЦ\n20240410;Big Mat;-5;2499', 'utf8')
    });
    await expect(page.locator('#stockToast')).toContainText('Ошибка загрузки');
    await expect(page.locator('tr[data-code="20240410"]')).toContainText('42 шт.');

    // 2. Valid CSV shows preview dialog, imports new quantities, then a post-import order + restore_import
    const confirmMessages = [];
    page.on('dialog', async dialog => {
      confirmMessages.push(dialog.message());
      await dialog.accept();
    });

    await page.locator('#csvUploadInput').setInputFiles({
      name: 'next.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Code;Description;Free Stock;РРЦ\n20240408;Тестовый коврик;1;1499\n20240410;Тестовый большой коврик;50;2599\n202404210;Тестовый держатель;9;2999', 'utf8')
    });
    await expect(page.locator('#stockToast')).toContainText('Загружено на сервер позиций: 3');
    expect(confirmMessages[0]).toContain('Строк: 3');
    expect(confirmMessages[0]).toContain('20240410: 42 → 50 шт.');
    await expect(page.locator('tr[data-code="20240410"]')).toContainText('50 шт.');

    // Post-import commit deducts 2 units of 20240410
    const orderRes = await worker.fetch(new Request(WORKER_TEST_URL + '/commit', {
      method: 'POST',
      headers: { Origin: 'https://geeknook.ru', 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderNumber: 'GN-POST-IMP-1', items: [{ code: '20240410', quantity: 2 }] })
    }));
    expect(orderRes.status).toBe(200);

    // Refresh admin table & test revision conflict (409) when attempting restore with stale revision
    const staleRevRes = await worker.fetch(new Request(WORKER_TEST_URL + '/admin/restore_import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': ADMIN_SECRET },
      body: JSON.stringify({ action: 'restore_import', expectedRevision: 0 })
    }));
    expect(staleRevRes.status).toBe(409);

    await page.getByRole('button', { name: 'Обновить' }).click();
    await expect(page.locator('tr[data-code="20240410"]')).toContainText('48 шт.');

    // Restore via UI button -> accounts for post-import 2-unit deduction (42 - 2 = 40)
    await page.locator('#restoreImport').click();
    await expect(page.locator('#stockToast')).toContainText('Предыдущий прайс восстановлен');
    await expect(page.locator('tr[data-code="20240410"]')).toContainText('40 шт.');
  });
});
