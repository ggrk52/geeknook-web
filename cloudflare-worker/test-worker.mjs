import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const isMain = process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
import workerDefault, { StockLedgerDO } from './src/index.js';

// Deliberately synthetic quantities. These tests must run on a clean public checkout.
export const stockFixture = {
  stockDate: '2026-01-01', snapshotHash: 'fixture',
  items: Object.fromEntries([
    ['20240408', 'Тестовый коврик', 1, 2, 1499],
    ['20240410', 'Тестовый большой коврик', 42, 0, 2499],
    ['202404210', 'Тестовый держатель', 9, 0, 2999]
  ].map(([code, name, stock, initialSpent, price]) => [code, { code, name, stock, initialSpent, price }]))
};

class MockStorage {
  constructor() {
    this.map = new Map();
  }
  async get(key) {
    return this.map.get(key);
  }
  async list({ prefix, limit }) {
    return new Map([...this.map.entries()].filter(([key]) => key.startsWith(prefix)).sort().slice(0, limit));
  }
  async delete(key) { return this.map.delete(key); }
  async put(key, val) {
    if (typeof key === 'object') {
      for (const [name, value] of Object.entries(key)) this.map.set(name, structuredClone(value));
    } else {
      this.map.set(key, structuredClone(val));
    }
  }
}

export function createWorkerHarness(overrides = {}) {
  const storage = new MockStorage();
  const ctx = {
    storage,
    blockConcurrencyWhile: async (fn) => { await fn(); }
  };
  const env = {
    PUBLIC_STOCK_CAP: '6',
    MAX_PUBLIC_QTY_PER_ITEM: '20',
    ALLOWED_ORIGINS: 'https://geeknook.ru,https://ggrk52.github.io',
    STOCK_ADMIN_KEY: 'super-secret-admin-key-2026',
    ...overrides,
    STOCK_LEDGER: {
      idFromName: (name) => name,
      get: () => ledger
    }
  };
  const ledger = new StockLedgerDO(ctx, env);
  const handler = workerDefault.fetch ? workerDefault : workerDefault.default;
  return {
    env,
    fetch: (request) => handler.fetch(request, env)
  };
}

if (isMain) {
  const stockDoc = stockFixture;
  const harness = createWorkerHarness();

  const call = (urlPath, method = 'GET', body = null, headers = {}) => {
    const req = new Request(`https://geeknook-stock.workers.dev${urlPath}`, {
      method,
      headers: {
        Origin: 'https://geeknook.ru',
        'CF-Connecting-IP': '203.0.113.10',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      },
      body: body ? JSON.stringify(body) : undefined
    });
    return harness.fetch(req);
  };

  // 1. Disallowed CORS origin rejected with 403
  const badOriginRes = await call('/stock', 'GET', null, { Origin: 'https://evil-attacker.example' });
  assert.equal(badOriginRes.status, 403);

  // 2. Unauthenticated seed & admin_list rejected with 401
  const noAuthSeed = await call('/admin/seed', 'POST', { items: stockDoc.items });
  assert.equal(noAuthSeed.status, 401);
  const badAuthList = await call('/admin/list', 'POST', {}, { 'X-Admin-Key': 'wrong-key' });
  assert.equal(badAuthList.status, 401);

  // Validate request size and JSON shape before processing stock operations.
  for (const raw of ['null', '[]', '"stock"', '{']) {
    const response = await harness.fetch(new Request('https://geeknook-stock.workers.dev/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw
    }));
    assert.equal(response.status, 400);
  }
  const oversized = await call('/check', 'POST', { padding: 'x'.repeat(1024 * 1024) });
  assert.equal(oversized.status, 413);

  // 3. Seed full 28 SKUs with valid admin key
  const seedRes = await call('/admin/seed', 'POST', {
    stockDate: stockDoc.stockDate,
    snapshotHash: stockDoc.snapshotHash,
    items: stockDoc.items
  }, { 'X-Admin-Key': harness.env.STOCK_ADMIN_KEY });
  assert.equal(seedRes.status, 200);
  const seedData = await seedRes.json();
  assert.equal(seedData.imported, 3);
  assert.equal(seedData.items['20240410'].stock, 42);

  // 4. Public GET /stock exposes ONLY capped counts (<=6) and strips spent/movements
  const pubRes = await call('/stock', 'GET');
  assert.equal(pubRes.status, 200);
  const pubData = await pubRes.json();
  assert.equal(pubData.mode, 'public');
  assert.equal(pubData.capped, true);
  assert.equal(pubData.items['20240410'].stock, 6);
  assert.equal(pubData.items['20240410'].capped, true);
  assert.equal(pubData.items['20240410'].initialSpent, undefined);
  assert.equal(pubData.items['20240408'].stock, 1);
  assert.equal(pubData.items['20240408'].capped, false);
  assert.equal(pubData.recentMovements, undefined);

  // 5. Public check allows >6 (up to 20) when real stock is 437, rejects over retail limit
  const okCheck = await call('/check', 'POST', { items: [{ code: '20240410', quantity: 10 }] });
  assert.equal(okCheck.status, 200);
  const overCheck = await call('/check', 'POST', { items: [{ code: '20240410', quantity: 25 }] });
  assert.equal(overCheck.status, 409);

  // 6. Atomic commit of last 20240408 succeeds once, second order gets 409 Conflict
  const commit1 = await call('/commit', 'POST', {
    orderNumber: 'GN-1C-100001',
    orderType: 'quick_buy',
    items: [{ code: '20240408', quantity: 1 }]
  });
  assert.equal(commit1.status, 200);
  const c1Json = await commit1.json();
  assert.equal(c1Json.items['20240408'].stock, 0);

  // Idempotent retry of same orderNumber returns 200 alreadyCommitted
  const retry1 = await call('/commit', 'POST', {
    orderNumber: 'GN-1C-100001',
    orderType: 'quick_buy',
    items: [{ code: '20240408', quantity: 1 }]
  });
  assert.equal(retry1.status, 200);
  assert.equal((await retry1.json()).alreadyCommitted, true);

  // Different orderNumber for sold-out 20240408 fails atomically with 409
  const commit2 = await call('/commit', 'POST', {
    orderNumber: 'GN-1C-100002',
    orderType: 'quick_buy',
    items: [{ code: '20240408', quantity: 1 }]
  });
  assert.equal(commit2.status, 409);

  // 7. Admin list reveals real post-order counts (0 stock, 3 spent) & adjust works with key
  const adminRes = await call('/admin/list', 'POST', {}, { 'X-Admin-Key': harness.env.STOCK_ADMIN_KEY });
  const adminData = await adminRes.json();
  assert.equal(adminData.items['20240408'].stock, 0);
  assert.equal(adminData.items['20240408'].totalSpent, 3);
  assert.equal(adminData.recentMovements[0].orderNumber, 'GN-1C-100001');

  const adjRes = await call('/admin/adjust', 'POST', { code: '20240408', delta: 2 }, { 'X-Admin-Key': harness.env.STOCK_ADMIN_KEY });
  assert.equal(adjRes.status, 200);
  assert.equal((await adjRes.json()).items['20240408'].stock, 2);

  // 8. Commit rate limiting triggers 429 after 6 requests in 60s from same IP
  let saw429 = false;
  for (let i = 0; i < 8; i++) {
    const r = await call('/commit', 'POST', {
      orderNumber: `GN-RL-${i}`,
      items: [{ code: '20240410', quantity: 1 }]
    });
    if (r.status === 429) { saw429 = true; break; }
  }
  assert.equal(saw429, true);

  console.log('CLOUDFLARE_WORKER_TESTS_PASSED');
}

if (isMain) {
  const secret = 'webhook-test-only-'.repeat(3);
  const host = 'https://stock.example';
  const webhook = createWorkerHarness({ STOCK_WEBHOOK_MODE: 'active', STOCK_WEBHOOK_SECRET: secret });
  const send = (path, body, headers = {}) => webhook.fetch(new Request(host + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  }));
  const initialStock = 4;
  const seeded = await send('/admin/seed', {
    items: { '202404205': { code: '202404205', stock: initialStock, initialStock, price: 19999 } }
  }, { 'X-Admin-Key': webhook.env.STOCK_ADMIN_KEY });
  assert.equal(seeded.status, 200);

  const orderNumber = 'GN-123456';
  const body = { 'Номер_заказа_сайта': orderNumber, payment: { amount: '19999' }, products: [{ sku: '1000830016', quantity: 1 }] };
  const publicCommit = { orderNumber, items: [{ code: '202404205', quantity: 1 }] };
  assert.equal((await send('/commit', publicCommit)).status, 409);
  assert.equal((await send('/webhooks/tilda/invalid', body)).status, 404);
  assert.equal((await send('/webhooks/tilda/' + secret, body)).status, 200);
  assert.equal((await send('/webhooks/tilda/' + secret, body)).status, 200);
  assert.equal((await send('/webhooks/tilda/' + secret, { ...body, products: [{ sku: '1000830016', quantity: 2 }] })).status, 409);
  assert.equal((await send('/commit', publicCommit)).status, 200);
  const stock = await (await webhook.fetch(new Request(host))).json();
  assert.equal(stock.items['202404205'].stock, initialStock - 1);
  const admin = (action, fields = {}) => send('/', { action, ...fields }, { 'X-Admin-Key': webhook.env.STOCK_ADMIN_KEY });
  const getAdmin = async () => (await admin('admin_list')).json();
  const previous = await getAdmin();
  assert.equal(previous.unresolvedOrders[0].reason, 'conflict');
  assert.equal(stock.unresolvedOrders, undefined);
  await admin('resolve_review', { orderNumber });
  const seed = { items: [{ code: '202404205', stock: 10, price: 19999 }], expectedRevision: previous.revision };
  assert.equal((await admin('seed', { ...seed, expectedRevision: -1 })).status, 409);
  assert.equal((await admin('seed', { ...seed, items: [{ ...seed.items[0], stock: 'oops' }] })).status, 400);
  assert.equal((await admin('seed', { ...seed, items: [...seed.items, ...seed.items] })).status, 400);
  assert.equal((await admin('seed', { ...seed, items: [{ code: '111', stock: 0, price: 100 }] })).status, 409);
  assert.deepEqual((await getAdmin()).items, previous.items);
  assert.equal((await admin('seed', seed)).status, 200);
  const second = { ...body, 'Номер_заказа_сайта': 'GN-999991' };
  assert.equal((await send('/webhooks/tilda/' + secret, second)).status, 200);
  assert.equal((await admin('adjust', { code: '202404205', delta: 2 })).status, 200);
  const after = await getAdmin();
  assert.equal(after.items['202404205'].stock, 11);
  const restored = await (await admin('restore_import', { expectedRevision: after.revision })).json();
  assert.equal(restored.items['202404205'].stock, initialStock - 2 + 2);
  assert.equal(restored.canRestoreImport, false);
  assert.equal(restored.recentMovements.length, 3);
  assert.equal((await send('/webhooks/tilda/' + secret, second)).status, 200);
  assert.equal((await getAdmin()).items['202404205'].stock, initialStock);
  assert.equal((await send('/webhooks/tilda/' + secret, { ...second,
    'Номер_заказа_сайта': 'GN-999992', products: [{ sku: '1000830016', quantity: 11 }] })).status, 409);
  assert.equal((await getAdmin()).unresolvedOrders[0].reason, 'shortage');
  console.log('TILDA_WEBHOOK_TESTS_PASSED');
  console.log('STOCK_IMPORT_RESTORE_AND_REVIEW_TESTS_PASSED');

  // Personal promo code lifecycle: create (25%, >= 7000 RUB, 1 use), validate, consume via webhook, reject reuse
  await admin('resolve_review', { orderNumber: 'GN-999992' });
  const seed2 = await admin('seed', {
    items: [
      { code: '202404205', stock: 10, price: 19999 },
      { code: '20240408', stock: 10, price: 1499 }
    ],
    expectedRevision: (await getAdmin()).revision
  });
  assert.equal(seed2.status, 200);
  const createdPromoRes = await admin('promo_create', {
    code: 'GN-PHOTO-25A',
    discountPct: 25,
    minSubtotal: 7000,
    daysValid: 30,
    maxUses: 1,
    note: 'Фотоотзыв на GN-100'
  });
  assert.equal(createdPromoRes.status, 200);
  const createdPromoData = await createdPromoRes.json();
  assert.equal(createdPromoData.promos[0].code, 'GN-PHOTO-25A');

  // Fails when subtotal < 7000
  const lowSubtotalRes = await send('/promo/validate', { code: 'gn-photo-25a', subtotal: 1499 });
  assert.equal(lowSubtotalRes.status, 422);

  // Passes when subtotal >= 7000
  const okSubtotalRes = await send('/promo/validate', { code: 'GN-PHOTO-25A', subtotal: 19999 });
  assert.equal(okSubtotalRes.status, 200);
  const okPromo = await okSubtotalRes.json();
  assert.equal(okPromo.discountPct, 25);
  assert.equal(okPromo.minSubtotal, 7000);

  // Consumed by Tilda webhook order >= 7000
  const promoOrder = {
    'Номер_заказа_сайта': 'GN-PROMO-01',
    payment: { amount: '14999' },
    Comment: 'Доставка в ПВЗ [ПРОМОКОД: GN-PHOTO-25A (-25%)]',
    products: [{ sku: '1000830016', quantity: 1 }]
  };
  assert.equal((await send('/webhooks/tilda/' + secret, promoOrder)).status, 200);
  const afterPromo = await getAdmin();
  assert.equal(afterPromo.promos[0].uses, 1);
  assert.equal(afterPromo.recentMovements[0].promoCode, 'GN-PHOTO-25A');

  // Second validate rejects because maxUses (1) reached
  const exhaustedRes = await send('/promo/validate', { code: 'GN-PHOTO-25A', subtotal: 19999 });
  assert.equal(exhaustedRes.status, 410);

  // Reused code in tampered Tilda payload still deducts stock but flags review reason='promo'
  const tamperedOrder = {
    'Номер_заказа_сайта': 'GN-PROMO-02',
    Comment: '[ПРОМОКОД: GN-PHOTO-25A (-25%)]',
    products: [{ sku: '1000830016', quantity: 1 }]
  };
  assert.equal((await send('/webhooks/tilda/' + secret, tamperedOrder)).status, 200);
  const reviewState = await getAdmin();
  assert.equal(reviewState.items['202404205'].stock, 8);
  assert.equal(reviewState.unresolvedOrders[0].orderNumber, 'GN-PROMO-02');
  assert.equal(reviewState.unresolvedOrders[0].reason, 'promo');

  // Expired promo code rejects with 410
  await admin('promo_create', {
    code: 'GN-EXPIRED',
    discountPct: 20,
    minSubtotal: 7000,
    expiresAt: '2020-01-01T00:00:00.000Z',
    maxUses: 1
  });
  assert.equal((await send('/promo/validate', { code: 'GN-EXPIRED', subtotal: 19999 })).status, 410);
  assert.equal((await admin('promo_delete', { code: 'GN-EXPIRED' })).status, 200);

  // Valid SNAKE5 discounted payment does NOT trigger price_mismatch review
  await admin('resolve_review', { orderNumber: 'GN-PROMO-02' });
  const snakeOrder = {
    'Номер_заказа_сайта': 'GN-PRICE-OK',
    Comment: 'Доставка [ПРОМОКОД: SNAKE5 (-5%)]',
    payment: { amount: '18999' },
    products: [{ sku: '1000830016', quantity: 1 }]
  };
  assert.equal((await send('/webhooks/tilda/' + secret, snakeOrder)).status, 200);
  const afterSnake = await getAdmin();
  assert.equal(afterSnake.items['202404205'].stock, 7);
  assert.equal(afterSnake.unresolvedOrders.length, 0);

  // Tampered amount (e.g. 100 RUB for a 19999 stand) commits stock but flags price_mismatch review
  const priceTamperOrder = {
    'Номер_заказа_сайта': 'GN-PRICE-TAMPER',
    payment: { amount: '100' },
    products: [{ sku: '1000830016', quantity: 1 }]
  };
  assert.equal((await send('/webhooks/tilda/' + secret, priceTamperOrder)).status, 200);
  const afterTamper = await getAdmin();
  assert.equal(afterTamper.items['202404205'].stock, 6);
  assert.equal(afterTamper.unresolvedOrders[0].orderNumber, 'GN-PRICE-TAMPER');
  assert.equal(afterTamper.unresolvedOrders[0].reason, 'price_mismatch');
  assert.equal(afterTamper.unresolvedOrders[0].reportedAmount, 100);
  assert.equal(afterTamper.unresolvedOrders[0].expectedTotal, 19999);

  const missingAmountOrder = {
    ...snakeOrder,
    'Номер_заказа_сайта': 'GN-PRICE-MISSING',
    payment: { amount: '' }
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await send('/webhooks/tilda/' + secret, missingAmountOrder)).status, 200);
  }
  const afterMissingAmount = await getAdmin();
  assert.equal(afterMissingAmount.items['202404205'].stock, 5);
  const review = afterMissingAmount.unresolvedOrders.filter(entry => entry.orderNumber === 'GN-PRICE-MISSING');
  assert.equal(review.length, 1);
  assert.equal(review[0].reason, 'missing_amount');

  await admin('promo_create', { code: 'GN-FORM-25', discountPct: 25, maxUses: 1 });
  const formOrderNumber = 'GN-FORM-ORDER';
  const flatForm = new URLSearchParams({
    'Номер_заказа_сайта': formOrderNumber,
    'payment[amount]': '14999',
    'payment[promo_code]': 'GN-FORM-25',
    'payment[products][0][sku]': '1000830016',
    'payment[products][0][quantity]': '1'
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await webhook.fetch(new Request(host + '/webhooks/tilda/' + secret, { method: 'POST', body: flatForm }));
    assert.equal(response.status, 200);
  }
  const afterFormOrder = await getAdmin();
  assert.equal(afterFormOrder.promos.find(promo => promo.code === 'GN-FORM-25').uses, 1);
  assert.equal(afterFormOrder.items['202404205'].stock, 4);
  assert.equal(afterFormOrder.unresolvedOrders.some(entry => entry.orderNumber === formOrderNumber), false);

  // Promo validation rate limiting blocks brute-force checks (429 after 20 reqs/60s from same IP)
  let promo429 = false;
  for (let i = 0; i < 25; i++) {
    const r = await send('/promo/validate', { code: `PROBE-${i}` }, { 'CF-Connecting-IP': '198.51.100.77' });
    if (r.status === 429) { promo429 = true; break; }
  }
  assert.equal(promo429, true);
  // Different IP remains unaffected
  const otherIpPromo = await send('/promo/validate', { code: 'GN-FORM-25' }, { 'CF-Connecting-IP': '198.51.100.88' });
  assert.equal(otherIpPromo.status, 410);

  console.log('PROMO_CODE_WORKER_TESTS_PASSED');
}

if (isMain) {
  // Server validation against TP component prices; no extra promo code.
  const secret = 'bundle-test-only-'.repeat(3);
  const host = 'https://stock.example';
  const bundleWorker = createWorkerHarness({ STOCK_WEBHOOK_MODE: 'active', STOCK_WEBHOOK_SECRET: secret });
  const send = (path, body, headers = {}) => bundleWorker.fetch(new Request(host + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  }));
  const componentPrices = {
    '2024042003': 9990,
    '202404203': 2990,
    '202404207': 1990,
    '20240404': 1190,
    '202404202': 11990,
    '202404204': 2590,
    '202404217': 3390,
    '20240403': 2999,
    '202404208': 1490,
    '202404206': 3390,
    '20240408': 1190
  };
  const seeded = await send('/admin/seed', {
    items: Object.entries(componentPrices).map(([code, price]) => ({ code, price, stock: 50 }))
  }, { 'X-Admin-Key': bundleWorker.env.STOCK_ADMIN_KEY });
  assert.equal(seeded.status, 200);
  const getAdmin = async () => (await send('/', { action: 'admin_list' }, { 'X-Admin-Key': bundleWorker.env.STOCK_ADMIN_KEY })).json();

  const bundles = [
    { sku: 'GN-BDL-001', price: 12120, order: 'GN-BDL-EXACT-01', tampered: 'GN-BDL-LOW-01' },
    { sku: 'GN-BDL-002', price: 15727, order: 'GN-BDL-EXACT-02', tampered: 'GN-BDL-LOW-02' },
    { sku: 'GN-BDL-003', price: 12045, order: 'GN-BDL-EXACT-03', tampered: 'GN-BDL-LOW-03' }
  ];
  for (const bundle of bundles) {
    const exact = await send('/webhooks/tilda/' + secret, {
      'Номер_заказа_сайта': bundle.order,
      payment: { amount: String(bundle.price) },
      products: [{ sku: bundle.sku, quantity: 1 }]
    });
    assert.equal(exact.status, 200);
    const exactState = await getAdmin();
    assert.equal(exactState.unresolvedOrders.some(entry => entry.orderNumber === bundle.order), false, `${bundle.sku}: exact price flagged`);

    const threshold = Math.round(bundle.price * 0.75) - 1000;
    const tampered = await send('/webhooks/tilda/' + secret, {
      'Номер_заказа_сайта': bundle.tampered,
      payment: { amount: String(threshold - 1) },
      products: [{ sku: bundle.sku, quantity: 1 }]
    });
    assert.equal(tampered.status, 200);
    const tamperedState = await getAdmin();
    const review = tamperedState.unresolvedOrders.find(entry => entry.orderNumber === bundle.tampered);
    assert.ok(review, `${bundle.sku}: underpaid order must be flagged`);
    assert.equal(review.reason, 'price_mismatch');
    assert.equal(review.expectedTotal, bundle.price);
    assert.equal(review.reportedAmount, threshold - 1);
  }

  // Stand 9 990 + mat 1 190 with 25% off the mat (1 190 -> 893) = 10 883, without a promo code.
  const matStand = await send('/webhooks/tilda/' + secret, {
    'Номер_заказа_сайта': 'GN-MATSTAND-EXACT',
    payment: { amount: '10883' },
    products: [{ sku: '1000830014', quantity: 1 }, { sku: 'GN-MAT-002-S', quantity: 1 }]
  });
  assert.equal(matStand.status, 200);
  const matStandState = await getAdmin();
  assert.equal(matStandState.unresolvedOrders.some(entry => entry.orderNumber === 'GN-MATSTAND-EXACT'), false);
  console.log('BUNDLE_PRICE_AND_25_PROMO_TESTS_PASSED');
}

if (isMain) {
  // Stale deployed snapshot 70393d1f9c89dacb keeps old stored prices; reads must substitute the 28 SKU prices
  // from the current price list without mutating storage, and only for that exact snapshot hash.
  const staleSecret = 'stale-test-only-'.repeat(3);
  const staleHost = 'https://stock.example';
  const staleWorker = createWorkerHarness({ STOCK_WEBHOOK_MODE: 'active', STOCK_WEBHOOK_SECRET: staleSecret });
  const sendStale = (path, body, headers = {}) => staleWorker.fetch(new Request(staleHost + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  }));
  const adminKey = staleWorker.env.STOCK_ADMIN_KEY;
  const getStaleAdmin = async () => (await sendStale('/', { action: 'admin_list' }, { 'X-Admin-Key': adminKey })).json();
  const STALE_HASH = '70393d1f9c89dacb';
  const STALE_PRICES = {
    '202404201': 9990,
    '202404202': 11990,
    '2024042003': 9990,
    '2024042004': 11990,
    '202404205': 9990,
    '2024042006': 11990,
    '202404203': 2990,
    '202404204': 2590,
    '202404206': 3390,
    '202404207': 1990,
    '202404208': 1490,
    '202404209': 1990,
    '202404210': 1990,
    '202404213': 990,
    '202404214': 5990,
    '202404217': 3390,
    '202404219': 3290,
    '202404218': 1990,
    '202404220': 3390,
    '20240400': 1190,
    '20240402': 1490,
    '20240403': 2999,
    '20240404': 1190,
    '20240406': 1490,
    '20240407': 1690,
    '20240408': 1190,
    '20240410': 1490,
    '20240411': 1690
  };
  const OLD_DELTA = 2000;
  const staleSeed = await sendStale('/', {
    action: 'seed',
    stockDate: '2026-12-10',
    snapshotHash: STALE_HASH,
    items: Object.entries(STALE_PRICES).map(([code, price]) => ({ code, price: price + OLD_DELTA, stock: 20 }))
  }, { 'X-Admin-Key': adminKey });
  assert.equal(staleSeed.status, 200);

  const stalePublic = await (await staleWorker.fetch(new Request(staleHost))).json();
  assert.equal(stalePublic.snapshotHash, STALE_HASH);
  assert.equal(Object.keys(stalePublic.items).length, 28);
  for (const [code, price] of Object.entries(STALE_PRICES)) {
    assert.equal(stalePublic.items[code].price, price, `${code}: public stale price not substituted`);
    assert.equal(stalePublic.items[code].stock, 6, `${code}: public stock changed`);
  }
  const staleAdmin = await getStaleAdmin();
  for (const [code, price] of Object.entries(STALE_PRICES)) {
    assert.equal(staleAdmin.items[code].price, price, `${code}: admin stale price not substituted`);
    assert.equal(staleAdmin.items[code].stock, 20, `${code}: admin stock changed`);
    assert.equal(staleAdmin.items[code].initialSpent, 0, `${code}: admin spent changed`);
  }

  // Exact new price passes without review; lower amount is measured against the substituted price.
  const staleExact = await sendStale('/webhooks/tilda/' + staleSecret, {
    'Номер_заказа_сайта': 'GN-STALE-EXACT',
    payment: { amount: '9990' },
    products: [{ sku: '1000830016', quantity: 1 }]
  });
  assert.equal(staleExact.status, 200);
  const afterStaleExact = await getStaleAdmin();
  assert.equal(afterStaleExact.unresolvedOrders.some(entry => entry.orderNumber === 'GN-STALE-EXACT'), false);
  assert.equal(afterStaleExact.items['202404205'].stock, 19);

  const staleUnderpaid = await sendStale('/webhooks/tilda/' + staleSecret, {
    'Номер_заказа_сайта': 'GN-STALE-LOW',
    payment: { amount: '8000' },
    products: [{ sku: '1000830016', quantity: 1 }]
  });
  assert.equal(staleUnderpaid.status, 200);
  const staleReview = (await getStaleAdmin()).unresolvedOrders.find(entry => entry.orderNumber === 'GN-STALE-LOW');
  assert.ok(staleReview, 'underpaid stale order must be flagged');
  assert.equal(staleReview.reason, 'price_mismatch');
  assert.equal(staleReview.expectedTotal, 9990);
  assert.equal(staleReview.reportedAmount, 8000);

  // Bundle RRP from the new price list is accepted on the stale snapshot too.
  const staleBundle = await sendStale('/webhooks/tilda/' + staleSecret, {
    'Номер_заказа_сайта': 'GN-STALE-BUNDLE',
    payment: { amount: '15727' },
    products: [{ sku: 'GN-BDL-002', quantity: 1 }]
  });
  assert.equal(staleBundle.status, 200);
  assert.equal((await getStaleAdmin()).unresolvedOrders.some(entry => entry.orderNumber === 'GN-STALE-BUNDLE'), false);

  // Promo minSubtotal is checked against substituted prices: 9990 < 10000, unlike the stored 11990.
  await sendStale('/', {
    action: 'promo_create',
    code: 'STALE-MIN',
    discountPct: 20,
    minSubtotal: 10000,
    maxUses: 0
  }, { 'X-Admin-Key': adminKey });
  const stalePromo = await sendStale('/webhooks/tilda/' + staleSecret, {
    'Номер_заказа_сайта': 'GN-STALE-PROMO',
    promo_code: 'STALE-MIN',
    payment: { amount: '7992' },
    products: [{ sku: '1000830016', quantity: 1 }]
  });
  assert.equal(stalePromo.status, 200);
  const afterStalePromo = await getStaleAdmin();
  const stalePromoReview = afterStalePromo.unresolvedOrders.find(entry => entry.orderNumber === 'GN-STALE-PROMO');
  assert.ok(stalePromoReview, 'stale promo below new-price subtotal must be flagged');
  assert.equal(stalePromoReview.reason, 'promo');
  assert.equal(afterStalePromo.promos.find(promo => promo.code === 'STALE-MIN').uses, 0);

  // Read substitution was never persisted: a new hash exposes its own stored (old) price unchanged.
  const newHashSeed = await sendStale('/', {
    action: 'seed',
    snapshotHash: 'newhash-do-not-touch',
    items: Object.entries(STALE_PRICES).map(([code, price]) => ({ code, price: price + OLD_DELTA, stock: 20 })),
    expectedRevision: afterStalePromo.revision
  }, { 'X-Admin-Key': adminKey });
  assert.equal(newHashSeed.status, 200);
  const newHashAdmin = await getStaleAdmin();
  assert.equal(newHashAdmin.items['202404205'].price, 9990 + OLD_DELTA);
  const newHashPublic = await (await staleWorker.fetch(new Request(staleHost))).json();
  assert.equal(newHashPublic.items['202404205'].price, 9990 + OLD_DELTA);
  console.log('STALE_SNAPSHOT_PRICE_OVERRIDE_TESTS_PASSED');
}
