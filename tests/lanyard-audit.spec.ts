import { expect, test } from '@playwright/test';

test('the audit viewer loads and switches between the original models', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const reference = page.waitForResponse((response) =>
    response.url().includes('Lanyard_Reference.glb'),
  );
  await page.goto('/lanyard-audit/');
  const supportsWebGL = await page.evaluate(() =>
    Boolean(document.createElement('canvas').getContext('webgl2')),
  );
  test.skip(!supportsWebGL, 'WebGL 2 is not available in this browser');
  expect((await reference).ok()).toBe(true);
  await expect(page.locator('canvas')).toBeVisible();
  const dynamic = page.waitForResponse((response) =>
    response.url().includes('Lanyard_Dynamic.glb'),
  );
  await page.getByLabel('Modelo').selectOption('Dynamic');
  expect((await dynamic).ok()).toBe(true);
  await page.getByLabel('Mostrar anclajes y ejes').uncheck();
  await expect(page.getByLabel('Mostrar anclajes y ejes')).not.toBeChecked();
  await page.getByLabel('Modelo').selectOption('Ribbon');
  await expect(page.getByLabel('Deformación')).toBeVisible();
  await page.waitForTimeout(1000);
  const rest = await page.locator('canvas').screenshot();
  await page.getByLabel('Deformación').selectOption('combined');
  await page.waitForTimeout(1000);
  const deformed = await page.locator('canvas').screenshot();
  expect(rest.equals(deformed)).toBe(false);
  expect(errors).toEqual([]);
});
