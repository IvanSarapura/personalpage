import * as THREE from 'three';
import type { FolderInstance } from './writing-folder-instance';

// Static composition for visual calibration only; positions are in GLTF metres.
export const previewFolders = [
  { name: 'folder_01', x: -0.29, z: -0.04, rotationY: 70 },
  { name: 'folder_02', x: 0.29, z: -0.04, rotationY: 55 },
  { name: 'folder_03', x: 0.58, z: -0.04, rotationY: 55 },
  { name: 'folder_04', x: 0.87, z: -0.04, rotationY: 55 },
] as const;

// Each preview owns its scene graph, mixer and materials. Geometries, textures
// and animation data belong to the original instance and outlive the previews.
export function createFolderPreview(
  source: FolderInstance,
  config: { name: string; x: number; z: number; rotationY: number },
) {
  const model = source.model.clone(true);
  const sheets = source.sheets.map((sheet) => {
    const node = model.getObjectByName(sheet.config.name);
    if (!node) throw new Error(`Missing ${sheet.config.name} in preview`);
    return {
      config: sheet.config,
      node,
      position: node.position.clone(),
      rotation: node.quaternion.clone(),
      progress: { value: 0, velocity: 0 },
      returnProgress: 0,
    };
  });
  const materials = new Map<THREE.Material, THREE.Material>();
  let mixer: THREE.AnimationMixer | undefined;
  try {
    model.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const cloneMaterial = (material: THREE.Material) => {
        let clone = materials.get(material);
        if (!clone) {
          clone = material.clone();
          materials.set(material, clone);
        }
        return clone;
      };
      object.material = Array.isArray(object.material)
        ? object.material.map(cloneMaterial)
        : cloneMaterial(object.material);
    });
    mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(source.clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    action.paused = true;
    const group = new THREE.Group();
    group.name = config.name;
    group.position.set(config.x, 0, config.z);
    group.rotation.y = THREE.MathUtils.degToRad(config.rotationY);
    group.add(model);
    const ownedMixer = mixer;
    return {
      group,
      model,
      sheets,
      clip: source.clip,
      mixer: ownedMixer,
      action,
      setTheme() {
        // Artwork textures are shared; solid paper colors belong to each material.
        materials.forEach((clone, original) => {
          if (
            clone instanceof THREE.MeshStandardMaterial &&
            original instanceof THREE.MeshStandardMaterial &&
            ['M_Paper', 'M_Paper_Edges'].includes(original.name)
          )
            clone.color.copy(original.color);
        });
      },
      dispose() {
        ownedMixer.stopAllAction();
        ownedMixer.uncacheRoot(model);
        materials.forEach((material) => material.dispose());
        group.removeFromParent();
      },
    };
  } catch (error) {
    mixer?.stopAllAction();
    mixer?.uncacheRoot(model);
    materials.forEach((material) => material.dispose());
    throw error;
  }
}
