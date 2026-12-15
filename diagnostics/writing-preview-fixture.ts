import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createFolderInstance } from '../src/scripts/writing-folder-instance';
import { createFolderPreview, previewFolders } from '../src/scripts/writing-folder-preview';

export async function inspectPreviewResources() {
  const response = await fetch('/models/EditorialFolder_6docs.glb');
  const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '/models/');
  const images = await Promise.all(
    ['01', '02'].map(async (number) => {
      const image = new Image();
      image.src = `/models/folder_document_${number}.png`;
      await image.decode();
      return image;
    }),
  );
  const original = createFolderInstance(gltf, images, undefined, undefined);
  const previews = previewFolders.map((config) => createFolderPreview(original, config));
  const meshes = (root: THREE.Object3D) => {
    const result: THREE.Mesh[] = [];
    root.traverse((object) => {
      if (object instanceof THREE.Mesh) result.push(object);
    });
    return result;
  };
  try {
    const originalMeshes = meshes(original.model);
    const clonedMeshes = meshes(previews[0].model);
    const firstCover = previews[0].model.getObjectByName('Cover_Front')!;
    const secondCover = previews[1].model.getObjectByName('Cover_Front')!;
    const beforeSecond = secondCover.position.clone();
    const originalRotation = firstCover.quaternion.clone();
    const secondRotation = secondCover.quaternion.clone();
    const beforeOriginal = original.model.getObjectByName('Cover_Front')!.position.clone();
    const originalCoverRotation = original.model.getObjectByName('Cover_Front')!.quaternion.clone();
    const originalSpine = original.model.getObjectByName('Spine') as THREE.Mesh;
    const firstSpine = previews[0].model.getObjectByName('Spine') as THREE.Mesh;
    const secondSpine = previews[1].model.getObjectByName('Spine') as THREE.Mesh;
    previews[0].action.paused = false;
    previews[0].mixer.update(original.clip.duration * 0.4);
    const coverMoved = !firstCover.quaternion.equals(originalRotation);
    const originalCover = original.model.getObjectByName('Cover_Front')!;
    const originalUnchanged =
      originalCover.position.equals(beforeOriginal) &&
      originalCover.quaternion.equals(originalCoverRotation);
    const secondUnchanged =
      secondCover.position.equals(beforeSecond) && secondCover.quaternion.equals(secondRotation);
    const geometry = originalMeshes[0].geometry;
    let disposed = 0;
    geometry.addEventListener('dispose', () => disposed++);
    previews[0].dispose();
    return {
      countsMatch: originalMeshes.length === clonedMeshes.length,
      geometryShared: originalMeshes.every(
        (mesh, index) => mesh.geometry === clonedMeshes[index].geometry,
      ),
      materialsIndependent: originalMeshes.every((mesh, index) => {
        const own = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = Array.isArray(clonedMeshes[index].material)
          ? clonedMeshes[index].material
          : [clonedMeshes[index].material];
        return own.every((material, i) => material !== cloned[i]);
      }),
      printMaterials: ['M_Document_01_Print', 'M_Document_04_Print'].every((name) =>
        previews.every((preview) =>
          meshes(preview.model).some((mesh) =>
            (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some(
              (material) =>
                material.name === name &&
                material instanceof THREE.MeshStandardMaterial &&
                !!material.map,
            ),
          ),
        ),
      ),
      morphWeightsIndependent:
        firstSpine.morphTargetInfluences !== originalSpine.morphTargetInfluences &&
        firstSpine.morphTargetInfluences !== secondSpine.morphTargetInfluences,
      coverMoved,
      originalUnchanged,
      secondUnchanged,
      sharedGeometryDisposedByClone: disposed,
    };
  } finally {
    previews.slice(1).forEach((preview) => preview.dispose());
    original.dispose();
  }
}
