const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const block = fs.readFileSync('tilda-bundle/focus-station-loader.html', 'utf8');
const cdn = 'https://ggrk52.github.io/geeknook-web/focus-station/';
const options = ['walnut','oak','black'];

test.beforeEach(async ({ page, baseURL }) => {
  await page.addInitScript(() => localStorage.setItem('geeknook_analytics_choice_v1','deny'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (route.request().method() !== 'GET') return route.abort();
    if (url.href.startsWith(cdn)) {
      const file = url.pathname.slice(new URL(cdn).pathname.length);
      return route.fulfill({ path: path.join('focus-station', file) });
    }
    if (url.origin !== new URL(baseURL).origin) return route.abort();
    if (url.pathname === '/focus-station/') return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>T123</title></head><body><div class="t123">${block}</div></body></html>`
    });
    return route.continue();
  });
});

for (const width of [320,375,1440]) {
  test('board tour links match all finishes at ' + width, async ({page}) => {
    await page.setViewportSize({width,height:820});
    for (const [url,selector] of [['/','#boards'],['/podstavki-pod-monitor.html','article.prod-card']]) {
      await page.goto(url,{waitUntil:'domcontentloaded'});
      await expect(page.locator(selector + ' .focus-details')).toHaveCount(3);
      await expect(page.locator('#accessories .focus-details,#mats .focus-details')).toHaveCount(0);
      for (const finish of options) {
        const link = page.locator(selector + ' .focus-details[href="/focus-station/?finish=' + finish + '"]');
        await expect(link).toBeVisible();
        const rect = await link.boundingBox();
        expect(rect.height).toBeGreaterThanOrEqual(44);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.goto('/');
    await page.locator('#focus-station-oak .btn-card-details').click();
    await expect(page.locator('#quickViewModal .focus-details')).toHaveAttribute('href','/focus-station/?finish=oak');
  });
}

test('stand card opens a separate T123 frame and returns to a different finish in the top window', async ({page, baseURL}) => {
  await page.goto('/');
  await page.locator('#focus-station-oak .focus-details').press('Enter');
  const story = page.frameLocator('#gn-focus-host iframe');
  await expect(page.locator('#gn-focus-status')).toBeHidden();
  await expect(story.locator('body')).toHaveAttribute('data-wood','oak');
  await expect(story.locator('.catalog')).toHaveAttribute('href',new URL('/#boards',baseURL).href);
  await story.getByRole('button',{name:'Чёрный'}).click();
  await expect(page).toHaveURL(/finish=black/);
  await story.locator('nav a[href="#space"]').click();
  await expect(page).toHaveURL(/finish=black#space/);
  await story.locator('.buy').click();
  await expect(page).toHaveURL(new URL('/?product=focus-station-black',baseURL).href);
  await expect(page.locator('#quickViewModal h2').first()).toHaveText('Focus Station Black');
});

test('T123 can retry an unavailable frame, keeps campaign tags and strips unrelated parameters', async ({page}) => {
  await page.setViewportSize({width:320,height:640});
  await page.clock.install();
  await page.route(cdn+'index.html*',route=>route.abort(),{times:1});
  await page.goto('/focus-station/?finish=oak&utm_source=demo&private=local#design');
  await page.clock.fastForward(13000);
  await expect(page.getByRole('link',{name:'В каталог подставок'})).toHaveAttribute('href','/#boards');
  await page.getByRole('button',{name:'Повторить загрузку'}).click();
  await expect(page.locator('#gn-focus-status')).toBeHidden();
  const frame = page.locator('#gn-focus-host iframe');
  await expect(frame).not.toHaveAttribute('src',/private/);
  await expect(frame).toHaveAttribute('src',/#design$/);
  await expect(page.frameLocator('#gn-focus-host iframe').locator('.buy')).toHaveAttribute('href',/product=focus-station-oak&utm_source=demo/);
});
