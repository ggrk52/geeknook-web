const { test, expect } = require('@playwright/test');
const { setupPageRoutes } = require('./test-helpers');
for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`hero at ${viewport.width}px`, async ({ page }) => {
    await setupPageRoutes(page);
    await page.setViewportSize(viewport);
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-title')).toBeVisible();
    await expect(page.locator('.hero-actions a').first()).toBeVisible();
    await page.screenshot({ path: `/tmp/geeknook-hero-${viewport.width}.png` });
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
