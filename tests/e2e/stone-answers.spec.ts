import { test, expect } from '@playwright/test';
import entries from '../../src/content/stone-answers.json' with { type: 'json' };

test('public answers show their source and valid navigation', async ({
  page,
}) => {
  for (const entry of entries) {
    await page.goto(`/stones/${entry.slug}/`);
    const answers = page.locator('.stone-answers');
    await expect(answers).toBeVisible();
    await expect(answers.locator('h3')).toHaveCount(2);
    for (const item of entry.answers) {
      await expect(answers).toContainText(item.question);
      await expect(answers).toContainText(item.answer);
      if (item.source)
        await expect(
          answers.locator(`a[href="${item.source.url}"]`).first(),
        ).toBeVisible();
      for (const link of item.links)
        await expect(
          answers.locator(`a[href="/${link.path}"]`).first(),
        ).toBeVisible();
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.goto('/stones/obsidian/');
  await expect(page.locator('.stone-answers')).toHaveCount(0);
});
