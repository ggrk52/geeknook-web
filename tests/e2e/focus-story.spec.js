const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page, baseURL }) => {
  await page.addInitScript(() => localStorage.setItem('geeknook_analytics_choice_v1','deny'));
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(baseURL).origin && route.request().method() === 'GET'
      ? route.continue() : route.abort());
});

test('storefront leads to the story, scrolls both ways and opens the selected board', async ({page}) => {
  await page.goto('/');
  expect(await page.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('/focus-station/')))).toBe(false);
  await page.locator('.focus-tour').click();
  await expect(page.locator('body')).toHaveClass(/motion/);
  await page.getByRole('link', {name:'Материалы'}).press('Enter');
  await expect(page.locator('#finish')).toHaveCSS('opacity','1');
  await page.getByRole('button',{name:'Дуб'}).click();
  await expect(page.locator('#finish h2')).toHaveText('Дуб');
  await page.locator('.next').click();
  await expect(page.locator('.guides')).toHaveCSS('opacity','1');
  await page.mouse.wheel(0,-10000);
  await expect(page.locator('.intro')).toHaveCSS('opacity','1');
  await page.locator('nav a[href="#space"]').click();
  await expect(page.locator('#space')).toHaveCSS('opacity','1');
  await page.locator('.buy').click();
  await expect(page.locator('#quickViewModal h2').first()).toHaveText('Focus Station Oak');
  await expect(page.locator('#quickViewModal')).toBeVisible();
});

test('small screens keep the stand and all chapter controls visible', async ({page}) => {
  for (const [width,height] of [[320,568],[375,812],[390,844],[768,1024],[844,390]]) {
    await page.setViewportSize({width,height});
    await page.goto('/focus-station/?finish=black&utm_source=demo#design');
    await expect(page.locator('.guides')).toHaveCSS('opacity','1');
    const wood = await page.locator('.wood').last().boundingBox();
    expect(wood.x).toBeGreaterThanOrEqual(0);
    expect(wood.x + wood.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.locator('.steps button').nth(2)).toHaveAttribute('aria-current','location');
    await page.locator('.steps button').last().click();
    await expect(page.locator('.buy')).toHaveAttribute('href',/product=focus-station-black&utm_source=demo/);
    await expect(page.locator('#space')).toHaveCSS('opacity','1');
    await expect(page.locator('.buy')).toBeInViewport({ratio:1});
  }
});

test('reduced motion retains finish selection and normal reading order', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/focus-station/');
  await expect(page.locator('body')).not.toHaveClass(/motion/);
  await expect(page.locator('#design')).toHaveCSS('position','relative');
  await page.getByRole('button',{name:'Чёрный'}).press('Enter');
  await expect(page.locator('.buy')).toHaveAttribute('href',/product=focus-station-black/);
  await page.reload();
  await expect(page.locator('#finish h2')).toHaveText('Чёрный');
});
