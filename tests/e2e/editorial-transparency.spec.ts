import { test, expect } from '@playwright/test';

test('public editorial transparency', async ({ page }) => {
  const aboutPath = '/about/';
  const policyPath = '/articles/editorial-policy/';
  await page.goto(aboutPath);
  await expect(page.locator('main')).toContainText('生成AI');
  await expect(page.locator('main')).toContainText('鑑別');
  const policyLink = page.getByRole('link', {
    name: '図鑑の編集方針',
    exact: true,
  });
  await expect(policyLink).toHaveAttribute('href', policyPath);
  const contactLink = page.getByRole('link', {
    name: '運営情報・お問い合わせ',
  });
  await expect(contactLink).toHaveAttribute('href', '/contact/');
  await page.goto(policyPath);
  const reading = page.locator('article.reading');
  await expect(reading).toContainText('生成AI');
  await expect(reading).toContainText('無料紹介と有料本編');
  const credit = page.locator('[data-editorial-credit]');
  await expect(credit.locator('a')).toHaveAttribute('href', aboutPath);
  await page.goto('/stones/sapphire/');
  const aboutLink = credit.locator(`a[href="${aboutPath}"]`);
  const stonePolicy = credit.locator(`a[href="${policyPath}"]`);
  await expect(aboutLink).toBeVisible();
  await expect(stonePolicy).toBeVisible();
});
