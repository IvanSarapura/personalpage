import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadWritingModel } from './writing-model-cache';
import { createFolderInstance, disposeParsedFolder } from './writing-folder-instance';
import { createFolderController } from './writing-folder-controller';
import { createFolderPreview } from './writing-folder-preview';
import { createCarouselPreview, type CarouselFolder } from './writing-carousel-preview';

declare const __WRITING_DOCUMENT_VERSIONS__: string[];
const entranceDuration = 1450;
const entranceStagger = 75;
const accelerateEntrance = (progress: number) => progress + 0.18 * progress * (1 - progress);

async function loadDocumentArtwork(number: '01' | '02', version: string, source: string | null) {
  const image = new Image();
  image.src =
    source ?? `${import.meta.env.BASE_URL}models/folder_document_${number}.png?v=${version}`;
  try {
    await image.decode();
    return image;
  } catch {
    return undefined;
  }
}

let current: { stack: HTMLElement; dispose: () => void; refresh: () => void } | undefined;
let generation = 0;
let pendingStack: HTMLElement | undefined;

async function mount(stack: HTMLElement) {
  const container = stack.querySelector<HTMLElement>('.writing__model');
  const toggle = stack.querySelector<HTMLInputElement>('.writing__toggle');
  const paperHit = stack.querySelector<HTMLElement>('.writing__paper-hit');
  const coverImage = stack.querySelector<HTMLImageElement>('.writing__fallback');
  if (!container || !toggle) return;
  const token = ++generation;
  let renderer: THREE.WebGLRenderer | undefined;
  let instance: ReturnType<typeof createFolderInstance> | undefined;
  const cleanups: (() => void)[] = [];
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    for (const dispose of cleanups.reverse()) dispose();
  };
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const gl = renderer;
    cleanups.push(() => {
      gl.dispose();
      gl.domElement.remove();
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    // Reuse the fallback image request, and keep the embedded artwork if it fails.
    const coverReady = coverImage
      ?.decode()
      .then(() => true)
      .catch(() => false);
    const data = await loadWritingModel();
    const gltf = await new GLTFLoader().parseAsync(data, `${import.meta.env.BASE_URL}models/`);
    let ownsParsedScene = true;
    cleanups.push(() => {
      if (ownsParsedScene) disposeParsedFolder(gltf.scene);
    });
    const documentImages = await Promise.all([
      loadDocumentArtwork(
        '01',
        __WRITING_DOCUMENT_VERSIONS__[0],
        stack.getAttribute('data-document-01'),
      ),
      loadDocumentArtwork(
        '02',
        __WRITING_DOCUMENT_VERSIONS__[1],
        stack.getAttribute('data-document-02'),
      ),
    ]);
    let coverTextureImage: HTMLImageElement | undefined;
    if (coverImage && (await coverReady)) {
      // Keep WebGL's image dimensions independent of the fallback's CSS size.
      const image = new Image();
      image.src = coverImage.currentSrc;
      if (
        await image
          .decode()
          .then(() => true)
          .catch(() => false)
      )
        coverTextureImage = image;
    }
    if (token !== generation || !stack.isConnected) {
      cleanup();
      return;
    }
    // The instance takes ownership even if its configuration throws.
    ownsParsedScene = false;
    instance = createFolderInstance(
      gltf,
      documentImages,
      coverTextureImage,
      stack.dataset.coverColor,
    );
    const folder = instance;
    cleanups.push(() => folder.dispose());
    const { group } = instance;
    const scene = new THREE.Scene();
    const gallery = new THREE.Group();
    scene.add(gallery);
    const entranceGroups: THREE.Group[] = [];
    const addToGallery = (folderGroup: THREE.Group) => {
      const entranceGroup = new THREE.Group();
      entranceGroup.add(folderGroup);
      gallery.add(entranceGroup);
      entranceGroups.push(entranceGroup);
    };
    addToGallery(group);
    const folders = JSON.parse(stack.dataset.folders ?? '[]') as CarouselFolder[];
    const previewEnabled = folders.length > 1;
    const previews: ReturnType<typeof createFolderPreview>[] = [];
    if (previewEnabled) {
      for (let index = 1; index < folders.length; index++) {
        const config = { name: folders[index].folderId, x: index * 0.29, z: -0.04, rotationY: 55 };
        const preview = createFolderPreview(folder, config);
        previews.push(preview);
        cleanups.push(() => preview.dispose());
        addToGallery(preview.group);
      }
    }
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 10);
    scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const light = new THREE.DirectionalLight(0xffffff, previewEnabled ? 1.6 : 2.2);
    cleanups.push(() => light.shadow.dispose());
    light.position.set(-0.35, 0.4, 0.7);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    // A wider PCF filter softens the cover's shadow edge on the paper while
    // keeping the shadow dynamic and avoiding extra shadow-map render passes.
    light.shadow.intensity = 0.68;
    light.shadow.radius = 20;
    Object.assign(light.shadow.camera, {
      left: previewEnabled ? -0.55 : -0.25,
      right: previewEnabled ? 0.55 : 0.25,
      top: 0.25,
      bottom: -0.25,
      near: 0.01,
      far: 2,
    });
    // The GLB's sheets are separated by fractions of a millimeter. A slightly
    // larger depth bias prevents shadow-map acne while preserving cover shadows.
    light.shadow.bias = -0.0003;
    light.shadow.normalBias = 0.00002;
    light.shadow.camera.updateProjectionMatrix();
    scene.add(light);
    if (previewEnabled) {
      // Balance the key light on the angled covers without adding a second
      // shadow map. The frontal cover keeps approximately the same lighting.
      const fill = new THREE.DirectionalLight(0xffffff, 1.5);
      fill.position.set(1, 0, 0.3);
      scene.add(fill);
    }
    const controller = new AbortController();
    cleanups.push(() => controller.abort());
    let carousel: ReturnType<typeof createCarouselPreview> | undefined;
    let frame = 0;
    let last = 0;
    let entranceActive = false;
    let entranceStart = 0;
    let entranceOffsetX = 0;
    let entranceOffsetY = 0;
    const entranceRotation = THREE.MathUtils.degToRad(-10);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const folderControllers: ReturnType<typeof createFolderController>[] = [];
    const draw = (time: number) => {
      frame = 0;
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0.016;
      last = time;
      if (entranceActive) {
        if (!entranceStart) entranceStart = time;
        const elapsed = time - entranceStart;
        const positionProgress = accelerateEntrance(
          THREE.MathUtils.clamp(elapsed / entranceDuration, 0, 1),
        );
        carousel?.setEntranceOffset(
          1 - THREE.MathUtils.smootherstep(positionProgress, 0.2, 1),
          1 - THREE.MathUtils.smootherstep(positionProgress, 0.4, 1),
        );
        entranceGroups.forEach((entranceGroup, index) => {
          const progress = accelerateEntrance(
            THREE.MathUtils.clamp((elapsed - index * entranceStagger) / entranceDuration, 0, 1),
          );
          const remaining = 1 - THREE.MathUtils.smootherstep(progress, 0, 1);
          entranceGroup.position.set(entranceOffsetX * remaining, entranceOffsetY * remaining, 0);
          carousel?.setEntranceTurn(
            index,
            entranceRotation * (1 - THREE.MathUtils.smootherstep(progress, 0.4, 1)),
          );
        });
        if (elapsed >= entranceDuration + (entranceGroups.length - 1) * entranceStagger)
          finishEntrance();
      }
      let active = (carousel?.update(dt) ?? false) || entranceActive;
      for (const item of folderControllers) active = item.update(time, dt) || active;
      gl.render(scene, camera);
      if (active && !document.hidden) {
        if (!frame) frame = requestAnimationFrame(draw);
      } else last = 0;
    };
    const invalidate = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const finishEntrance = () => {
      if (!entranceActive) return;
      entranceActive = false;
      carousel?.setEntranceOffset(0);
      entranceGroups.forEach((entranceGroup, index) => {
        entranceGroup.position.set(0, 0, 0);
        carousel?.setEntranceTurn(index, 0);
      });
      stack.removeAttribute('data-carousel-entering');
      carousel?.refreshControls();
      invalidate();
    };
    cleanups.push(() => cancelAnimationFrame(frame));
    const folderController = createFolderController(
      instance,
      stack,
      toggle,
      paperHit,
      controller.signal,
      invalidate,
    );
    folderControllers.push(folderController);
    if (previewEnabled && stack.parentElement) {
      for (const preview of previews) {
        const previewController = createFolderController(
          preview,
          stack,
          toggle,
          paperHit,
          controller.signal,
          invalidate,
        );
        previewController.setEnabled(false);
        folderControllers.push(previewController);
      }
      carousel = createCarouselPreview(
        stack.parentElement,
        stack,
        toggle,
        [folder.group, ...previews.map((preview) => preview.group)],
        folders,
        Math.max(
          0,
          folders.findIndex(
            (item) => new URL(item.href, location.href).pathname === location.pathname,
          ),
        ),
        camera,
        gl.domElement,
        invalidate,
        () => entranceActive,
        finishEntrance,
        (index) => folderControllers.forEach((item, i) => item.setEnabled(i === index)),
        controller.signal,
      );
      cleanups.push(() => carousel?.dispose());
      carousel.update(0);
    }
    const systemTheme = matchMedia('(prefers-color-scheme: dark)');
    let paperIsDark: boolean | undefined;
    const updatePaperTheme = () => {
      const theme = document.documentElement.dataset.theme;
      const dark = theme === 'dark' || (theme !== 'light' && systemTheme.matches);
      if (paperIsDark === dark) return;
      paperIsDark = dark;
      folder.setTheme(dark);
      previews.forEach((preview) => preview.setTheme());
      invalidate();
    };
    const themeObserver = new MutationObserver(updatePaperTheme);
    cleanups.push(() => themeObserver.disconnect());
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    systemTheme.addEventListener('change', updatePaperTheme, { signal: controller.signal });
    updatePaperTheme();
    const resize = () => {
      const width = window.innerWidth,
        height = window.innerHeight;
      if (!width || !height) return;
      gl.setSize(width, height, false);
      const rect = stack.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      // Match the former 125rem CSS perspective while sizing from the folder itself.
      const folderHeightPx = rect.height * 0.94;
      const worldPerPixel = 0.297 / folderHeightPx;
      const exitOffsetX = Math.min(Math.max(width * 0.17, 48), 96) * worldPerPixel;
      folderControllers.forEach((item) => item.setViewport(worldPerPixel, height, exitOffsetX));
      const distance = 2000 * worldPerPixel;
      camera.aspect = width / height;
      camera.fov = THREE.MathUtils.radToDeg(
        2 * Math.atan((height * worldPerPixel) / (2 * distance)),
      );
      camera.position.set(
        (width / 2 - (rect.left + rect.width / 2)) * worldPerPixel,
        (rect.top + rect.height / 2 - height / 2) * worldPerPixel,
        distance,
      );
      camera.lookAt(camera.position.x, camera.position.y, 0);
      camera.updateProjectionMatrix();
      invalidate();
    };
    const observer = new ResizeObserver(resize);
    cleanups.push(() => observer.disconnect());
    observer.observe(stack);
    window.addEventListener('resize', resize, { passive: true, signal: controller.signal });
    window.addEventListener('scroll', resize, { passive: true, signal: controller.signal });
    gl.domElement.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        stack.classList.remove('writing__stack--model-ready');
        stack.classList.add('writing__stack--fallback');
      },
      { signal: controller.signal },
    );
    gl.domElement.addEventListener(
      'webglcontextrestored',
      () => {
        stack.classList.remove('writing__stack--fallback');
        stack.classList.add('writing__stack--model-ready');
        invalidate();
      },
      { signal: controller.signal },
    );
    container.append(gl.domElement);
    resize();
    const indexPath = `${import.meta.env.BASE_URL}writing`.replace(/\/+$/, '');
    if (
      previewEnabled &&
      location.pathname.replace(/\/+$/, '') === indexPath &&
      !reduced.matches &&
      !document.hidden &&
      !document.querySelector('.reading-overlay[open]')
    ) {
      carousel?.setEntranceOffset(1);
      entranceGroups.forEach((_, index) => carousel?.setEntranceTurn(index, entranceRotation));
      carousel?.update(0);
      gallery.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(gallery);
      const halfHeight =
        (camera.position.z - bounds.min.z) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const bottomEdge = camera.position.y - halfHeight;
      entranceOffsetY = Math.min(0, bottomEdge - bounds.max.y - 0.02);
      entranceOffsetX = Math.min(halfHeight * 2 * camera.aspect * 0.1, halfHeight * 0.24);
      entranceGroups.forEach((entranceGroup) =>
        entranceGroup.position.set(entranceOffsetX, entranceOffsetY, 0),
      );
      entranceActive = entranceOffsetY < 0;
      if (entranceActive) {
        stack.setAttribute('data-carousel-entering', '');
        carousel?.refreshControls();
      } else {
        carousel?.setEntranceOffset(0);
        carousel?.update(0);
        entranceGroups.forEach((entranceGroup, index) => {
          entranceGroup.position.set(0, 0, 0);
          carousel?.setEntranceTurn(index, 0);
        });
        carousel?.update(0);
      }
    }
    reduced.addEventListener('change', () => reduced.matches && finishEntrance(), {
      signal: controller.signal,
    });
    document.addEventListener('visibilitychange', () => document.hidden && finishEntrance(), {
      signal: controller.signal,
    });
    gl.domElement.addEventListener('webglcontextlost', finishEntrance, {
      signal: controller.signal,
    });
    gl.render(scene, camera);
    stack.classList.remove('writing__stack--fallback');
    stack.classList.add('writing__stack--model-ready');
    current = {
      stack,
      refresh: invalidate,
      dispose: () => {
        stack.removeAttribute('data-carousel-entering');
        cleanup();
        stack.classList.remove('writing__stack--model-ready');
      },
    };
  } catch (error) {
    cleanup();
    if (token === generation && stack.isConnected) stack.classList.add('writing__stack--fallback');
    console.warn('Unable to load the writing folder:', error);
  } finally {
    if (pendingStack === stack) pendingStack = undefined;
  }
}

function syncFolder() {
  const stack = document.querySelector<HTMLElement>('.writing__stack');
  if (current && current.stack !== stack) {
    current.dispose();
    current = undefined;
    generation++;
  }
  if (pendingStack && pendingStack !== stack) {
    generation++;
    pendingStack = undefined;
  }
  if (stack && current?.stack !== stack && pendingStack !== stack) {
    pendingStack = stack;
    void mount(stack);
  } else if (current) requestAnimationFrame(current.refresh);
}

document.addEventListener('astro:page-load', syncFolder);
