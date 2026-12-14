import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadWritingModel } from './writing-model-cache';

declare const __WRITING_DOCUMENT_VERSIONS__: string[];

async function loadDocumentArtwork(number: '01' | '02', version: string) {
  const image = new Image();
  image.src = `${import.meta.env.BASE_URL}models/folder_document_${number}.png?v=${version}`;
  try {
    await image.decode();
    return image;
  } catch {
    return undefined;
  }
}

// Document_04 shares a primitive between its front and back. Preserve every
// triangle and UV, assigning only front-facing triangles to the print material.
function splitDocumentFront(geometry: THREE.BufferGeometry) {
  const index = geometry.index;
  const normals = geometry.getAttribute('normal');
  if (!index || !normals || index.count % 3 !== 0) return undefined;
  const groups: { start: number; count: number; materialIndex: number }[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const z = [0, 1, 2].map((offset) => normals.getZ(index.getX(i + offset)));
    if (!z.every((value) => value > 0.9) && !z.every((value) => value < -0.9)) return undefined;
    const materialIndex = z[0] > 0 ? 1 : 0;
    const previous = groups[groups.length - 1];
    if (previous?.materialIndex === materialIndex) previous.count += 3;
    else groups.push({ start: i, count: 3, materialIndex });
  }
  if (
    !groups.some((group) => group.materialIndex === 0) ||
    !groups.some((group) => group.materialIndex === 1)
  )
    return undefined;
  const copy = geometry.clone();
  copy.clearGroups();
  groups.forEach((group) => copy.addGroup(group.start, group.count, group.materialIndex));
  return copy;
}

type SheetMotion = { name: string; hover: number; preview: number; speed: number };
const motion: {
  hoverOpen: number;
  previewOpen: number;
  selectedOpen: number;
  hoverDuration: number;
  exitDuration: number;
  exitSideDuration: number;
  sheets: SheetMotion[];
} = {
  hoverOpen: 0.28,
  previewOpen: 0.36,
  selectedOpen: 0.42,
  hoverDuration: 850,
  exitDuration: 600,
  exitSideDuration: 420,
  sheets: [
    { name: 'Document_01', hover: 20, preview: 24, speed: 1 },
    { name: 'Document_04', hover: 17, preview: 8, speed: 0.97 },
    { name: 'Document_03', hover: 15, preview: 8, speed: 0.94 },
    { name: 'Document_06', hover: 13, preview: 7, speed: 0.91 },
    { name: 'Document_02', hover: 11, preview: 6, speed: 0.88 },
    { name: 'Document_05', hover: 9, preview: 5, speed: 0.85 },
  ],
};

type SmoothMotion = { value: number; velocity: number };

// A critically damped spring preserves velocity when the pointer changes direction.
function settleMotion(state: SmoothMotion, target: number, frequency: number, dt: number) {
  const offset = state.value - target;
  const rate = state.velocity + frequency * offset;
  const decay = Math.exp(-frequency * dt);
  state.value = target + (offset + rate * dt) * decay;
  state.velocity = (state.velocity - frequency * rate * dt) * decay;
  if (state.value < 0 || state.value > 1) {
    state.value = THREE.MathUtils.clamp(state.value, 0, 1);
    state.velocity = 0;
  }
  if (Math.abs(state.value - target) < 0.0001 && Math.abs(state.velocity) < 0.001) {
    state.value = target;
    state.velocity = 0;
  }
  return state.value !== target || state.velocity !== 0;
}

// The export has separate beveled meshes at the hinge. Blend their front-facing
// normals toward the cover normal to avoid a dark lighting seam at the join.
function softenHingeNormals(mesh: THREE.Mesh, spine: boolean) {
  const geometry = mesh.geometry.clone();
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  if (!positions || !normals) return geometry;
  const normal = new THREE.Vector3();
  const front = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    normal.fromBufferAttribute(normals, i);
    if (Math.abs(normal.y) > 0.4 || normal.z <= 0) continue;
    const weight = spine
      ? THREE.MathUtils.clamp((x + 0.002) / 0.002, 0, 1) *
        THREE.MathUtils.clamp((z - 0.005) / 0.0015, 0, 1)
      : THREE.MathUtils.clamp(1 - x / 0.001, 0, 1) *
        THREE.MathUtils.clamp((z - 0.0004) / 0.00025, 0, 1);
    if (!weight) continue;
    normal.lerp(front, weight).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  normals.needsUpdate = true;
  return geometry;
}

// Solve the CSS cubic-bezier's x coordinate before evaluating y.
function bezier(progress: number, x1: number, y1: number, x2: number, y2: number) {
  if (progress <= 0 || progress >= 1) return THREE.MathUtils.clamp(progress, 0, 1);
  const coordinate = (t: number, a: number, b: number) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2;
    if (coordinate(mid, x1, x2) < progress) low = mid;
    else high = mid;
  }
  return coordinate((low + high) / 2, y1, y2);
}

function disposeTextures(textures: Iterable<THREE.Texture>) {
  const bitmaps = new Set<ImageBitmap>();
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) {
      bitmaps.add(texture.image);
    }
    texture.dispose();
  }
  bitmaps.forEach((bitmap) => bitmap.close());
}

// The exported artwork is light ink on charcoal. Remap its luminance to the
// paper and ink colors used by Writing, retaining the original UV artwork.
function makePaperArtwork(source: THREE.Texture) {
  const image = source.image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(image.width / 2);
  canvas.height = Math.ceil(image.height / 2);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Paper texture canvas unavailable');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const original = context.getImageData(0, 0, canvas.width, canvas.height);
  const output = context.createImageData(canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.channel = source.channel;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.anisotropy = source.anisotropy;
  const recolor = (dark: boolean) => {
    const paper = dark ? [64, 64, 64] : [232, 231, 226];
    const ink = dark ? [226, 226, 226] : [70, 70, 64];
    for (let i = 0; i < original.data.length; i += 4) {
      const brightness =
        (original.data[i] * 0.2126 +
          original.data[i + 1] * 0.7152 +
          original.data[i + 2] * 0.0722 -
          60) /
        175;
      const coverage = THREE.MathUtils.clamp(brightness, 0, 1);
      output.data[i] = paper[0] + (ink[0] - paper[0]) * coverage;
      output.data[i + 1] = paper[1] + (ink[1] - paper[1]) * coverage;
      output.data[i + 2] = paper[2] + (ink[2] - paper[2]) * coverage;
      output.data[i + 3] = original.data[i + 3];
    }
    context.putImageData(output, 0, 0);
    texture.needsUpdate = true;
  };
  return { texture, recolor };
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
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const gl = renderer;
    // Reuse the fallback image request, and keep the embedded artwork if it fails.
    const coverReady = coverImage
      ?.decode()
      .then(() => true)
      .catch(() => false);
    const data = await loadWritingModel();
    const gltf = await new GLTFLoader().parseAsync(data, `${import.meta.env.BASE_URL}models/`);
    const documentImages = await Promise.all([
      loadDocumentArtwork('01', __WRITING_DOCUMENT_VERSIONS__[0]),
      loadDocumentArtwork('02', __WRITING_DOCUMENT_VERSIONS__[1]),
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
      const resources = new Set<THREE.Material | THREE.BufferGeometry | THREE.Texture>();
      gltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        resources.add(object.geometry);
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          resources.add(material);
          for (const value of Object.values(material))
            if (value instanceof THREE.Texture) resources.add(value);
        }
      });
      const textures = [...resources].filter((resource) => resource instanceof THREE.Texture);
      resources.forEach((resource) => {
        if (!(resource instanceof THREE.Texture)) resource.dispose();
      });
      disposeTextures(textures);
      gl.dispose();
      return;
    }
    const model = gltf.scene;
    const root = model.getObjectByName('Folder_Root');
    const clip = THREE.AnimationClip.findByName(gltf.animations, 'Folder_Open');
    if (!root || !clip || !root.getObjectByName('Cover_Front') || !root.getObjectByName('Spine'))
      throw new Error('Invalid folder model');
    const sheets = motion.sheets.map((config) => {
      const node = root.getObjectByName(config.name);
      if (!node) throw new Error(`Missing ${config.name}`);
      return {
        config,
        node,
        position: node.position.clone(),
        rotation: node.quaternion.clone(),
        progress: { value: 0, velocity: 0 },
        returnProgress: 0,
      };
    });
    const textures = new Set<THREE.Texture>();
    const materials = new Set<THREE.Material>();
    const geometries = new Set<THREE.BufferGeometry>();
    const folderMaterials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    const paperMaterials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    const coverColor = coverTextureImage ? stack.dataset.coverColor : undefined;
    const paperArtworks: ReturnType<typeof makePaperArtwork>[] = [];
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = !object.parent?.name.startsWith('Cover_');
      geometries.add(object.geometry);
      const list = Array.isArray(object.material) ? object.material : [object.material];
      const spine = object.name === 'Spine';
      const coverEdge =
        object.parent?.name === 'Cover_Front' &&
        list.some((material) => material.name === 'M_Folder_Edges_Inside');
      if (spine || coverEdge) {
        object.geometry = softenHingeNormals(object, spine);
        geometries.add(object.geometry);
      }
      const configured = list.map((material) => {
        materials.add(material);
        if (!(material instanceof THREE.MeshStandardMaterial)) return material;
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
        if (material.name === 'M_Folder_Front' && material.map && coverTextureImage) {
          // Clone the glTF texture to preserve its UV channel, orientation and sampling.
          const coverMaterial = material.clone();
          const coverTexture = material.map.clone();
          coverTexture.source = new THREE.TextureSource(coverTextureImage);
          coverTexture.needsUpdate = true;
          coverMaterial.map = coverTexture;
          materials.add(coverMaterial);
          textures.add(coverTexture);
          return coverMaterial;
        }
        if (object.name === 'Spine' && material.name === 'M_Folder_Edges_Inside') {
          // Keep the curved spine close to the cover's tone, with a subtler grain.
          const spineMaterial = material.clone();
          if (coverColor) spineMaterial.color.set(coverColor);
          spineMaterial.emissive.copy(spineMaterial.color);
          spineMaterial.emissiveIntensity = 0.12;
          spineMaterial.normalScale.multiplyScalar(0.2);
          materials.add(spineMaterial);
          return spineMaterial;
        }
        if (coverColor && ['M_Folder_Back', 'M_Folder_Edges_Inside'].includes(material.name)) {
          let folderMaterial = folderMaterials.get(material);
          if (!folderMaterial) {
            folderMaterial = material.clone();
            folderMaterial.color.set(coverColor);
            folderMaterials.set(material, folderMaterial);
            materials.add(folderMaterial);
          }
          return folderMaterial;
        }
        if (!['M_Paper', 'M_Paper_Edges', 'M_Document_01_Print'].includes(material.name))
          return material;
        let paper = paperMaterials.get(material);
        if (!paper) {
          paper = material.clone();
          materials.add(paper);
          paperMaterials.set(material, paper);
          if (material.name === 'M_Document_01_Print' && material.map) {
            const source = material.map.clone();
            if (documentImages[0]) source.source = new THREE.TextureSource(documentImages[0]);
            const artwork = makePaperArtwork(source);
            paperArtworks.push(artwork);
            paper.map = artwork.texture;
            paper.color.set('#ffffff');
            textures.add(artwork.texture);
          }
          if (material.name === 'M_Paper_Edges') paper.map = null;
          // Main's paper is essentially smooth; retain a small amount of the GLB relief.
          if (material.name !== 'M_Paper_Edges') paper.normalScale.multiplyScalar(0.2);
          paper.needsUpdate = true;
        }
        return paper;
      });
      object.material = Array.isArray(object.material) ? configured : configured[0];
      if (
        // The second printed page belongs to the second sheet in depth order,
        // which Blender names Document_04.
        object.parent?.name === 'Document_04' &&
        list.length === 1 &&
        list[0].name === 'M_Paper' &&
        documentImages[1] &&
        configured[0] instanceof THREE.MeshStandardMaterial
      ) {
        const frontGeometry = splitDocumentFront(object.geometry);
        if (frontGeometry) {
          const source = new THREE.Texture(documentImages[1]);
          source.flipY = false;
          const artwork = makePaperArtwork(source);
          const print = configured[0].clone();
          print.name = 'M_Document_04_Print';
          print.map = artwork.texture;
          print.color.set('#ffffff');
          print.needsUpdate = true;
          object.geometry = frontGeometry;
          object.material = [configured[0], print];
          geometries.add(frontGeometry);
          materials.add(print);
          textures.add(artwork.texture);
          paperArtworks.push(artwork);
        }
      }
    });
    const scene = new THREE.Scene();
    scene.add(model);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 10);
    scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(-0.35, 0.4, 0.7);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    // A wider PCF filter softens the cover's shadow edge on the paper while
    // keeping the shadow dynamic and avoiding extra shadow-map render passes.
    light.shadow.intensity = 0.68;
    light.shadow.radius = 20;
    Object.assign(light.shadow.camera, {
      left: -0.25,
      right: 0.25,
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
    const mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    action.paused = true;
    const controller = new AbortController();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const hover = matchMedia('(hover: hover) and (pointer: fine)');
    let hovering = false;
    let previewing = false;
    let focused = false;
    let returning = false;
    // Mounting under a stationary pointer must not start the hover preview.
    let pointerPaused = true;
    let pointerX: number | undefined;
    let pointerY: number | undefined;
    const opening = { value: 0, velocity: 0 };
    let selectedDrop = 0;
    let selectedSide = 0;
    const preview = { value: 0, velocity: 0 };
    let selectionStart: number | undefined;
    let returnStart: number | undefined;
    let returnDrop = 0;
    let returnSide = 0;
    let returnPreview = 0;
    let returningSheets = false;
    let startDrop = 0;
    let startSide = 0;
    let exitNotified = false;
    let worldPerPixel = 0.001;
    let viewportHeight = window.innerHeight;
    let exitOffsetX = 0;
    const exitRotation = new THREE.Quaternion();
    const rotationAxis = new THREE.Vector3(0, 0, 1);
    let frame = 0;
    let last = 0;
    const draw = (time: number) => {
      frame = 0;
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0.016;
      last = time;
      // Keep the cover and spine at their current pose until all sheets return.
      const holdCover = returning && returningSheets && !toggle.checked && !reduced.matches;
      const target = toggle.checked
        ? motion.selectedOpen
        : previewing
          ? motion.previewOpen
          : hovering || focused
            ? motion.hoverOpen
            : 0;
      const hoverTarget = hovering || focused || toggle.checked ? 1 : 0;
      const previewTarget = previewing || toggle.checked ? 1 : 0;
      const frequency = 8 / (motion.hoverDuration / 1000);
      const updateMotion = (state: SmoothMotion, next: number, speed = 1) => {
        if (reduced.matches) {
          state.value = next;
          state.velocity = 0;
          return false;
        }
        return settleMotion(state, next, frequency * speed, dt);
      };
      let active = holdCover ? false : updateMotion(opening, target);
      if (!holdCover) active = updateMotion(preview, previewTarget) || active;
      let returnEase = 0;
      if (toggle.checked) {
        selectionStart ??= time;
        const elapsed = reduced.matches
          ? 1
          : Math.min((time - selectionStart) / motion.exitDuration, 1);
        const sideElapsed = reduced.matches
          ? 1
          : Math.min((time - selectionStart) / motion.exitSideDuration, 1);
        selectedDrop = THREE.MathUtils.lerp(startDrop, 1, bezier(elapsed, 0.42, 0, 1, 1));
        selectedSide = THREE.MathUtils.lerp(startSide, 1, bezier(sideElapsed, 0.25, 0.1, 0.25, 1));
      } else if (returning && !reduced.matches) {
        selectionStart = undefined;
        exitNotified = false;
        returnStart ??= time;
        const elapsed = Math.min((time - returnStart) / motion.exitDuration, 1);
        returnEase = bezier(elapsed, 0, 0, 0.58, 1);
        const sideElapsed = THREE.MathUtils.clamp(
          (time - returnStart - (motion.exitDuration - motion.exitSideDuration)) /
            motion.exitSideDuration,
          0,
          1,
        );
        selectedDrop = THREE.MathUtils.lerp(returnDrop, 0, returnEase);
        selectedSide = THREE.MathUtils.lerp(returnSide, 0, bezier(sideElapsed, 0.75, 0, 0.75, 0.9));
        if (holdCover) {
          preview.value = THREE.MathUtils.lerp(returnPreview, 0, returnEase);
          preview.velocity = 0;
          if (elapsed === 1) returningSheets = false;
        }
        startDrop = selectedDrop;
        startSide = selectedSide;
      } else {
        selectionStart = undefined;
        exitNotified = false;
        selectedDrop = reduced.matches ? 0 : THREE.MathUtils.damp(selectedDrop, 0, frequency, dt);
        selectedSide = reduced.matches ? 0 : THREE.MathUtils.damp(selectedSide, 0, frequency, dt);
        if (selectedDrop < 0.0001) selectedDrop = 0;
        if (selectedSide < 0.0001) selectedSide = 0;
        startDrop = selectedDrop;
        startSide = selectedSide;
      }
      const previewProgress = preview.value;
      action.time = opening.value * clip.duration;
      mixer.update(0);
      active =
        active ||
        holdCover ||
        (returning &&
          returnStart !== undefined &&
          time - returnStart < motion.exitDuration &&
          (returnDrop > 0.0001 || returnSide > 0.0001)) ||
        (toggle.checked
          ? selectedDrop < 0.9999 || selectedSide < 0.9999
          : selectedDrop > 0.0001 || selectedSide > 0.0001);
      for (const sheet of sheets) {
        if (holdCover) {
          sheet.progress.value = THREE.MathUtils.lerp(sheet.returnProgress, 0, returnEase);
          sheet.progress.velocity = 0;
        } else {
          active = updateMotion(sheet.progress, hoverTarget, sheet.config.speed) || active;
        }
        const front = sheet.config.name === 'Document_01';
        const hoverOffset =
          (sheet.config.hover * sheet.progress.value + sheet.config.preview * previewProgress) *
          worldPerPixel;
        const xOffset = front
          ? THREE.MathUtils.lerp(hoverOffset, exitOffsetX, selectedSide)
          : hoverOffset;
        sheet.node.position.set(
          sheet.position.x + xOffset + (front ? 4 * worldPerPixel : 0),
          sheet.position.y +
            (front ? (12 * previewProgress - viewportHeight * selectedDrop) * worldPerPixel : 0),
          sheet.position.z,
        );
        if (front) {
          const angle = THREE.MathUtils.lerp(previewProgress, 3, selectedDrop);
          exitRotation.setFromAxisAngle(rotationAxis, -THREE.MathUtils.degToRad(angle));
          sheet.node.quaternion.copy(sheet.rotation).multiply(exitRotation);
        }
      }
      gl.render(scene, camera);
      if (returning && !active) returning = false;
      if (toggle.checked && selectedDrop === 1 && !exitNotified) {
        exitNotified = true;
        stack.dispatchEvent(new Event('writing:exit-complete'));
      }
      if (active && !document.hidden) frame = requestAnimationFrame(draw);
      else last = 0;
    };
    const invalidate = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const systemTheme = matchMedia('(prefers-color-scheme: dark)');
    let paperIsDark: boolean | undefined;
    const updatePaperTheme = () => {
      const theme = document.documentElement.dataset.theme;
      const dark = theme === 'dark' || (theme !== 'light' && systemTheme.matches);
      if (paperIsDark === dark) return;
      paperIsDark = dark;
      paperArtworks.forEach((artwork) => artwork.recolor(dark));
      paperMaterials.forEach((material) => {
        if (material.name === 'M_Paper') material.color.set(dark ? '#404040' : '#e8e7e2');
        if (material.name === 'M_Paper_Edges') material.color.set(dark ? '#353535' : '#d6d5cf');
      });
      invalidate();
    };
    const themeObserver = new MutationObserver(updatePaperTheme);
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
      worldPerPixel = 0.297 / folderHeightPx;
      viewportHeight = height;
      exitOffsetX = Math.min(Math.max(width * 0.17, 48), 96) * worldPerPixel;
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
    observer.observe(stack);
    window.addEventListener('resize', resize, { passive: true, signal: controller.signal });
    window.addEventListener('scroll', resize, { passive: true, signal: controller.signal });
    stack.addEventListener(
      'pointerenter',
      (event) => {
        if (!pointerPaused || pointerX === undefined || pointerY === undefined) {
          pointerX = event.clientX;
          pointerY = event.clientY;
        }
        hovering = hover.matches && !pointerPaused;
        invalidate();
      },
      { signal: controller.signal },
    );
    stack.addEventListener(
      'pointerleave',
      () => {
        hovering = false;
        previewing = false;
        invalidate();
      },
      { signal: controller.signal },
    );
    paperHit?.addEventListener(
      'pointerenter',
      () => {
        previewing = hover.matches && !pointerPaused;
        invalidate();
      },
      { signal: controller.signal },
    );
    paperHit?.addEventListener(
      'pointerleave',
      () => {
        previewing = false;
        invalidate();
      },
      { signal: controller.signal },
    );
    toggle.addEventListener(
      'focus',
      () => {
        focused = !returning && !toggle.hasAttribute('data-restoring-focus');
        invalidate();
      },
      { signal: controller.signal },
    );
    toggle.addEventListener(
      'blur',
      () => {
        focused = false;
        invalidate();
      },
      { signal: controller.signal },
    );
    toggle.addEventListener(
      'change',
      () => {
        if (toggle.checked) {
          returning = false;
          returningSheets = false;
        }
        invalidate();
      },
      { signal: controller.signal },
    );
    const clearInteraction = () => {
      pointerPaused = true;
      hovering = false;
      previewing = false;
      focused = false;
    };
    stack.addEventListener(
      'writing:return',
      () => {
        if (reduced.matches) {
          stack.dispatchEvent(new Event('writing:restore'));
          return;
        }
        clearInteraction();
        returning = true;
        returnStart = undefined;
        returnDrop = selectedDrop;
        returnSide = selectedSide;
        returnPreview = preview.value;
        for (const sheet of sheets) sheet.returnProgress = sheet.progress.value;
        returningSheets =
          returnDrop > 0.0001 ||
          returnSide > 0.0001 ||
          returnPreview > 0.0001 ||
          sheets.some((sheet) => sheet.returnProgress > 0.0001);
        opening.velocity = 0;
        selectionStart = undefined;
        startDrop = selectedDrop;
        startSide = selectedSide;
        invalidate();
      },
      { signal: controller.signal },
    );
    stack.addEventListener(
      'writing:restore',
      () => {
        clearInteraction();
        returning = false;
        returningSheets = false;
        opening.value = 0;
        opening.velocity = 0;
        preview.value = 0;
        preview.velocity = 0;
        selectedDrop = 0;
        selectedSide = 0;
        startDrop = 0;
        startSide = 0;
        selectionStart = undefined;
        returnStart = undefined;
        exitNotified = false;
        for (const sheet of sheets) {
          sheet.progress.value = 0;
          sheet.progress.velocity = 0;
        }
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
        draw(performance.now());
      },
      { signal: controller.signal },
    );
    window.addEventListener(
      'pointermove',
      (event) => {
        const moved =
          pointerX === undefined || pointerY === undefined
            ? event.isTrusted || !!event.movementX || !!event.movementY
            : event.clientX !== pointerX || event.clientY !== pointerY;
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (returning || !pointerPaused || !moved) return;
        pointerPaused = false;
        hovering = hover.matches && stack.matches(':hover');
        previewing = hovering && !!paperHit?.matches(':hover');
        invalidate();
      },
      { passive: true, signal: controller.signal },
    );
    reduced.addEventListener('change', invalidate, { signal: controller.signal });
    document.addEventListener('visibilitychange', invalidate, { signal: controller.signal });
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
    gl.render(scene, camera);
    stack.classList.remove('writing__stack--fallback');
    stack.classList.add('writing__stack--model-ready');
    current = {
      stack,
      refresh: invalidate,
      dispose: () => {
        controller.abort();
        observer.disconnect();
        themeObserver.disconnect();
        cancelAnimationFrame(frame);
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        geometries.forEach((geometry) => geometry.dispose());
        materials.forEach((material) => material.dispose());
        disposeTextures(textures);
        light.shadow.dispose();
        gl.dispose();
        gl.domElement.remove();
        stack.classList.remove('writing__stack--model-ready');
      },
    };
  } catch (error) {
    renderer?.dispose();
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
