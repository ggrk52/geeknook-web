#!/usr/bin/env node
/**
 * Single Source of Truth catalog sync & parity verifier.
 * Source of truth: js/products-data.js (GEEKNOOK_DATA + VERIFIED_CATALOGUE).
 * Usage:
 *   node scripts/sync-catalog.mjs --check   # Fail if any storefront HTML/Worker price drifts
 *   node scripts/sync-catalog.mjs           # Sync prices across index.html & category landings
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const checkOnly = process.argv.includes('--check');

function formatRub(n) {
  return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
}

function loadProductsCatalog() {
  const code = fs.readFileSync(path.join(ROOT, 'js/products-data.js'), 'utf8');
  const noop = () => {};
  const sandbox = {
    window: null,
    document: { addEventListener: noop, querySelectorAll: () => [], getElementById: () => null },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    location: { href: 'https://geeknook.ru/', hostname: 'geeknook.ru' },
    fetch: async () => ({ ok: false, json: async () => ({}) }),
    CustomEvent: class {},
    addEventListener: noop,
    removeEventListener: noop,
    dispatchEvent: noop,
    setTimeout: noop,
    clearTimeout: noop,
    console
  };
  sandbox.window = sandbox;
  vm.runInNewContext(`${code}\nthis.__EXPORT = { GEEKNOOK_DATA, VERIFIED_CATALOGUE };`, sandbox);
  const { GEEKNOOK_DATA, VERIFIED_CATALOGUE } = sandbox.__EXPORT;
  const byId = new Map();
  for (const item of [
    ...(GEEKNOOK_DATA.boards || []),
    ...(GEEKNOOK_DATA.accessories || []),
    ...(GEEKNOOK_DATA.mats || [])
  ]) {
    byId.set(item.id, item);
  }
  const bundleById = new Map();
  for (const b of (GEEKNOOK_DATA.bundles || [])) {
    bundleById.set(b.id, b);
  }
  return { GEEKNOOK_DATA, VERIFIED_CATALOGUE, byId, bundleById };
}

function syncIndexHtml(catalog, diffs) {
  const filePath = path.join(ROOT, 'index.html');
  let html = fs.readFileSync(filePath, 'utf8');
  const orig = html;

  // 1. Product cards with data-product-id
  html = html.replace(
    /(<div\b[^>]*\bdata-product-id="([^"]+)"[\s\S]*?<span\s+class="price-current">)([^<]*)(<\/span>)/g,
    (full, prefix, id, currentText, suffix) => {
      const item = catalog.byId.get(id);
      if (!item) return full;
      const options = item.options?.lengths || item.options?.sizes || item.options?.variants || [''];
      const prices = options.map(option => Number(item.optionPrices?.[option] ?? item.price) || 0);
      const minPrice = Math.min(...prices);
      const varies = new Set(prices).size > 1;
      const expected = (varies ? 'от ' : '') + formatRub(minPrice);
      if (currentText.trim() !== expected) {
        diffs.push(`index.html [${id}]: "${currentText.trim()}" -> "${expected}"`);
      }
      return `${prefix}${expected}${suffix}`;
    }
  );

  // 2. Bundle cards with addBundleToCart('...')
  html = html.replace(
    /(<div\s+class="bundle-card">[\s\S]*?<div\s+class="bundle-badge-ribbon">)([^<]*)(<\/div>[\s\S]*?<span\s+class="bundle-old-price">)([^<]*)(<\/span>\s*<span\s+class="bundle-current-price">)([^<]*)(<\/span>\s*<span\s+class="bundle-savings-tag">)([^<]*)(<\/span>[\s\S]*?addBundleToCart\('([^']+)'\))/g,
    (full, p1, badge, p2, oldText, p3, curText, p4, savText, p5, bundleId) => {
      const bundle = catalog.bundleById.get(bundleId);
      if (!bundle) return full;
      const expOld = formatRub(bundle.oldPrice);
      const expCur = formatRub(bundle.price);
      const expSav = bundle.savings;
      if (badge.trim() !== bundle.badge) diffs.push(`index.html bundle [${bundleId}] badge: "${badge.trim()}" -> "${bundle.badge}"`);
      if (oldText.trim() !== expOld) diffs.push(`index.html bundle [${bundleId}] old: "${oldText.trim()}" -> "${expOld}"`);
      if (curText.trim() !== expCur) diffs.push(`index.html bundle [${bundleId}] price: "${curText.trim()}" -> "${expCur}"`);
      if (savText.trim() !== expSav) diffs.push(`index.html bundle [${bundleId}] savings: "${savText.trim()}" -> "${expSav}"`);
      return `${p1}${bundle.badge}${p2}${expOld}${p3}${expCur}${p4}${expSav}${p5}`;
    }
  );

  if (!checkOnly && html !== orig) {
    fs.writeFileSync(filePath, html, 'utf8');
  }
}

function syncPodstavkiHtml(catalog, diffs) {
  const filePath = path.join(ROOT, 'podstavki-pod-monitor.html');
  let html = fs.readFileSync(filePath, 'utf8');
  const orig = html;

  const map = [
    { key: 'walnut', id: 'focus-station-walnut' },
    { key: 'oak', id: 'focus-station-oak' },
    { key: 'black', id: 'focus-station-black' }
  ];

  for (const { key, id } of map) {
    const item = catalog.byId.get(id);
    if (!item) continue;
    const p85 = formatRub(item.optionPrices?.['85 см'] ?? item.price);
    const p116 = formatRub(item.optionPrices?.['116 см'] ?? item.price);

    html = html.replace(
      new RegExp(`(<span\\s+class="price-main"\\s+id="${key}-price">)([^<]*)(</span>)`),
      (m, p, cur, s) => {
        if (cur.trim() !== p85) diffs.push(`podstavki-pod-monitor.html [#${key}-price]: "${cur.trim()}" -> "${p85}"`);
        return `${p}${p85}${s}`;
      }
    );

    html = html.replace(
      new RegExp(`(${key}:\\s*\\{\\s*'85':\\s*\\{\\s*price:\\s*')([^']+)('([\\s\\S]*?)'116':\\s*\\{\\s*price:\\s*')([^']+)(')`),
      (m, a, cur85, mid, _, cur116, end) => {
        if (cur85 !== p85) diffs.push(`podstavki-pod-monitor.html [${key}.85]: "${cur85}" -> "${p85}"`);
        if (cur116 !== p116) diffs.push(`podstavki-pod-monitor.html [${key}.116]: "${cur116}" -> "${p116}"`);
        return `${a}${p85}${mid}${p116}${end}`;
      }
    );
  }

  if (!checkOnly && html !== orig) {
    fs.writeFileSync(filePath, html, 'utf8');
  }
}

function syncKovrikiHtml(catalog, diffs) {
  const filePath = path.join(ROOT, 'kovriki-dlya-stola.html');
  let html = fs.readFileSync(filePath, 'utf8');
  const orig = html;

  for (const [id, spanAttr] of [
    ['desk-mat-light', 'id="light-price"'],
    ['desk-mat-dark', 'id="dark-price"'],
    ['desk-mat-xl', null],
    ['desk-mat-double', null]
  ]) {
    const item = catalog.byId.get(id);
    if (!item) continue;
    const expected = formatRub(item.price);
    if (spanAttr) {
      html = html.replace(
        new RegExp(`(<span\\s+class="price-main"\\s+${spanAttr}>)([^<]*)(</span>)`),
        (m, p, cur, s) => {
          if (cur.trim() !== expected) diffs.push(`kovriki-dlya-stola.html [${id}]: "${cur.trim()}" -> "${expected}"`);
          return `${p}${expected}${s}`;
        }
      );
    } else {
      html = html.replace(
        new RegExp(`(id="${id}"[\\s\\S]*?<span\\s+class="price-main">)([^<]*)(</span>)`),
        (m, p, cur, s) => {
          if (cur.trim() !== expected) diffs.push(`kovriki-dlya-stola.html [${id}]: "${cur.trim()}" -> "${expected}"`);
          return `${p}${expected}${s}`;
        }
      );
    }
  }

  if (!checkOnly && html !== orig) {
    fs.writeFileSync(filePath, html, 'utf8');
  }
}

function syncKabelHtml(catalog, diffs) {
  const filePath = path.join(ROOT, 'kabel-menedzhment.html');
  let html = fs.readFileSync(filePath, 'utf8');
  const orig = html;
  const aliasMap = { 'cable-mini': 'cable-organizer-mini', 'magnetic-catch': 'magnetic-catch' };

  html = html.replace(
    /(<span\s+class="price-main">)([^<]*)(<\/span>[\s\S]*?addToCartCable\(\s*'([^']+)',\s*'([^']+)',\s*)(\d+)/g,
    (m, p1, curText, p2, id, title, numPrice) => {
      const canonicalId = aliasMap[id] || id;
      const item = catalog.byId.get(canonicalId);
      if (!item) return m;
      const expectedText = formatRub(item.price);
      const expectedNum = String(item.price);
      if (curText.trim() !== expectedText || numPrice !== expectedNum) {
        diffs.push(`kabel-menedzhment.html [${id}]: "${curText.trim()}" / ${numPrice} -> "${expectedText}" / ${expectedNum}`);
      }
      return `${p1}${expectedText}${p2}${expectedNum}`;
    }
  );

  if (!checkOnly && html !== orig) {
    fs.writeFileSync(filePath, html, 'utf8');
  }
}

function verifyWorkerBundles(catalog, diffs) {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'cloudflare-worker/src/index.js'), 'utf8');
  for (const bundle of catalog.bundleById.values()) {
    const match = workerSrc.match(new RegExp(`'${bundle.sku}':\\s*(\\d+)`));
    if (!match) {
      diffs.push(`cloudflare-worker/src/index.js: missing BUNDLE_SKU_RRP for ${bundle.sku}`);
    } else if (Number(match[1]) !== Number(bundle.price)) {
      diffs.push(`cloudflare-worker/src/index.js [${bundle.sku}]: ${match[1]} -> ${bundle.price}`);
    }
  }
}

const catalog = loadProductsCatalog();
const diffs = [];
syncIndexHtml(catalog, diffs);
syncPodstavkiHtml(catalog, diffs);
syncKovrikiHtml(catalog, diffs);
syncKabelHtml(catalog, diffs);
verifyWorkerBundles(catalog, diffs);

if (diffs.length) {
  console.log((checkOnly ? 'PRICE DRIFT DETECTED:\n' : 'Synced catalog prices:\n') + diffs.map(d => ' - ' + d).join('\n'));
  if (checkOnly) process.exit(1);
} else {
  console.log(`Catalog Single Source of Truth OK (${catalog.byId.size} products, ${catalog.bundleById.size} bundles verified).`);
}
