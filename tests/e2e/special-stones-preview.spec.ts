import { test, expect } from '@playwright/test';

const chapters = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
];
for (const [index, chapter] of chapters.entries()) {
  test(
    'special stones preview uses shared layout and chapter navigation: ' +
      chapter,
    async ({ page }) => {
      await page.goto('/special-stones/chapter-' + chapter + '/');
      const preview = page.locator('article.chapter-preview');
      await expect(preview).toBeVisible();
      await expect(
        preview.getByRole('link', { name: '登場する宝石を見る ↓' }),
      ).toHaveAttribute('href', '#chapter-gallery');
      await expect(preview.locator('[data-feature]')).toHaveCount(10);
      const navigation = preview.getByRole('navigation', {
        name: 'スペシャルストーンの章移動',
      });
      await expect(
        navigation.getByRole('link', { name: '記事一覧へ戻る' }),
      ).toHaveAttribute('href', '/special-stones/');
      if (index > 0)
        await expect(
          navigation.getByRole('link', { name: /前の章/ }),
        ).toHaveAttribute(
          'href',
          '/special-stones/chapter-' + chapters[index - 1] + '/',
        );
      if (index < chapters.length - 1)
        await expect(
          navigation.getByRole('link', { name: /次の章/ }),
        ).toHaveAttribute(
          'href',
          '/special-stones/chapter-' + chapters[index + 1] + '/',
        );
      await expect(preview).not.toContainText('画像準備中');
      await expect(preview.locator('#chapter-gallery')).toBeVisible();
      const widths = await preview
        .locator(
          '#chapter-gallery :is(.gem-grid, .special-gem-grid, .rutile-grid)',
        )
        .evaluateAll((grids) =>
          grids.map((grid) => {
            const cards = Array.from(grid.children).filter(
              (el) => el.tagName === 'ARTICLE',
            );
            const outer = grid.getBoundingClientRect();
            return {
              display: getComputedStyle(grid).display,
              count: cards.length,
              gap: getComputedStyle(grid).columnGap,
              overflow: cards.some((el) => {
                const rect = el.getBoundingClientRect();
                return (
                  rect.left < outer.left - 1 || rect.right > outer.right + 1
                );
              }),
              centered: cards.every(
                (el) => getComputedStyle(el).textAlign === 'center',
              ),
            };
          }),
        );
      expect(widths.length).toBeGreaterThan(0);
      for (const grid of widths) {
        expect(grid.display).toBe('flex');
        expect(grid.count).toBeGreaterThan(0);
        expect(grid.overflow).toBe(false);
        expect(grid.centered).toBe(true);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
    },
  );
}

test('chapter two hero text remains readable on the light background', async ({
  page,
}) => {
  await page.goto('/special-stones/chapter-two/');
  const hero = page.locator('.cosmic-hero');
  for (const label of await hero.locator('.overline, .meta').all()) {
    await expect(label).toBeVisible();
    await expect(label).toHaveCSS('color', 'rgb(98, 93, 130)');
  }
  await expect(hero.locator('.lead')).toHaveCSS('color', 'rgb(81, 70, 92)');
  await expect(hero.locator('h1')).toHaveCSS('text-shadow', 'none');
});

test('chapter eleven has all twenty-five relics and the celestial atlas', async ({
  page,
}) => {
  await page.goto('/special-stones/chapter-eleven/');
  const preview = page.locator('article.chapter-preview');
  await expect(preview.locator('[data-preview-gem]')).toHaveCount(25);
  await expect(preview.locator('.relic-grid article')).toHaveCount(3);
  await expect(preview.locator('.moon-phases > div')).toHaveCount(5);
  await expect(preview).not.toContainText('表紙準備中');
  for (const img of await preview.locator('#chapter-gallery img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
  }
});

test('chapter eleven aligns relic artwork and gives each family equal card widths', async ({
  page,
}) => {
  await page.goto('/special-stones/chapter-eleven/');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const geometry = await page.locator('.celestial').evaluate((root) => {
      const relics = [...root.querySelectorAll('.relic-grid article')];
      const cards = [...root.querySelectorAll('.gem-grid > article')];
      const centers = relics.map((card) => {
        const a = card.getBoundingClientRect();
        const b = card.querySelector('img')!.getBoundingClientRect();
        return Math.abs(a.left + a.width / 2 - b.left - b.width / 2);
      });
      const widths = cards.map((card) => card.getBoundingClientRect().width);
      return {
        centers,
        widthDifference: Math.max(...widths) - Math.min(...widths),
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
      };
    });
    expect(geometry.centers.every((delta) => delta < 2)).toBe(true);
    expect(geometry.widthDifference).toBeLessThan(2);
    expect(geometry.overflow).toBe(false);
  }
  await expect(page.locator('[data-family="II"] .group-title')).toHaveCSS(
    'background-color',
    'rgb(239, 224, 196)',
  );
  await expect(
    page.locator('[data-phase="new"] svg circle').first(),
  ).toHaveAttribute('fill', '#171f35');
  await expect(
    page.locator('[data-phase="full"] svg circle').nth(1),
  ).toHaveAttribute('fill', '#e5c995');
});

test('public stone and chapter links are reciprocal without private content', async ({
  page,
}) => {
  await page.goto('/special-stones/chapter-one/');
  const section = page.locator('.chapter-related-stones');
  await expect(section.locator('a')).toHaveCount(3);
  const sapphire = section.getByRole('link', { name: 'サファイア ↗' });
  await expect(sapphire).toHaveAttribute('href', '/stones/sapphire/');
  await sapphire.click();
  const related = page.locator('[data-related-chapters]');
  await expect(
    related.locator('a[href="/special-stones/chapter-one/"]'),
  ).toBeVisible();
  await expect(related).toContainText('無料紹介');
  const schemas = (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).map((value) => JSON.parse(value));
  const article = schemas.find((value) => value['@type'] === 'Article');
  expect(article.publisher.url).toBeTruthy();
  const links = await page
    .locator('#references a')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
  for (const citation of article.citation || [])
    expect(links).toContain(citation);
  await page.goto('/special-stones/');
  const collectionSchemas = (
    await page.locator('script[type="application/ld+json"]').allTextContents()
  ).map((value) => JSON.parse(value));
  const collection = collectionSchemas.find(
    (value) => value['@type'] === 'CollectionPage',
  );
  expect(collection.mainEntity.itemListElement).toHaveLength(11);
  expect(
    collection.mainEntity.itemListElement.map(
      (value: { url: string }) => new URL(value.url).pathname,
    ),
  ).toContain('/special-stones/chapter-one/');
});
