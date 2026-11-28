import { expect, test } from '@playwright/test';

test('the three views retain the same projects and can be switched repeatedly', async ({
  page,
}) => {
  await page.goto('/lab/');
  const root = page.locator('[data-lab-root]');
  const entries = page.locator('[data-lab-item]');
  await expect(entries).toHaveCount(11);
  const ids = await entries.evaluateAll((items) =>
    items.map((item) => item.getAttribute('data-id')),
  );

  for (const mode of ['wheel', 'grid', 'list', 'wheel', 'grid']) {
    const control = page.locator(`[data-lab-view="${mode}"]`);
    await control.click();
    await expect(control).toHaveAttribute('aria-pressed', 'true');
    await expect(root).toHaveAttribute('data-view', mode);
    await expect(entries).toHaveCount(ids.length);
    expect(
      await entries.evaluateAll((items) => items.map((item) => item.getAttribute('data-id'))),
    ).toEqual(ids);
  }
});

test('view controls remain clickable while projects are animating', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="grid"]').click();
  await page.locator('[data-lab-view="wheel"]').click();
  await page.locator('[data-lab-view="grid"]').click();
  await expect(page.locator('[data-lab-view="grid"]')).toHaveAttribute('aria-pressed', 'true');
});

test('wheel controls are available and update the current project', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="wheel"]').click();
  const status = page.locator('[data-lab-status]');
  await page.locator('[data-lab-next]').click();
  await expect(status).not.toBeEmpty();
  const afterNext = await status.textContent();
  await page.locator('[data-lab-prev]').click();
  await expect(status).not.toHaveText(afterNext ?? '');
});

test('the wheel responds to arrow keys without moving focus', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="wheel"]').click();
  const stage = page.locator('[data-lab-stage]');
  const status = page.locator('[data-lab-status]');
  await stage.focus();
  await expect(stage).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(status).not.toBeEmpty();
  await expect(stage).toBeFocused();
});

test('view controls are reachable and operable from the keyboard', async ({ page }) => {
  await page.goto('/lab/');
  const grid = page.locator('[data-lab-view="grid"]');
  await grid.focus();
  await page.keyboard.press('Enter');
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await expect(grid).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('[data-lab-view="wheel"]')).toBeFocused();
});

test('client-side return to Lab recreates functioning controls', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="grid"]').click();
  await page.locator('.navigation a[href="/about/"]').click();
  await expect(page).toHaveURL(/\/about\/$/);
  await page.locator('.navigation a[href="/lab/"]').click();
  await expect(page).toHaveURL(/\/lab\/$/);
  const wheel = page.locator('[data-lab-view="wheel"]');
  await wheel.click();
  await expect(wheel).toHaveAttribute('aria-pressed', 'true');
});

test('mobile controls remain usable without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/lab/');
  const grid = page.locator('[data-lab-view="grid"]');
  await grid.click();
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('dragging from a project link does not activate it; a click does', async ({ page }) => {
  await page.goto('/lab/');
  const link = page.locator('[data-lab-item]').first().locator('.lab__title');
  await link.evaluate((heading) => {
    const anchor = document.createElement('a');
    anchor.href = '/about/';
    anchor.textContent = heading.textContent;
    heading.replaceChildren(anchor);
  });
  const anchor = link.locator('a');
  const box = await anchor.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 85, { steps: 5 });
  await page.mouse.up();
  await expect(page).toHaveURL(/\/lab\/$/);
  await page.locator('[data-lab-view="list"]').click();
  await anchor.click();
  await expect(page).toHaveURL(/\/about\/$/);
});

test('reduced-motion users can still change layouts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/lab/');
  const grid = page.locator('[data-lab-view="grid"]');
  await grid.click();
  await expect(grid).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-lab-item]')).toHaveCount(11);
});

test('the project list is readable when JavaScript is unavailable', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/lab/');
  await expect(page.locator('[data-lab-item]')).toHaveCount(11);
  await expect(page.getByRole('heading', { name: 'Pocket Pal', exact: true })).toBeVisible();
  await expect(page.locator('[data-lab-controls]')).toBeHidden();
  await context.close();
});
