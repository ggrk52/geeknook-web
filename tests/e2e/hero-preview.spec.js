const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');
for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`hero at ${viewport.width}px`, async ({ page }, testInfo) => {
    await setupPageRoutes(page);
    await page.setViewportSize(viewport);
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-title')).toBeVisible();
    await expect(page.locator('.hero-actions a').first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`geeknook-hero-${viewport.width}.png`) });
    const width = await page.evaluate(() => ({ screen: innerWidth, doc: document.documentElement.scrollWidth }));
    expect(width.doc).toBeLessThanOrEqual(width.screen);
  });
}

test('desktop starts the hero video once and reduced motion keeps the poster', async ({ context }) => {
  for (const mode of ['no-preference', 'reduce']) {
    const page = await context.newPage();
    await setupPageRoutes(page);
    await page.emulateMedia({ reducedMotion: mode });
    const requests = [];
    page.on('request', request => {
      if (request.resourceType() === 'media') requests.push(request.url());
    });
    await page.goto('/index.html');
    const video = page.locator('.hero-video-bg');
    await expect(video).toHaveAttribute('data-start-scheduled', 'true');
    if (mode === 'reduce') {
      await expect(video).not.toHaveAttribute('src', /.+/);
      expect(requests).toHaveLength(0);
    } else {
      await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThan(0);
      expect(requests).toHaveLength(1);
    }
    await page.close();
  }
});

test('mobile viewport keeps hero poster without fetching video media', async ({ page }) => {
  await setupPageRoutes(page);
  await page.setViewportSize({ width: 375, height: 812 });
  const mediaRequests = [];
  page.on('request', request => {
    if (request.resourceType() === 'media') mediaRequests.push(request.url());
  });
  await page.goto('/index.html');
  const video = page.locator('.hero-video-bg');
  await expect(video).toHaveAttribute('data-start-scheduled', 'true');
  await page.waitForTimeout(250);
  await expect(video).not.toHaveAttribute('src', /.+/);
  expect(mediaRequests).toHaveLength(0);
});

test('tilda-loader renders storefront cleanly and shows accessible error + retry on required CSS failure', async ({ page }) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const fragment = fs.readFileSync(path.resolve(process.cwd(), 'tilda-bundle/tilda-loader.html'), 'utf8');
  await setupPageRoutes(page);
  await page.route('**/tilda-loader-host', route => route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"></head><body>${fragment}</body></html>`
  }));
  await page.addInitScript(() => {
    window.GEEKNOOK_CDN_URL = window.location.origin + '/';
  });
  // Happy boot
  await page.goto('/tilda-loader-host', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#geeknook-mount-point #hero')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#gn-site-loader')).toBeHidden();

  // Required CSS asset fails -> alert message + focused Retry button
  await page.route('**/css/modern-style.min.css*', route => route.abort('failed'));
  await page.goto('/tilda-loader-host', { waitUntil: 'domcontentloaded' });
  const alert = page.locator('#gn-site-loader [role="alert"]');
  await expect(alert).toContainText('Не удалось загрузить страницу', { timeout: 10000 });
  await expect(page.locator('#gn-site-loader button')).toHaveText('Попробовать снова');
});

test('journal ?article= URLs from sitemap match source HTML metadata in canonical, title, and Open Graph', async ({ page }) => {
  await setupPageRoutes(page);
  const sampleSlugs = [
    'kompyuternyy-kovrik-kak-vybrat-pod-svoy-stol-a-ne-pod-kartinku',
    'podstavka-dlya-monitora-zachem-ona-nuzhna-i-kak-vybrat',
    'kabel-menedzhment-rabochego-stola-sistema-vmesto-styazhek'
  ];

  for (const slug of sampleSlugs) {
    const sourceHtml = await (await page.request.get(`/journal/${slug}.html`)).text();
    const expectedHeadline = (sourceHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').replace(/<[^>]+>/g, '').trim();
    const expectedDesc = sourceHtml.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] || '';

    await page.goto(`/journal.html?article=${encodeURIComponent(slug)}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#articleContentInner h1')).toContainText(expectedHeadline);

    const meta = await page.evaluate(() => ({
      title: document.title,
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
      description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
      ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content'),
      ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute('content'),
      ogDesc: document.querySelector('meta[property="og:description"]')?.getAttribute('content')
    }));
    expect(meta.title).toContain(expectedHeadline);
    expect(meta.canonical).toBe(`https://geeknook.ru/journal?article=${slug}`);
    expect(meta.ogUrl).toBe(meta.canonical);
    expect(meta.ogTitle).toBe(meta.title);
    expect(meta.description).toBe(expectedDesc);
    expect(meta.ogDesc).toBe(expectedDesc);
  }
});

test('Antigravity holiday snow, header garland, toggle persistence, reduced motion, and 320px layout work cleanly', async ({ page, context }) => {
  await setupPageRoutes(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.geekNookApp.holidaySnowManager?.initialized);

  const canvas = page.locator('#geeknookSnowCanvas');
  const garland = page.locator('#geeknookHeaderGarland');
  const snowBtn = page.locator('#snowToggleBtn');

  await expect(page.locator('html')).toHaveClass(/gn-holiday-active/);
  await expect(canvas).toBeVisible();
  await expect(garland).toBeVisible();
  await expect(snowBtn).toHaveAttribute('aria-pressed', 'true');

  const canvasStyle = await canvas.evaluate((el) => ({
    pointerEvents: getComputedStyle(el).pointerEvents,
    position: getComputedStyle(el).position,
    width: el.width,
    height: el.height
  }));
  expect(canvasStyle.pointerEvents).toBe('none');
  expect(canvasStyle.position).toBe('fixed');
  expect(canvasStyle.width).toBeGreaterThan(0);

  // Toggle off and verify persistence across reload
  await snowBtn.click();
  await expect(page.locator('html')).not.toHaveClass(/gn-holiday-active/);
  await expect(snowBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(canvas).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('geeknook_holiday_snow_v1'))).toBe('off');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.geekNookApp && window.geekNookApp.holidaySnowManager?.initialized);
  await expect(page.locator('html')).not.toHaveClass(/gn-holiday-active/);
  await expect(canvas).toBeHidden();

  // Re-enable via Command Palette
  await page.locator('#snowToggleBtn').click();
  await expect(page.locator('html')).toHaveClass(/gn-holiday-active/);
  await expect(canvas).toBeVisible();

  // Mobile 320px: zero horizontal overflow and mobile drawer snow button has >= 44x44px target
  await page.setViewportSize({ width: 320, height: 667 });
  const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(overflow320).toBe(true);
  await page.locator('.mobile-menu-btn').click();
  const mobileSnowBtn = page.locator('#mobileSnowToggleBtn');
  await expect(mobileSnowBtn).toBeVisible();
  const box = await mobileSnowBtn.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);

  // Reduced motion stops snow canvas animation completely
  const reducedPage = await context.newPage();
  await setupPageRoutes(reducedPage);
  await reducedPage.emulateMedia({ reducedMotion: 'reduce' });
  await reducedPage.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await reducedPage.waitForFunction(() => window.geekNookApp && window.geekNookApp.holidaySnowManager?.initialized);
  expect(await reducedPage.evaluate(() => window.geekNookApp.holidaySnowManager.rafId)).toBe(0);
  await expect(reducedPage.locator('#geeknookSnowCanvas')).toHaveCount(0);
  await reducedPage.close();

  // Low-end device caps DPR, particle count, and frame rate; saveData skips animation loop
  const lowEndPage = await context.newPage();
  await setupPageRoutes(lowEndPage);
  await lowEndPage.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 });
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 });
  });
  await lowEndPage.setViewportSize({ width: 1280, height: 800 });
  await lowEndPage.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await lowEndPage.waitForFunction(() => window.geekNookApp && window.geekNookApp.holidaySnowManager?.initialized);
  const lowEndMetrics = await lowEndPage.evaluate(() => {
    const m = window.geekNookApp.holidaySnowManager;
    return { isLowEnd: m.isLowEnd, dpr: m.dpr, count: m.particles.length, minFrameMs: m.minFrameMs };
  });
  expect(lowEndMetrics.isLowEnd).toBe(true);
  expect(lowEndMetrics.dpr).toBe(1);
  expect(lowEndMetrics.count).toBeLessThanOrEqual(42);
  expect(lowEndMetrics.minFrameMs).toBeGreaterThanOrEqual(30);
  await lowEndPage.close();

  const saveDataPage = await context.newPage();
  await setupPageRoutes(saveDataPage);
  await saveDataPage.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', { get: () => ({ saveData: true }) });
  });
  await saveDataPage.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await saveDataPage.waitForFunction(() => window.geekNookApp && window.geekNookApp.holidaySnowManager?.initialized);
  await expect(saveDataPage.locator('html')).toHaveClass(/gn-holiday-lite/);
  expect(await saveDataPage.evaluate(() => window.geekNookApp.holidaySnowManager.rafId)).toBe(0);
  await saveDataPage.close();
});
