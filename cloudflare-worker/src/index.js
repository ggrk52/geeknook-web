import stockSkuMap from './stock-sku-map.json' with { type: 'json' };
/**
 * GeekNook Atomic Stock Service (Cloudflare Worker + Durable Object)
 *
 * Security & privacy guarantees:
 * - Full inventory counts, initialSpent, and order logs live strictly inside Durable Object storage.
 * - Public GET /stock returns stock capped at PUBLIC_STOCK_CAP (default 6 -> "In stock"), never exposing warehouse depth.
 * - POST /check and POST /commit validate and deduct real stock atomically inside one single-writer Durable Object.
 * - Admin routes require env.STOCK_ADMIN_KEY (checked with constant-time SHA-256 comparison).
 */

const DEFAULT_PUBLIC_CAP = 6;
const DEFAULT_MAX_PUBLIC_QTY = 20;
const RATE_WINDOW_SEC = 60;
const RATE_MAX_COMMITS_PER_IP = 6;

const BUNDLE_SKU_RRP = {
  'GN-BDL-001': 12120,
  'GN-BDL-002': 15727,
  'GN-BDL-003': 12045
};

// Read-only price substitution for the already-deployed Durable Object snapshot whose stored prices
// predate the Dec 2026 price list. Codes and prices only; stock is never read from or written here.
const STALE_SNAPSHOT_HASH = '70393d1f9c89dacb';
const STALE_SNAPSHOT_PRICES = Object.freeze({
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
});

function priceForRead(state, code) {
  const base = state?.items?.[code];
  if (!base) return 0;
  if (state.snapshotHash === STALE_SNAPSHOT_HASH && Object.hasOwn(STALE_SNAPSHOT_PRICES, code)) {
    return STALE_SNAPSHOT_PRICES[code];
  }
  return sanitizePositiveInt(base.price);
}

const STATIC_PROMO_PCT = {
  SNAKE5: 5,
  WELCOME5: 5,
  GEEK10: 10,
  DEVTOOLS10: 10,
  'ДАША': 10,
  DASHA: 10,
  FOCUS15: 15
};

const DEFAULT_ALLOWED_ORIGINS = [
  'https://geeknook.ru',
  'https://www.geeknook.ru',
  'https://ggrk52.github.io'
];

function trimTrailingSlashes(value) {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end--;
  return value.slice(0, end);
}

function parseAllowedOrigins(env) {
  const set = new Set(DEFAULT_ALLOWED_ORIGINS);
  const raw = String(env?.ALLOWED_ORIGINS || '').trim();
  if (raw) {
    for (const part of raw.split(',')) {
      const clean = trimTrailingSlashes(part.trim());
      if (clean) set.add(clean);
    }
  }
  return set;
}

function isOriginAllowed(origin, env) {
  if (!origin) return true; // Non-browser CLI / server-to-server requests (admin key still enforced on admin routes)
  const normalized = trimTrailingSlashes(origin);
  if (parseAllowedOrigins(env).has(normalized)) return true;
  try {
    const url = new URL(normalized);
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  } catch (_) {
    return false;
  }
}

function buildSecurityHeaders(origin, env) {
  const allowOrigin = origin && isOriginAllowed(origin, env)
    ? trimTrailingSlashes(origin)
    : 'https://geeknook.ru';
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, private',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Key, X-Requested-With',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function jsonResponse(payload, status = 200, origin = '', env = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildSecurityHeaders(origin, env)
  });
}

async function sha256Bytes(value) {
  const data = new TextEncoder().encode(String(value || ''));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return new Uint8Array(digest);
}

async function timingSafeSecretEquals(provided, expected) {
  if (!expected || typeof expected !== 'string' || !provided || typeof provided !== 'string') {
    return false;
  }
  const [a, b] = await Promise.all([sha256Bytes(provided), sha256Bytes(expected)]);
  if (typeof crypto.subtle.timingSafeEqual === 'function') {
    return crypto.subtle.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function extractAdminKey(request, body = {}) {
  const headerKey = request.headers.get('X-Admin-Key') || '';
  if (headerKey) return headerKey.trim();
  const auth = request.headers.get('Authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return typeof body.adminKey === 'string' ? body.adminKey.trim() : '';
}

const MAX_STOCK_REQUEST_BYTES = 1024 * 1024;
const MAX_TILDA_WEBHOOK_BYTES = 64 * 1024;

async function readBoundedBody(request, limit) {
  if (Number(request.headers.get('Content-Length')) > limit) {
    await request.body?.cancel();
    return null;
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function sanitizePositiveInt(val, fallback = 0) {
  const n = parseInt(val, 10);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function normalizePromoCode(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  return /^[A-Z0-9А-ЯЁ_-]{3,32}$/u.test(clean) ? clean : '';
}

function formatRubPlain(n) {
  return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
}

function validatePromoRecord(promo, subtotal = null, nowMs = Date.now()) {
  if (!promo) return { ok: false, status: 404, error: 'Промокод не найден' };
  if (promo.expiresAt) {
    const expMs = Date.parse(promo.expiresAt);
    if (Number.isFinite(expMs) && nowMs > expMs) {
      return { ok: false, status: 410, error: 'Срок действия промокода истёк' };
    }
  }
  if ((promo.maxUses || 0) > 0 && (promo.uses || 0) >= promo.maxUses) {
    return { ok: false, status: 410, error: 'Лимит использований промокода исчерпан' };
  }
  const minSubtotal = sanitizePositiveInt(promo.minSubtotal, 0);
  if (subtotal !== null && subtotal !== undefined && minSubtotal > 0 && Number(subtotal) < minSubtotal) {
    return {
      ok: false,
      status: 422,
      minSubtotal,
      error: `Промокод ${promo.code} действует от ${formatRubPlain(minSubtotal)}`
    };
  }
  return {
    ok: true,
    status: 200,
    code: promo.code,
    discountPct: sanitizePositiveInt(promo.discountPct, 0),
    minSubtotal,
    expiresAt: promo.expiresAt || null,
    maxUses: sanitizePositiveInt(promo.maxUses, 0),
    uses: sanitizePositiveInt(promo.uses, 0),
    label: `${promo.code} (−${sanitizePositiveInt(promo.discountPct, 0)}%)`
  };
}

function normalizeSeedItem(raw) {
  const code = String(raw?.code || '').trim();
  if (!/^\d{1,32}$/.test(code)) return null;
  const integer = value => (typeof value === 'number' || typeof value === 'string') &&
    /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value));
  const spent = raw.initialSpent ?? 0;
  if (!integer(spent) || !integer(raw.price) || Number(raw.price) <= 0) return null;
  const initialSpent = Number(spent);
  const available = raw.stock ?? (Number(raw.initialStock) - initialSpent);
  if (!integer(available)) return null;
  const stock = Number(available);
  const total = raw.initialStock ?? (stock + initialSpent);
  if (!integer(total) || Number(total) !== stock + initialSpent) return null;
  const initialStock = Number(total);
  return {
    code,
    name: String(raw?.name || code).slice(0, 240),
    category: String(raw?.category || 'Аксессуары').slice(0, 80),
    price: sanitizePositiveInt(raw?.price),
    initialStock: Math.max(initialStock, stock + initialSpent),
    initialSpent,
    stock
  };
}

function toPublicView(state, publicCap) {
  const items = {};
  const baseItems = state.items || {};
  const deductions = state.deductions || {};
  for (const [code, base] of Object.entries(baseItems)) {
    const orderSpent = sanitizePositiveInt(deductions[code]);
    const realStock = Math.max(0, sanitizePositiveInt(base.initialStock) - sanitizePositiveInt(base.initialSpent) - orderSpent);
    items[code] = {
      code,
      price: priceForRead(state, code),
      stock: Math.min(realStock, publicCap),
      capped: realStock >= publicCap
    };
  }
  return {
    ok: true,
    success: true,
    mode: 'public',
    capped: true,
    publicCap,
    stockDate: state.stockDate || '',
    snapshotHash: state.snapshotHash || '',
    updatedAt: state.updatedAt || '',
    items
  };
}

function toAdminView(state) {
  const items = {};
  const baseItems = state.items || {};
  const deductions = state.deductions || {};
  for (const [code, base] of Object.entries(baseItems)) {
    const initialStock = sanitizePositiveInt(base.initialStock);
    const initialSpent = sanitizePositiveInt(base.initialSpent);
    const orderSpent = sanitizePositiveInt(deductions[code]);
    const totalSpent = initialSpent + orderSpent;
    const stock = Math.max(0, initialStock - totalSpent);
    items[code] = {
      code,
      name: base.name || code,
      category: base.category || 'Аксессуары',
      price: priceForRead(state, code),
      initialStock,
      initialSpent,
      orderSpent,
      totalSpent,
      stock
    };
  }
  const promos = Object.values(state.promos || {}).sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
  return {
    ok: true,
    success: true,
    mode: 'admin',
    revision: state.revision || 0,
    canRestoreImport: Boolean(state.importBackup),
    capped: false,
    stockDate: state.stockDate || '',
    snapshotHash: state.snapshotHash || '',
    updatedAt: state.updatedAt || '',
    items,
    promos,
    recentMovements: Array.isArray(state.movements) ? state.movements.slice(0, 50) : []
  };
}

function aggregateRequestedItems(rawItems = [], maxQtyPerItem = DEFAULT_MAX_PUBLIC_QTY) {
  const counts = new Map();
  if (!Array.isArray(rawItems)) return { counts, overLimitCode: '' };
  for (const row of rawItems) {
    const code = String(row?.code || '').trim();
    if (!code) continue;
    const qty = Math.max(1, parseInt(row?.quantity, 10) || 1);
    const nextQty = (counts.get(code) || 0) + qty;
    if (nextQty > maxQtyPerItem) {
      return { counts, overLimitCode: code };
    }
    counts.set(code, nextQty);
  }
  return { counts, overLimitCode: '' };
}

export class StockLedgerDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.state = null;
    this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get('ledger');
      this.state = saved || {
        stockDate: '',
        snapshotHash: '',
        updatedAt: '',
        items: {},
        deductions: {},
        committedOrders: [],
        movements: [],
        promos: {},
        rateLimits: {}
      };
      if (!this.state.promos) this.state.promos = {};
    });
  }

  async persist() {
    this.state.revision = (this.state.revision || 0) + 1;
    this.state.updatedAt = new Date().toISOString();
    await this.ctx.storage.put('ledger', this.state);
  }

  async adminView() {
    const rows = await this.ctx.storage.list({ prefix: 'review:', limit: 51 });
    return { ...toAdminView(this.state), unresolvedOrders: [...rows.values()].slice(0, 50), moreUnresolved: rows.size > 50 };
  }

  checkRateLimit(ip, limit = RATE_MAX_COMMITS_PER_IP) {
    const cleanIp = String(ip || '0.0.0.0').slice(0, 64);
    const nowSec = Math.floor(Date.now() / 1000);
    const all = this.state.rateLimits || {};
    const recent = (Array.isArray(all[cleanIp]) ? all[cleanIp] : []).filter(t => (nowSec - t) < RATE_WINDOW_SEC);
    if (recent.length >= limit) {
      all[cleanIp] = recent;
      this.state.rateLimits = all;
      return false;
    }
    recent.push(nowSec);
    all[cleanIp] = recent;
    if (nowSec >= (this.nextRatePrune || 0)) {
      this.nextRatePrune = nowSec + RATE_WINDOW_SEC;
      for (const [k, list] of Object.entries(all)) {
        if (!Array.isArray(list) || !list.some(t => (nowSec - t) < RATE_WINDOW_SEC)) {
          delete all[k];
        }
      }
    }
    this.state.rateLimits = all;
    return true;
  }

  realStockFor(code) {
    const base = this.state.items?.[code];
    if (!base) return 0;
    const spent = sanitizePositiveInt(base.initialSpent) + sanitizePositiveInt(this.state.deductions?.[code]);
    return Math.max(0, sanitizePositiveInt(base.initialStock) - spent);
  }

  evaluateAvailability(counts) {
    const shortages = [];
    for (const [code, reqQty] of counts.entries()) {
      const avail = this.realStockFor(code);
      if (reqQty > avail) {
        shortages.push({
          code,
          available: avail > 5 ? 6 : avail,
          capped: avail > 5,
          requested: reqQty
        });
      }
    }
    return shortages;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === 'geeknook-internal.invalid' && url.pathname === '/review-webhook') {
      const { orderNumber, reason } = await request.json();
      if (!/^GN-[A-Z0-9_-]{4,43}$/i.test(orderNumber) || !['catalog', 'shortage', 'conflict', 'invalid', 'promo', 'price_mismatch'].includes(reason)) {
        return new Response(null, { status: 400 });
      }
      const key = 'review:' + orderNumber;
      const review = await this.ctx.storage.get(key);
      await this.ctx.storage.put(key, { orderNumber, reason, receivedAt: review?.receivedAt || new Date().toISOString() });
      return new Response(null, { status: 204 });
    }
    if (url.hostname === 'geeknook-internal.invalid' && url.pathname === '/webhook-probe') {
      if (request.method === 'POST') {
        const receipt = await request.json();
        await this.ctx.storage.put(receipt.kind === 'setup' ? 'webhookSetupProbe' : 'webhookProbe', receipt);
        return new Response(null, { status: 204 });
      }
      return jsonResponse({
        probe: await this.ctx.storage.get('webhookProbe') ?? null,
        setupProbe: await this.ctx.storage.get('webhookSetupProbe') ?? null
      }, 200, '', this.env);
    }
    const origin = request.headers.get('Origin') || '';
    const publicCap = sanitizePositiveInt(this.env?.PUBLIC_STOCK_CAP, DEFAULT_PUBLIC_CAP) || DEFAULT_PUBLIC_CAP;
    const maxQty = sanitizePositiveInt(this.env?.MAX_PUBLIC_QTY_PER_ITEM, DEFAULT_MAX_PUBLIC_QTY) || DEFAULT_MAX_PUBLIC_QTY;

    if (request.method === 'GET') {
      const commitMode = String(this.env.STOCK_WEBHOOK_MODE || '') === 'active' ? 'tilda-webhook' : 'legacy';
      return jsonResponse({ ...toPublicView(this.state, publicCap), commitMode }, 200, origin, this.env);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405, origin, this.env);
    }

    let body;
    try {
      const raw = await readBoundedBody(request, MAX_STOCK_REQUEST_BYTES);
      if (raw === null) return jsonResponse({ ok: false, error: 'Request body too large' }, 413, origin, this.env);
      body = JSON.parse(raw);
    } catch (_) {
      return jsonResponse({ ok: false, error: 'Invalid JSON' }, 400, origin, this.env);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ ok: false, error: 'Expected a JSON object' }, 400, origin, this.env);
    }

    const path = trimTrailingSlashes(url.pathname) || '/';
    const action = String(
      body.action ||
      (path.endsWith('/admin/list') ? 'admin_list' :
        path.endsWith('/admin/seed') ? 'seed' :
          path.endsWith('/admin/adjust') ? 'adjust' :
            path.endsWith('/admin/reset') ? 'reset' :
              path.endsWith('/admin/promos') ? 'promo_create' :
                path.endsWith('/promo/validate') ? 'promo_validate' :
                  path.endsWith('/commit') ? 'commit' :
                    path.endsWith('/check') ? 'check' : '')
    );

    if (action === 'promo_validate') {
      const clientIp = request.headers.get('CF-Connecting-IP') || '127.0.0.1';
      if (!this.checkRateLimit('promo:' + clientIp, 20)) {
        return jsonResponse({ ok: false, error: 'Слишком много проверок промокода. Подождите минуту.' }, 429, origin, this.env);
      }
      const cleanCode = normalizePromoCode(body.code || '');
      if (!cleanCode) {
        return jsonResponse({ ok: false, error: 'Введите корректный промокод' }, 400, origin, this.env);
      }
      const promo = this.state.promos?.[cleanCode];
      const checkSubtotal = (body.subtotal !== undefined && body.subtotal !== null && body.subtotal !== '')
        ? sanitizePositiveInt(body.subtotal, 0)
        : null;
      const verdict = validatePromoRecord(promo, checkSubtotal);
      if (!verdict.ok) {
        return jsonResponse({ ok: false, error: verdict.error, minSubtotal: verdict.minSubtotal || 0 }, verdict.status || 400, origin, this.env);
      }
      return jsonResponse({
        ok: true,
        code: verdict.code,
        discountPct: verdict.discountPct,
        minSubtotal: verdict.minSubtotal,
        expiresAt: verdict.expiresAt,
        maxUses: verdict.maxUses,
        uses: verdict.uses,
        label: verdict.label
      }, 200, origin, this.env);
    }

    if (action === 'check') {
      const { counts, overLimitCode } = aggregateRequestedItems(body.items, maxQty);
      if (overLimitCode) {
        return jsonResponse({
          ok: false,
          outOfStock: true,
          shortages: [{ code: overLimitCode, available: maxQty, capped: true }],
          error: `Для онлайн-заказа доступно не более ${maxQty} шт. одного артикула. Для опта оформите B2B-заявку.`
        }, 409, origin, this.env);
      }
      const shortages = this.evaluateAvailability(counts);
      if (shortages.length > 0) {
        const first = shortages[0];
        return jsonResponse({
          outOfStock: true,
          shortages,
          error: first.available === 0
            ? 'Товар временно отсутствует на складе'
            : (first.available <= 5
              ? `Осталось всего ${first.available} шт. — больше оформить нельзя`
              : 'Превышен доступный остаток на складе для онлайн-заказа'),
          ...toPublicView(this.state, publicCap),
          ok: false, success: false
        }, 409, origin, this.env);
      }
      return jsonResponse({ ok: true, shortages: [], ...toPublicView(this.state, publicCap) }, 200, origin, this.env);
    }

    if (action === 'commit') {
      const trusted = url.hostname === 'geeknook-internal.invalid' && path === '/webhook-commit';
      const webhookOnly = String(this.env.STOCK_WEBHOOK_MODE || '') === 'active';
      const clientIp = request.headers.get('CF-Connecting-IP') || '127.0.0.1';
      if (!trusted && !webhookOnly && !this.checkRateLimit(clientIp)) {
        return jsonResponse({ ok: false, error: 'Слишком много запросов. Подождите минуту.' }, 429, origin, this.env);
      }

      const orderNumber = String(body.orderNumber || '').trim();
      if (!orderNumber || !/^[A-Z0-9_-]{4,48}$/i.test(orderNumber)) {
        return jsonResponse({ ok: false, error: 'Некорректный номер заказа' }, 400, origin, this.env);
      }

      const receiptKey = 'tilda-order:' + orderNumber;
      if (webhookOnly && !trusted) {
        // Existing clients can read acknowledgement, but their items never mutate stock.
        const receipt = await this.ctx.storage.get(receiptKey);
        if (!receipt) return jsonResponse({ ok: false, pending: true, error: 'Ожидается подтверждение склада' }, 409, origin, this.env);
        return jsonResponse({ ok: true, alreadyCommitted: true, ...toPublicView(this.state, publicCap) }, 200, origin, this.env);
      }

      if (!trusted && (this.state.committedOrders || []).includes(orderNumber)) {
        return jsonResponse({ ok: true, alreadyCommitted: true, ...toPublicView(this.state, publicCap) }, 200, origin, this.env);
      }

      const { counts, overLimitCode } = aggregateRequestedItems(body.items, maxQty);
      if (overLimitCode) {
        return jsonResponse({ ok: false, error: 'Превышен розничный лимит количества на один заказ' }, 409, origin, this.env);
      }
      if (!counts.size) {
        return jsonResponse({ ok: false, error: 'Пустой список позиций' }, 400, origin, this.env);
      }

      const signature = JSON.stringify([...counts.entries()].sort(([a], [b]) => a.localeCompare(b)));
      if (trusted) {
        const receipt = await this.ctx.storage.get(receiptKey);
        if (receipt && receipt.signature === signature) {
          return jsonResponse({ ok: true, alreadyCommitted: true, ...toPublicView(this.state, publicCap) }, 200, origin, this.env);
        }
        if (receipt || (this.state.committedOrders || []).includes(orderNumber)) {
          return jsonResponse({ ok: false, error: 'Номер заказа уже использован' }, 409, origin, this.env);
        }
      }

      const shortages = this.evaluateAvailability(counts);
      if (shortages.length > 0) {
        const first = shortages[0];
        return jsonResponse({
          outOfStock: true,
          shortages,
          error: first.available === 0
            ? 'Товар только что закончился на складе'
            : (first.available <= 5
              ? `На складе осталось только ${first.available} шт.`
              : 'Недостаточно товара на складе'),
          ...toPublicView(this.state, publicCap),
          ok: false, success: false
        }, 409, origin, this.env);
      }

      const movementItems = [];
      let orderCatalogSubtotal = 0;
      for (const [code, qty] of counts.entries()) {
        this.state.deductions[code] = sanitizePositiveInt(this.state.deductions[code]) + qty;
        orderCatalogSubtotal += priceForRead(this.state, code) * qty;
        movementItems.push({ code, qty });
      }
      let promoConflict = false;
      const cleanPromoCode = normalizePromoCode(body.promoCode || '');
      let appliedPromoMeta = '';
      let appliedPromoPct = 0;
      if (cleanPromoCode && this.state.promos?.[cleanPromoCode]) {
        const promo = this.state.promos[cleanPromoCode];
        const verdict = validatePromoRecord(promo, orderCatalogSubtotal);
        if (verdict.ok) {
          promo.uses = sanitizePositiveInt(promo.uses) + 1;
          promo.lastUsedAt = new Date().toISOString();
          appliedPromoMeta = cleanPromoCode;
          appliedPromoPct = sanitizePositiveInt(promo.discountPct);
        } else {
          promoConflict = true;
        }
      } else if (cleanPromoCode && Object.hasOwn(STATIC_PROMO_PCT, cleanPromoCode)) {
        appliedPromoPct = STATIC_PROMO_PCT[cleanPromoCode];
      }

      let expectedTotal = orderCatalogSubtotal;
      if (Array.isArray(body.skus)) {
        for (const entry of body.skus) {
          const sku = typeof entry?.sku === 'string' ? entry.sku : '';
          const qty = sanitizePositiveInt(entry?.quantity, 0);
          if (!qty || !Object.hasOwn(BUNDLE_SKU_RRP, sku) || !Object.hasOwn(stockSkuMap, sku)) continue;
          const compSum = stockSkuMap[sku].reduce((sum, code) => sum + priceForRead(this.state, code), 0);
          if (compSum > BUNDLE_SKU_RRP[sku]) {
            expectedTotal = Math.max(0, expectedTotal - (compSum - BUNDLE_SKU_RRP[sku]) * qty);
          }
        }
      }
      const reportedAmount = sanitizePositiveInt(body.reportedAmount, 0);
      const minExpectedTotal = Math.max(0, Math.round(expectedTotal * (1 - Math.min(appliedPromoPct, 50) / 100)) - 1000);
      const priceMismatch = Boolean(trusted && reportedAmount > 0 && expectedTotal > 0 && reportedAmount < minExpectedTotal);
      const missingAmount = trusted && reportedAmount === 0;

      this.state.committedOrders.push(orderNumber);
      if (this.state.committedOrders.length > 500) {
        this.state.committedOrders = this.state.committedOrders.slice(-500);
      }
      this.state.movements.unshift({
        timestamp: new Date().toISOString(),
        orderNumber,
        type: body.orderType === 'quick_buy' ? 'quick_buy' : 'cart',
        ...(appliedPromoMeta ? { promoCode: appliedPromoMeta } : {}),
        items: movementItems
      });
      if (this.state.movements.length > 50) {
        this.state.movements.length = 50;
      }

      if (this.state.importBackup) {
        for (const [code, qty] of counts) {
          const spent = this.state.importBackup.sold;
          spent[code] = (spent[code] || 0) + qty;
        }
      }
      if (trusted) {
        this.state.revision = (this.state.revision || 0) + 1;
        this.state.updatedAt = new Date().toISOString();
        const entries = { ledger: this.state, [receiptKey]: { signature } };
        const reviewKey = 'review:' + orderNumber;
        const reason = promoConflict ? 'promo' : missingAmount ? 'missing_amount' : priceMismatch ? 'price_mismatch' : null;
        if (reason) {
          entries[reviewKey] = {
            orderNumber,
            reason,
            ...(priceMismatch ? { reportedAmount, expectedTotal } : {}),
            receivedAt: new Date().toISOString()
          };
        }
        await this.ctx.storage.put(entries);
        if (!reason) await this.ctx.storage.delete(reviewKey);
      } else {
        await this.persist();
      }
      return jsonResponse({ ok: true, committed: true, promoConflict, priceMismatch, ...toPublicView(this.state, publicCap) }, 200, origin, this.env);
    }

    // Admin routes strictly enforce server secret STOCK_ADMIN_KEY
    const configuredSecret = String(this.env?.STOCK_ADMIN_KEY || '');
    if (!configuredSecret) {
      return jsonResponse({ ok: false, error: 'STOCK_ADMIN_KEY is not configured on Worker' }, 503, origin, this.env);
    }
    const providedSecret = extractAdminKey(request, body);
    const isAdmin = await timingSafeSecretEquals(providedSecret, configuredSecret);
    if (!isAdmin) {
      return jsonResponse({ ok: false, error: 'Unauthorized: неверный пароль администратора' }, 401, origin, this.env);
    }

    if (action === 'resolve_review') {
      if (!/^GN-[A-Z0-9_-]{4,43}$/i.test(body.orderNumber || '')) return jsonResponse({ ok: false }, 400, origin, this.env);
      await this.ctx.storage.delete('review:' + body.orderNumber);
      return jsonResponse(await this.adminView(), 200, origin, this.env);
    }
    if (action === 'admin_list') {
      return jsonResponse(await this.adminView(), 200, origin, this.env);
    }

    if (action === 'promo_create') {
      const code = normalizePromoCode(body.code || '');
      if (!code) {
        return jsonResponse({ ok: false, error: 'Код должен содержать 3–32 символа (буквы, цифры, -, _)' }, 400, origin, this.env);
      }
      const discountPct = sanitizePositiveInt(body.discountPct, 20);
      if (discountPct < 1 || discountPct > 50) {
        return jsonResponse({ ok: false, error: 'Скидка должна быть от 1% до 50%' }, 400, origin, this.env);
      }
      const minSubtotal = sanitizePositiveInt(body.minSubtotal ?? 7000, 7000);
      const maxUses = body.maxUses === 0 ? 0 : Math.max(1, sanitizePositiveInt(body.maxUses ?? 1, 1));
      let expiresAt = null;
      if (body.expiresAt) {
        const ms = Date.parse(String(body.expiresAt));
        if (!Number.isFinite(ms)) {
          return jsonResponse({ ok: false, error: 'Некорректная дата окончания срока' }, 400, origin, this.env);
        }
        expiresAt = new Date(ms).toISOString();
      } else if (body.daysValid !== undefined && body.daysValid !== null && Number(body.daysValid) > 0) {
        const days = Math.min(365, Math.max(1, sanitizePositiveInt(body.daysValid, 30)));
        expiresAt = new Date(Date.now() + days * 86400_000).toISOString();
      }
      this.state.promos = this.state.promos || {};
      const existing = this.state.promos[code];
      this.state.promos[code] = {
        code,
        discountPct,
        minSubtotal,
        maxUses,
        uses: sanitizePositiveInt(existing?.uses, 0),
        expiresAt,
        note: String(body.note || '').trim().slice(0, 120),
        createdAt: existing?.createdAt || new Date().toISOString(),
        lastUsedAt: existing?.lastUsedAt || null
      };
      await this.persist();
      return jsonResponse({ ok: true, created: this.state.promos[code], ...await this.adminView() }, 200, origin, this.env);
    }

    if (action === 'promo_delete') {
      const code = normalizePromoCode(body.code || '');
      if (!code || !this.state.promos?.[code]) {
        return jsonResponse({ ok: false, error: 'Промокод не найден' }, 404, origin, this.env);
      }
      delete this.state.promos[code];
      await this.persist();
      return jsonResponse({ ok: true, deleted: code, ...await this.adminView() }, 200, origin, this.env);
    }

    if (['seed', 'restore_import', 'reset'].includes(action) && Object.keys(this.state.items).length &&
        body.expectedRevision !== (this.state.revision || 0)) {
      return jsonResponse({ ok: false, error: 'Версия склада изменилась. Обновите данные и проверьте изменения ещё раз.' }, 409, origin, this.env);
    }

    if (action === 'restore_import') {
      const backup = this.state.importBackup;
      if (!backup) return jsonResponse({ ok: false, error: 'Нет предыдущего снимка' }, 409, origin, this.env);
      const items = structuredClone(backup.items);
      const deductions = { ...backup.deductions };
      for (const code of new Set([...Object.keys(backup.sold), ...Object.keys(backup.adjusted)])) {
        const row = items[code];
        const delta = backup.adjusted[code] || 0;
        const spent = (deductions[code] || 0) + (backup.sold[code] || 0) + Math.max(0, -delta);
        if (!row || row.initialStock + Math.max(0, delta) < row.initialSpent + spent) {
          return jsonResponse({ ok: false, error: 'Восстановление конфликтует с движениями по артикулу ' + code }, 409, origin, this.env);
        }
        row.initialStock += Math.max(0, delta);
        row.stock = row.initialStock - row.initialSpent;
        deductions[code] = spent;
      }
      Object.assign(this.state, { items, deductions, stockDate: backup.stockDate, snapshotHash: backup.snapshotHash, importBackup: null });
      await this.persist();
      return jsonResponse(await this.adminView(), 200, origin, this.env);
    }

    if (action === 'seed') {
      const rawItems = Array.isArray(body.items) ? body.items : Object.values(body.items || {});
      const nextItems = {};
      for (const raw of rawItems) {
        const norm = normalizeSeedItem(raw);
        if (!norm || nextItems[norm.code]) return jsonResponse({ ok: false, error: 'Некорректная или повторяющаяся строка прайса' }, 400, origin, this.env);
        nextItems[norm.code] = norm;
      }
      if (!Object.keys(nextItems).length) {
        return jsonResponse({ ok: false, error: 'Пустой прайс для импорта' }, 400, origin, this.env);
      }
      const removed = Object.keys(this.state.items).filter(code => !nextItems[code]).sort();
      if (removed.length && JSON.stringify(removed) !== JSON.stringify(body.confirmRemoved)) {
        return jsonResponse({ ok: false, error: 'Подтвердите отсутствующие артикулы', removed }, 409, origin, this.env);
      }
      if (Object.keys(this.state.items).length) {
        this.state.importBackup = { items: this.state.items, deductions: { ...this.state.deductions },
          stockDate: this.state.stockDate, snapshotHash: this.state.snapshotHash, sold: {}, adjusted: {} };
      }
      this.state.items = nextItems;
      this.state.stockDate = String(body.stockDate || new Date().toISOString().slice(0, 10));
      this.state.snapshotHash = String(body.snapshotHash || '');
      if (!body.keepDeductions) {
        this.state.deductions = {};
      }
      await this.persist();
      return jsonResponse({ ok: true, imported: Object.keys(nextItems).length, ...await this.adminView() }, 200, origin, this.env);
    }

    if (action === 'adjust') {
      const code = String(body.code || '').trim();
      const targetItem = this.state.items?.[code];
      if (!targetItem) {
        return jsonResponse({ ok: false, error: 'Артикул не найден' }, 404, origin, this.env);
      }
      const delta = parseInt(body.delta, 10);
      if (!Number.isFinite(delta) || delta === 0) {
        return jsonResponse({ ok: false, error: 'Некорректная корректировка' }, 400, origin, this.env);
      }
      const currentReal = this.realStockFor(code);
      const nextReal = Math.max(0, currentReal + delta);
      const actualDelta = nextReal - currentReal;
      if (this.state.importBackup && actualDelta) {
        const adjusted = this.state.importBackup.adjusted;
        adjusted[code] = (adjusted[code] || 0) + actualDelta;
      }
      if (actualDelta > 0) {
        targetItem.initialStock = sanitizePositiveInt(targetItem.initialStock) + actualDelta;
      } else if (actualDelta < 0) {
        this.state.deductions[code] = sanitizePositiveInt(this.state.deductions[code]) + Math.abs(actualDelta);
      }
      this.state.movements.unshift({
        timestamp: new Date().toISOString(),
        orderNumber: 'ADMIN-ADJ',
        type: 'adjust',
        items: [{ code, qty: -actualDelta }]
      });
      if (this.state.movements.length > 50) this.state.movements.length = 50;
      await this.persist();
      return jsonResponse({ ok: true, ...await this.adminView() }, 200, origin, this.env);
    }

    if (action === 'reset') {
      this.state.importBackup = null;
      this.state.deductions = {};
      this.state.committedOrders = [];
      this.state.movements = [];
      await this.persist();
      return jsonResponse({ ok: true, ...await this.adminView() }, 200, origin, this.env);
    }

    return jsonResponse({ ok: false, error: 'Unknown action' }, 400, origin, this.env);
  }
}

// Verify the Tilda connection before enabling inventory writes.
async function verifyTildaWebhook(request, env, secret) {
  const configured = String(env.STOCK_WEBHOOK_SECRET || '');
  if (configured.length < 32 || !await timingSafeSecretEquals(secret, configured)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  const ledger = env.STOCK_LEDGER.get(env.STOCK_LEDGER.idFromName('global-stock-v1'));
  const internalUrl = 'https://geeknook-internal.invalid/webhook-probe';
  if (request.method === 'GET') return ledger.fetch(new Request(internalUrl));
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST', 'Cache-Control': 'no-store' } });
  }
  const raw = await readBoundedBody(request, MAX_TILDA_WEBHOOK_BYTES);
  if (raw === null) {
    return new Response('Request body too large', { status: 413, headers: { 'Cache-Control': 'no-store' } });
  }
  const parseJson = value => {
    if (typeof value !== 'string') return value;
    try { return JSON.parse(value); } catch (_) { return null; }
  };
  const json = parseJson(raw);
  const payload = json && typeof json === 'object' ? json : Object.fromEntries(new URLSearchParams(raw));
  const payment = parseJson(payload.payment ?? payload.tildapayment);
  const arrayProducts = [payload.products, payload.goods, payment?.products, payment?.goods]
    .map(parseJson).find(Array.isArray);
  // URL-encoded forms may flatten nested arrays into PHP-style bracket keys.
  const indexed = new Map();
  const itemKeys = ['sku', 'externalid', 'quantity', 'options', 'uid'];
  for (const field of Object.keys(payload)) {
    const match = field.match(/^(?:(?:payment|tildapayment)\[(?:products|goods)\]|products|goods)\[(\d{1,4})\](?:\[(\w+)\]|$)/);
    if (!match) continue;
    const [, index, key] = match;
    const item = indexed.get(index) || {};
    if (itemKeys.includes(key)) item[key] = payload[field];
    indexed.set(index, item);
  }
  const items = arrayProducts?.length ? arrayProducts : [...indexed.values()];
  const productCount = items.length;
  const itemFields = itemKeys.filter(key => Object.hasOwn(items[0] || {}, key));
  const stockLines = items.map(item => {
    const sku = item?.sku;
    const quantity = String(item?.quantity ?? '');
    const codes = typeof sku === 'string' && Object.hasOwn(stockSkuMap, sku) ? stockSkuMap[sku] : null;
    return codes?.length && /^[1-9]\d{0,2}$/.test(quantity) ? { sku, codes, quantity: Number(quantity) } : null;
  });
  {
    const receipt = {
      receivedAt: new Date().toISOString(),
      kind: payload.test === 'test' && !productCount ? 'setup' : 'submission',
      bodyFormat: json && typeof json === 'object' ? 'json' :
        request.headers.get('Content-Type')?.includes('application/x-www-form-urlencoded') ? 'form' : 'unknown',
      products: productCount,
      matchedProducts: stockLines.filter(Boolean).length,
      stockLines: stockLines.reduce((sum, codes) => sum + (codes?.codes.length || 0), 0),
      hasPayment: Boolean(payment) || Object.keys(payload).some(key => /^(?:payment|tildapayment)\[/.test(key)),
      orderReference: Boolean(payload['Номер заказа сайта'] || payload['Номер_заказа_сайта'] || payment?.orderid),
      itemFields
    };
    const result = await ledger.fetch(new Request(internalUrl, {
      method: 'POST',
      body: JSON.stringify(receipt)
    }));
    if (!result.ok) return new Response('Diagnostic storage unavailable', { status: 503 });
  }
  if (String(env.STOCK_WEBHOOK_MODE || '') === 'active' && !(payload.test === 'test' && !productCount)) {
    const orderNumber = payload['Номер заказа сайта'] || payload['Номер_заказа_сайта'];
    const validReference = typeof orderNumber === 'string' && /^GN-(?:1C-)?[A-Z0-9_-]{4,40}$/i.test(orderNumber);
    const recordReview = async reason => {
      if (!validReference) return;
      const saved = await ledger.fetch(new Request('https://geeknook-internal.invalid/review-webhook', {
        method: 'POST', body: JSON.stringify({ orderNumber, reason })
      }));
      if (!saved.ok) throw new Error('Cannot store order review');
    };
    if (!validReference || !productCount || !stockLines.every(Boolean)) {
      await recordReview('catalog');
      return new Response('Order could not be matched to stock', { status: 422 });
    }
    const rawComment = String(payload.Comment || payload.Comments || payload.comment || payload.comments || '');
    const commentMatch = rawComment.match(/\[ПРОМОКОД:\s*([A-Z0-9А-ЯЁ_-]{3,32})/iu);
    const promoCode = normalizePromoCode(payload.promo_code || payload.promocode || payment?.promo_code
      || payload['payment[promo_code]'] || payload['tildapayment[promo_code]'] || commentMatch?.[1] || '');
    const rawAmount = payment?.amount ?? payload['payment[amount]'] ?? payload['tildapayment[amount]'] ?? payload.amount ?? payload.Amount ?? '';
    const parsedAmount = Number(String(rawAmount).replace(',', '.').replace(/[^\d.]/g, ''));
    const reportedAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? Math.round(parsedAmount) : 0;
    const result = await ledger.fetch(new Request('https://geeknook-internal.invalid/webhook-commit', {
      method: 'POST',
      body: JSON.stringify({
        action: 'commit',
        orderNumber,
        orderType: orderNumber.startsWith('GN-1C-') ? 'quick_buy' : 'cart',
        promoCode,
        reportedAmount,
        skus: stockLines.map(line => ({ sku: line.sku, quantity: line.quantity })),
        items: stockLines.flatMap(line => line.codes.map(code => ({ code, quantity: line.quantity })))
      })
    }));
    if (!result.ok) {
      const detail = await result.json();
      await recordReview(detail.outOfStock ? 'shortage' : result.status === 409 ? 'conflict' : 'invalid');
      return new Response('Stock could not be confirmed', { status: result.status });
    }
  }
  return new Response('ok', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'geeknook-internal.invalid' || url.pathname === '/webhook-probe') {
      return new Response(null, { status: 404 });
    }
    const webhook = url.pathname.match(/^\/webhooks\/tilda\/([^/]+)$/);
    if (webhook) {
      let secret;
      try {
        secret = decodeURIComponent(webhook[1]);
      } catch (_) {
        return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
      }
      return verifyTildaWebhook(request, env, secret);
    }
    const origin = request.headers.get('Origin') || '';
    if (!isOriginAllowed(origin, env)) {
      return jsonResponse({ ok: false, error: 'Forbidden: Origin not allowed' }, 403, origin, env);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildSecurityHeaders(origin, env) });
    }
    const id = env.STOCK_LEDGER.idFromName('global-stock-v1');
    const stub = env.STOCK_LEDGER.get(id);
    return stub.fetch(request);
  }
};
