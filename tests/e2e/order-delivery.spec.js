const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');

test.beforeEach(async ({ page }) => {
  await setupPageRoutes(page);
});

test('order delivery requires an acknowledgement and records metadata only after success', async ({ page }) => {
  let succeed = false;
  await page.route('https://formsubmit.co/ajax/**', route => route.fulfill({
    status: succeed ? 200 : 503,
    contentType: 'application/json',
    body: JSON.stringify({ success: succeed })
  }));
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  const submit = () => page.evaluate(async () => {
    try {
      await window.geekNookApp.dispatchUnifiedOrder({ type: 'quick_buy', order_number: 'TEST-123', name: 'Test', phone: '+79990000000', product_id: 'focus-station-oak', product_title: 'Test', price: 100 });
      return true;
    } catch (_) { return false; }
  });
  expect(await submit()).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('geeknook_orders_history'))).toBeNull();
  succeed = true;
  expect(await submit()).toBe(true);
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem('geeknook_orders_history')));
  expect(history[0].order_number).toBe('TEST-123');
  expect(history[0]).not.toHaveProperty('phone');
});

test('B2B form retains the entered data when the API is unavailable', async ({ page }) => {
  await page.route('**/api/b2b-lead.php', route => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/b2b.html', { waitUntil: 'domcontentloaded' });
  await page.locator('#b2bLandingCompany').fill('Тестовая компания');
  await page.locator('#b2bLandingEmail').fill('test@example.com');
  await page.locator('#b2bLandingContact').fill('Тест');
  await page.locator('#b2bLandingPhone').fill('+79990000000');
  await page.locator('#b2bLandingLeadForm').evaluate(form => form.requestSubmit());
  await expect(page.getByText('Не удалось отправить заявку.', { exact: false })).toBeVisible();
  await expect(page.locator('#b2bLandingCompany')).toHaveValue('Тестовая компания');
  expect(await page.evaluate(() => localStorage.getItem('geeknook_b2b_leads'))).toBeNull();
});

test('Tilda B2B bridge submits once and waits for confirmation', async ({ page }) => {
  await page.addInitScript(() => { window.GEEKNOOK_FORCE_TILDA = true; });
  await page.goto('/b2b.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    const native = document.createElement('form');
    native.id = 'form4749392701';
    native.innerHTML = '<input name="Email"><input name="Name"><input name="Phone"><textarea name="Comments"></textarea><div class="js-successbox" style="display:none"></div><button type="submit">Send</button>';
    native.addEventListener('submit', e => { e.preventDefault(); window.testTildaSubmissions = (window.testTildaSubmissions || 0) + 1; setTimeout(() => { native.querySelector('.js-successbox').style.display = 'block'; }, 100); });
    document.body.append(native);
  });
  await page.locator('#b2bLandingCompany').fill('Тестовая компания');
  await page.locator('#b2bLandingContact').fill('Тест');
  await page.locator('#b2bLandingEmail').fill('test@example.com');
  await page.locator('#b2bLandingPhone').fill('+79990000000');
  await page.locator('#b2bLandingLeadForm').evaluate(form => form.requestSubmit());
  await expect(page.getByText('Заявка отправлена. Мы свяжемся с вами.')).toBeVisible();
  expect(await page.evaluate(() => window.testTildaSubmissions)).toBe(1);
  expect(await page.locator('#form4749392701 [name="Comments"]').inputValue()).toContain('Тестовая компания');
});

test('Tilda cart checkout does not report success when order delivery fails', async ({ page }) => {
  await page.addInitScript(() => { window.GEEKNOOK_FORCE_TILDA = true; });
  await page.route('https://formsubmit.co/ajax/**', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"success":false}' }));
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    window.geekNookApp.addToCart('focus-station-oak', '85 см', false);
    window.geekNookApp.openCheckout();
  });
  await page.locator('#checkoutName').fill('Тест Тестов');
  await page.locator('#checkoutPhone').fill('+79990000000');
  await page.locator('#checkoutEmail').fill('test@example.com');
  await page.locator('#checkoutAddressInput').fill('MSK2181');
  await page.locator('#checkoutConsentCheckbox').check();
  await page.locator('#checkoutForm button[type="submit"]').click();
  await expect(page.getByText('Не удалось отправить заказ.', { exact: false })).toBeVisible();
  await expect(page.locator('#successModal')).not.toHaveClass(/active/);
  await expect(page.locator('#checkoutName')).toHaveValue('Тест Тестов');
});

test('main catalog checkout sends mat details to Tilda and the email fallback', async ({ page }) => {
  const fallbackOrders = [];
  await page.route('https://formsubmit.co/ajax/**', async route => {
    fallbackOrders.push(route.request().postDataJSON());
    await route.fulfill({ json: { success: true } });
  });
  await page.addInitScript(() => {
    window.GEEKNOOK_FORCE_TILDA = true;
    window.tcart = { products: [] };
  });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    const nativeForm = document.createElement('form');
    nativeForm.name = 'form3929429901';
    nativeForm.hidden = true;
    nativeForm.innerHTML = '<input name="Name"><input name="Email" type="email"><input name="Phone"><textarea name="Comment"></textarea><input name="Код ПВЗ СДЭК" value="MSK2181"><button type="submit">Send</button>';
    nativeForm.addEventListener('submit', event => {
      event.preventDefault();
      window.testTildaOrders ??= [];
      window.testTildaOrders.push(Object.fromEntries(new FormData(nativeForm)));
      nativeForm.dispatchEvent(new Event('tildaform:aftersuccess'));
    });
    document.body.append(nativeForm);
  });

  await page.locator('#desk-mat-light .btn-card-details').click();
  await page.locator('#quickViewModal').getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.locator('#siteHeader').getByRole('button', { name: 'Корзина', exact: true }).click();
  await page.getByRole('button', { name: 'Перейти к оформлению' }).click();
  await expect(page.locator('#checkoutItemsSummary')).toContainText('Desk Mat Light');
  const checkout = page.locator('#checkoutForm');
  const submit = checkout.getByRole('button', { name: 'Подтвердить заказ' });
  const name = checkout.getByLabel('Имя и фамилия получателя', { exact: false });
  await checkout.locator('#checkoutConsentCheckbox').check();
  await name.fill('Тест');
  await submit.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription(/имя и фамилию/i);
  await name.fill('Тест Тестов');
  await checkout.locator('#checkoutEmail').fill('test@example.com');
  await checkout.locator('#checkoutPhone').fill('+79990000000');
  await submit.click();
  const address = checkout.getByLabel('Пункт выдачи СДЭК', { exact: false });
  await expect(address).toBeFocused();
  await expect(address).toHaveAccessibleDescription(/выберите пункт/i);
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('');
  expect(await page.evaluate(() => window.testTildaOrders?.length || 0)).toBe(0);
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('1 499');
  await expect(page.locator('#checkoutShippingVal')).toContainText('Бесплатно');
  const pickupPoint = { code: 'MSK2181', city: 'Москва', address: 'Тестовый пункт карты' };
  const estimate = page.locator('#checkoutPvzBadgeCalc');
  await page.route('**/api/cdek-calc.php?*', route => route.fulfill({
    json: { success: true, delivery_sum: 500, period_min: 'неизвестно', period_max: 7 }
  }), { times: 1 });
  await page.evaluate(point => window.geekNookApp.applySelectedPvz(point), pickupPoint);
  await expect(estimate).toContainText('Предварительная оценка доставки');

  await page.route('**/api/cdek-calc.php?*', route => route.fulfill({
    json: { success: true, delivery_sum: 0, period_min: 5, period_max: 5 }
  }), { times: 1 });
  await page.evaluate(point => window.geekNookApp.applySelectedPvz(point), pickupPoint);
  await expect(estimate).toHaveText('Срок доставки СДЭК: 5 раб. дн. (доставка бесплатно)');

  const quoteStarted = page.waitForRequest(/\/api\/cdek-calc\.php/);
  let deliverQuote;
  const quotePending = new Promise(resolve => { deliverQuote = resolve; });
  await page.route('**/api/cdek-calc.php?*', async route => {
    await quotePending;
    await route.fulfill({ json: { success: true, delivery_sum: 500, period_min: 7, period_max: 7 } });
  });
  await page.evaluate(point => window.geekNookApp.applySelectedPvz(point), pickupPoint);
  await quoteStarted;
  await expect(page.locator('#checkoutPvzBadge')).toBeVisible();
  await page.locator('#checkoutAddressInput').fill('MSK2499 ТЕСТ НЕ ОТПРАВЛЯТЬ');
  await expect(page.locator('#checkoutPvzBadge')).toBeHidden();
  const deliveryAfterEdit = await page.evaluate(() => ({
    point: window.geekNookApp.state.selectedPvz,
    days: window.geekNookApp.state.cdekDelivery.daysText
  }));
  expect(deliveryAfterEdit).toEqual({ point: null, days: '' });
  deliverQuote();
  await expect(address).not.toHaveAttribute('aria-invalid', 'true');
  await expect(address).toHaveAccessibleDescription('');
  await submit.click();

  await expect(page.locator('#successModal')).toHaveClass(/active/);
  const tildaOrders = await page.evaluate(() => window.testTildaOrders);
  expect(tildaOrders).toHaveLength(1);
  expect(tildaOrders[0]).toMatchObject({ Email: 'test@example.com', 'Код ПВЗ СДЭК': 'MSK2499' });
  expect(tildaOrders[0]['Пункт выдачи полностью']).toBe('MSK2499 ТЕСТ НЕ ОТПРАВЛЯТЬ');
  expect(tildaOrders[0]['Стоимость доставки']).toBe('0 ₽ (бесплатно)');
  expect(JSON.parse(tildaOrders[0].tildapayment).amount).toBe(1499);
  expect(JSON.parse(tildaOrders[0].tildapayment).products[0]).toMatchObject({
    name: expect.stringContaining('Desk Mat Light'), quantity: 1
  });
  expect(fallbackOrders).toHaveLength(1);
  expect(fallbackOrders[0]['Товары']).toContain('Desk Mat Light');
  const orderNumber = fallbackOrders[0]['Заказ'].match(/GN-\d+/)?.[0];
  expect(orderNumber).toBeTruthy();
  expect(tildaOrders[0]['Номер заказа сайта']).toBe(orderNumber);
  expect(fallbackOrders[0]['Сумма платежа']).toBe('1499 RUB');
  expect(fallbackOrders[0]['Код_ПВЗ_СДЭК']).toContain('ТЕСТ НЕ ОТПРАВЛЯТЬ');
  await expect(page.locator('#successOrderDetails')).toContainText(orderNumber);
});

test('accepted Tilda order survives a reload while waiting for stock without sending the order twice', async ({ page }) => {
  let confirmed = false;
  let backupCount = 0;
  let receiptLookups = 0;
  await page.route('https://formsubmit.co/ajax/**', route => {
    backupCount++;
    return route.fulfill({ json: { success: true } });
  });
  await page.route(/geeknook-stock.*workers\.dev/, route => {
    const body = route.request().postDataJSON();
    if (body?.action !== 'commit') return route.fulfill({ json: { ok: true, items: {} } });
    if (!body.items) receiptLookups++;
    return confirmed
      ? route.fulfill({ json: { ok: true, alreadyCommitted: true, items: {} } })
      : route.fulfill({ status: 409, json: { ok: false, pending: true } });
  });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  const submit = () => page.evaluate(async () => {
    const receipt = await window.geekNookApp.dispatchUnifiedOrder({
      type: 'quick_buy', order_number: 'GN-1C-TEST12345', product_id: 'focus-station-oak',
      product_option: '85 см', price: 15999, tildaDispatched: true
    });
    window.geekNookApp.displayStockStatus(receipt);
    return receipt.stockStatus;
  });
  expect(await submit()).toBe('pending');
  expect(await submit()).toBe('pending');
  await expect(page.locator('#successModal h2')).toHaveText('Заказ получен');
  confirmed = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.geekNookApp.openCartDrawer());
  await expect(page.locator('#cartOrderReceipts')).toContainText('GN-1C-TEST12345 · Наличие подтверждено');
  expect(backupCount).toBe(1);
  expect(receiptLookups).toBe(1);
});

test('Tilda cart timeout checks the original order without sending it again', async ({ page }) => {
  let confirmed = false;
  let backupCount = 0;
  const checkedOrders = [];
  await page.clock.install();
  await page.route('https://formsubmit.co/ajax/**', route => {
    backupCount++;
    return route.fulfill({ json: { success: true } });
  });
  await page.route(/geeknook-stock.*workers\.dev/, route => {
    const body = route.request().postDataJSON();
    if (body?.action !== 'commit') return route.fulfill({ json: { ok: true, items: {} } });
    if (!body.items) checkedOrders.push(body.orderNumber);
    return confirmed
      ? route.fulfill({ json: { ok: true, alreadyCommitted: true, items: {} } })
      : route.fulfill({ status: 409, json: { ok: false, pending: true } });
  });
  await page.addInitScript(() => {
    window.GEEKNOOK_FORCE_TILDA = true;
    window.tcart = { products: [] };
  });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookTilda && window.geekNookApp);
  await page.evaluate(() => {
    const native = document.createElement('form');
    native.id = 'form3929429901';
    native.hidden = true;
    native.innerHTML = '<input name="Name"><input name="Phone"><input name="Email"><button type="submit">Send</button>';
    native.addEventListener('submit', event => {
      event.preventDefault();
      window.testTildaOrderNumbers ??= [];
      window.testTildaOrderNumbers.push(new FormData(native).get('Номер заказа сайта'));
    });
    document.body.append(native);
  });

  await page.evaluate(() => {
    window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см');
    window.geekNookApp.openCheckout();
  });
  const form = page.locator('#checkoutForm');
  await form.locator('#checkoutName').fill('Тест Тестов');
  await form.locator('#checkoutPhone').fill('+79990000000');
  await form.locator('#checkoutEmail').fill('test@example.com');
  await form.locator('#checkoutAddressInput').fill('MSK2181');
  await form.locator('#checkoutConsentCheckbox').check();
  const submit = form.locator('button[type="submit"]');

  await submit.click();
  const orders = () => page.evaluate(() => window.testTildaOrderNumbers || []);
  await expect.poll(orders).toHaveLength(1);
  const [orderNumber] = await orders();
  expect(orderNumber).toMatch(/^GN-/);
  await page.clock.fastForward(12_100);
  await expect(submit).toBeEnabled();
  expect(checkedOrders).toEqual([orderNumber]);
  expect(backupCount).toBe(0);
  await expect(page.locator('#successModal')).not.toHaveClass(/active/);

  await submit.click();
  await expect.poll(() => checkedOrders).toEqual([orderNumber, orderNumber]);
  await expect(submit).toBeEnabled();
  expect(await orders()).toEqual([orderNumber]);
  expect(backupCount).toBe(0);

  confirmed = true;
  await submit.click();
  await expect(page.locator('#successModal')).toHaveClass(/active/);
  await expect.poll(() => backupCount).toBe(1);
  expect(await orders()).toEqual([orderNumber]);
  expect(checkedOrders).toEqual([orderNumber, orderNumber, orderNumber]);
});

test('main catalog checkout sends promo in tildapayment and [ПРОМОКОД: ...] comment, clears stale promo on removal, and restores saved promo without PROMOS error', async ({ page }) => {
  await page.clock.install();
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  const fallbackOrders = [];
  await page.route('https://formsubmit.co/ajax/**', async route => {
    fallbackOrders.push(route.request().postDataJSON());
    await route.fulfill({ json: { success: true } });
  });
  await page.route(/geeknook-stock.*workers\.dev\/promo\/validate/i, route => route.fulfill({
    json: { ok: true, code: 'GN-25-TEST', discountPct: 25, minSubtotal: 7000, label: 'GN-25-TEST (−25%)' }
  }));

  await page.addInitScript(() => {
    window.GEEKNOOK_FORCE_TILDA = true;
    window.tcart = { products: [] };
    localStorage.setItem('geeknook_promo', 'gn-25-test');
    localStorage.setItem('geeknook_promo_meta', JSON.stringify({ code: 'gn-25-test', discount: '25', minSubtotal: 7000 }));
  });

  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.geekNookTilda);

  // Inject Tilda cart form + promo box host to exercise saved promo restoration in setupTildaPromoCodeBox
  await page.evaluate(() => {
    window.tildaForm = {
      tildapayment: { promo_code: 'OLD-STALE' },
      addPaymentInfoToForm: () => {}
    };

    const t706 = document.createElement('div');
    t706.className = 't706';
    t706.hidden = true;
    t706.innerHTML = `
      <div class="t706__cartwin-bottom"></div>
      <form name="form3929429901" class="t706__orderform">
        <input name="Name" />
        <input name="Email" type="email" />
        <input name="Phone" />
        <textarea name="Comment"></textarea>
        <textarea name="comments"></textarea>
        <input name="Код ПВЗ СДЭК" value="MSK2181" />
        <input type="hidden" name="tildapayment" class="js-tilda-payment" value='{"promo_code":"OLD-STALE"}' />
        <button type="submit">Send</button>
      </form>
    `;
    const nativeForm = t706.querySelector('form');
    nativeForm.addEventListener('submit', event => {
      event.preventDefault();
      window.testTildaOrders ??= [];
      window.testTildaOrders.push(Object.fromEntries(new FormData(nativeForm)));
      nativeForm.dispatchEvent(new Event('tildaform:aftersuccess'));
    });
    document.body.append(t706);
  });

  // Verify saved promo restoration normalizes code/discount and updates Tilda order comment without ReferenceError
  await expect(page.locator('.t706-promo-applied-text')).toHaveText('✓ GN-25-TEST (-25%)', { timeout: 3000 });
  await expect(page.locator('.t706__orderform textarea[name="comments"]')).toHaveValue('[ПРОМОКОД: GN-25-TEST (-25%)]');
  expect(pageErrors).toEqual([]);

  // 1) Main checkout with applied promo GN-25-TEST on item >= 7000 RUB (19 999 -> 14 999)
  await page.evaluate(async () => {
    window.geekNookApp.addToCart('focus-station-walnut', '85 см', false);
    await window.geekNookApp.applyPromoCode('GN-25-TEST');
    window.geekNookApp.openCheckout();
  });

  const checkout = page.locator('#checkoutForm');
  await checkout.locator('input[name="name"]').fill('Иван Петров');
  await checkout.locator('#checkoutPhone').fill('+79991112233');
  await checkout.locator('#checkoutEmail').fill('promo-test@example.com');
  await checkout.locator('#checkoutAddressInput').fill('[MSK2181] Москва');
  await checkout.locator('#checkoutConsentCheckbox').check();
  await checkout.getByRole('button', { name: 'Подтвердить заказ' }).click();

  await expect(page.locator('#successModal')).toHaveClass(/active/);

  const firstState = await page.evaluate(() => ({
    order: window.testTildaOrders[0],
    formPromo: window.tildaForm.tildapayment.promo_code
  }));
  const firstPayment = JSON.parse(firstState.order.tildapayment);
  expect(firstPayment.amount).toBe(14999);
  expect(firstPayment.original_amount).toBe(19999);
  expect(firstPayment.discount_amount).toBe(5000);
  expect(firstPayment.promo_code).toBe('GN-25-TEST');
  expect(firstState.formPromo).toBe('GN-25-TEST');
  expect(firstState.order['Цена без скидки']).toBe('19 999 ₽');
  expect(firstState.order['Цена со скидкой']).toBe('14 999 ₽');
  expect(firstState.order['Скидка']).toContain('5 000 ₽');
  expect(firstState.order['Промокод']).toBe('GN-25-TEST (-25%)');
  expect(firstState.order.Comment).toContain('[MSK2181] Москва');
  expect(firstState.order.Comment).toContain('[ПРОМОКОД: GN-25-TEST (-25%)]');
  expect(firstState.order.Comment).not.toContain('Промокод: GN-25-TEST');
  expect(fallbackOrders[0]['Цена без скидки']).toBe('19999 RUB');
  expect(fallbackOrders[0]['Цена со скидкой']).toBe('14999 RUB');
  expect(fallbackOrders[0]['Скидка']).toContain('-5000 RUB');
  expect(fallbackOrders[0]['Промокод']).toBe('GN-25-TEST (−25%)');
  expect(fallbackOrders[0]['Товары']).toContain('14999 ₽ со скидкой');
  expect(fallbackOrders[0]['Товары']).toContain('без скидки: 19999 ₽');
  expect(fallbackOrders[0]['Сумма платежа']).toBe('14999 RUB');

  // Let the checkout's duplicate-submit debounce expire before starting a new order.
  await page.clock.runFor(400);
  await page.evaluate(() => {
    window.geekNookApp.closeModal('successModal');
    window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см', false);
    window.geekNookApp.removePromoCode();
    window.geekNookApp.openCheckout();
  });

  await checkout.locator('input[name="name"]').fill('Иван Петров');
  await checkout.locator('#checkoutPhone').fill('+79991112233');
  await checkout.locator('#checkoutEmail').fill('promo-test@example.com');
  await checkout.locator('#checkoutAddressInput').fill('[MSK2181] Москва');
  await checkout.locator('#checkoutConsentCheckbox').check();
  await checkout.getByRole('button', { name: 'Подтвердить заказ' }).click();

  await expect(page.locator('#successModal')).toHaveClass(/active/);

  const secondState = await page.evaluate(() => ({
    order: window.testTildaOrders[1],
    hasFormPromo: Object.hasOwn(window.tildaForm.tildapayment, 'promo_code')
  }));
  const secondPayment = JSON.parse(secondState.order.tildapayment);
  expect(secondPayment.amount).toBe(1499);
  expect(secondPayment.original_amount).toBe(1499);
  expect(secondPayment.discount_amount).toBe(0);
  expect(Object.hasOwn(secondPayment, 'promo_code')).toBe(false);
  expect(secondState.hasFormPromo).toBe(false);
  expect(secondState.order['Цена без скидки']).toBe('1 499 ₽');
  expect(secondState.order['Цена со скидкой']).toBe('1 499 ₽');
  expect(Object.hasOwn(secondState.order, 'Промокод')).toBe(false);
  expect(secondState.order.Comment).toContain('[MSK2181] Москва');
  expect(secondState.order.Comment).not.toContain('[ПРОМОКОД:');
  expect(secondState.order.Comment).not.toContain('GN-25-TEST');
  expect(fallbackOrders[1]['Цена без скидки']).toBe('1499 RUB');
  expect(fallbackOrders[1]['Цена со скидкой']).toBe('1499 RUB');
  expect(fallbackOrders[1]['Скидка']).toBe('0 RUB');
  expect(Object.hasOwn(fallbackOrders[1], 'Промокод')).toBe(false);
  expect(fallbackOrders[1]['Сумма платежа']).toBe('1499 RUB');
  expect(pageErrors).toEqual([]);
});

test('Tilda cart timeout survives page reload with minimal non-PII storage and confirms once without duplicate order', async ({ page }) => {
  let confirmed = false;
  let backupCount = 0;
  const tildaSubmissions = [];
  const checkedOrders = [];

  await page.clock.install();
  await page.route('https://formsubmit.co/ajax/**', route => {
    backupCount++;
    return route.fulfill({ json: { success: true } });
  });
  await page.route(/geeknook-stock.*workers\.dev/, route => {
    const body = route.request().postDataJSON();
    if (body?.action !== 'commit') return route.fulfill({ json: { ok: true, items: {} } });
    if (!body.items) checkedOrders.push(body.orderNumber);
    return confirmed
      ? route.fulfill({ json: { ok: true, alreadyCommitted: true, items: {} } })
      : route.fulfill({ status: 409, json: { ok: false, pending: true } });
  });
  await page.exposeFunction('recordTildaSubmit', orderNumber => {
    tildaSubmissions.push(orderNumber);
  });
  await page.addInitScript(() => {
    window.GEEKNOOK_FORCE_TILDA = true;
    window.tcart = { products: [] };
  });

  const mountTildaForm = () => page.evaluate(() => {
    const native = document.createElement('form');
    native.id = 'form3929429901';
    native.hidden = true;
    native.innerHTML = '<input name="Name"><input name="Phone"><input name="Email"><button type="submit">Send</button>';
    native.addEventListener('submit', event => {
      event.preventDefault();
      window.recordTildaSubmit(new FormData(native).get('Номер заказа сайта'));
    });
    document.body.append(native);
  });

  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookTilda && window.geekNookApp);
  await mountTildaForm();

  const fillAndClick = async () => {
    const form = page.locator('#checkoutForm');
    await form.locator('#checkoutName').fill('Иван Сидоров');
    await form.locator('#checkoutPhone').fill('+79991234567');
    await form.locator('#checkoutEmail').fill('ivan-sidorov@example.com');
    await form.locator('#checkoutAddressInput').fill('MSK2181');
    await form.locator('#checkoutConsentCheckbox').check();
    const btn = form.locator('button[type="submit"]');
    await btn.click();
    return form;
  };

  await page.evaluate(() => {
    window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см', false);
    window.geekNookApp.openCheckout();
  });

  const activeForm = await fillAndClick();
  await expect.poll(() => tildaSubmissions.length).toBe(1);
  const [orderNumber] = tildaSubmissions;

  // Timeout before confirmation
  await page.clock.fastForward(12_100);
  await expect(activeForm.locator('.tilda-pending-status')).toContainText(orderNumber);
  expect(backupCount).toBe(0);

  // Ensure browser storage contains NO PII or PII-derived fingerprint
  const rawStorageDump = await page.evaluate(() =>
    (localStorage.getItem('geeknook_pending_tilda_v1') || '') + ' ' +
    (localStorage.getItem('geeknook_orders_history') || '')
  );
  expect(rawStorageDump).toContain(orderNumber);
  for (const forbidden of ['Иван', 'Сидоров', '9991234567', 'ivan-sidorov', 'MSK2181']) {
    expect(rawStorageDump).not.toContain(forbidden);
  }

  // Reload page before confirmation arrives
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookTilda && window.geekNookApp);
  await mountTildaForm();

  // Cart drawer displays pending receipt status with orderNumber without triggering FormSubmit
  await page.evaluate(() => window.geekNookApp.openCartDrawer());
  await expect(page.locator('#cartOrderReceipts')).toContainText(`${orderNumber} · Ожидает подтверждения`);
  await page.evaluate(() => window.geekNookApp.closeCartDrawer());

  // Retrying checkout after reload while still unconfirmed reuses same orderNumber & does NOT submit a 2nd Tilda order
  await page.evaluate(() => window.geekNookApp.openCheckout());
  const reloadedForm = page.locator('#checkoutForm');
  await expect(reloadedForm.locator('.tilda-pending-status')).toContainText(orderNumber);
  await fillAndClick();
  await expect.poll(() => checkedOrders.length).toBeGreaterThanOrEqual(2);
  expect(tildaSubmissions).toEqual([orderNumber]);
  expect(backupCount).toBe(0);

  // Late confirmation arrives for the same orderNumber -> completes cleanly & clears pending record
  confirmed = true;
  await fillAndClick();
  await expect(page.locator('#successModal')).toHaveClass(/active/);
  await expect(page.locator('#successOrderDetails')).toContainText(orderNumber);
  await expect.poll(() => backupCount).toBe(1);
  expect(tildaSubmissions).toEqual([orderNumber]);
  expect(await page.evaluate(() => localStorage.getItem('geeknook_pending_tilda_v1'))).toBeNull();
});

test('Tilda cart checkout succeeds cleanly even when FormSubmit fails after acceptance, and standalone checkout + B2B work independently', async ({ page, browser }) => {
  await page.route('https://formsubmit.co/ajax/**', route => route.fulfill({ status: 503, json: { success: false } }));
  await page.addInitScript(() => {
    window.GEEKNOOK_FORCE_TILDA = true;
    window.tcart = { products: [] };
  });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookTilda && window.geekNookApp);
  await page.evaluate(() => {
    const native = document.createElement('form');
    native.id = 'form3929429901';
    native.hidden = true;
    native.innerHTML = '<input name="Name"><input name="Phone"><input name="Email"><button type="submit">Send</button>';
    native.addEventListener('submit', event => {
      event.preventDefault();
      native.dispatchEvent(new Event('tildaform:aftersuccess'));
    });
    document.body.append(native);
    window.geekNookApp.addToCart('focus-station-oak', '85 см', false);
    window.geekNookApp.openCheckout();
  });
  await page.locator('#checkoutName').fill('Анна Соколова');
  await page.locator('#checkoutPhone').fill('+79995554433');
  await page.locator('#checkoutEmail').fill('anna@example.com');
  await page.locator('#checkoutAddressInput').fill('MSK2181');
  await page.locator('#checkoutConsentCheckbox').check();
  await page.locator('#checkoutForm button[type="submit"]').click();
  await expect(page.locator('#successModal')).toHaveClass(/active/);
  await expect(page.locator('#successModal h2')).toHaveText('Заказ успешно оформлен!');

  // Standalone checkout and B2B without Tilda
  const standalone = await browser.newPage();
  try {
    await setupPageRoutes(standalone);
    const standaloneOrders = [];
    await standalone.route('https://formsubmit.co/ajax/**', async route => {
      standaloneOrders.push(route.request().postDataJSON());
      await route.fulfill({ json: { success: true } });
    });
    await standalone.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await standalone.waitForFunction(() => window.geekNookApp);
    await standalone.evaluate(() => {
      window.geekNookApp.addToCart('desk-mat-light', '80 × 40 см', false);
      window.geekNookApp.openCheckout();
    });
    const form = standalone.locator('#checkoutForm');
    await form.locator('#checkoutName').fill('Анна Соколова');
    await form.locator('#checkoutPhone').fill('+79995554433');
    await form.locator('#checkoutEmail').fill('anna@example.com');
    await form.locator('#checkoutAddressInput').fill('MSK2181');
    await form.locator('#checkoutConsentCheckbox').check();
    await form.locator('button[type="submit"]').click();
    await expect(standalone.locator('#successModal')).toHaveClass(/active/);
    expect(standaloneOrders).toHaveLength(1);
    expect(standaloneOrders[0].Email).toBe('anna@example.com');

    // Standalone B2B happy path
    const b2bLeads = [];
    await standalone.route('**/api/b2b-lead.php', async route => {
      b2bLeads.push(route.request().postDataJSON());
      await route.fulfill({ json: { success: true, lead_id: 'LEAD-TEST' } });
    });
    await standalone.goto('/b2b.html', { waitUntil: 'domcontentloaded' });
    await standalone.waitForFunction(() => window.geekNookApp);
    await standalone.locator('#b2bLandingCompany').fill('ООО Тест Студия');
    await standalone.locator('#b2bLandingEmail').fill('corp@example.com');
    await standalone.locator('#b2bLandingContact').fill('Мария');
    await standalone.locator('#b2bLandingPhone').fill('+79995554433');
    await standalone.locator('#b2bLandingLeadForm').evaluate(f => f.requestSubmit());
    await expect(standalone.getByText('успешно принята', { exact: false })).toBeVisible();
    expect(b2bLeads).toHaveLength(1);
    expect(b2bLeads[0].company).toBe('ООО Тест Студия');
  } finally {
    await standalone.close();
  }
});

test('auto-calculates bundle, upsell, and promo discounts for both email and Tilda/bot with original and discounted prices', async ({ page }) => {
  const emailPayloads = [];
  await page.route('https://formsubmit.co/ajax/**', async route => {
    emailPayloads.push(route.request().postDataJSON());
    await route.fulfill({ json: { success: true } });
  });

  await page.addInitScript(() => {
    window.GEEKNOOK_FORCE_TILDA = true;
    window.tcart = { products: [] };
  });

  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.geekNookTilda);

  // 1) Direct dispatchUnifiedOrder with only items + promo_code (no precomputed grand_total)
  await page.evaluate(async () => {
    await window.geekNookApp.dispatchUnifiedOrder({
      type: 'cart',
      order_number: 'GN-AUTO-DISCOUNT',
      name: 'Алексей Смирнов',
      phone: '+79992223344',
      email: 'alex@example.com',
      address: '[MSK2181] Москва',
      promo_code: 'DEVTOOLS10',
      items: [
        { id: 'focus-station-oak', title: 'Focus Station Oak', option: '85 см', price: 19999, quantity: 1 },
        { id: 'desk-mat-dark', title: 'Desk Mat Dark', option: 'В комплекте со скидкой 15% (80 × 40 см)', price: 1274, quantity: 1 }
      ]
    });
  });

  // Catalog prices: 19999 + 1499 = 21498; discounted by upsell (-15% on mat) + DEVTOOLS10 (-10%): 17999 + 1147 = 19146
  expect(emailPayloads).toHaveLength(1);
  expect(emailPayloads[0]['Цена без скидки']).toBe('21498 RUB');
  expect(emailPayloads[0]['Цена со скидкой']).toBe('19146 RUB');
  expect(emailPayloads[0]['Сумма платежа']).toBe('19146 RUB');
  expect(emailPayloads[0]['Скидка']).toContain('-2352 RUB');
  expect(emailPayloads[0]['Промокод']).toBe('DEVTOOLS10 (−10%)');
  expect(emailPayloads[0]['Товары']).toContain('17999 ₽ со скидкой (без скидки: 19999 ₽');
  expect(emailPayloads[0]['Товары']).toContain('1147 ₽ со скидкой (без скидки: 1499 ₽');

  // 2) Full checkout with ready bundle + GEEK10 (-10%) into Tilda/bot + email
  await page.evaluate(async () => {
    const nativeForm = document.createElement('form');
    nativeForm.name = 'form3929429901';
    nativeForm.hidden = true;
    nativeForm.innerHTML = '<input name="Name"><input name="Email" type="email"><input name="Phone"><textarea name="Comment"></textarea><input name="Код ПВЗ СДЭК" value="MSK2181"><button type="submit">Send</button>';
    nativeForm.addEventListener('submit', event => {
      event.preventDefault();
      window.testTildaAutoOrders ??= [];
      window.testTildaAutoOrders.push(Object.fromEntries(new FormData(nativeForm)));
      nativeForm.dispatchEvent(new Event('tildaform:aftersuccess'));
    });
    document.body.append(nativeForm);

    window.geekNookApp.clearCart();
    window.geekNookApp.addBundleToCart('bundle-developer-pro'); // oldPrice: 29496, price: 24990
    await window.geekNookApp.applyPromoCode('GEEK10');          // -10% => 22491
    window.geekNookApp.openCheckout();
  });

  const checkout = page.locator('#checkoutForm');
  await checkout.locator('#checkoutName').fill('Ольга Кузнецова');
  await checkout.locator('#checkoutPhone').fill('+79993334455');
  await checkout.locator('#checkoutEmail').fill('olga@example.com');
  await checkout.locator('#checkoutAddressInput').fill('[MSK2181] Москва');
  await checkout.locator('#checkoutConsentCheckbox').check();
  await checkout.getByRole('button', { name: 'Подтвердить заказ' }).click();

  await expect(page.locator('#successModal')).toHaveClass(/active/);
  await expect(page.locator('#successOrderDetails')).toContainText('29 496');
  await expect(page.locator('#successOrderDetails')).toContainText('22 491');

  const tildaOrder = await page.evaluate(() => window.testTildaAutoOrders[0]);
  const tildaPayment = JSON.parse(tildaOrder.tildapayment);
  expect(tildaPayment.original_amount).toBe(29496);
  expect(tildaPayment.amount).toBe(22491);
  expect(tildaPayment.discount_amount).toBe(7005);
  expect(tildaPayment.promo_code).toBe('GEEK10');
  expect(tildaPayment.products[0].options).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'Цена без скидки', variant: '29 496 ₽' }),
    expect.objectContaining({ name: 'Цена со скидкой', variant: '22 491 ₽' }),
    expect.objectContaining({ name: 'Промокод', variant: 'GEEK10 (-10%)' })
  ]));
  expect(tildaOrder['Цена без скидки']).toBe('29 496 ₽');
  expect(tildaOrder['Цена со скидкой']).toBe('22 491 ₽');
  expect(tildaOrder['Скидка']).toContain('7 005 ₽');
  expect(tildaOrder['Промокод']).toBe('GEEK10 (-10%)');

  await expect.poll(() => emailPayloads.length).toBe(2);
  expect(emailPayloads[1]['Цена без скидки']).toBe('29496 RUB');
  expect(emailPayloads[1]['Цена со скидкой']).toBe('22491 RUB');
  expect(emailPayloads[1]['Сумма платежа']).toBe('22491 RUB');
  expect(emailPayloads[1]['Скидка']).toContain('-7005 RUB');
  expect(emailPayloads[1]['Товары']).toContain('22491 ₽ со скидкой (без скидки: 29496 ₽');
});
