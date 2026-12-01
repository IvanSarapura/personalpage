import { expect, test } from '@playwright/test';

test('Studio keeps the scene visible when WebGL is available', async ({ page }) => {
  const modelResponse = page.waitForResponse((response) =>
    response.url().includes('/studio/MyVercelLanyard.glb'),
  );
  await page.goto('/studio/');
  const supportsWebGL = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  });
  test.skip(!supportsWebGL, 'WebGL 2 is not available in this browser');

  await expect(page.locator('.lanyard-scene canvas')).toBeVisible();
  expect((await modelResponse).ok()).toBe(true);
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

test('the ribbon shader detects its endpoints before projection', async ({ page }) => {
  await page.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (
      this: WebGL2RenderingContext,
      shader,
      source,
    ) {
      if (source.includes('all(equal(previous, position))')) {
        document.documentElement.dataset.ribbonEndpointShader = 'stable';
      }
      return original.call(this, shader, source);
    };
  });
  await page.goto('/studio/');
  const supportsWebGL = await page.evaluate(() =>
    Boolean(document.createElement('canvas').getContext('webgl2')),
  );
  test.skip(!supportsWebGL, 'WebGL 2 is not available in this browser');
  await expect(page.locator('html')).toHaveAttribute('data-ribbon-endpoint-shader', 'stable', {
    timeout: 30_000,
  });
});

test('the card flips on click, keeps its side after dragging, and supports keyboard', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio/');
  const supportsWebGL = await page.evaluate(() =>
    Boolean(document.createElement('canvas').getContext('webgl2')),
  );
  test.skip(!supportsWebGL, 'WebGL 2 is not available in this browser');
  const flip = page.locator('.lanyard-flip');
  await expect(flip).toHaveText('Ver reverso de la credencial', { timeout: 30_000 });
  await page.waitForTimeout(5000);
  await page.mouse.click(720, 500);
  await expect(flip).toHaveText('Ver frente de la credencial');
  await page.waitForTimeout(2000);
  await page.mouse.move(720, 500);
  await page.mouse.down();
  await page.mouse.move(820, 500, { steps: 10 });
  await page.mouse.up();
  await expect(flip).toHaveText('Ver frente de la credencial');
  await flip.focus();
  await page.keyboard.press('Enter');
  await expect(flip).toHaveText('Ver reverso de la credencial');
});
