import { test, expect } from '@playwright/test';

test('public editorial transparency', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.locator('main')).toContainText('生成AI');
  await expect(page.locator('main')).toContainText('鑑別');
  await expect(
    page.getByRole('link', { name: '図鑑の編集方針', exact: true }),
  ).toHaveAttribute('href', '/articles/editorial-policy/');
  await expect(
    page.getByRole('link', { name: '運営情報・お問い合わせ' }),
  ).toHaveAttribute('href', '/contact/');
  await page.goto('/articles/editorial-policy/');
  await expect(page.locator('article.reading')).toContainText('生成AI');
  await expect(page.locator('article.reading')).toContainText('無料紹介と有料本編');
  const credit = page.locator('[data-editorial-credit]');
  await expect(credit.locator('a')).toHaveAttribute('href', '/about/');
  await page.goto('/stones/sapphire/');
  await expect(credit.locator('a[href="/about/"]')).toBeVisible();
  await expect(
    credit.locator('a[href="/articles/editorial-policy/"]'),
  ).toBeVisible();
});
