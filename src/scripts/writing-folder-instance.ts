import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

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
export const motion: {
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

// Owns the parsed GLTF resources and everything created for this instance.
// A future shared asset cache must transfer ownership explicitly before cloning.
export function createFolderInstance(
  gltf: GLTF,
  documentImages: (HTMLImageElement | undefined)[],
  coverTextureImage: HTMLImageElement | undefined,
  requestedCoverColor: string | undefined,
) {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  // Register the complete parsed scene before making any changes so an error
  // during configuration cannot leave later, unvisited meshes undisposed.
  gltf.scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material))
        if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  const disposeResources = () => {
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    disposeTextures(textures);
  };
  try {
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
    const folderMaterials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    const paperMaterials = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    const coverColor = coverTextureImage ? requestedCoverColor : undefined;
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
          geometries.add(frontGeometry);
          const source = new THREE.Texture(documentImages[1]);
          source.flipY = false;
          const artwork = makePaperArtwork(source);
          textures.add(artwork.texture);
          const print = configured[0].clone();
          materials.add(print);
          print.name = 'M_Document_04_Print';
          print.map = artwork.texture;
          print.color.set('#ffffff');
          print.needsUpdate = true;
          object.geometry = frontGeometry;
          object.material = [configured[0], print];
          paperArtworks.push(artwork);
        }
      }
    });
    const mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    action.paused = true;
    // The outer group is reserved for gallery placement; animations target
    // only the unchanged GLTF hierarchy inside it.
    const group = new THREE.Group();
    group.name = 'folder_00';
    group.add(model);
    return {
      group,
      model,
      sheets,
      mixer,
      action,
      clip,
      setTheme(dark: boolean) {
        paperArtworks.forEach((artwork) => artwork.recolor(dark));
        paperMaterials.forEach((material) => {
          if (material.name === 'M_Paper') material.color.set(dark ? '#404040' : '#e8e7e2');
          if (material.name === 'M_Paper_Edges') material.color.set(dark ? '#353535' : '#d6d5cf');
        });
      },
      dispose() {
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        disposeResources();
      },
    };
  } catch (error) {
    disposeResources();
    throw error;
  }
}

// Releases an unconfigured, exclusively owned parsed scene after cancellation.
export function disposeParsedFolder(model: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
      for (const value of Object.values(material))
        if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  disposeTextures(textures);
}

export type FolderInstance = ReturnType<typeof createFolderInstance>;
