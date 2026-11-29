import { expect, test } from '@playwright/test';

test('paper colors follow the selected theme and system preference', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/writing/');
  const sheet = page.locator('.writing__sheet');
  await expect(sheet).toHaveCSS('background-color', 'rgb(68, 68, 68)');
  await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'light'));
  await expect(sheet).toHaveCSS('background-color', 'rgb(238, 237, 232)');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'dark'));
  await expect(sheet).toHaveCSS('background-color', 'rgb(68, 68, 68)');
  await expect(page.locator('.writing__document')).toHaveCSS('color', 'rgb(226, 226, 226)');
});

test('hover reveals the sheet and leaving restores the folder', async ({ page }) => {
  await page.goto('/writing/');
  const sheet = page.locator('.writing__sheet');
  const cover = page.locator('.writing__folder--front');
  const stack = page.locator('.writing__stack');
  const position = () => sheet.evaluate((element) => element.getBoundingClientRect().x);
  await page.mouse.move(0, 0);
  const initial = await position();
  const initialCover = await cover.boundingBox();
  await stack.hover();
  await expect.poll(position).toBeGreaterThan(initial + 10);
  await expect
    .poll(() => cover.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m13))
    .toBeGreaterThan(0.1);
  await expect
    .poll(async () => {
      const box = await cover.boundingBox();
      return box && initialCover ? Math.abs(box.width - initialCover.width) : Infinity;
    })
    .toBeLessThan(4);
  await page.mouse.move(0, 0);
  await expect.poll(position).toBeCloseTo(initial, 0);
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technologie Events' }),
  ).toBeVisible();
});

test('hovering the exposed sheet opens the folder further', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('/writing/');
  const cover = page.locator('.writing__folder--front');
  const sheet = page.locator('.writing__sheet');
  const stack = page.locator('.writing__stack');
  await stack.hover();
  const position = () => sheet.evaluate((element) => element.getBoundingClientRect().x);
  const firstPosition = await position();
  const shadowOpacity = () =>
    sheet.evaluate((element) => getComputedStyle(element, '::after').opacity);
  await expect.poll(shadowOpacity).toBe('0.8');
  const firstTop = await sheet.evaluate((element) => element.getBoundingClientRect().top);
  const firstAngle = await cover.evaluate(
    (element) => new DOMMatrix(getComputedStyle(element).transform).m13,
  );
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  await page.mouse.move(box.x + box.width + 10, box.y + box.height / 2);
  await expect.poll(position).toBeGreaterThan(firstPosition + 10);
  await expect.poll(shadowOpacity).toBe('0.6');
  await expect
    .poll(() => sheet.evaluate((element) => element.getBoundingClientRect().top))
    .toBeLessThan(firstTop - 10);
  await expect
    .poll(() => cover.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m13))
    .toBeGreaterThan(firstAngle);
  await context.close();
});

test('keyboard can toggle the preview without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/writing/');
  const toggle = page.getByRole('checkbox', { name: 'Mostrar vista previa de la hoja' });
  const sheet = page.locator('.writing__sheet');
  const initial = await sheet.evaluate((element) => element.getBoundingClientRect().x);
  await toggle.focus();
  await expect(page.locator('.writing__folder--front')).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Space');
  await expect(toggle).toBeChecked();
  expect(await sheet.evaluate((element) => element.getBoundingClientRect().x)).toBeGreaterThan(
    initial + 10,
  );
  await expect(sheet).toHaveCSS('transition-duration', '0s');
  await page.keyboard.press('Space');
  await expect(toggle).not.toBeChecked();
  await context.close();
});

test('touch toggles the sheet without horizontal overflow', async ({ browser }, info) => {
  test.skip(info.project.name !== 'chromium', 'Uses Chromium mobile touch emulation');
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('/writing/');
  const toggle = page.getByRole('checkbox', { name: 'Mostrar vista previa de la hoja' });
  await toggle.tap();
  await expect(toggle).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await toggle.tap();
  await expect(toggle).not.toBeChecked();
  await context.close();
});
