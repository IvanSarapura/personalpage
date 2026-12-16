import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

test('prefetches on intent and reuses the same model during navigation and reload', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'firefox', 'WebGL2 is unavailable in this headless environment');
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    requests++;
    await gate;
    await route.continue();
  });
  await page.goto('/');
  expect(requests).toBe(0);
  const link = page.getByRole('link', { name: 'Writing', exact: true });
  await link.hover();
  await expect.poll(() => requests).toBe(1);
  try {
    await link.click();
    await expect(page).toHaveURL(/\/writing\/$/);
    await expect(page.getByRole('status')).toHaveText('Cargando carpeta…');
    expect(requests).toBe(1);
  } finally {
    release();
  }
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  await expect
    .poll(async () =>
      page.evaluate(
        async () => (await (await caches.open('writing-folder-model-v1')).keys()).length,
      ),
    )
    .toBe(1);
  expect(requests).toBe(1);
  await page.reload();
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  // Playwright's ephemeral WebKit context clears Cache Storage on reload.
  expect(requests).toBeLessThanOrEqual(browserName === 'webkit' ? 2 : 1);
});

test('data saver prevents speculative download but permits navigation', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Uses WebGL and the network information override');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });
  });
  let requests = 0;
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    requests++;
    await route.continue();
  });
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Writing', exact: true });
  await link.hover();
  await page.waitForTimeout(300);
  expect(requests).toBe(0);
  await link.click();
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  expect(requests).toBe(1);
});

test('a failed prefetch is retried when opening Writing', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Requires WebGL');
  let requests = 0;
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    requests++;
    if (requests === 1) await route.fulfill({ status: 503, body: 'Unavailable' });
    else await route.continue();
  });
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Writing', exact: true });
  await link.hover();
  await expect.poll(() => requests).toBe(1);
  await link.click();
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  expect(requests).toBe(2);
});

test('keyboard focus initiates prefetch and storage failure does not block navigation', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Requires WebGL');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'caches', {
      configurable: true,
      get() {
        throw new DOMException('Storage disabled', 'SecurityError');
      },
    });
  });
  let requests = 0;
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    requests++;
    await route.continue();
  });
  await page.goto('/');
  const link = page.getByRole('link', { name: 'Writing', exact: true });
  await link.focus();
  await expect.poll(() => requests).toBe(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  expect(requests).toBe(1);
});

test('a corrupt cached model is discarded and fetched again', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Requires persistent Cache Storage and WebGL');
  let requests = 0;
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    requests++;
    await route.continue();
  });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  await expect
    .poll(async () =>
      page.evaluate(
        async () => (await (await caches.open('writing-folder-model-v1')).keys()).length,
      ),
    )
    .toBe(1);
  await page.evaluate(async () => {
    const cache = await caches.open('writing-folder-model-v1');
    const [key] = await cache.keys();
    const response = await cache.match(key);
    if (!response) throw new Error('Missing cached model');
    const bytes = new Uint8Array(await response.arrayBuffer());
    bytes[bytes.length - 1] ^= 1;
    await cache.put(key, new Response(bytes));
  });
  await page.reload();
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  expect(requests).toBe(2);
});

test('shows a loading state instead of the flat cover while the model loads', async ({ page }) => {
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  let release!: () => void;
  let requests = 0;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    requests++;
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/writing/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status')).toHaveText('Cargando carpeta…');
    await expect(page.locator('.writing__fallback')).toBeHidden();
  } finally {
    release();
  }
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  await expect(page.getByRole('status')).toBeHidden();
  await expect(page.locator('.writing__fallback')).toBeHidden();
  expect(requests).toBe(1);
});

test('recovers the cover if the model script never starts', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) =>
      original(handler, timeout === 15000 ? 100 : timeout, ...args)) as typeof window.setTimeout;
  });
  await page.route('**/WritingBackground.astro_astro_type_script*', (route) => route.abort());
  await page.goto('/writing/');
  await expect(page.locator('.writing__fallback')).toBeVisible();
  await expect(page.getByRole('status')).toBeHidden();
});

test('a reload does not flash the flat cover while the model is loading', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Requires WebGL');
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const cache = await caches.open('writing-folder-model-v1');
        return (await cache.keys()).length;
      }),
    )
    .toBe(1);
  await page.evaluate(() => caches.delete('writing-folder-model-v1'));
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status')).toHaveText('Cargando carpeta…');
    await expect(page.locator('.writing__fallback')).toBeHidden();
  } finally {
    release();
  }
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
  await expect(page.locator('.writing__fallback')).toBeHidden();
});

test('shows the loading state when navigating to Writing from another page', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.goto('/');
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.getByRole('link', { name: 'Writing', exact: true }).click();
    await expect(page).toHaveURL(/\/writing\/$/);
    await expect(page.getByRole('status')).toHaveText('Cargando carpeta…');
    await expect(page.locator('.writing__fallback')).toBeHidden();
  } finally {
    release();
  }
});

test('the fallback is hidden at the moment Writing replaces About', async ({ page }) => {
  await page.goto('/about/');
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  await page.evaluate(() => {
    document.addEventListener('astro:after-swap', () => {
      const cover = document.querySelector<HTMLElement>('.writing__fallback');
      const loading = document.querySelector<HTMLElement>('.writing__loading');
      if (!cover || !loading) return;
      (window as Window & { writingSwapState?: object }).writingSwapState = {
        marked: document.documentElement.classList.contains('writing-js'),
        cover: getComputedStyle(cover).visibility,
        loading: getComputedStyle(loading).display,
      };
    });
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/models/EditorialFolder_6docs.glb*', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.getByRole('link', { name: 'Writing', exact: true }).click();
    await expect(page).toHaveURL(/\/writing\/$/);
    await expect
      .poll(() =>
        page.evaluate(() => (window as Window & { writingSwapState?: object }).writingSwapState),
      )
      .toEqual({ marked: true, cover: 'hidden', loading: 'grid' });
    await expect(page.locator('.writing__fallback')).toBeHidden();
    await expect(page.locator('.writing__loading')).toBeVisible();
  } finally {
    release();
  }
});

test('the embedded paper and grain textures match the Blender source PNGs', async ({ page }) => {
  await page.goto('/writing/');
  const matches = await page.evaluate(async () => {
    const glb = await (await fetch('/models/EditorialFolder_6docs.glb')).arrayBuffer();
    const length = new DataView(glb).getUint32(12, true);
    const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, length))) as {
      images: { name: string; bufferView: number }[];
      bufferViews: { byteOffset?: number; byteLength: number }[];
    };
    return Promise.all(
      ['folder_web_grain_normal', 'folder_web_paper_edges'].map(async (name) => {
        const image = manifest.images.find((item) => item.name === name);
        if (!image) return false;
        const view = manifest.bufferViews[image.bufferView];
        const start = 20 + length + 8 + (view.byteOffset ?? 0);
        const embedded = new Uint8Array(glb, start, view.byteLength);
        const source = new Uint8Array(await (await fetch(`/models/${name}.png`)).arrayBuffer());
        return (
          embedded.length === source.length &&
          embedded.every((value, index) => value === source[index])
        );
      }),
    );
  });
  expect(matches).toEqual([true, true]);
});

test('a failed artwork setup falls back and a later mount can recover', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('artwork-failure-tested')) return;
    CanvasRenderingContext2D.prototype.getImageData = () => {
      throw new Error('Simulated artwork setup failure');
    };
  });
  await page.goto('/writing/');
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  await expect(page.locator('.writing__stack--fallback')).toBeVisible();
  await expect(page.locator('.writing__fallback')).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem('artwork-failure-tested', 'yes'));
  await page.reload();
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible();
  await expect(page.locator('.writing__model canvas')).toHaveCount(1);
});

test('the former preview parameter does not change the production carousel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/writing/?folder-preview=1');
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible();
  const clip = { x: 0, y: 200, width: 300, height: 300 };
  const withParameter = await page.screenshot({ clip });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible();
  const normal = await page.screenshot({ clip });
  expect(withParameter).toEqual(normal);
});

test('loads both document artworks using their current content versions', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/models/folder_document_')) requested.push(request.url());
  });
  await page.goto('/writing/');
  for (const number of ['01', '02']) {
    const artwork = readFileSync(
      new URL(`../public/models/folder_document_${number}.png`, import.meta.url),
    );
    const version = createHash('sha256').update(artwork).digest('hex').slice(0, 16);
    await expect
      .poll(() =>
        requested.some((url) => url.includes(`/models/folder_document_${number}.png?v=${version}`)),
      )
      .toBe(true);
  }
});

test('the model loads the document artwork specified by the selected entry', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Requires a working WebGL renderer');
  const requested: string[] = [];
  page.on('request', (request) => requested.push(request.url()));
  await page.route('**/writing/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const updated = html.replace(
      /data-document-01="[^"]+"/,
      'data-document-01="/models/folder_document_02.png?v=entry-override"',
    );
    expect(updated).not.toBe(html);
    await route.fulfill({ response, body: updated });
  });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack--model-ready')).toBeVisible({ timeout: 15000 });
  await expect
    .poll(() =>
      requested.some((url) => url.includes('/models/folder_document_02.png?v=entry-override')),
    )
    .toBe(true);
});

test('the cover URL uses the current artwork content for cache invalidation', async ({ page }) => {
  const artwork = readFileSync(
    new URL('../public/models/folder_cover_editorial.png', import.meta.url),
  );
  const version = createHash('sha256').update(artwork).digest('hex').slice(0, 16);
  await page.goto('/writing/');
  const source = await page.locator('.writing__fallback').getAttribute('src');
  expect(source).toBe(`/models/folder_cover_editorial.png?v=${version}`);
  const response = await page.request.get(source!);
  expect(response.ok()).toBe(true);
  expect(
    createHash('sha256')
      .update(await response.body())
      .digest('hex'),
  ).toBe(createHash('sha256').update(artwork).digest('hex'));
});

test('the external cover artwork is applied to the 3D model', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Visual comparison uses Chromium WebGL');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff00ff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.route('**/models/folder_cover_editorial.png*', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(image, 'base64') }),
  );
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack');
  await expect(stack).toHaveClass(/writing__stack--model-ready/, { timeout: 15000 });
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  const screenshot = await page.screenshot({
    clip: { x: box.x + box.width * 0.45, y: box.y + box.height * 0.5, width: 8, height: 8 },
  });
  const color = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [...context.getImageData(4, 4, 1, 1).data];
  }, screenshot.toString('base64'));
  expect(color[0]).toBeGreaterThan(color[1] * 2);
  expect(color[2]).toBeGreaterThan(color[1] * 2);
  await expect(page.locator('.writing__fallback')).toHaveAttribute(
    'src',
    /folder_cover_editorial\.png\?v=[a-f\d]{16}$/,
  );
});

test('the model remains available if the external cover cannot load', async ({ page }) => {
  await page.route('**/models/folder_cover_editorial.png*', (route) => route.abort());
  await page.goto('/writing/');
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/, {
    timeout: 15000,
  });
});

test('loads the editorial model and keeps article navigation accessible', async ({ page }) => {
  await page.goto('/writing/');
  const hasWebGL = await page.evaluate(
    () => !!document.createElement('canvas').getContext('webgl2'),
  );
  test.skip(!hasWebGL, 'WebGL2 is unavailable in this browser environment');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/);
  await expect(page.locator('.writing__model canvas')).toHaveCount(1);
  const bounds = await page.locator('.writing__model canvas').boundingBox();
  const viewport = page.viewportSize();
  expect(bounds).toMatchObject({ x: 0, y: 0, width: viewport?.width, height: viewport?.height });
  await page.locator('.writing__stack').evaluate((element) => {
    element.addEventListener('writing:exit-complete', () => {
      (window as Window & { folderExitComplete?: boolean }).folderExitComplete = true;
    });
  });
  await page.getByRole('checkbox', { name: 'Abrir vista previa del artículo' }).check();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//, { timeout: 15000 });
  expect(
    await page.evaluate(
      () => (window as Window & { folderExitComplete?: boolean }).folderExitComplete,
    ),
  ).toBe(true);
  await page
    .getByRole('link', { name: /volver/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(page.locator('.writing__model canvas')).toHaveCount(1);
});

test('retains the HTML fallback if the model cannot load', async ({ page }) => {
  await page.route('**/models/EditorialFolder_6docs.glb*', (route) => route.abort());
  await page.goto('/writing/');
  await expect(page.locator('.writing__fallback')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'The Culture of Technology Events' }),
  ).toBeVisible();
  await page.getByRole('checkbox', { name: 'Abrir vista previa del artículo' }).check();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//, { timeout: 15000 });
});

test('the document returns before the folder cover closes', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The WebGL pixel comparison uses Chromium');
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack');
  await expect(stack).toHaveClass(/writing__stack--model-ready/, { timeout: 15000 });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1200);
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  const clip = { x: box.x + 4, y: box.y + 4, width: box.width - 8, height: box.height - 8 };
  const rest = await page.screenshot({ clip });
  await stack.click();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//, { timeout: 15000 });
  await stack.evaluate((element) => {
    element.addEventListener(
      'writing:return',
      () => {
        const rect = element.getBoundingClientRect();
        const canvas = element.querySelector<HTMLCanvasElement>('.writing__model canvas')!;
        const gl = canvas.getContext('webgl2')!;
        const x = Math.floor(
          ((rect.left + rect.width * 0.55) * gl.drawingBufferWidth) / innerWidth,
        );
        const y = Math.floor(
          ((innerHeight - rect.bottom - 35) * gl.drawingBufferHeight) / innerHeight,
        );
        const coverX = Math.floor(
          ((rect.left + rect.width * 0.25) * gl.drawingBufferWidth) / innerWidth,
        );
        const coverTop = rect.top + rect.height * 0.26;
        const coverWidth = Math.floor((100 * gl.drawingBufferWidth) / innerWidth);
        const coverHeight = Math.floor((80 * gl.drawingBufferHeight) / innerHeight);
        const coverY =
          Math.floor(((innerHeight - coverTop) * gl.drawingBufferHeight) / innerHeight) -
          coverHeight;
        const samples: { alpha: number; cover: number }[] = [];
        const start = performance.now();
        const sample = (now: number) => {
          const pixel = new Uint8Array(4);
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          const cover = new Uint8Array(coverWidth * coverHeight * 4);
          gl.readPixels(coverX, coverY, coverWidth, coverHeight, gl.RGBA, gl.UNSIGNED_BYTE, cover);
          let signature = 2166136261;
          for (const value of cover) signature = Math.imul(signature ^ value, 16777619);
          samples.push({ alpha: pixel[3], cover: signature });
          if (now - start < 1200) requestAnimationFrame(sample);
          else
            (
              window as Window & { returnSamples?: { alpha: number; cover: number }[] }
            ).returnSamples = samples;
        };
        requestAnimationFrame(sample);
      },
      { once: true },
    );
  });
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as Window & { returnSamples?: { alpha: number; cover: number }[] })
              .returnSamples?.length ?? 0,
        ),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  const samples = await page.evaluate(
    () =>
      (window as Window & { returnSamples?: { alpha: number; cover: number }[] }).returnSamples ??
      [],
  );
  // The sampled point is below the folder: the sheet crosses it, then leaves it clear.
  const sheetVisible = samples.filter((sample) => sample.alpha > 128);
  expect(sheetVisible.length).toBeGreaterThan(0);
  expect(sheetVisible.every((sample) => sample.cover === samples[0].cover)).toBe(true);
  expect(samples.at(-1)?.alpha).toBe(0);
  expect(samples.at(-1)?.cover).not.toBe(samples[0].cover);
  await page.waitForTimeout(500);
  const restored = await page.screenshot({ clip });
  const changed = await page.evaluate(
    async (screenshots) => {
      const images = await Promise.all(
        screenshots.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          return context.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      let count = 0;
      for (let i = 0; i < images[0].length; i += 4)
        if (
          Math.abs(images[0][i] - images[1][i]) +
            Math.abs(images[0][i + 1] - images[1][i + 1]) +
            Math.abs(images[0][i + 2] - images[1][i + 2]) >
          30
        )
          count++;
      return count;
    },
    [rest, restored].map((image) => image.toString('base64')),
  );
  expect(changed).toBeLessThan(500);
});

test('closing the article restores focus without reopening the folder', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Visual comparison uses Chromium WebGL');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack');
  await expect(stack).toHaveClass(/writing__stack--model-ready/);
  await page.mouse.move(0, 0);
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  const clip = { x: box.x, y: box.y, width: box.width, height: box.height };
  const rest = await page.screenshot({ clip });
  const toggle = page.getByRole('checkbox', { name: 'Abrir vista previa del artículo' });
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(toggle).toBeFocused();
  await expect(toggle).not.toBeChecked();
  await page.waitForTimeout(500);
  const restored = await page.screenshot({ clip });
  await toggle.blur();
  await toggle.focus();
  await page.waitForTimeout(500);
  const refocused = await page.screenshot({ clip });
  const differences = await page.evaluate(
    async (screenshots) => {
      const images = await Promise.all(
        screenshots.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          return context.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      const changed = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        let count = 0;
        for (let i = 0; i < a.length; i += 4)
          if (
            Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >
            30
          )
            count++;
        return count;
      };
      return [changed(images[0], images[1]), changed(images[0], images[2])];
    },
    [rest, restored, refocused].map((image) => image.toString('base64')),
  );
  expect(differences[1]).toBeGreaterThan(100);
  expect(differences[0]).toBeLessThan(differences[1] * 0.1);
});

test('returning from an article resets hover until the pointer moves again', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Visual comparison uses Chromium WebGL');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack');
  await expect(stack).toHaveClass(/writing__stack--model-ready/);
  await page.mouse.move(0, 0);
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  const clip = { x: box.x, y: box.y, width: box.width, height: box.height };
  const rest = await page.screenshot({ clip });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(200);
  const hover = await page.screenshot({ clip });
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//);
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/writing\/$/);
  await expect(
    page.getByRole('checkbox', { name: 'Abrir vista previa del artículo' }),
  ).not.toBeChecked();
  await page.waitForTimeout(500);
  const restored = await page.screenshot({ clip });
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
  await page.waitForTimeout(300);
  const moved = await page.screenshot({ clip });
  await page.mouse.click(box.x + box.width / 2 + 5, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//);
  await page.goBack();
  await expect(page).toHaveURL(/\/writing\/$/);
  await page.waitForTimeout(500);
  const historyRestored = await page.screenshot({ clip });
  const differences = await page.evaluate(
    async (screenshots) => {
      const pixels = await Promise.all(
        screenshots.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          return context.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      return [1, 2, 3, 4].map((index) => {
        let changed = 0;
        for (let i = 0; i < pixels[0].length; i += 4) {
          if (
            Math.abs(pixels[0][i] - pixels[index][i]) +
              Math.abs(pixels[0][i + 1] - pixels[index][i + 1]) +
              Math.abs(pixels[0][i + 2] - pixels[index][i + 2]) >
            30
          )
            changed++;
        }
        return changed;
      });
    },
    [rest, hover, restored, moved, historyRestored].map((image) => image.toString('base64')),
  );
  expect(differences[0]).toBeGreaterThan(100);
  expect(differences[1]).toBeLessThan(differences[0] * 0.1);
  expect(differences[2]).toBeGreaterThan(100);
  expect(differences[3]).toBeLessThan(differences[0] * 0.1);
});

test('reloading with a stationary pointer starts closed and responds to a new movement', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Visual comparison uses Chromium WebGL');
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/writing/');
  const stack = page.locator('.writing__stack');
  await expect(stack).toHaveClass(/writing__stack--model-ready/, { timeout: 15000 });
  await page.mouse.move(0, 0);
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  const clip = { x: box.x, y: box.y, width: box.width, height: box.height };
  await page.waitForTimeout(1200);
  const rest = await page.screenshot({ clip });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(1200);
  const hover = await page.screenshot({ clip });
  await page.reload();
  await expect(stack).toHaveClass(/writing__stack--model-ready/, { timeout: 15000 });
  // Browsers may deliver pointerenter after mounting under a stationary pointer.
  await stack.evaluate(
    (element, coordinates) =>
      element.dispatchEvent(
        new PointerEvent('pointerenter', { pointerType: 'mouse', ...coordinates }),
      ),
    { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 },
  );
  await page.waitForTimeout(1200);
  const reloaded = await page.screenshot({ clip });
  await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
  await page.waitForTimeout(1200);
  const moved = await page.screenshot({ clip });
  // Simulate the lifecycle event fired when the browser restores a cached page.
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  const cached = await page.screenshot({ clip });
  const differences = await page.evaluate(
    async (screenshots) => {
      const pixels = await Promise.all(
        screenshots.map(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          return context.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      return [1, 2, 3, 4].map((index) => {
        let changed = 0;
        for (let i = 0; i < pixels[0].length; i += 4) {
          if (
            Math.abs(pixels[0][i] - pixels[index][i]) +
              Math.abs(pixels[0][i + 1] - pixels[index][i + 1]) +
              Math.abs(pixels[0][i + 2] - pixels[index][i + 2]) >
            30
          )
            changed++;
        }
        return changed;
      });
    },
    [rest, hover, reloaded, moved, cached].map((image) => image.toString('base64')),
  );
  expect(differences[0]).toBeGreaterThan(100);
  expect(differences[1]).toBeLessThan(differences[0] * 0.1);
  expect(differences[2]).toBeGreaterThan(100);
  expect(differences[3]).toBeLessThan(differences[0] * 0.1);
});

test('hover and exposed paper produce distinct poses and return to rest', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Visual comparison uses Chromium WebGL');
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/);
  const stack = page.locator('.writing__stack');
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  const clip = { x: box.x - 8, y: box.y - 25, width: box.width + 100, height: box.height + 50 };
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1200);
  const rest = await page.screenshot({ clip });
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.waitForTimeout(1200);
  const hover = await page.screenshot({ clip });
  await page.mouse.move(box.x + box.width * 0.97, box.y + box.height * 0.5);
  await page.waitForTimeout(1200);
  const preview = await page.screenshot({ clip });
  await page.mouse.move(0, 0);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.move(box.x + box.width * 0.97, box.y + box.height * 0.5);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1800);
  const restored = await page.screenshot({ clip });
  const differences = await page.evaluate(
    async (screenshots) => {
      const images = await Promise.all(
        screenshots.map(async (base64: string) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const ctx = canvas.getContext('2d')!;
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        }),
      );
      const changed = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        let count = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (
            Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) >
            30
          )
            count++;
        }
        return count;
      };
      return [
        changed(images[0], images[1]),
        changed(images[1], images[2]),
        changed(images[0], images[3]),
      ];
    },
    [rest, hover, preview, restored].map((image) => image.toString('base64')),
  );
  expect(differences[0]).toBeGreaterThan(100);
  expect(differences[1]).toBeGreaterThan(100);
  expect(differences[2]).toBeLessThan(differences[0] * 0.1);
});

test('the exposed paper opens the article', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Requires a fine pointer and WebGL');
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/);
  await page.locator('.writing__stack').hover();
  await page.locator('.writing__paper-hit').click();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//, { timeout: 15000 });
});

test('the paper follows light and dark themes without replacing the model', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Pixel comparison uses Chromium WebGL');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/writing/');
  await expect(page.locator('.writing__stack')).toHaveClass(/writing__stack--model-ready/);
  const stack = page.locator('.writing__stack');
  const box = await stack.boundingBox();
  if (!box) throw new Error('Folder is not visible');
  await page.locator('.writing__paper-hit').hover();
  await page.waitForTimeout(1200);
  const clip = {
    x: Math.round(box.x + box.width * 0.97),
    y: Math.round(box.y + 45),
    width: 24,
    height: 24,
  };
  const light = await page.screenshot({ clip });
  await page.locator('html').evaluate((root) => root.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(500);
  const dark = await page.screenshot({ clip });
  const brightness = await page.evaluate(
    async (screenshots) =>
      Promise.all(
        screenshots.map(async (base64: string) => {
          const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let total = 0;
          for (let i = 0; i < pixels.length; i += 4)
            total += pixels[i] + pixels[i + 1] + pixels[i + 2];
          return total / ((pixels.length / 4) * 3);
        }),
      ),
    [light, dark].map((image) => image.toString('base64')),
  );
  expect(brightness[0] - brightness[1]).toBeGreaterThan(80);
  await expect(page.locator('.writing__model canvas')).toHaveCount(1);
});

test('touch and reduced motion retain article access', async ({ browser, browserName }) => {
  test.skip(browserName === 'firefox', 'Firefox does not support Playwright mobile emulation');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4177/writing/');
  await page.getByRole('checkbox', { name: 'Abrir vista previa del artículo' }).tap();
  await expect(page).toHaveURL(/\/writing\/the-culture-of-technology-events\//, { timeout: 15000 });
  await context.close();
});
