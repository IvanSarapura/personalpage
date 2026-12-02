import { expect, test } from '@playwright/test';

test('Studio keeps the scene visible when WebGL is available', async ({ page }) => {
  const modelResponse = page.waitForResponse((response) =>
    response.url().includes('/lanyard/models/Lanyard_Reference.glb'),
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

test('the badge enters on load and reduced motion remains still', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const model = page.waitForResponse((response) =>
    response.url().includes('Lanyard_Reference.glb'),
  );
  await page.goto('/studio/');
  test.skip(
    !(await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))),
    'WebGL 2 is not available',
  );
  await model;
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const before = await canvas.screenshot();
  await page.waitForTimeout(3000);
  const after = await canvas.screenshot();
  expect(before.equals(after)).toBe(false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(3000);
  const still = await canvas.screenshot();
  await page.waitForTimeout(1000);
  expect(still.equals(await canvas.screenshot())).toBe(true);
});

test('the card flips on click, keeps its side after dragging, and supports keyboard', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio/');
  const supportsWebGL = await page.evaluate(() =>
    Boolean(document.createElement('canvas').getContext('webgl2')),
  );
  test.skip(!supportsWebGL, 'WebGL 2 is not available in this browser');
  const flip = page.locator('.lanyard-flip');
  await expect(flip).toHaveText('Ver reverso de la credencial', { timeout: 30_000 });
  await page.waitForTimeout(5000);
  await page.mouse.click(720, 450);
  await expect(flip).toHaveText('Ver frente de la credencial');
  await page.waitForTimeout(2000);
  await page.mouse.move(720, 450);
  await page.mouse.down();
  await page.mouse.move(820, 450, { steps: 10 });
  await page.mouse.up();
  await expect(flip).toHaveText('Ver frente de la credencial');
  await flip.focus();
  await page.keyboard.press('Enter');
  await expect(flip).toHaveText('Ver reverso de la credencial');
  expect(errors).toEqual([]);
});

test('upward release and sustained downward and lateral pulls stay interactive', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio/');
  const supportsWebGL = await page.evaluate(() =>
    Boolean(document.createElement('canvas').getContext('webgl2')),
  );
  test.skip(!supportsWebGL, 'WebGL 2 is not available');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(5000);
  await page.mouse.move(720, 450);
  await page.mouse.down();
  await expect(canvas).toHaveCSS('cursor', 'grabbing');
  await page.mouse.move(720, 100, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(2000);
  await page.mouse.move(720, 450);
  await page.mouse.down();
  await expect(canvas).toHaveCSS('cursor', 'grabbing');
  await page.mouse.move(720, 800, { steps: 15 });
  await page.mouse.move(1420, 750, { steps: 12 });
  await page.mouse.move(20, 750, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(2000);
  await expect(page.locator('.lanyard-message')).toHaveCount(0);
  expect(errors).toEqual([]);
});
