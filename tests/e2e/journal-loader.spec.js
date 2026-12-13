const { test, expect } = require('@playwright/test');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

test('Tilda journal loader replaces shell metadata with the article canonical and schema', async ({ page }) => {
  const slug = 'vysota-podstavki-dlya-monitora';
  const canonical = 'https://geeknook.ru/journal?article=' + slug;
  const cdn = 'https://ggrk52.github.io/geeknook-web/';
  const loader = require('node:fs').readFileSync(path.join(root, 'tilda-bundle/journal-loader.html'), 'utf8');
  const requested = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url === canonical) {
      return route.fulfill({ contentType: 'text/html', body:
        '<!doctype html><html lang="ru"><head><title>Журнал</title>' +
        '<link rel="canonical" href="https://geeknook.ru/journal"></head><body>' + loader + '</body></html>' });
    }
    if (url.split('?')[0] === cdn + 'journal/' + slug + '.html') {
      requested.push(url);
      return route.fulfill({ path: path.join(root, 'journal', slug + '.html'), contentType: 'text/html',
        headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    return route.abort();
  });
  await page.goto(canonical);
  await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href', canonical);
  await expect(page.locator('head meta[property="og:url"]')).toHaveAttribute('content', canonical);
  await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute('content', /^https:/);
  await expect(page).toHaveTitle(/Высота подставки для монитора/);
  await expect(page.locator('h1')).toHaveCount(1);
  const schema = JSON.parse(await page.locator('head script[type="application/ld+json"]').textContent());
  expect(schema).toMatchObject({ '@type': 'Article', mainEntityOfPage: canonical });
  expect(requested).toHaveLength(1);
});
