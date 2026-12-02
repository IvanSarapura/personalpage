// Inspect the actual exported GLB, grouping by metric UV instead of vertex order.
import { readFile } from 'node:fs/promises';
import { Matrix4, Object3D, Vector3 } from 'three';

const path = new URL('../public/lanyard/models/Lanyard_Reference.glb', import.meta.url);
const bytes = await readFile(path);
if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) {
  throw new Error('Se requiere un GLB 2.0');
}
const jsonLength = bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
const binStart = 28 + jsonLength;
const objects = gltf.nodes.map((node) => {
  const object = new Object3D();
  if (node.matrix) object.applyMatrix4(new Matrix4().fromArray(node.matrix));
  else {
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
  }
  return object;
});
gltf.nodes.forEach((node, i) => node.children?.forEach((child) => objects[i].add(objects[child])));
const root = new Object3D();
gltf.scenes[gltf.scene].nodes.forEach((i) => root.add(objects[i]));
root.updateMatrixWorld(true);

function node(name) {
  const index = gltf.nodes.findIndex((item) => item.name === name);
  if (index < 0) throw new Error(`Falta ${name}`);
  return { object: objects[index], data: gltf.nodes[index] };
}

function attribute(index) {
  const accessor = gltf.accessors[index];
  if (accessor.componentType !== 5126 || accessor.sparse) throw new Error('Accessor no compatible');
  const size = { VEC2: 2, VEC3: 3 }[accessor.type];
  if (!size) throw new Error('Tipo de accessor inesperado');
  const view = gltf.bufferViews[accessor.bufferView];
  const start = binStart + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const stride = view.byteStride ?? size * 4;
  return Array.from({ length: accessor.count }, (_, i) =>
    Array.from({ length: size }, (_, j) => bytes.readFloatLE(start + i * stride + j * 4)),
  );
}

function vertices(entry, primitive) {
  const positions = attribute(primitive.attributes.POSITION);
  const uvs = attribute(primitive.attributes.TEXCOORD_1);
  if (positions.length !== uvs.length) throw new Error('Atributos incompatibles');
  return positions.map((position, i) => ({
    point: new Vector3().fromArray(position).applyMatrix4(entry.object.matrixWorld),
    uv: uvs[i],
  }));
}

const main = node('Strap_Main_Reference');
const end = node('Strap_End');
const primitives = gltf.meshes[main.data.mesh].primitives;
const surface = (name) => {
  const primitive = primitives.find((item) => gltf.materials[item.material].name === name);
  if (!primitive) throw new Error(`Falta material ${name}`);
  const rows = new Map();
  for (const vertex of vertices(main, primitive)) {
    const key = vertex.uv[1].toFixed(5);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(vertex);
  }
  return [...rows.values()]
    .map((row) => row.sort((a, b) => a.uv[0] - b.uv[0]))
    .sort((a, b) => a[0].uv[1] - b[0].uv[1]);
};
const front = surface('M_Strap_EXPORT_Front');
const back = surface('M_Strap_EXPORT_Back');
if (front.length !== 177 || back.length !== front.length) throw new Error('Filas inesperadas');
const centers = [];
let minWidth = Infinity;
let maxWidth = 0;
let minThickness = Infinity;
let maxThickness = 0;
for (let i = 0; i < front.length; i++) {
  if (front[i].length !== 5 || back[i].length !== 5) throw new Error(`Fila incompleta: ${i}`);
  for (let j = 0; j < 5; j++) {
    if (
      Math.abs(front[i][j].uv[0] - j / 4) > 1e-5 ||
      Math.abs(front[i][j].uv[1] - back[i][j].uv[1]) > 1e-5 ||
      Math.abs(front[i][j].uv[0] - back[i][j].uv[0]) > 1e-5
    )
      throw new Error(`UV incompatible: ${i}, ${j}`);
    const thickness = front[i][j].point.distanceTo(back[i][j].point);
    minThickness = Math.min(minThickness, thickness);
    maxThickness = Math.max(maxThickness, thickness);
  }
  const width = front[i][0].point.distanceTo(front[i][4].point);
  minWidth = Math.min(minWidth, width);
  maxWidth = Math.max(maxWidth, width);
  centers.push(front[i][2].point.clone().add(back[i][2].point).multiplyScalar(0.5));
}
let length = 0;
for (let i = 1; i < centers.length; i++) length += centers[i].distanceTo(centers[i - 1]);
const endVertices = gltf.meshes[end.data.mesh].primitives.flatMap((p) => vertices(end, p));
const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
  node(name).object.getWorldPosition(new Vector3()),
);
const endpoints = [0, front.length - 1].map((i) => {
  const center = centers[i];
  const errors = [...front[i], ...back[i]].map(({ point }) =>
    Math.min(...endVertices.map((v) => point.distanceTo(v.point))),
  );
  const tangent = centers[i === 0 ? 1 : i - 1].clone().sub(center).normalize();
  const widthAxis = front[i][4].point.clone().sub(front[i][0].point).normalize();
  const normal = front[i][2].point.clone().sub(back[i][2].point).normalize();
  return {
    nearestJoin: joins[0].distanceTo(center) < joins[1].distanceTo(center) ? 'Front' : 'Back',
    center: center.toArray(),
    tangentIntoRibbon: tangent.toArray(),
    widthAxis: widthAxis.toArray(),
    normal: normal.toArray(),
    maxVertexMismatch: Math.max(...errors),
  };
});
if (new Set(endpoints.map((entry) => entry.nearestJoin)).size !== 2)
  throw new Error('No se identificaron ambas uniones');
if (endpoints.some((entry) => entry.maxVertexMismatch > 0.00104))
  throw new Error('Unión fuera de tolerancia');
for (const entry of endpoints) {
  const join = joins[entry.nearestJoin === 'Front' ? 0 : 1];
  if (new Vector3().fromArray(entry.center).distanceTo(join) > 1e-5)
    throw new Error('Centro de unión incorrecto');
  const tangent = new Vector3().fromArray(entry.tangentIntoRibbon);
  const width = new Vector3().fromArray(entry.widthAxis);
  const normal = new Vector3().fromArray(entry.normal);
  if (
    Math.max(
      Math.abs(tangent.dot(width)),
      Math.abs(tangent.dot(normal)),
      Math.abs(width.dot(normal)),
    ) > 1e-4
  ) {
    throw new Error('Frame de unión no ortogonal');
  }
}
if (
  Math.abs(minWidth - 0.104) > 1e-5 ||
  Math.abs(maxWidth - 0.104) > 1e-5 ||
  Math.abs(minThickness - 0.0012) > 1e-5 ||
  Math.abs(maxThickness - 0.0012) > 1e-5
) {
  throw new Error('Ancho o espesor inesperado');
}
console.log(
  JSON.stringify(
    {
      rows: centers.length,
      restLength: length,
      width: [minWidth, maxWidth],
      thickness: [minThickness, maxThickness],
      endpoints,
    },
    null,
    2,
  ),
);
