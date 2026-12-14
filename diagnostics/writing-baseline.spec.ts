import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const output = 'test-results/writing-baseline';

test('capture writing baseline and WebGL draw activity', async ({ page, browser }) => {
  test.setTimeout(60000);
  mkdirSync(output, { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'light');
    const proto = WebGL2RenderingContext.prototype;
    const counters = { draws: 0, frames: [] as { draws: number; callbackMs: number }[] };
    Object.assign(window, { baselineCounters: counters });
    for (const key of [
      'drawElements',
      'drawArrays',
      'drawElementsInstanced',
      'drawArraysInstanced',
    ] as const) {
      const original = proto[key];
      // Keep the original WebGL call and count only calls made by this page.
      (proto as unknown as Record<string, unknown>)[key] = function (...args: unknown[]) {
        counters.draws++;
        return (original as (...values: unknown[]) => void).apply(this, args);
      };
    }
    const requestFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      requestFrame((time) => {
        const beforeDraws = counters.draws;
        const started = performance.now();
        try {
          callback(time);
        } finally {
          if (counters.draws > beforeDraws)
            counters.frames.push({
              draws: counters.draws - beforeDraws,
              callbackMs: performance.now() - started,
            });
        }
      });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.mouse.move(0, 0);
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible();
  const stack = page.locator('.writing__stack');
  const box = (await stack.boundingBox())!;
  const info = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.writing__model canvas')!;
    const gl = canvas.getContext('webgl2')!;
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      userAgent: navigator.userAgent,
      dpr: devicePixelRatio,
      canvas: { width: canvas.width, height: canvas.height },
      renderer: debug
        ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER),
      vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    };
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${output}/desktop-rest.png` });
  const beforeRest = await page.evaluate(
    () => (window as unknown as { baselineCounters: { draws: number } }).baselineCounters.draws,
  );
  await page.waitForTimeout(1000);
  const afterRest = await page.evaluate(
    () => (window as unknown as { baselineCounters: { draws: number } }).baselineCounters.draws,
  );
  const frameStart = await page.evaluate(
    () =>
      (window as unknown as { baselineCounters: { frames: unknown[] } }).baselineCounters.frames
        .length,
  );
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
  const hoverStart = await page.evaluate(
    () => (window as unknown as { baselineCounters: { draws: number } }).baselineCounters.draws,
  );
  await page.waitForTimeout(1200);
  const hoverEnd = await page.evaluate(
    () => (window as unknown as { baselineCounters: { draws: number } }).baselineCounters.draws,
  );
  const frames = await page.evaluate(
    (start) =>
      (
        window as unknown as {
          baselineCounters: { frames: { draws: number; callbackMs: number }[] };
        }
      ).baselineCounters.frames.slice(start),
    frameStart,
  );
  expect(hoverEnd - hoverStart).toBeGreaterThan(0);
  await page.screenshot({ path: `${output}/desktop-hover.png` });
  await page.mouse.move(box.x + box.width * 0.97, box.y + box.height / 2);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${output}/desktop-preview.png` });
  await page.locator('.writing__toggle').evaluate((element: HTMLInputElement) => element.click());
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${output}/desktop-transition.png` });
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//);
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible();
  await page.locator('html').evaluate((element) => element.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${output}/desktop-dark.png` });
  await page.locator('html').evaluate((element) => element.setAttribute('data-theme', 'light'));
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${output}/desktop-short.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${output}/mobile-viewport.png` });
  const result = {
    browser: browser.version(),
    viewport: '1280x800',
    ...info,
    bounds: box,
    drawCalls: { restOneSecond: afterRest - beforeRest, hoverFirst1200ms: hoverEnd - hoverStart },
    observedRenderCallbacks: frames,
  };
  writeFileSync(`${output}/environment.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
});
