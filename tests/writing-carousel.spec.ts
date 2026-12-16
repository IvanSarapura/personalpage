import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
]) {
  test(`carousel enters with the first folder selected at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const stack = document.querySelector('.writing__stack--model-ready');
        if (!stack) return;
        document.documentElement.dataset.entranceAtReady = String(
          stack.hasAttribute('data-carousel-entering'),
        );
        observer.disconnect();
      });
      observer.observe(document, { subtree: true, childList: true, attributes: true });
    });
    await page.goto('/writing/');
    await expect(page.locator('html')).toHaveAttribute('data-entrance-at-ready', 'true', {
      timeout: 20000,
    });
    const stack = page.locator('.writing__stack');
    await expect(stack).not.toHaveAttribute('data-carousel-entering', '', { timeout: 15000 });
    await expect(page.locator('.writing__carousel-indicators span').first()).toHaveAttribute(
      'data-active',
      '',
    );
    await expect(page.locator('.writing__toggle')).toBeEnabled();
  });
}

test('the selected folder cannot open until the entrance finishes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const stack = document.querySelector<HTMLElement>(
        '.writing__stack--model-ready[data-carousel-entering]',
      );
      if (!stack) return;
      observer.disconnect();
      const toggle = stack.querySelector<HTMLInputElement>('.writing__toggle')!;
      const blocked = !stack.dispatchEvent(
        new CustomEvent('writing:select', {
          cancelable: true,
          detail: { folderId: stack.dataset.folderId },
        }),
      );
      stack.querySelector<HTMLElement>('.writing__paper-hit')?.click();
      document.documentElement.dataset.openBlocked = String(
        toggle.disabled &&
          !toggle.checked &&
          blocked &&
          stack.hasAttribute('data-carousel-entering'),
      );
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto('/writing/');
  await expect(page.locator('html')).toHaveAttribute('data-open-blocked', 'true', {
    timeout: 20000,
  });
  await expect(page).toHaveURL(/\/writing\/$/);
  const toggle = page.locator('.writing__toggle');
  await expect(toggle).toBeEnabled({ timeout: 15000 });
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/$/, {
    timeout: 15000,
  });
});

test('navigation interrupts the entrance and selects the requested folder', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const stack = document.querySelector('.writing__stack--model-ready[data-carousel-entering]');
      if (!stack) return;
      observer.disconnect();
      document
        .querySelector<HTMLButtonElement>('.writing-carousel-preview button:last-child')
        ?.click();
      document.documentElement.dataset.interruptedEntrance = String(
        !stack.hasAttribute('data-carousel-entering'),
      );
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto('/writing/');
  await expect(page.locator('html')).toHaveAttribute('data-interrupted-entrance', 'true', {
    timeout: 20000,
  });
  await expect(page.getByRole('group', { name: 'Carrusel de artículos' })).toContainText(
    'Article 2 · 2 de 5',
    { timeout: 15000 },
  );
});

test('reduced motion and direct article navigation skip the entrance', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack');
  await expect(stack).toHaveClass(/writing__stack--model-ready/, { timeout: 20000 });
  await expect(stack).not.toHaveAttribute('data-carousel-entering', '');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/article-3/');
  await expect(stack).toHaveClass(/writing__stack--model-ready/, { timeout: 20000 });
  await expect(stack).not.toHaveAttribute('data-carousel-entering', '');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(stack).not.toHaveAttribute('data-carousel-entering', '');
});

test('mobile indicators follow the active folder and remain hidden on desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const indicators = page.locator('.writing__carousel-indicators');
  const dots = indicators.locator('span');
  await expect(indicators).toBeVisible();
  await expect(indicators).toHaveAttribute('aria-hidden', 'true');
  await expect(dots).toHaveCount(5);
  await expect(dots.nth(0)).toHaveAttribute('data-active', '');
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  await next.focus();
  await page.keyboard.press('ArrowRight');
  await expect(controls).toContainText('Article 2 · 2 de 5');
  await expect(dots.nth(1)).toHaveAttribute('data-active', '');
  await expect(indicators.locator('[data-active]')).toHaveCount(1);
  const toggle = page.locator('.writing__toggle');
  await expect(toggle).toBeEnabled();
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/\/writing\/article-2\/$/);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(dots.nth(1)).toHaveAttribute('data-active', '');
  await page.setViewportSize({ width: 390, height: 500 });
  const stackBox = await page.locator('.writing__stack').boundingBox();
  const dotsBox = await indicators.boundingBox();
  expect(stackBox).not.toBeNull();
  expect(dotsBox).not.toBeNull();
  expect(dotsBox!.y).toBeGreaterThan(stackBox!.y + stackBox!.height);
  expect(dotsBox!.y + dotsBox!.height).toBeLessThanOrEqual(500);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(indicators).toBeHidden();
});

test('each folder opens its article and returns to the selected folder', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  const toggle = page.locator('.writing__toggle');
  for (let number = 2; number <= 5; number++) {
    await expect(next).toBeEnabled();
    await next.focus();
    await next.press('Enter');
    await expect(controls).toContainText(`Article ${number} · ${number} de 5`);
    await expect(toggle).toBeEnabled();
    await toggle.focus();
    await page.keyboard.press('Space');
    await expect(page).toHaveURL(new RegExp(`/writing/article-${number}/$`));
    await expect(page.locator('.reading-overlay--enhanced')).toBeVisible();
    await expect(page.locator('#reading-title')).toHaveText(`Article ${number}`);
    await expect(page.locator('.reading__body')).toBeEmpty();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/writing\/$/);
    await expect(toggle).toBeFocused();
    await expect(controls).toContainText(`Article ${number} · ${number} de 5`);
  }
});

test('empty articles support direct navigation and are not indexed', async ({ page }) => {
  for (let number = 2; number <= 5; number++) {
    const response = await page.goto(`/writing/article-${number}/`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('#reading-title')).toHaveText(`Article ${number}`);
    await expect(page.locator('.reading__body')).toBeEmpty();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }
});

test('an empty article opens and returns with the folder transition enabled', async ({ page }) => {
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  await next.focus();
  await next.press('Enter');
  const toggle = page.locator('.writing__toggle');
  await expect(toggle).toBeEnabled({ timeout: 15000 });
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/\/writing\/article-2\/$/, { timeout: 15000 });
  await expect(page.locator('.reading-overlay--enhanced')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(toggle).toBeFocused();
  await expect(controls).toContainText('Article 2 · 2 de 5');
});

test('returning from a directly opened article selects its folder', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/article-3/');
  await expect(page.locator('.writing__stack--model-ready')).toBeAttached({ timeout: 20000 });
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(page.getByRole('group', { name: 'Carrusel de artículos' })).toContainText(
    'Article 3 · 3 de 5',
  );
});

test('keyboard focus stays in the carousel at both ends', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
  const next = controls.getByRole('button', { name: 'Siguiente' });
  const previous = controls.getByRole('button', { name: 'Anterior' });
  await next.focus();
  for (let number = 2; number <= 5; number++) {
    await page.keyboard.press('ArrowRight');
    await expect(controls).toContainText(`· ${number} de 5`);
  }
  await expect(previous).toBeFocused();
  for (let number = 4; number >= 1; number--) {
    await page.keyboard.press('ArrowLeft');
    await expect(controls).toContainText(`· ${number} de 5`);
  }
  await expect(next).toBeFocused();
});

for (const width of [320, 390, 430]) {
  test(`the next folder is visible and selectable on a ${width}px mobile viewport`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    try {
      const page = await context.newPage();
      await page.goto('/writing/');
      await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
      const controls = page.getByRole('group', { name: 'Carrusel de artículos' });
      const next = controls.getByRole('button', { name: 'Siguiente' });
      await next.focus();
      for (let number = 2; number <= 4; number++) {
        await page.keyboard.press('ArrowRight');
        await expect(controls).toContainText(`· ${number} de 5`);
      }
      await next.evaluate((button: HTMLElement) => button.blur());
      await page.touchscreen.tap(width - 10, 420);
      await expect(controls).toContainText('Article 5 · 5 de 5');
      await expect(page).toHaveURL(/\/writing\/$/);
    } finally {
      await context.close();
    }
  });
}

test('article links remain available when JavaScript is disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/writing/');
    const links = page.getByRole('navigation', { name: 'Artículos de Writing' });
    for (let number = 2; number <= 5; number++) {
      await expect(links.getByRole('link', { name: `Article ${number}` })).toHaveAttribute(
        'href',
        `/writing/article-${number}/`,
      );
    }
  } finally {
    await context.close();
  }
});

test('article links remain available if the 3D model cannot load', async ({ page }) => {
  await page.route('**/models/EditorialFolder_6docs.glb*', (route) => route.abort());
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--fallback')).toBeVisible({ timeout: 20000 });
  const links = page.getByRole('navigation', { name: 'Artículos de Writing' });
  await expect(links).toHaveCSS('clip-path', 'inset(50%)');
  const article = links.getByRole('link', { name: 'Article 5' });
  await article.focus();
  await expect(links).toHaveCSS('clip-path', 'none');
  await expect(article).toBeFocused();
});

test('the backup article list is hidden while the carousel is displayed', async ({ page }) => {
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.writing__fallback-links')).toBeHidden();
});
