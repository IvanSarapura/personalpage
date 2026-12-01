import { expect, test } from '@playwright/test';

test('Studio keeps the scene visible when WebGL is available', async ({ page }) => {
  await page.goto('/studio/');
  const supportsWebGL = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  });
  test.skip(!supportsWebGL, 'WebGL 2 is not available in this browser');

  await expect(page.locator('.lanyard-scene canvas')).toBeVisible();
  await expect(page.locator('.lanyard-message')).toHaveCount(0, { timeout: 30_000 });
  await page.waitForTimeout(500);
  await expect(page.locator('.lanyard-message')).toHaveCount(0);
});

test('Studio displays a fallback when WebGL cannot be created', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type, ...args) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return original.call(this, type, ...args);
    } as typeof original;
  });
  await page.goto('/studio/');
  await expect(page.locator('.lanyard-message')).toContainText(
    'No se pudo cargar la credencial 3D',
    {
      timeout: 30_000,
    },
  );
});
