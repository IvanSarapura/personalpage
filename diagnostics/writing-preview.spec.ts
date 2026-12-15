import { expect, test } from '@playwright/test';

test('prototype renders one shared canvas and loads the GLB once', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  let requests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/models/EditorialFolder_6docs.glb')) requests++;
  });
  await page.goto('/writing/?folder-preview=1');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.writing__model canvas')).toHaveCount(1);
  expect(requests).toBe(1);
  await page.screenshot({ path: 'test-results/writing-preview/desktop.png' });
  const box = (await page.locator('.writing__stack').boundingBox())!;
  await page.mouse.move(0, 0);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width * 0.97, box.y + box.height / 2);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/writing-preview/desktop-open.png' });
  const result = await page.evaluate(async () => {
    const path = '/diagnostics/writing-preview-fixture.ts';
    const fixture = await import(/* @vite-ignore */ path);
    return fixture.inspectPreviewResources();
  });
  expect(result).toEqual({
    countsMatch: true,
    geometryShared: true,
    materialsIndependent: true,
    printMaterials: true,
    morphWeightsIndependent: true,
    coverMoved: true,
    originalUnchanged: true,
    secondUnchanged: true,
    sharedGeometryDisposedByClone: 0,
  });
  await page.mouse.move(0, 0);
  await page.locator('html').evaluate((element) => element.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'test-results/writing-preview/desktop-dark.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/writing-preview/mobile.png' });
});

test('wheel, controls and keyboard navigate finite folders without opening examples', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/?folder-preview=1');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de prueba' });
  const previous = controls.getByRole('button', { name: 'Anterior' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  const toggle = page.locator('.writing__toggle');
  await expect(page.locator('.writing-carousel-preview')).toContainText('Carpeta 1 de 5');
  await expect(previous).toBeDisabled();
  const clip = { x: 420, y: 170, width: 450, height: 520 };
  const initial = await page.screenshot({ clip });
  await page.mouse.move(640, 410);
  await page.mouse.wheel(0, 120);
  await expect(controls).toContainText('Carpeta 2 de 5', { timeout: 5000 });
  await expect(toggle).toBeDisabled();
  await page.waitForTimeout(1000);
  const moved = await page.screenshot({ clip });
  expect(moved).not.toEqual(initial);
  await page.mouse.move(0, 0);
  await page.mouse.move(640, 410);
  await page.mouse.move(645, 410);
  await page.waitForTimeout(1200);
  const hoveredExample = await page.screenshot({ clip });
  expect(hoveredExample).not.toEqual(moved);
  await toggle.evaluate((element: HTMLInputElement) => {
    element.checked = true;
    element.dispatchEvent(new Event('change'));
  });
  await expect(toggle).not.toBeChecked();
  await expect(page).toHaveURL(/\/writing\/\?folder-preview=1/);
  await next.click();
  await expect(controls).toContainText('Carpeta 3 de 5', { timeout: 5000 });
  await next.click();
  await expect(controls).toContainText('Carpeta 4 de 5', { timeout: 5000 });
  await expect(toggle).toBeDisabled();
  await next.click();
  await expect(controls).toContainText('Carpeta 5 de 5', { timeout: 5000 });
  await expect(next).toBeDisabled();
  await previous.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(controls).toContainText('Carpeta 4 de 5', { timeout: 5000 });
  await previous.click();
  await expect(controls).toContainText('Carpeta 3 de 5', { timeout: 5000 });
  await previous.click();
  await expect(controls).toContainText('Carpeta 2 de 5', { timeout: 5000 });
  await previous.click();
  await expect(controls).toContainText('Carpeta 1 de 5', { timeout: 5000 });
  await expect(toggle).toBeEnabled({ timeout: 5000 });
  await expect(page).toHaveURL(/\/writing\/\?folder-preview=1/);
  await page.mouse.move(640, 410);
  await page.mouse.wheel(0, 120);
  await expect(controls).toContainText('Carpeta 2 de 5', { timeout: 5000 });
  await page.mouse.wheel(0, -120);
  await expect(controls).toContainText('Carpeta 1 de 5', { timeout: 5000 });
  await expect(toggle).toBeEnabled({ timeout: 5000 });
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.reading-overlay--enhanced')).toBeVisible({ timeout: 10000 });
  await page.mouse.wheel(0, 250);
  await expect(page.locator('.writing-carousel-preview')).toContainText('Carpeta 1 de 5');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/\?folder-preview=1/);
  await expect(toggle).toBeFocused();
  await expect(toggle).not.toBeChecked();
  await expect(controls).toContainText('Carpeta 1 de 5');
  await next.click({ timeout: 10000 });
  await expect(controls).toContainText('Carpeta 2 de 5', { timeout: 10000 });
});

test('reduced motion and horizontal touch still permit navigation', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    baseURL: process.env.WRITING_PREVIEW_BASE_URL ?? 'http://localhost:4321',
  });
  const page = await context.newPage();
  try {
    await page.goto('/writing/?folder-preview=1');
    await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 300, y: 450 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 80, y: 450 }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const controls = page.getByRole('group', { name: 'Carrusel de prueba' });
    await expect(controls).toContainText('Carpeta 2 de 5', { timeout: 5000 });
    await expect(page).toHaveURL(/\/writing\/\?folder-preview=1/);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(controls).toContainText('Carpeta 2 de 5');
    await controls.getByRole('button', { name: 'Anterior' }).click();
    await expect(controls).toContainText('Carpeta 1 de 5');
    await expect(page.locator('.writing__toggle')).toBeEnabled();
  } finally {
    await context.close();
  }
});

test('canceling selection before navigation unlocks the carousel', async ({ page }) => {
  await page.goto('/writing/?folder-preview=1');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  await page.locator('.writing__toggle').evaluate((element: HTMLInputElement) => {
    element.checked = true;
    element.dispatchEvent(new Event('change'));
    element.checked = false;
    element.dispatchEvent(new Event('change'));
  });
  const next = page.getByRole('button', { name: 'Siguiente' });
  await expect(next).toBeEnabled({ timeout: 15000 });
  await next.click();
  await expect(page.getByRole('group', { name: 'Carrusel de prueba' })).toContainText(
    'Carpeta 2 de 5',
    { timeout: 10000 },
  );
  await expect(page).toHaveURL(/\/writing\/\?folder-preview=1/);
});
