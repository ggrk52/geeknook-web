const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');

test.beforeEach(async ({ page }) => {
  await setupPageRoutes(page);
  await page.goto('/index.html');
  await page.waitForFunction(() => window.geekNookApp?.currentCheckoutId);
});

test('engraved stands keep separate texts and merge identical ones after reload', async ({page}) => {
  await page.evaluate(() => {
    const app = window.geekNookApp;
    Object.assign(app.state.config, { finishId:'oak', lengthId:'85', engravingEnabled:true, selectedAddonIds:[] });
    for (const engravingText of ['Anna','Boris']) {
      app.state.config.engravingText = engravingText;
      app.addConfiguredBundleToCart();
    }
  });
  await page.reload();
  const lines = await page.evaluate(() => {
    const app = window.geekNookApp;
    Object.assign(app.state.config, {finishId:'oak',lengthId:'85',engravingEnabled:true,engravingText:'Anna',selectedAddonIds:[]});
    app.addConfiguredBundleToCart();
    return app.state.cart.map(row => [row.option, row.quantity, row.price]);
  });
  expect(lines).toEqual([[expect.stringContaining('Anna'),2,13699],[expect.stringContaining('Boris'),1,13699]]);
});

test('removing the last stand restores the mat price through checkout and reload', async ({page}) => {
  await page.evaluate(() => {
    const app = window.geekNookApp;
    app.addToCart('focus-station-oak','85 см',false);
    app.addBundleMatToCart('desk-mat-dark','80 × 40 см');
  });
  expect(await page.evaluate(() => geekNookApp.state.cart[1].price)).toBe(850);
  await page.evaluate(() => geekNookApp.removeCartItem('focus-station-oak'));
  expect(await page.evaluate(() => geekNookApp.state.cart[0].price)).toBe(1000);
  await page.reload();
  await page.evaluate(() => geekNookApp.openCheckout());
  await expect(page.locator('#checkoutGrandTotalSummary')).toContainText('1 000');
});

test('late receipt for a previous cart leaves the replacement intact', async ({page}) => {
  await page.evaluate(() => {
    const app = window.geekNookApp;
    app.addToCart('desk-mat-dark','80 × 40 см',false);
    localStorage.setItem('geeknook_orders_history',JSON.stringify([{order_number:'GN-OLD000',checkoutId:app.currentCheckoutId(),type:'cart',tildaPending:true,stockStatus:'pending'}]));
    app.removeCartItem(0);
    app.addToCart('desk-mat-dark','80 × 40 см',false);
    GEEKNOOK_DATA.stock.hasOrderReceipt = async () => true;
    app.openCartDrawer();
  });
  await expect(page.locator('#cartOrderReceipts')).toContainText('Наличие подтверждено');
  expect(await page.evaluate(() => geekNookApp.state.cart.length)).toBe(1);
});

test('quiz rejects entire bundle when the stand sells out', async ({page}) => {
  const size = await page.evaluate(() => {
    const app = window.geekNookApp;
    const shelf = GEEKNOOK_DATA.getProduct('focus-station-oak');
    app.state.quizBundle = {shelf,length:'85 см',addons:[GEEKNOOK_DATA.getProduct('headphone-stand')]};
    Object.assign(GEEKNOOK_DATA.getVariant(shelf.id,'85 см'),{stock:0,stockCapped:false});
    app.addQuizBundleToCart();
    return app.state.cart.length;
  });
  expect(size).toBe(0);
});

test('3D configurator maps all three finishes and modeled accessories', async ({page}) => {
  await page.evaluate(() => { geekNookApp.openConfigurator(); geekNookApp.setConfigViewMode('3d'); });
  await page.waitForFunction(() => geekNookApp.focusStation3DStudio?.isInitialized);
  const clickOption = (fn, value) => page.locator(`#configuratorModal [onclick*="${fn}('${value}')"]`).click();
  const modelState = () => page.evaluate(() => {
    const model = geekNookApp.focusStation3DStudio;
    return [model.currentFinish, model.modulesGroup.children.filter(m => m.visible).map(m => m.name),
      model.deckMesh.material.map.uuid, model.deckMesh.scale.x];
  });
  const initial = await page.evaluate(() => geekNookApp.state.config.selectedAddonIds);
  for (const id of initial) await clickOption('toggleConfigAddon', id);
  expect((await modelState())[1]).toEqual([]);
  const textures = new Set();
  for (const [finish, addon, mesh, length] of [
    ['walnut', 'addon-headphones', 'addon-headphone-stand', '116'],
    ['black', 'addon-phone', 'addon-phone-dock', '85'],
    ['oak', 'addon-laptop', 'addon-laptop-stand-open', '116']
  ]) {
    await clickOption('selectConfigFinish', finish);
    await expect.poll(async () => (await modelState())[0]).toBe('finish-' + finish);
    textures.add((await modelState())[2]);
    await clickOption('selectConfigLength', length);
    expect((await modelState())[3]).toBe(length === '116' ? 1.36 : 1);
    await clickOption('toggleConfigAddon', addon);
    expect((await modelState())[1]).toEqual([mesh]);
    await clickOption('toggleConfigAddon', addon);
    expect((await modelState())[1]).toEqual([]);
  }
  expect(textures.size).toBe(3);
});

test('email acknowledgement with pending inventory never sends twice', async ({page}) => {
  let sent = 0;
  await page.route('https://formsubmit.co/ajax/**',route=>{sent++;return route.fulfill({json:{success:true}})});
  const statuses = await page.evaluate(async () => {
    GEEKNOOK_DATA.stock.commitOrder = async () => ({ok:false});
    const order = {type:'cart',order_number:'GN-PENDING01',items:[{id:'desk-mat-dark',price:1000,quantity:1,option:'80 × 40 см'}]};
    return [(await geekNookApp.dispatchUnifiedOrder(order)).stockStatus,(await geekNookApp.dispatchUnifiedOrder(order)).stockStatus];
  });
  expect(statuses).toEqual(['pending','pending']);
  expect(sent).toBe(1);
});

test('late receipt cannot erase a basket edited in another tab', async ({page, context}) => {
  const checkoutId = await page.evaluate(() => {
    geekNookApp.addToCart('desk-mat-dark', '80 × 40 см', false);
    return geekNookApp.currentCheckoutId();
  });
  const other = await context.newPage();
  await setupPageRoutes(other);
  await other.goto('/index.html');
  await other.evaluate(() => geekNookApp.addToCart('focus-station-oak', '85 см', false));
  await page.evaluate(id => {
    localStorage.setItem('geeknook_orders_history', JSON.stringify([{
      order_number: 'GN-OLD001', checkoutId: id, type: 'cart', tildaPending: true, stockStatus: 'pending'
    }]));
    GEEKNOOK_DATA.stock.hasOrderReceipt = async () => true;
    geekNookApp.openCartDrawer();
  }, checkoutId);
  await expect(page.locator('#cartOrderReceipts')).toContainText('Наличие подтверждено');
  await page.reload();
  expect(await page.evaluate(() => geekNookApp.currentCheckoutId())).not.toBe(checkoutId);
  expect(await page.evaluate(() => geekNookApp.state.cart.map(row => row.id))).toContain('focus-station-oak');
});
