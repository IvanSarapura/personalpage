import { expect, test } from '@playwright/test';

test('folder rendering and interaction area move down together', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => localStorage.setItem('theme', 'light'));
  await page.goto('/writing/');
  await page.locator('.writing__stack--model-ready').waitFor();
  const down = await page.screenshot({ scale: 'css' });
  const downBox = await page.locator('.writing__stack').boundingBox();
  await page.locator('.writing__stack').evaluate((element) => {
    (element as HTMLElement).style.top = '0px';
    window.dispatchEvent(new Event('resize'));
  });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const original = await page.screenshot({ scale: 'css' });
  const originalBox = await page.locator('.writing__stack').boundingBox();
  const tops = await page.evaluate(
    async (screenshots) => {
      return Promise.all(
        screenshots.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          for (let y = 90; y < 740; y++) {
            for (let x = 350; x < 930; x++) {
              const i = (y * canvas.width + x) * 4;
              if (
                pixels[i] < 80 &&
                pixels[i + 2] > pixels[i] * 1.4 &&
                pixels[i + 2] > pixels[i + 1] * 1.1
              )
                return y;
            }
          }
          return -1;
        }),
      );
    },
    [down.toString('base64'), original.toString('base64')],
  );
  expect(tops[1]).toBeGreaterThan(0);
  expect(tops[0] - tops[1]).toBeCloseTo(32, 0);
  expect(downBox!.y - originalBox!.y).toBeCloseTo(32, 0);
});
