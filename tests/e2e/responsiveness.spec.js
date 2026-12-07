// @ts-check
const { test, expect } = require('@playwright/test');
const { setupPageRoutes, checkZeroOverflow } = require('./test-helpers');

/**
 * Suite: R1 - Responsiveness & Zero-Overflow Audit
 * Verifies that all 7 core pages maintain strict horizontal zero-overflow
 * (scrollWidth <= window.innerWidth) across viewports from 320px to 1440px.
 */

const PAGES = [
  { name: 'index', path: '/index.html' },
  { name: 'lab', path: '/lab.html' },
  { name: 'b2b', path: '/b2b.html' },
  { name: 'podstavki', path: '/podstavki-pod-monitor.html' },
  { name: 'kabel-menedzhment', path: '/kabel-menedzhment.html' },
  { name: 'kovriki', path: '/kovriki-dlya-stola.html' },
  { name: 'journal', path: '/journal.html' },
  { name: 'legal', path: '/legal.html' },
];

const VIEWPORTS = [
  { name: 'mobile-320', width: 320, height: 640 },
  { name: 'mobile-375', width: 375, height: 667 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
];

test.describe('R1: Zero-Overflow Audit Across Viewports', () => {
  for (const pageInfo of PAGES) {
    test.describe(`Page: ${pageInfo.name} (${pageInfo.path})`, () => {
      for (const vp of VIEWPORTS) {
        test(`should have zero horizontal overflow at ${vp.width}px (${vp.name})`, async ({ page }) => {
          await setupPageRoutes(page);
          await page.setViewportSize({ width: vp.width, height: vp.height });
          await page.goto(pageInfo.path, { waitUntil: 'domcontentloaded' });
          await page.waitForLoadState('networkidle').catch(() => {});

          const result = await checkZeroOverflow(page);

          if (result.hasOverflow) {
            const offendersList = result.offendingElements
              .map(o => `  - [${o.selector}] width=${o.width}px right=${o.right}px max=${o.innerWidth}px (+${o.overflowPx}px)`)
              .join('\n');
            const errorMsg = `Horizontal overflow detected on ${pageInfo.path} at viewport ${vp.width}px!\n` +
              `scrollWidth (${result.scrollWidth}px) > innerWidth (${result.innerWidth}px).\n` +
              `Top offending elements:\n${offendersList || '  (Root container or overflow-x style)'}`;
            expect(result.scrollWidth, errorMsg).toBeLessThanOrEqual(result.innerWidth);
          } else {
            expect(result.scrollWidth).toBeLessThanOrEqual(result.innerWidth);
          }
        });
      }
    });
  }

  test('Mobile navigation keeps keyboard focus and fits at 320px', async ({ page }) => {
    await setupPageRoutes(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/index.html', { waitUntil: 'domcontentloaded' });

    const open = page.getByRole('button', { name: 'Открыть мобильное меню' });
    await open.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Мобильное меню навигации' });
    await expect(drawer.getByRole('button', { name: 'Закрыть меню' })).toBeFocused();
    expect((await checkZeroOverflow(page)).hasOverflow).toBe(false);

    for (let step = 0; step < 32; step++) {
      await page.keyboard.press('Shift+Tab');
      expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true);
    }

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
  });

  test('Horizontal pill tabs on journal.html do not expand page width at 320px', async ({ page }) => {
    await setupPageRoutes(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/journal.html', { waitUntil: 'domcontentloaded' });

    // Check tabs container
    const filterContainer = page.locator('.category-pills, .tag-pills, .filter-pills, .journal-categories').first();
    if (await filterContainer.count() > 0) {
      const isVisible = await filterContainer.isVisible();
      if (isVisible) {
        // Verify container or child scrolling without widening document
        const overflow = await checkZeroOverflow(page);
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
      }
    }
  });

  test('QuickView multi-thumb gallery never overflows modal card at 1280px or 320px', async ({ page }) => {
    await setupPageRoutes(page);
    for (const vw of [1280, 320]) {
      await page.setViewportSize({ width: vw, height: 800 });
      await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.geekNookApp));

      for (const pid of ['headphone-stand', 'laptop-open', 'focus-station-walnut']) {
        await page.evaluate((id) => window.geekNookApp.openQuickView(id), pid);
        const modalCard = page.locator('#quickViewModal .modal-card');
        await expect(modalCard).toBeVisible();

        const metrics = await page.evaluate(() => {
          const card = document.querySelector('#quickViewModal .modal-card');
          const cr = card.getBoundingClientRect();
          const info = card.querySelector('.quick-view-info');
          const ir = info ? info.getBoundingClientRect() : cr;
          return {
            modalScrollWidth: card.scrollWidth,
            modalClientWidth: card.clientWidth,
            infoEscapesRight: ir.right > cr.right + 2,
            thumbStripScrollable: (card.querySelector('.quick-gallery-thumbs')?.scrollWidth || 0) >= (card.querySelector('.quick-gallery-thumbs')?.clientWidth || 0)
          };
        });
        expect(metrics.modalScrollWidth).toBeLessThanOrEqual(metrics.modalClientWidth + 2);
        expect(metrics.infoEscapesRight).toBe(false);
        await page.evaluate(() => window.geekNookApp.closeModal('quickViewModal'));
      }
    }
  });

  test('Desk mat card size switches fit inside cards at 320px', async ({ page }) => {
    await setupPageRoutes(page);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/kovriki-dlya-stola.html', { waitUntil: 'domcontentloaded' });

    const btnOverflows = await page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('.prod-card').forEach(card => {
        const cr = card.getBoundingClientRect();
        card.querySelectorAll('.size-btn').forEach(btn => {
          const br = btn.getBoundingClientRect();
          if (br.right > cr.right + 2 || br.left < cr.left - 2) bad.push(btn.textContent?.trim());
        });
      });
      return bad;
    });
    expect(btnOverflows).toEqual([]);
  });
});
