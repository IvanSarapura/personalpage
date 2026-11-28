import { expect, test } from '@playwright/test';

test('desktop navigation stays dimmed during a page swap', async ({ page }) => {
  await page.goto('/about/');
  const nav = page.locator('.navigation');
  await nav.getByRole('link', { name: 'Lab' }).hover();
  await expect
    .poll(() =>
      nav.getByRole('link', { name: 'About' }).evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe('0.4');
  await page.evaluate(() => {
    const samples: number[] = [];
    Object.assign(window, { navOpacitySamples: samples });
    document.addEventListener(
      'astro:after-swap',
      () => {
        const sample = () => {
          const link = document.querySelector('.navigation a[href="/about/"]');
          if (link) samples.push(Number(getComputedStyle(link).opacity));
          if (samples.length < 20) requestAnimationFrame(sample);
        };
        sample();
      },
      { once: true },
    );
  });
  await nav.getByRole('link', { name: 'Lab' }).click();
  await page.waitForURL('**/lab/');
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { navOpacitySamples: number[] }).navOpacitySamples.length,
      ),
    )
    .toBeGreaterThanOrEqual(20);
  const samples = await page.evaluate(
    () => (window as unknown as { navOpacitySamples: number[] }).navOpacitySamples,
  );
  expect(Math.max(...samples)).toBeLessThan(0.5);
});

test('desktop navigation dims other links on hover', async ({ page }) => {
  await page.goto('/lab/');
  const nav = page.locator('.navigation');
  await nav.getByRole('link', { name: 'About' }).hover();
  await expect
    .poll(() =>
      nav.getByRole('link', { name: 'Lab' }).evaluate((el) => getComputedStyle(el).opacity),
    )
    .toBe('0.4');
});

test('wheel highlights the selected and hovered project titles', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/lab/');
  const items = page.locator('[data-lab-item]');
  const active = items.filter({ has: page.getByRole('heading', { name: 'Pocket Pal' }) });
  const other = items.filter({ has: page.getByRole('heading', { name: 'Live Cursors' }) });
  await page.mouse.move(1000, 50);
  const activeColor = await active
    .locator('.lab__title')
    .evaluate((el) => getComputedStyle(el).color);
  const mutedColor = await other
    .locator('.lab__title')
    .evaluate((el) => getComputedStyle(el).color);
  expect(mutedColor).not.toBe(activeColor);
  await other.locator('.lab__title').hover();
  await expect
    .poll(() => other.locator('.lab__title').evaluate((el) => getComputedStyle(el).color))
    .toBe(activeColor);
});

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

test('grid keeps its view controls available after scrolling', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="grid"]').click();
  const controls = page.locator('[data-lab-controls]');
  await expect(controls).toHaveCSS('position', 'fixed');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(controls).toBeInViewport();
  await page.locator('[data-lab-view="wheel"]').click();
  await expect(page.locator('[data-lab-root]')).toHaveAttribute('data-view', 'wheel');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('grid hides its introduction visually while retaining the page heading', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="grid"]').click();
  const header = page.locator('.lab__header');
  await expect(header).toHaveCSS('clip-path', 'inset(50%)');
  await expect(page.getByRole('heading', { name: 'Lab', exact: true })).toHaveCount(1);
});

test('mobile list-to-wheel transition animates repeated edge projects', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lab/');
  await page.locator('[data-lab-view="list"]').click();
  await expect(page.locator('[data-lab-root]')).not.toHaveClass(/is-transitioning/);
  const clone = page.locator('.lab__item--clone').filter({ hasText: 'Paper Posters' }).nth(3);
  const before = await clone.locator('.lab__card').boundingBox();
  expect(before).not.toBeNull();
  await page.locator('[data-lab-view="wheel"]').click();
  await expect(page.locator('[data-lab-root]')).toHaveClass(/is-transitioning/);
  const during = await clone.locator('.lab__card').boundingBox();
  await expect(page.locator('[data-lab-root]')).not.toHaveClass(/is-transitioning/);
  const after = await clone.locator('.lab__card').boundingBox();
  expect(during).not.toBeNull();
  expect(after).not.toBeNull();
  if (before && during && after) {
    expect(Math.abs(before.x - after.x)).toBeGreaterThan(2);
    expect(Math.abs(during.x - before.x)).toBeLessThan(Math.abs(after.x - before.x));
  }
});

test('list view aligns projects vertically and supports wheel navigation', async ({ page }) => {
  await page.goto('/lab/');
  await page.locator('[data-lab-view="list"]').click();
  const items = page.locator('[data-lab-item]');
  await expect(page.locator('[data-lab-root]')).toHaveAttribute('data-view', 'list');
  await expect
    .poll(async () => {
      const positions = await items.evaluateAll((elements) =>
        elements.slice(0, 3).map((item) => {
          const rect = item.getBoundingClientRect();
          return { x: rect.x, y: rect.y };
        }),
      );
      return Math.max(...positions.map((position) => Math.abs(position.x - positions[0].x)));
    })
    .toBeLessThan(1);
  await page.locator('[data-lab-stage]').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-lab-status]')).toContainText('Live Cursors');
});

test('view selector uses uppercase labels and arrow buttons are absent', async ({ page }) => {
  await page.goto('/lab/');
  await expect(page.locator('[data-lab-view]')).toHaveText(['LIST', 'WHEEL', 'GRID']);
  await expect(page.locator('[data-lab-prev], [data-lab-next]')).toHaveCount(0);
});

test('wheel settles the selected project horizontally after fractional scrolling', async ({
  page,
}) => {
  await page.goto('/lab/');
  const stage = page.locator('[data-lab-stage]');
  await stage.hover({ position: { x: 500, y: 300 } });
  await page.mouse.wheel(0, 180);
  const selected = page.locator('[data-lab-item][data-active]');
  await expect(selected).toContainText('Dial');
  await expect
    .poll(async () =>
      selected.evaluate((item) => {
        const transform = new DOMMatrix(getComputedStyle(item).transform);
        return Math.abs(Math.atan2(transform.b, transform.a));
      }),
    )
    .toBeLessThan(0.001);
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

test('touch dragging a project moves the wheel in both directions', async ({
  browser,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Uses Chromium touch input through CDP');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto('/lab/');
  const cdp = await context.newCDPSession(page);
  const swipe = async (startY: number, endY: number) => {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 100, y: startY }],
    });
    for (let step = 1; step <= 4; step++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 100, y: startY + ((endY - startY) * step) / 4 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await swipe(422, 342);
  await expect(page.locator('[data-lab-item][data-active]')).toContainText('Live Cursors');
  await swipe(422, 502);
  await expect(page.locator('[data-lab-item][data-active]')).toContainText('Pocket Pal');
  await context.close();
});

test('a touch swipe continues moving after release and settles', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Uses Chromium touch input through CDP');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto('/lab/');
  const cdp = await context.newCDPSession(page);
  const first = page.locator('[data-lab-item]').first();
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 100, y: 422 }],
  });
  for (const y of [407, 392, 377, 362]) {
    await page.waitForTimeout(35);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 100, y }],
    });
  }
  const positionAtRelease = await first.evaluate(
    (item) => new DOMMatrix(getComputedStyle(item).transform).f,
  );
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect
    .poll(async () => first.evaluate((item) => new DOMMatrix(getComputedStyle(item).transform).f))
    .toBeLessThan(positionAtRelease - 5);
  await expect
    .poll(async () =>
      page.locator('[data-lab-item][data-active]').evaluate((item) => {
        const transform = new DOMMatrix(getComputedStyle(item).transform);
        return Math.abs(Math.atan2(transform.b, transform.a));
      }),
    )
    .toBeLessThan(0.001);
  await context.close();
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
