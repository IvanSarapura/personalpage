import { expect, test } from '@playwright/test';

test('ambient background follows the selected theme across navigation', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/lab/');
  const root = page.locator('html');
  await expect(root).toHaveCSS('background-image', /ambient-grain\.svg/);
  const light = await root.evaluate((element) => getComputedStyle(element).backgroundImage);
  const grain = await page.request.get('/ambient-grain.svg');
  expect(grain.ok()).toBeTruthy();

  await page.locator('[data-theme-choice="dark"]').click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  const dark = await root.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(dark).not.toBe(light);

  await page.locator('.navigation a[href="/about/"]').click();
  await expect(page).toHaveURL(/\/about\/$/);
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(root).toHaveCSS('background-image', dark);
});

test('forced colors removes decorative backgrounds', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/lab/');
  await expect(page.locator('html')).toHaveCSS('background-image', 'none');
  await expect(page.locator('[data-lab-view="list"]')).toBeEnabled();
});
