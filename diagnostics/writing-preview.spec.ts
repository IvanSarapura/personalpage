import { expect, test } from '@playwright/test';

test('carousel controls appear only when reached with keyboard focus', async ({ page }) => {
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  await expect(controls).toHaveCSS('clip-path', 'inset(50%)');
  const next = controls.getByRole('button', { name: 'Siguiente' });
  await next.focus();
  await expect(controls).toHaveCSS('clip-path', 'none');
  await expect(next).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(controls).toContainText('· 2 de 5', { timeout: 10000 });
});

test('prototype renders one shared canvas and loads the GLB once', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  let requests = 0;
  page.on('request', (request) => {
    if (request.url().includes('/models/EditorialFolder_6docs.glb')) requests++;
  });
  await page.goto('/writing/');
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

test('wheel, controls and keyboard navigate finite folders', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  const previous = controls.getByRole('button', { name: 'Anterior' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  const toggle = page.locator('.writing__toggle');
  await expect(page.locator('.writing-carousel-preview')).toContainText('· 1 de 5');
  await expect(previous).toBeDisabled();
  const clip = { x: 420, y: 170, width: 450, height: 520 };
  const initial = await page.screenshot({ clip });
  await page.mouse.move(640, 410);
  await page.mouse.wheel(0, 120);
  await expect(controls).toContainText('· 2 de 5', { timeout: 5000 });
  await page.waitForTimeout(1000);
  const moved = await page.screenshot({ clip });
  expect(moved).not.toEqual(initial);
  await page.mouse.move(0, 0);
  await page.mouse.move(640, 410);
  await page.mouse.move(645, 410);
  await page.waitForTimeout(1200);
  const hoveredExample = await page.screenshot({ clip });
  expect(hoveredExample).not.toEqual(moved);
  await expect(page).toHaveURL(/\/writing\/$/);
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 3 de 5', { timeout: 5000 });
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 4 de 5', { timeout: 5000 });
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 5 de 5', { timeout: 5000 });
  await expect(next).toBeDisabled();
  await previous.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(controls).toContainText('· 4 de 5', { timeout: 5000 });
  await previous.focus();
  await previous.press('Enter');
  await expect(controls).toContainText('· 3 de 5', { timeout: 5000 });
  await previous.focus();
  await previous.press('Enter');
  await expect(controls).toContainText('· 2 de 5', { timeout: 5000 });
  await previous.focus();
  await previous.press('Enter');
  await expect(controls).toContainText('· 1 de 5', { timeout: 5000 });
  await expect(toggle).toBeEnabled({ timeout: 5000 });
  await expect(page).toHaveURL(/\/writing\/$/);
  await page.mouse.move(640, 410);
  await page.mouse.wheel(0, 120);
  await expect(controls).toContainText('· 2 de 5', { timeout: 5000 });
  await page.mouse.wheel(0, -120);
  await expect(controls).toContainText('· 1 de 5', { timeout: 5000 });
  await expect(toggle).toBeEnabled({ timeout: 5000 });
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page.locator('.reading-overlay--enhanced')).toBeVisible({ timeout: 10000 });
  await page.mouse.wheel(0, 250);
  await expect(page.locator('.writing-carousel-preview')).toContainText('· 1 de 5');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(toggle).toBeFocused();
  await expect(toggle).not.toBeChecked();
  await expect(controls).toContainText('· 1 de 5');
  await expect(next).toBeEnabled({ timeout: 15000 });
  await next.focus();
  await next.press('Enter', { timeout: 10000 });
  await expect(controls).toContainText('· 2 de 5', { timeout: 10000 });
});

test('clicking a visible side folder centers it without opening an article', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  await page.mouse.click(1000, 420);
  await expect(controls).toContainText('· 2 de 5');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(page.locator('.reading-overlay[open]')).toHaveCount(0);
  await page.mouse.click(290, 420);
  await expect(controls).toContainText('· 1 de 5');
  await expect(page.locator('.writing__toggle')).toBeEnabled();
  await page.mouse.click(20, 150);
  await expect(controls).toContainText('· 1 de 5');
});

test('hovering a side folder gives feedback and returns to rest', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  await page.mouse.move(20, 150);
  const clip = { x: 900, y: 180, width: 260, height: 500 };
  const resting = await page.screenshot({ clip });
  await page.mouse.move(1000, 420);
  await expect(page.locator('.writing')).toHaveClass(/writing--folder-hover/);
  await page.waitForTimeout(600);
  const hovered = await page.screenshot({ clip });
  expect(hovered).not.toEqual(resting);
  await page.mouse.move(20, 150);
  await expect(page.locator('.writing')).not.toHaveClass(/writing--folder-hover/);
  await expect(page.getByRole('group', { name: 'Carrusel de artículos' })).toContainText(
    '· 1 de 5',
  );
});

test('clicking a side folder moves to it with animation enabled', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  await page.mouse.click(1000, 420);
  await expect(page.locator('.writing__toggle')).toBeDisabled();
  await expect(controls).toContainText('· 2 de 5', { timeout: 15000 });
  await expect(page).toHaveURL(/\/writing\/$/);
});

test('the distant visible folders remain selectable from the middle', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 2 de 5');
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 3 de 5');
  await page.mouse.click(190, 420);
  await expect(controls).toContainText('· 1 de 5');
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 2 de 5');
  await next.focus();
  await next.press('Enter');
  await expect(controls).toContainText('· 3 de 5');
  await page.mouse.click(1280, 420);
  await expect(controls).toContainText('· 5 de 5');
});

test('the third folder to the left remains selectable', async ({ page }) => {
  await page.setViewportSize({ width: 1728, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  for (let folder = 2; folder <= 4; folder++) {
    await controls.getByRole('button', { name: 'Siguiente' }).focus();
    await controls.getByRole('button', { name: 'Siguiente' }).press('Enter');
    await expect(controls).toContainText(`· ${folder} de 5`);
  }
  await page.mouse.click(145, 420);
  await expect(controls).toContainText('· 1 de 5');
  await expect(page.locator('.writing__toggle')).toBeEnabled();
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
    await page.goto('/writing/');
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
    const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
    await expect(controls).toContainText('· 2 de 5', { timeout: 5000 });
    await expect(page.locator('.writing__carousel-indicators span').nth(1)).toHaveAttribute(
      'data-active',
      '',
    );
    await expect(page).toHaveURL(/\/writing\/$/);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(controls).toContainText('· 2 de 5');
    await controls.getByRole('button', { name: 'Anterior' }).focus();
    await controls.getByRole('button', { name: 'Anterior' }).press('Enter');
    await expect(controls).toContainText('· 1 de 5');
    await expect(page.locator('.writing__toggle')).toBeEnabled();
  } finally {
    await context.close();
  }
});

test('canceling selection before navigation unlocks the carousel', async ({ page }) => {
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  await page.locator('.writing__toggle').evaluate((element: HTMLInputElement) => {
    element.checked = true;
    element.dispatchEvent(new Event('change'));
    element.checked = false;
    element.dispatchEvent(new Event('change'));
  });
  const next = page.getByRole('button', { name: 'Siguiente' });
  await expect(next).toBeEnabled({ timeout: 15000 });
  await next.focus();
  await next.press('Enter');
  await expect(page.getByRole('group', { name: 'Carrusel de artículos' })).toContainText(
    '· 2 de 5',
    { timeout: 10000 },
  );
  await expect(page).toHaveURL(/\/writing\/$/);
});
