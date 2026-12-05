import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { productionHtml, productionScript } from '../src/production-screen.mjs';
import { specialChapters } from '../src/catalog.mjs';

// Synthetic content only. Never store the actual paid manuscript in GitHub.
const chapter = specialChapters.find((c) => c.id === 'chapter-eleven');
const names = chapter.preview.map((g) => g.name);
const principals = [names[0], names[12], names[20]];
const fixture = [
  '# Reader fixture',
  '*Italic fixture*',
  '[Safe reference](https://example.test/)',
  '[Unsafe reference](javascript:alert(1))',
  '<img src=x onerror="window.xss=true">',
  ...principals.map(
    (name, i) => '## 第' + ['一', '二', '三'][i] + 'の宝石｜' + name,
  ),
  '## LUNAR GRIMOIRE — Fixture',
  ...names.slice(0, 12).map((name) => '### ' + name + ' — Fixture'),
  '## SOLAR GRIMOIRE — Fixture',
  ...names.slice(12, 20).map((name) => '### ' + name + ' — Fixture'),
  '## ECLIPSE GRIMOIRE — Fixture',
  ...names.slice(20).map((name) => '### ' + name + ' — Fixture'),
  '## CELESTIAL ATLAS — Fixture',
  ':::triangle',
  ...principals.map((n) => n + '|Fixture|Symbol'),
  'Boundary|Fixture',
  ':::',
  '## Comparison fixture',
  '| Stone | Appearance | Symbol |',
  '|---|---|---|',
  ...names.map((name) => '| ' + name + ' | Fixture | Symbol |'),
  '## Recipe fixture',
  ':::pair',
  ...Array.from(
    { length: 12 },
    (_, i) => names[i] + ' × ' + names[i + 1] + '|Pair|Fixture|Tip',
  ),
  ':::',
  '## THE RELIC ORACLE — Fixture',
  ':::quiz',
  ...Array.from({ length: 4 }, (_, i) => 'Q|Question ' + i + '|A|B|C|D'),
  ...['A', 'B', 'C', 'D'].map(
    (v, i) => v + '|Type ' + v + '|' + names[i] + '|Fixture',
  ),
  ':::',
].join('\n');

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  let authorized = false;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const json = (status, data) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    if (url.origin !== 'https://almeagem.com') return route.abort();
    if (url.pathname === '/members/')
      return route.fulfill({ contentType: 'text/html', body: productionHtml });
    if (url.pathname === '/__special-members__/app.js')
      return route.fulfill({
        contentType: 'text/javascript',
        body:
          'const ALMEA_SALES_ENABLED = false;\nconst ALMEA_CHAPTERS = ' +
          JSON.stringify(specialChapters) +
          ';\n' +
          productionScript,
      });
    if (url.pathname === '/api/auth/restore')
      return authorized
        ? json(200, { access_token: 'fixture', email: 'test@example.test' })
        : json(401, {});
    if (url.pathname === '/api/account')
      return json(200, {
        purchased_articles: authorized ? [chapter.id] : [],
        available_articles: [chapter.id],
        membership_until: null,
      });
    if (url.pathname === '/api/articles/' + chapter.id) {
      if (
        !authorized ||
        route.request().headers().authorization !== 'Bearer fixture'
      )
        return json(403, {});
      return route.fulfill({ contentType: 'text/markdown', body: fixture });
    }
    if (
      /^\/(special-stones|images)\/[a-zA-Z0-9_./-]+\.(webp|jpg|png)$/.test(
        url.pathname,
      )
    ) {
      const file = join('dist', url.pathname.slice(1));
      if (!existsSync(file)) return json(404, {});
      return route.fulfill({
        contentType: url.pathname.endsWith('.webp')
          ? 'image/webp'
          : url.pathname.endsWith('.jpg')
            ? 'image/jpeg'
            : 'image/png',
        body: readFileSync(file),
      });
    }
    return json(404, {});
  });

  const url =
    'https://almeagem.com/members/?view=reader&article=chapter-eleven';
  await page.goto(url);
  await page.locator('#auth-section').waitFor();
  assert.equal(await page.locator('#reader-section').isVisible(), false);
  authorized = true;
  await page.goto(url);
  await page.locator('#reader-section').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.celestial-relic img').count(), 3);
  assert.equal(
    await page.locator('#reader-copy em').textContent(),
    'Italic fixture',
  );
  assert.equal(await page.locator('#reader-copy a').count(), 1);
  assert.equal(
    await page.locator('#reader-copy a').getAttribute('href'),
    'https://example.test/',
  );
  assert.equal(await page.evaluate(() => window.xss === true), false);
  assert.equal(await page.locator('.celestial-atlas > div').count(), 5);
  assert.equal(
    await page
      .locator('[data-phase="new"] circle')
      .first()
      .getAttribute('fill'),
    '#171f35',
  );
  assert.equal(
    await page
      .locator('[data-phase="full"] circle')
      .nth(1)
      .getAttribute('fill'),
    '#e5c995',
  );
  const artwork = page.locator('#reader-copy .cosmic-specimen img');
  assert.equal(await artwork.count(), 28);
  for (const img of await artwork.all()) {
    await img.scrollIntoViewIfNeeded();
    await img.evaluate((node) => node.decode());
    assert.ok(await img.evaluate((node) => node.naturalWidth > 0));
  }
  assert.equal(await artwork.count(), 28);
  assert.equal(await page.locator('.supp-triangle .supp-node').count(), 4);
  assert.equal(await page.locator('.supp-pairs .supp-pair').count(), 12);
  assert.equal(await page.locator('.supp-compare tbody tr').count(), 25);
  const quiz = page.locator('.supp-choices');
  const submit = quiz.getByRole('button', { name: '診断結果を見る' });
  assert.equal(await submit.isDisabled(), true);
  for (let type = 0; type < 4; type++) {
    for (const field of await quiz.locator('fieldset').all())
      await field.locator('button').nth(type).click();
    await submit.click();
    assert.ok(
      (await quiz.locator('.supp-result').textContent()).includes(
        'Type ' + 'ABCD'[type],
      ),
    );
    await quiz.getByRole('button', { name: 'もう一度診断する' }).click();
    assert.equal(await submit.isDisabled(), true);
  }
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'Chapter XI private reader fixture: all 28 images, triangle, table, recipes, four quiz outcomes and responsive layouts passed.',
  );
} finally {
  await browser.close();
}
