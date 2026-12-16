import { expect, test } from '@playwright/test';

test('public pages use the C-Writing identity', async ({ page }) => {
  for (const path of [
    '/',
    '/about/',
    '/lab/',
    '/studio/',
    '/contact/',
    '/writing/',
    '/writing/the-culture-of-technology-events/',
  ]) {
    const response = await page.goto(path);
    expect(response?.ok()).toBe(true);
    const html = await response!.text();
    expect(html).not.toMatch(/personal[\s_-]?page|iv[aá]n[\s_-]+sarapura|sarapura/i);
    await expect(page).toHaveTitle(/C-Writing/);
    await expect(page.getByRole('link', { name: 'C-Writing, inicio' })).toBeVisible();
  }
});
