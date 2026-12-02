import * as THREE from 'three';

// The exporter gives both faces and the side walls metric UVs. They identify
// material sections even when glTF changes the order or duplicates vertices.
export function createRibbonFromReference(model) {
  model.updateMatrixWorld(true);
  const root = model.getObjectByName('Strap_Main_Reference');
  if (!root) throw new Error('Falta Strap_Main_Reference');
  const meshes = [];
  root.traverse((object) => {
    if (object.isMesh) meshes.push(object);
  });
  const front = meshes.find((mesh) => mesh.material.name === 'M_Strap_EXPORT_Front');
  const back = meshes.find((mesh) => mesh.material.name === 'M_Strap_EXPORT_Back');
  if (!front || !back) throw new Error('Faltan las dos caras de la cinta');
  const inverseRoot = root.matrixWorld.clone().invert();
  const matrixFor = (mesh) => inverseRoot.clone().multiply(mesh.matrixWorld);
  const gather = (mesh) => {
    const uv = mesh.geometry.getAttribute('uv1');
    const positions = mesh.geometry.getAttribute('position');
    if (!uv || !positions) throw new Error('Faltan posiciones o UV métricas');
    const transform = matrixFor(mesh);
    const rows = new Map();
    for (let i = 0; i < positions.count; i++) {
      const key = uv.getY(i).toFixed(5);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push({
        u: uv.getX(i),
        point: new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(transform),
      });
    }
    return rows;
  };
  const frontRows = gather(front);
  const backRows = gather(back);
  const keys = [...frontRows.keys()].sort((a, b) => Number(a) - Number(b));
  if (keys.length !== 177 || backRows.size !== keys.length) throw new Error('Filas incompatibles');
  const centers = keys.map((key) => {
    const a = frontRows.get(key)?.sort((x, y) => x.u - y.u);
    const b = backRows.get(key)?.sort((x, y) => x.u - y.u);
    if (
      a?.length !== 5 ||
      b?.length !== 5 ||
      Math.abs(a[2].u - 0.5) > 1e-5 ||
      Math.abs(b[2].u - 0.5) > 1e-5
    )
      throw new Error('Sección incompatible');
    return a[2].point.clone().add(b[2].point).multiplyScalar(0.5);
  });
  const indices = new Map(keys.map((key, index) => [key, index]));
  const pieces = meshes.map((mesh) => {
    const geometry = mesh.geometry.clone();
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv1');
    if (!uv || !geometry.index) throw new Error('La cinta requiere UV e índices');
    const toRoot = matrixFor(mesh);
    const fromRoot = toRoot.clone().invert();
    const source = [];
    const rows = [];
    for (let i = 0; i < position.count; i++) {
      const row = indices.get(uv.getY(i).toFixed(5));
      if (row === undefined) throw new Error('Vértice sin sección de referencia');
      source.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(toRoot));
      rows.push(row);
    }
    position.setUsage(THREE.DynamicDrawUsage);
    // With no static tangent attribute Three derives the tangent frame from
    // the updated position, normal and the material's selected UV channel.
    geometry.deleteAttribute('tangent');
    mesh.geometry = geometry;
    return { mesh, geometry, source, rows, fromRoot };
  });
  const axis = new THREE.Vector3(1, 0, 0);
  const tangent = (points, i) =>
    points[Math.min(i + 1, points.length - 1)]
      .clone()
      .sub(points[Math.max(i - 1, 0)])
      .normalize();
  const restTangents = centers.map((_, i) => tangent(centers, i));
  const restLength = centers
    .slice(1)
    .reduce((sum, point, i) => sum + point.distanceTo(centers[i]), 0);
  const originalMaterials = pieces.map(({ mesh }) => mesh.material);

  function update({ bend = 0, twist = 0, support = null, physicalPoints = null } = {}) {
    if (physicalPoints && physicalPoints.length !== 17)
      throw new Error('Puntos físicos incompatibles');
    const supportOffset = support
      ? support.clone().sub(centers[Math.floor(centers.length / 2)])
      : null;
    const points = centers.map((center, i) => {
      const phase = (Math.PI * i) / (centers.length - 1);
      const weight = Math.sin(phase) ** 2;
      const point = center.clone().addScaledVector(axis, bend * weight);
      if (supportOffset) point.addScaledVector(supportOffset, weight);
      if (physicalPoints) {
        const progress = (i * 16) / (centers.length - 1);
        const start = Math.min(Math.floor(progress), 15);
        const fraction = progress - start;
        const a = physicalPoints[start].clone().sub(centers[start * 11]);
        const b = physicalPoints[start + 1].clone().sub(centers[(start + 1) * 11]);
        point.add(a.lerp(b, fraction));
      }
      return point;
    });
    const rotations = centers.map((_, i) => {
      if (i === 0 || i === centers.length - 1) return new THREE.Quaternion();
      const next = tangent(points, i);
      const phase = (Math.PI * i) / (centers.length - 1);
      const alignment = new THREE.Quaternion().setFromUnitVectors(restTangents[i], next);
      return new THREE.Quaternion()
        .setFromAxisAngle(next, twist * Math.sin(phase) ** 2)
        .multiply(alignment);
    });
    for (const { geometry, source, rows, fromRoot } of pieces) {
      const position = geometry.getAttribute('position');
      for (let i = 0; i < source.length; i++) {
        const row = rows[i];
        const point = source[i]
          .clone()
          .sub(centers[row])
          .applyQuaternion(rotations[row])
          .add(points[row])
          .applyMatrix4(fromRoot);
        position.setXYZ(i, point.x, point.y, point.z);
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }
    return points;
  }
  return {
    update,
    dispose: () => pieces.forEach(({ geometry }) => geometry.dispose()),
    centers,
    pieces,
    originalMaterials,
    restLength,
    root,
  };
}
