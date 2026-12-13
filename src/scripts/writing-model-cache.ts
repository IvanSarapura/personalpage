declare const __WRITING_MODEL_VERSION__: string;

const cacheName = 'writing-folder-model-v1';
const modelPath = `${import.meta.env.BASE_URL}models/EditorialFolder_6docs.glb`;
const modelUrl = `${modelPath}?v=${__WRITING_MODEL_VERSION__}`;
let pending: Promise<ArrayBuffer> | undefined;

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

async function isValidGlb(bytes: ArrayBuffer) {
  if (bytes.byteLength < 12) return false;
  const header = new DataView(bytes);
  const validHeader =
    header.getUint32(0, true) === 0x46546c67 &&
    header.getUint32(4, true) === 2 &&
    header.getUint32(8, true) === bytes.byteLength;
  if (!validHeader) return false;
  if (import.meta.env.DEV) return true;
  // Cache Storage is available only in secure contexts, where SubtleCrypto can
  // verify that the cached bytes belong to this exact build of the model.
  if (!globalThis.crypto?.subtle) return true;
  try {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const prefix = Array.from(new Uint8Array(digest).subarray(0, 8), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    return prefix === __WRITING_MODEL_VERSION__;
  } catch {
    return true;
  }
}

async function openCache(): Promise<Cache | undefined> {
  try {
    if (import.meta.env.DEV) return undefined;
    return 'caches' in window ? await caches.open(cacheName) : undefined;
  } catch {
    return undefined;
  }
}

async function fetchModel(): Promise<ArrayBuffer> {
  const cache = await openCache();
  if (cache) {
    try {
      const cached = await cache.match(modelUrl);
      if (cached) {
        const bytes = await cached.arrayBuffer();
        if (await isValidGlb(bytes)) return bytes;
        await cache.delete(modelUrl);
      }
    } catch {
      // Storage can be disabled or evicted; a normal request remains available.
    }
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(modelUrl, {
      credentials: 'same-origin',
      signal: controller.signal,
      cache: import.meta.env.DEV ? 'no-store' : 'default',
    });
    if (!response.ok) throw new Error(`Writing model request failed (${response.status})`);
    const copy = cache ? response.clone() : undefined;
    const bytes = await response.arrayBuffer();
    if (!(await isValidGlb(bytes))) throw new Error('Invalid writing model response');
    if (cache && copy) {
      void cache
        .put(modelUrl, copy)
        .then(async () => {
          const entries = await cache.keys();
          await Promise.all(
            entries
              .filter((request) => request.url !== new URL(modelUrl, location.href).href)
              .map((request) => cache.delete(request)),
          );
        })
        .catch(() => {});
    }
    return bytes;
  } finally {
    window.clearTimeout(timeout);
  }
}

function requestModel() {
  if (pending) return pending;
  const request = fetchModel().catch((error: unknown) => {
    if (pending === request) pending = undefined;
    throw error;
  });
  pending = request;
  return request;
}

export function prefetchWritingModel() {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  if (
    document.hidden ||
    connection?.saveData ||
    /^(slow-2g|2g)$/.test(connection?.effectiveType ?? '')
  )
    return;
  void requestModel().catch(() => {});
}

export async function loadWritingModel() {
  if (pending) {
    try {
      return await pending;
    } catch {
      // Retry a failed speculative request when the user actually opens Writing.
    }
  }
  return requestModel();
}
