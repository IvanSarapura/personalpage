import { expect, test } from '@playwright/test';

test('writing folders form a responsive grid and open their own articles', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/');
  const first = page.locator('.writing__stack[data-writing-id="the-culture-of-technology-events"]');
  const second = page.locator('.writing__stack[data-writing-id="the-art-of-building-in-public"]');
  const firstBox = (await first.boundingBox())!;
  const secondBox = (await second.boundingBox())!;
  expect(secondBox.x).toBeGreaterThan(firstBox.x + firstBox.width);
  expect(secondBox.y).toBeCloseTo(firstBox.y, 0);
  await expect(first.locator('.writing__number')).toHaveText('01');
  await expect(second.locator('.writing__number')).toHaveText('02');

  const secondToggle = second.getByRole('checkbox', {
    name: 'Abrir vista previa de The Art of Building in Public',
  });
  await secondToggle.check();
  await expect(page).toHaveURL(/\/writing\/the-art-of-building-in-public\/?$/);
  await expect(
    page.getByRole('heading', { name: 'The Art of Building in Public', level: 1 }),
  ).toBeVisible();
  await page.locator('.reading__back').click();
  await expect(page).toHaveURL(/\/writing\/?$/);
  await expect(secondToggle).toBeFocused();

  await page.setViewportSize({ width: 320, height: 640 });
  const mobileFirst = (await first.boundingBox())!;
  const mobileSecond = (await second.boundingBox())!;
  expect(mobileSecond.y).toBeGreaterThan(mobileFirst.y + mobileFirst.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await secondToggle.check();
  await expect(page).toHaveURL(/\/writing\/the-art-of-building-in-public\/?$/);
  await expect(
    page.getByRole('heading', { name: 'The Art of Building in Public', level: 1 }),
  ).toBeVisible();
});

test('the second folder opens with its own animation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/');
  const first = page.locator('.writing__stack[data-writing-id="the-culture-of-technology-events"]');
  const second = page.locator('.writing__stack[data-writing-id="the-art-of-building-in-public"]');
  await second
    .getByRole('checkbox', { name: 'Abrir vista previa de The Art of Building in Public' })
    .check();
  await expect(first.locator('.writing__toggle')).not.toBeChecked();
  await expect(second.locator('.writing__toggle')).toBeChecked();
  await expect(page).toHaveURL(/\/writing\/the-art-of-building-in-public\/?$/);
});

test('folder previews stay separate on desktop and during mobile exit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/');
  const first = page.locator('.writing__stack').first();
  const second = page.locator('.writing__stack').nth(1);
  await expect(first.locator('..')).not.toHaveClass(/writing__cell--has-below/);
  await first.hover();
  const firstBox = (await first.boundingBox())!;
  await page.mouse.move(firstBox.x + firstBox.width + 10, firstBox.y + firstBox.height / 2);
  await expect
    .poll(async () => {
      const sheet = (await first.locator('.writing__sheet').boundingBox())!;
      const neighbor = (await second.boundingBox())!;
      return neighbor.x - (sheet.x + sheet.width);
    })
    .toBeGreaterThan(16);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(first.locator('..')).toHaveClass(/writing__cell--has-below/);
  await first
    .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
    .check();
  const collision = await first.locator('.writing__sheet').evaluate(async (sheet) => {
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const animations = sheet.getAnimations();
    animations.forEach((animation) => animation.pause());
    const neighbor = document.querySelectorAll<HTMLElement>('.writing__stack')[1];
    let visibleOverlap = false;
    for (let time = 0; time <= 650; time += 20) {
      animations.forEach((animation) => {
        animation.currentTime = time;
      });
      const a = sheet.getBoundingClientRect();
      const b = neighbor.getBoundingClientRect();
      if (
        Number(getComputedStyle(sheet).opacity) > 0.02 &&
        a.right > b.left &&
        a.left < b.right &&
        a.bottom > b.top &&
        a.top < b.bottom
      ) {
        visibleOverlap = true;
      }
    }
    animations.forEach((animation) => animation.play());
    return visibleOverlap;
  });
  expect(collision).toBe(false);
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
});

test('paper colors follow the selected theme and system preference', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/writing/');
  const sheet = page.locator('.writing__sheet').first();
  await expect(sheet).toHaveCSS('background-color', 'rgb(64, 64, 64)');
  await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'light'));
  await expect(sheet).toHaveCSS('background-color', 'rgb(232, 231, 226)');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'dark'));
  await expect(sheet).toHaveCSS('background-color', 'rgb(64, 64, 64)');
  await expect(page.locator('.writing__document').first()).toHaveCSS('color', 'rgb(226, 226, 226)');
});

test('reading surfaces follow the selected theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const article = page.locator('.reading__article');
  const aside = page.locator('.reading__desktop-toc');
  await expect(article).toHaveCSS('background-color', 'rgb(51, 51, 51)');
  await expect(aside).toHaveCSS('background-color', 'rgb(38, 38, 38)');
  await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'light'));
  await expect(article).toHaveCSS('background-color', 'rgb(234, 232, 228)');
  await expect(aside).toHaveCSS('background-color', 'rgb(250, 250, 250)');
});

test('hover reveals the sheet and leaving restores the folder', async ({ page }) => {
  await page.goto('/writing/');
  const sheet = page.locator('.writing__sheet').first();
  const cover = page.locator('.writing__folder--front').first();
  const stack = page.locator('.writing__stack').first();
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
      return box && initialCover ? box.width / initialCover.width : 0;
    })
    .toBeGreaterThan(0.75);
  await page.mouse.move(0, 0);
  await expect.poll(position).toBeCloseTo(initial, 0);
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technology Events' }),
  ).toBeVisible();
});

test('hovering the exposed sheet opens the folder further', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('/writing/');
  const cover = page.locator('.writing__folder--front').first();
  const sheet = page.locator('.writing__sheet').first();
  const stack = page.locator('.writing__stack').first();
  await stack.hover();
  const position = () => sheet.evaluate((element) => element.getBoundingClientRect().x);
  const firstPosition = await position();
  const shadowOpacity = () =>
    page
      .locator('.writing__sheet-shadow')
      .first()
      .evaluate((element) => getComputedStyle(element, '::after').opacity);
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
  const previewAngle = await cover.evaluate(
    (element) => new DOMMatrix(getComputedStyle(element).transform).m13,
  );
  await page
    .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
    .check();
  await expect
    .poll(() => cover.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m13))
    .toBeGreaterThan(previewAngle);
  await context.close();
});

test('keyboard opens the article without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('/writing/');
  const toggle = page.getByRole('checkbox', {
    name: 'Abrir vista previa de The Culture of Technology Events',
  });
  const sheet = page.locator('.writing__sheet').first();
  await toggle.focus();
  await expect(page.locator('.writing__folder--front').first()).toHaveCSS('outline-style', 'solid');
  await expect(sheet).toHaveCSS('transition-duration', '0s');
  await page.keyboard.press('Space');
  await expect(toggle).toBeChecked();
  const link = page.getByRole('link', { name: 'Leer artículo' });
  await expect(link).toBeVisible();
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technology Events', level: 1 }),
  ).toBeVisible();
  await context.close();
});

test('the folder opens wider on mobile and desktop', async ({ browser }) => {
  for (const [width, minimumAngle] of [
    [390, 0.69],
    [1280, 0.69],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      javaScriptEnabled: false,
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await page.goto('/writing/');
    await page
      .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
      .check();
    const angle = await page
      .locator('.writing__folder--front')
      .first()
      .evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).m13);
    expect(angle).toBeGreaterThan(minimumAngle);
    const projection = await page
      .locator('.writing__folder--front')
      .first()
      .evaluate((element) => {
        const matrix = new DOMMatrix(getComputedStyle(element).transform);
        const rightEdge = matrix.transformPoint(
          new DOMPoint((element as HTMLElement).offsetWidth, 0),
        );
        return 1 / rightEdge.w;
      });
    expect(projection).toBeGreaterThan(1.08);
    expect(projection).toBeLessThan(1.4);
    const lighting = await page
      .locator('.writing__folder--front')
      .first()
      .evaluate((element) => Number(getComputedStyle(element, '::after').opacity));
    expect(lighting).toBeGreaterThan(0);
    await context.close();
  }
});

test('click opens the folder before navigating to the article', async ({ page }) => {
  await page.goto('/writing/');
  const toggle = page.getByRole('checkbox', {
    name: 'Abrir vista previa de The Culture of Technology Events',
  });
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
});

test('clicking the exposed sheet opens the article', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack').first();
  await stack.hover();
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  await page.mouse.move(box.x + box.width + 10, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width + 10, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
});

test('the sheet leaves from its current position in a downward curve', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/');
  const toggle = page.getByRole('checkbox', {
    name: 'Abrir vista previa de The Culture of Technology Events',
  });
  await toggle.hover();
  const sheet = page.locator('.writing__sheet').first();
  await sheet.evaluate(async (element) => {
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
  });
  const start = (await sheet.boundingBox())!;
  const shadow = page.locator('.writing__sheet-shadow').first();
  const shadowTop = (await shadow.boundingBox())!.y;
  await toggle.click();
  await expect.poll(async () => (await sheet.boundingBox())!.x).toBeGreaterThan(start.x + 2);
  await expect.poll(async () => (await sheet.boundingBox())!.y).toBeGreaterThan(start.y + 10);
  expect((await shadow.boundingBox())!.y).toBe(shadowTop);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(800);
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
});

test('opening the folder animates the reading surface upwards', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    document.addEventListener('animationstart', (event) => {
      if (event.animationName === 'reading-enter') {
        document.documentElement.dataset.readingEntered = 'true';
        const element = event.target as HTMLElement;
        document.documentElement.dataset.readingStartY = String(
          new DOMMatrix(getComputedStyle(element).transform).m42,
        );
        document.documentElement.dataset.readingStartOpacity = getComputedStyle(element).opacity;
      }
    });
  });
  await page.goto('/writing/');
  await page
    .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
    .check();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
  await expect(page.locator('html')).toHaveAttribute('data-reading-entered', 'true');
  expect(Number(await page.locator('html').getAttribute('data-reading-start-y'))).toBeGreaterThan(
    100,
  );
  await expect(page.locator('html')).toHaveAttribute('data-reading-start-opacity', '1');
  await expect(page.locator('.reading__article')).toBeVisible();
});

test('touch opens the article after the folder animation without horizontal overflow', async ({
  browser,
}, info) => {
  test.skip(info.project.name !== 'chromium', 'Uses Chromium mobile touch emulation');
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('/writing/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page
    .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
    .tap();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technology Events', level: 1 }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await context.close();
});

test('article is directly accessible with a working table of contents', async ({ page }) => {
  await page.goto('/writing/the-culture-of-technology-events/');
  await expect(page.getByText('Editorial preview · Example content')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technology Events', level: 1 }),
  ).toBeVisible();
  await page.locator('.reading__desktop-toc summary').click();
  const contents = page.getByRole('navigation', { name: 'Table of contents' });
  const firstLink = contents.locator('a').first();
  const fragment = await firstLink.getAttribute('href');
  expect(fragment).toMatch(/^#.+/);
  await firstLink.click();
  await expect(page).toHaveURL(new RegExp(`${fragment}$`));
  await expect(page.locator(fragment!)).toBeVisible();
  await page.reload();
  await expect(page.locator(fragment!)).toBeVisible();
});

test('Writing navigation stays current for the article and client-side return', async ({
  page,
}) => {
  await page.goto('/writing/the-culture-of-technology-events/');
  const desktopWriting = page.locator('.navigation a[href="/writing/"]');
  const mobileWriting = page.locator('.mobile-navigation a[href="/writing/"]');
  await expect(desktopWriting).toHaveAttribute('aria-current', 'page');
  await expect(mobileWriting).toHaveAttribute('aria-current', 'page');
  await page.locator('.reading__back').click();
  await expect(page).toHaveURL(/\/writing\/?$/);
  await expect(desktopWriting).toHaveAttribute('aria-current', 'page');
  await page
    .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
    .check();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
  await expect(desktopWriting).toHaveAttribute('aria-current', 'page');
  await expect(mobileWriting).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).toHaveURL(/\/writing\/?$/);
});

test('opening and closing the reading surface preserves the Writing context', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  // Make the background scrollable independently of the current content length.
  await page.locator('.writing').evaluate((element) => {
    element.style.minHeight = '200vh';
  });
  const toggle = page.getByRole('checkbox', {
    name: 'Abrir vista previa de The Culture of Technology Events',
  });
  await toggle.focus();
  await page.evaluate(() => window.scrollTo(0, 180));
  const previousScroll = await page.evaluate(() => window.scrollY);
  expect(previousScroll).toBeGreaterThan(0);
  await page.keyboard.press('Space');

  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
  const overlay = page.locator('dialog.reading-overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay).toHaveAttribute('open', '');
  await expect(page.locator('.writing')).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(previousScroll);
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.closest('dialog') !== null))
    .toBe(true);
  await overlay.evaluate((element) => {
    element.scrollTop = 200;
  });
  await expect.poll(() => overlay.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(previousScroll);

  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/?$/);
  await expect(page.locator('dialog.reading-overlay')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(previousScroll);
  await expect(toggle).toBeFocused();
});

test('browser history restores the reading surface and Writing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  await page
    .getByRole('checkbox', { name: 'Abrir vista previa de The Culture of Technology Events' })
    .check();
  await expect(page.locator('dialog.reading-overlay')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/writing\/?$/);
  await expect(page.locator('dialog.reading-overlay')).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\/?$/);
  await expect(page.locator('dialog.reading-overlay')).toBeVisible();
});

test('the close control slides the reading surface down without fading it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const reading = page.locator('.reading');
  await reading.evaluate(async (element) => {
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
  });
  await page.getByRole('link', { name: 'Volver a Writing' }).click();
  const overlay = page.locator('.reading-overlay--closing');
  await expect(overlay).toBeAttached();
  const state = await reading.evaluate((element) => {
    const animation = element
      .getAnimations()
      .find((item) => item instanceof CSSAnimation && item.animationName === 'reading-exit');
    if (!animation) throw new Error('Missing reading exit animation');
    animation.pause();
    animation.currentTime = 350;
    const style = getComputedStyle(element);
    const result = { y: new DOMMatrix(style.transform).m42, opacity: style.opacity };
    animation.play();
    return result;
  });
  expect(state.y).toBeGreaterThan(0);
  expect(state.opacity).toBe('1');
  await expect(page).toHaveURL(/\/writing\/?$/);
});

test('closing from the bottom returns to the top before the exit animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const overlay = page.locator('dialog.reading-overlay');
  await overlay.evaluate((element) => {
    element.addEventListener('animationstart', (event) => {
      if (event instanceof AnimationEvent && event.animationName === 'reading-exit')
        sessionStorage.setItem('test-exit-scroll-top', String(element.scrollTop));
    });
    element.scrollTo({ top: element.scrollHeight, behavior: 'instant' });
  });
  await expect.poll(() => overlay.evaluate((element) => element.scrollTop)).toBeGreaterThan(200);
  await page.getByRole('link', { name: 'Volver a Writing' }).click();
  await expect(page).toHaveURL(/\/writing\/?$/);
  expect(await page.evaluate(() => sessionStorage.getItem('test-exit-scroll-top'))).toBe('0');
});

test('the site navigation hides on downward scroll and returns on upward scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const overlay = page.locator('dialog.reading-overlay');
  const header = overlay.locator('.site-header');
  const about = header.getByRole('link', { name: 'About' });
  const article = page.locator('.reading__article');
  await expect(about).toBeVisible();
  const initialHeaderTop = (await header.boundingBox())!.y;
  const initialArticleTop = (await article.boundingBox())!.y;
  await overlay.evaluate((element) => (element.scrollTop = 200));
  await expect.poll(async () => (await article.boundingBox())!.y).toBeLessThan(initialArticleTop);
  await expect.poll(async () => (await header.boundingBox())!.y).toBeLessThan(initialHeaderTop);
  await overlay.evaluate((element) => (element.scrollTop = 100));
  await expect.poll(async () => (await header.boundingBox())!.y).toBe(initialHeaderTop);
  await about.click();
  await expect(page).toHaveURL(/\/about\/?$/);
  await expect(page.locator('.site-header')).toBeVisible();
  await expect(page.locator('.site-header')).not.toHaveClass(/reading-header--hidden/);
});

test('the mobile site menu works while reading', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/the-culture-of-technology-events/');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await page.locator('.mobile-navigation').getByRole('link', { name: 'Lab' }).click();
  await expect(page).toHaveURL(/\/lab\/?$/);
});

test('mobile contents tracks the current section and navigates between sections', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const contents = page.locator('.reading__mobile-toc');
  const summary = contents.locator('summary');
  const close = page.locator('.reading__mobile-back');
  const summaryBox = (await summary.boundingBox())!;
  const closeBox = (await close.boundingBox())!;
  expect(summaryBox.x + summaryBox.width).toBeLessThanOrEqual(closeBox.x);
  expect(closeBox.y + closeBox.height).toBeGreaterThan(750);
  await expect(summary).toContainText('A place for exchange');
  await summary.click();
  const menuBox = (await contents.locator('nav').boundingBox())!;
  expect(Math.abs(menuBox.y + menuBox.height - summaryBox.y)).toBeLessThanOrEqual(1);
  await contents.getByRole('link', { name: 'Designing for connection' }).click();
  await expect(contents).not.toHaveAttribute('open', '');
  await expect(summary).toContainText('Designing for connection');
  await expect(page).toHaveURL(/#designing-for-connection$/);
});

test('mobile controls animate their arrow and fade when closing the article', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const overlay = page.locator('.reading-overlay');
  await page.locator('.reading').evaluate(async (element) => {
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
  });
  const summary = page.locator('.reading__mobile-toc summary');
  const arrow = summary.locator('svg');
  await expect(arrow).toHaveCSS('transition-duration', '0.2s');
  await summary.click();
  await expect
    .poll(() => arrow.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a))
    .toBeLessThan(0);
  await page.locator('.reading__mobile-back').click();
  await expect(overlay).toHaveClass(/reading-overlay--controls-closing/);
  await expect
    .poll(() =>
      page
        .locator('.reading__mobile-controls')
        .evaluate((element) => Number(getComputedStyle(element).opacity)),
    )
    .toBeLessThan(1);
  await expect(page).toHaveURL(/\/writing\/?$/);
});

test('mobile navigation hides while scrolling down and returns while scrolling up', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const overlay = page.locator('.reading-overlay');
  const header = overlay.locator('.site-header');
  const originalTop = (await header.boundingBox())!.y;
  await overlay.evaluate((element) => (element.scrollTop = 400));
  await expect.poll(async () => (await header.boundingBox())!.y).toBeLessThan(originalTop);
  await overlay.evaluate((element) => (element.scrollTop = 250));
  await expect.poll(async () => (await header.boundingBox())!.y).toBe(originalTop);
});

test('overflowing mobile section text loops in one direction', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const contents = page.locator('.reading__mobile-toc');
  const label = contents.locator('.reading__current-section');
  const track = contents.locator('.reading__section-track');
  await expect(label).toHaveClass(/is-overflowing/);
  await expect(track).toHaveCSS('animation-direction', 'normal');
  const positions = await track.evaluate((element) => {
    const animation = element.getAnimations()[0];
    animation.pause();
    animation.currentTime = 1000;
    const start = new DOMMatrix(getComputedStyle(element).transform).m41;
    animation.currentTime = 2000;
    const end = new DOMMatrix(getComputedStyle(element).transform).m41;
    animation.play();
    return { start, end };
  });
  expect(positions.end).toBeLessThan(positions.start);
  await contents.locator('summary').click();
  await expect(track).toHaveCSS('animation-play-state', 'running');
  const menu = contents.locator('nav');
  await expect
    .poll(() => menu.evaluate((element) => element.getAnimations().length))
    .toBeGreaterThan(0);
  await contents.locator('summary').click();
  await expect(contents).toHaveAttribute('data-closing', '');
  await expect(contents).not.toHaveAttribute('open', '');
});

test('mouse wheel scrolling is smoothed without intercepting reduced motion or trackpad deltas', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/the-culture-of-technology-events/');
  const overlay = page.locator('dialog.reading-overlay');
  const article = page.locator('.reading__article');
  await article.scrollIntoViewIfNeeded();
  await article.hover();
  const initial = await overlay.evaluate((element) => element.scrollTop);
  const intercepted = await article.evaluate((element) => {
    const wheel = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    element.dispatchEvent(wheel);
    return wheel.defaultPrevented;
  });
  expect(intercepted).toBe(true);
  await expect
    .poll(() => overlay.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(initial + 80);
  const trackpadIntercepted = await article.evaluate((element) => {
    const wheel = new WheelEvent('wheel', { deltaY: 3, bubbles: true, cancelable: true });
    element.dispatchEvent(wheel);
    return wheel.defaultPrevented;
  });
  expect(trackpadIntercepted).toBe(false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedIntercepted = await article.evaluate((element) => {
    const wheel = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true });
    element.dispatchEvent(wheel);
    return wheel.defaultPrevented;
  });
  expect(reducedIntercepted).toBe(false);
});

test('direct article access remains readable and returns to Writing without JavaScript', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/writing/the-culture-of-technology-events/');
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technology Events', level: 1 }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator('.reading__body')).toBeVisible();
  await page.locator('.reading__back').click();
  await expect(page).toHaveURL(/\/writing\/?$/);
  await context.close();
});
