import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { createRibbonFromReference } from '../src/components/lanyard/ribbonGeometry.js';
import { createLanyardPhysics } from '../src/components/lanyard/lanyardPhysics.js';
import { createDragController } from '../src/components/lanyard/lanyardDrag.js';
import {
  createReleasePose,
  entranceAngularVelocity,
} from '../src/components/lanyard/releasePose.js';
import { badgeMotion, suspension } from '../src/components/lanyard/suspensionConfig.js';
import { sceneCamera } from '../src/components/lanyard/sceneCamera.js';
import RAPIER from '@dimforge/rapier3d-compat';

async function referenceScene() {
  const bytes = await readFile(
    new URL('../public/lanyard/models/Lanyard_Reference.glb', import.meta.url),
  );
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const base = 28 + jsonLength;
  function read(index) {
    const a = gltf.accessors[index];
    const v = gltf.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const component = {
      5126: [4, 'readFloatLE'],
      5123: [2, 'readUInt16LE'],
      5125: [4, 'readUInt32LE'],
    }[a.componentType];
    const values = [];
    for (let i = 0; i < a.count; i++)
      for (let j = 0; j < size; j++) {
        values.push(
          bytes[component[1]](
            base +
              (v.byteOffset ?? 0) +
              (a.byteOffset ?? 0) +
              i * (v.byteStride ?? size * component[0]) +
              j * component[0],
          ),
        );
      }
    return { values, size };
  }
  const objects = gltf.nodes.map((node) => {
    const object = new THREE.Object3D();
    object.name = node.name;
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    if (node.mesh !== undefined)
      for (const primitive of gltf.meshes[node.mesh].primitives) {
        if (primitive.attributes.TEXCOORD_1 === undefined && node.name !== 'SM_Card') continue;
        const geometry = new THREE.BufferGeometry();
        const pos = read(primitive.attributes.POSITION);
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos.values, 3));
        if (primitive.attributes.TEXCOORD_1 !== undefined) {
          const uv = read(primitive.attributes.TEXCOORD_1);
          geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv.values, 2));
        }
        geometry.setIndex(read(primitive.indices).values);
        const material = new THREE.MeshBasicMaterial();
        material.name = gltf.materials[primitive.material].name;
        object.add(new THREE.Mesh(geometry, material));
      }
    return object;
  });
  gltf.nodes.forEach((node, i) =>
    node.children?.forEach((child) => objects[i].add(objects[child])),
  );
  const scene = new THREE.Scene();
  gltf.scenes[gltf.scene].nodes.forEach((i) => scene.add(objects[i]));
  scene.updateMatrixWorld(true);
  return scene;
}

test('reference ribbon preserves its sections, UVs and endpoints through synthetic deformations', async () => {
  const ribbon = createRibbonFromReference(await referenceScene());
  assert.equal(ribbon.centers.length, 177);
  assert.ok(Math.abs(ribbon.restLength - 3.06185248) < 1e-6);
  const snapshots = ribbon.pieces.map(({ geometry }) => ({
    positions: Array.from(geometry.attributes.position.array),
    uv: Array.from(geometry.attributes.uv1.array),
  }));
  for (const deformation of [
    {},
    { bend: 0.34 },
    { twist: Math.PI / 4 },
    { bend: 0.34, twist: Math.PI / 4 },
  ]) {
    ribbon.update(deformation);
    ribbon.pieces.forEach(({ geometry, rows }, piece) => {
      const position = geometry.attributes.position;
      assert.deepEqual(Array.from(geometry.attributes.uv1.array), snapshots[piece].uv);
      for (let i = 0; i < position.count; i++) {
        for (let c = 0; c < 3; c++) {
          const value = position.array[i * 3 + c];
          assert.ok(Number.isFinite(value));
          if (rows[i] === 0 || rows[i] === 176)
            assert.ok(Math.abs(value - snapshots[piece].positions[i * 3 + c]) < 1e-6);
        }
      }
      for (const value of geometry.attributes.normal.array) assert.ok(Number.isFinite(value));
    });
    const [front, back] = ['M_Strap_EXPORT_Front', 'M_Strap_EXPORT_Back'].map((name) =>
      ribbon.pieces.find(({ mesh }) => mesh.material.name === name),
    );
    for (let row = 0; row < 177; row++) {
      const get = (piece, u) => {
        const index = piece.rows.findIndex(
          (r, i) => r === row && Math.abs(piece.geometry.attributes.uv1.getX(i) - u) < 1e-5,
        );
        assert.ok(index >= 0);
        return new THREE.Vector3().fromBufferAttribute(piece.geometry.attributes.position, index);
      };
      assert.ok(Math.abs(get(front, 0).distanceTo(get(front, 1)) - 0.104) < 1e-5);
      assert.ok(Math.abs(get(front, 0.5).distanceTo(get(back, 0.5)) - 0.0012) < 1e-5);
    }
  }
  ribbon.dispose();
});

test('Rapier chain stays finite and approximately preserves its path under impulse', async () => {
  await RAPIER.init();
  const scene = await referenceScene();
  const ribbon = createRibbonFromReference(scene);
  const points = Array.from({ length: 17 }, (_, i) =>
    ribbon.root.localToWorld(ribbon.centers[i * 11].clone()),
  );
  const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
    scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
  );
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const badge = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setLinearDamping(badgeMotion.linearDamping)
      .setAngularDamping(badgeMotion.angularDamping),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.15, 0.2, 0.01).setTranslation(0, 0.5, 0).setMass(1),
    badge,
  );
  const support = points[8];
  const anchor = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(support.x, support.y, support.z),
  );
  const chain = createLanyardPhysics({ world, rapier: RAPIER, badge, anchor, points, joins });
  assert.equal(chain.bodies[0], badge);
  assert.equal(chain.bodies[15], badge);
  assert.equal(chain.bodies[1].collider(0).collisionGroups(), 0x00020005);
  assert.equal(chain.bodies[14].collider(0).collisionGroups(), 0x00040003);
  const supportSeparation = points[7].distanceTo(points[9]);
  assert.ok(supportSeparation > 0.01, 'Upper support must keep the two sides apart');
  const restLength = chain.halfLengths.reduce((sum, half) => sum + 2 * half, 0);
  let maxError = 0;
  let visualError = 0;
  let minLowerGap = Infinity;
  const joinAxis = joins[0].clone().sub(joins[1]).normalize();
  for (let frame = 0; frame < 600; frame++) {
    if (frame === 120) badge.applyImpulse({ x: 0.8, y: 0, z: 0.15 }, true);
    if (frame === 240) badge.applyTorqueImpulse({ x: 0, y: 0.025, z: 0.01 }, true);
    world.step();
    const samples = chain.sample();
    const localGap = samples[1]
      .clone()
      .sub(samples[15])
      .applyQuaternion(new THREE.Quaternion().copy(badge.rotation()).invert());
    minLowerGap = Math.min(minLowerGap, localGap.dot(joinAxis));
    assert.ok(samples[7].distanceTo(points[7]) < 1e-5);
    assert.ok(samples[9].distanceTo(points[9]) < 1e-5);
    const length = samples
      .slice(1)
      .reduce((sum, point, i) => sum + point.distanceTo(samples[i]), 0);
    assert.ok(Number.isFinite(length));
    maxError = Math.max(maxError, Math.abs(length - restLength) / restLength);
    if (frame % 60 === 0) {
      const local = samples.map((point) => ribbon.root.worldToLocal(point.clone()));
      const visual = ribbon.update({ physicalPoints: local });
      const visualLength = visual
        .slice(1)
        .reduce((sum, point, i) => sum + point.distanceTo(visual[i]), 0);
      visualError = Math.max(
        visualError,
        Math.abs(visualLength - ribbon.restLength) / ribbon.restLength,
      );
    }
  }
  assert.ok(maxError < 0.08, `physical path error ${maxError}`);
  assert.ok(visualError < 0.08, `sampled visual path error ${visualError}`);
  assert.ok(minLowerGap > 0.0012, `lower branches crossed: ${minLowerGap}`);
  console.log(`Maximum relative physical path error: ${(maxError * 100).toFixed(3)}%`);
  console.log(`Upper support separation: ${supportSeparation.toFixed(4)} units`);
  console.log(`Maximum sampled visual path error: ${(visualError * 100).toFixed(3)}%`);
  console.log(`Minimum signed lower-branch spacing: ${minLowerGap.toFixed(6)} units`);
  chain.dispose();
  assert.equal(world.impulseJoints.len(), 0);
  assert.equal(world.colliders.len(), 1);
  assert.ok(badge.isValid());
  ribbon.dispose();
  world.free();
});

test('segment colliders contact the badge and the opposite branch but ignore their own branch', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const a = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic());
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const segment = world.createCollider(
    RAPIER.ColliderDesc.ball(0.1).setCollisionGroups(0x00020005),
    a,
  );
  const card = world.createCollider(
    RAPIER.ColliderDesc.ball(0.1).setCollisionGroups(0x00010002),
    b,
  );
  const otherSegment = world.createCollider(
    RAPIER.ColliderDesc.ball(0.1).setCollisionGroups(0x00020005),
    b,
  );
  const opposite = world.createCollider(
    RAPIER.ColliderDesc.ball(0.1).setCollisionGroups(0x00040003),
    b,
  );
  world.step();
  let contacted = false;
  world.contactPair(segment, card, () => {
    contacted = true;
  });
  assert.ok(contacted, 'Expected segment/card contact');
  let segmentContact = false;
  world.contactPair(segment, otherSegment, () => {
    segmentContact = true;
  });
  assert.equal(segmentContact, false);
  let oppositeContact = false;
  world.contactPair(segment, opposite, () => {
    oppositeContact = true;
  });
  assert.ok(oppositeContact, 'Expected contact between opposite branches');
  world.free();
});

test('gravity releases the displaced assembly into a bounded swing', async () => {
  await RAPIER.init();
  const scene = await referenceScene();
  const ribbon = createRibbonFromReference(scene);
  const support = ribbon.root.localToWorld(ribbon.centers[88].clone());
  const entranceHeight = 2.2;
  const pose = createReleasePose(support, -0.48, entranceHeight);
  const camera = new THREE.PerspectiveCamera(sceneCamera.fov, 1, 0.1, 100);
  camera.position.fromArray(sceneCamera.position);
  camera.lookAt(...sceneCamera.target);
  camera.updateMatrixWorld();
  const cardBounds = new THREE.Box3().setFromObject(scene.getObjectByName('SM_Card'));
  const projectedTop = new THREE.Vector3(
    cardBounds.max.x,
    cardBounds.max.y,
    cardBounds.max.z,
  ).project(camera);
  const projectedBottom = new THREE.Vector3(
    cardBounds.max.x,
    cardBounds.min.y,
    cardBounds.max.z,
  ).project(camera);
  const cameraPitch = Math.atan2(
    sceneCamera.position[1] - sceneCamera.target[1],
    sceneCamera.position[2] - sceneCamera.target[2],
  );
  assert.ok(Math.abs(THREE.MathUtils.radToDeg(cameraPitch) - 4) < 0.1);
  assert.ok(
    Math.abs(projectedTop.x - projectedBottom.x) < 0.03,
    'perspective should remain subtle',
  );
  for (const x of [cardBounds.min.x, cardBounds.max.x]) {
    for (const y of [cardBounds.min.y, cardBounds.max.y]) {
      for (const z of [cardBounds.min.z, cardBounds.max.z]) {
        const projected = new THREE.Vector3(x, y, z)
          .applyQuaternion(pose.rotation)
          .add(pose.position)
          .project(camera);
        assert.ok(projected.y > 1, 'the whole card should start above the camera view');
      }
    }
  }
  const points = Array.from({ length: 17 }, (_, i) =>
    ribbon.root
      .localToWorld(ribbon.centers[i * 11].clone())
      .applyQuaternion(pose.rotation)
      .add(pose.position),
  );
  const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
    scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
  );
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const badge = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pose.position.x, pose.position.y, pose.position.z)
      .setRotation(pose.rotation)
      .setAngvel(new THREE.Vector3().fromArray(entranceAngularVelocity))
      .setLinearDamping(badgeMotion.linearDamping)
      .setAngularDamping(badgeMotion.angularDamping),
  );
  const cardSize = cardBounds.getSize(new THREE.Vector3());
  const cardCenter = cardBounds.getCenter(new THREE.Vector3());
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(cardSize.x / 2, cardSize.y / 2, Math.max(cardSize.z / 2, 0.01))
      .setTranslation(cardCenter.x, cardCenter.y, cardCenter.z)
      .setMass(1),
    badge,
  );
  const anchor = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      support.x,
      support.y + entranceHeight,
      support.z,
    ),
  );
  const commonJoin = scene.getObjectByName('Strap_Join').getWorldPosition(new THREE.Vector3());
  const chain = createLanyardPhysics({
    world,
    rapier: RAPIER,
    badge,
    anchor,
    points,
    joins,
    entranceHeight,
    upperElastic: true,
    terminalJoin: commonJoin,
  });
  assert.ok(
    badge.linearDamping() < badgeMotion.linearDamping &&
      badge.angularDamping() < badgeMotion.angularDamping,
  );
  let maximumSpeed = 0;
  let minimumY = Infinity;
  const initialX = badge.translation().x;
  const initialY = badge.translation().y;
  let maximumLateralMotion = 0;
  let maxLengthError = 0;
  let supportDropAtHalfSecond = 0;
  let maxUpperLength = 0;
  let maxJointError = 0;
  let maxEndpointGap = 0;
  const initialForward = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.rotation);
  let maxForwardChange = 0;
  let visibleForwardChange = 0;
  const trajectory = [];
  const lengthAtRest = chain.halfLengths.reduce((sum, half) => sum + half * 2, 0);
  for (let i = 0; i < 480; i++) {
    chain.advanceEntrance(1 / 60);
    chain.advanceTerminalOrientation(1 / 60);
    world.step();
    const position = badge.translation();
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(badge.rotation());
    maxForwardChange = Math.max(maxForwardChange, forward.distanceTo(initialForward));
    if (i >= 30)
      visibleForwardChange = Math.max(visibleForwardChange, forward.distanceTo(initialForward));
    if (i === 29) supportDropAtHalfSecond = support.y + entranceHeight - anchor.translation().y;
    const upperAnchor = new THREE.Vector3()
      .copy(anchor.translation())
      .add(new THREE.Vector3(0, suspension.restLength, 0));
    maxUpperLength = Math.max(
      maxUpperLength,
      upperAnchor.distanceTo(chain.upperSupport.translation()),
    );
    trajectory.push({ x: position.x, y: position.y });
    const speed = new THREE.Vector3().copy(badge.linvel()).length();
    assert.ok(Number.isFinite(position.y) && Number.isFinite(speed), `non-finite state at ${i}`);
    maximumSpeed = Math.max(maximumSpeed, speed);
    minimumY = Math.min(minimumY, position.y);
    if (i >= 90) maximumLateralMotion = Math.max(maximumLateralMotion, Math.abs(position.x));
    const sample = chain.sample();
    const jointWorld = commonJoin
      .clone()
      .applyQuaternion(badge.rotation())
      .add(badge.translation());
    maxJointError = Math.max(maxJointError, jointWorld.distanceTo(chain.terminal.translation()));
    for (let end = 0; end < 2; end++) {
      const badgeEndpoint = joins[end]
        .clone()
        .applyQuaternion(badge.rotation())
        .add(badge.translation());
      maxEndpointGap = Math.max(
        maxEndpointGap,
        badgeEndpoint.distanceTo(sample[end === 0 ? 0 : 16]),
      );
    }
    const length = sample
      .slice(1)
      .reduce((sum, point, index) => sum + point.distanceTo(sample[index]), 0);
    maxLengthError = Math.max(maxLengthError, Math.abs(length - lengthAtRest) / lengthAtRest);
  }
  console.log(
    `Entrance: initial X ${initialX.toFixed(3)}, final X ${badge.translation().x.toFixed(3)}, minimum Y ${minimumY.toFixed(3)}, final Y ${badge.translation().y.toFixed(3)}, lateral ${maximumLateralMotion.toFixed(3)}, peak speed ${maximumSpeed.toFixed(3)}`,
  );
  const lowestIndex = trajectory.findIndex((point) => point.y === minimumY);
  const reboundHeight =
    Math.max(...trajectory.slice(lowestIndex).map((point) => point.y)) - minimumY;
  assert.ok(Math.abs(anchor.translation().y - support.y) < 1e-4);
  assert.ok(minimumY < initialY - 1.5, 'the badge should enter from above');
  assert.ok(
    Math.abs(badge.translation().x) < Math.abs(initialX),
    'badge should swing toward the centre',
  );
  assert.ok(maximumSpeed < 6);
  assert.ok(supportDropAtHalfSecond > 0.9, 'the support should gain speed early in the entrance');
  assert.ok(
    maxUpperLength < suspension.maxLength + 0.01,
    `upper suspension overextended: ${maxUpperLength}`,
  );
  assert.ok(minimumY > -0.8);
  assert.ok(maximumLateralMotion > 0.005, 'entry should sway');
  assert.ok(reboundHeight > 0.08, 'the badge should rise after the downward overshoot');
  const finalForward = new THREE.Vector3(0, 0, 1).applyQuaternion(badge.rotation());
  assert.ok(Math.abs(finalForward.y) < 0.02, 'the badge should settle nearly vertical');
  console.log(
    `Entrance: max forward change ${maxForwardChange.toFixed(3)}, after half second ${visibleForwardChange.toFixed(3)}, final ${finalForward.toArray().map((n) => n.toFixed(3))}`,
  );
  assert.ok(visibleForwardChange > 0.1, 'badge should rotate during its visible entrance');
  assert.ok(finalForward.z > 0.95, 'badge should settle approximately facing forward');
  assert.ok(
    trajectory.slice(90).some((point) => point.x > 0.1),
    'badge should swing right',
  );
  assert.ok(
    trajectory.slice(90).some((point) => point.x < -0.1),
    'badge should swing back left',
  );
  assert.ok(maxLengthError < 0.08, `entrance length error ${maxLengthError}`);
  assert.ok(maxJointError < 0.001, `spherical anchor error ${maxJointError}`);
  assert.ok(maxEndpointGap < 0.00104, `terminal endpoint gap ${maxEndpointGap}`);
  assert.ok(Math.abs(badge.linearDamping() - badgeMotion.linearDamping) < 1e-5);
  assert.ok(Math.abs(badge.angularDamping() - badgeMotion.angularDamping) < 1e-5);
  chain.dispose();
  ribbon.dispose();
  world.free();
});

test('drag force remains limited by direction', () => {
  const drag = createDragController(1);
  let applied;
  const body = {
    rotation: () => new THREE.Quaternion(),
    translation: () => new THREE.Vector3(),
    velocityAtPoint: () => new THREE.Vector3(),
    worldCom: () => new THREE.Vector3(),
    applyImpulseAtPoint: (impulse) => {
      applied = impulse.clone();
    },
  };
  const step = 1 / 60;
  drag(body, new THREE.Vector3(), new THREE.Vector3(0.1, 0, 0), step);
  assert.ok(applied.x / step > 2.8, 'nearby pointer targets should respond promptly');
  for (const [target, limit] of [
    [new THREE.Vector3(10, 0, 0), 10],
    [new THREE.Vector3(0, 10, 0), 10],
    [new THREE.Vector3(0, -10, 0), 16],
  ]) {
    drag(body, new THREE.Vector3(), target, step);
    assert.ok(Math.abs(applied.length() / step - limit) < 1e-6);
  }
});

test('dragging during entrance remains bounded and recovers', async () => {
  await RAPIER.init();
  for (const target of [new THREE.Vector3(0, -3, 0), new THREE.Vector3(5, -3, 0)]) {
    const scene = await referenceScene();
    const ribbon = createRibbonFromReference(scene);
    const support = ribbon.root.localToWorld(ribbon.centers[88].clone());
    const pose = createReleasePose(support, -0.48, 2.2);
    const points = Array.from({ length: 17 }, (_, i) =>
      ribbon.root
        .localToWorld(ribbon.centers[i * 11].clone())
        .applyQuaternion(pose.rotation)
        .add(pose.position),
    );
    const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
      scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
    );
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    const badge = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pose.position.x, pose.position.y, pose.position.z)
        .setRotation(pose.rotation)
        .setAngvel(new THREE.Vector3().fromArray(entranceAngularVelocity))
        .setLinearDamping(badgeMotion.linearDamping)
        .setAngularDamping(badgeMotion.angularDamping),
    );
    const bounds = new THREE.Box3().setFromObject(scene.getObjectByName('SM_Card'));
    const cardSize = bounds.getSize(new THREE.Vector3());
    const cardCenter = bounds.getCenter(new THREE.Vector3());
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(cardSize.x / 2, cardSize.y / 2, Math.max(cardSize.z / 2, 0.01))
        .setTranslation(cardCenter.x, cardCenter.y, cardCenter.z)
        .setMass(1),
      badge,
    );
    const anchor = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        support.x,
        support.y + 2.2,
        support.z,
      ),
    );
    const chain = createLanyardPhysics({
      world,
      rapier: RAPIER,
      badge,
      anchor,
      points,
      joins,
      entranceHeight: 2.2,
      upperElastic: true,
      terminalJoin: scene.getObjectByName('Strap_Join').getWorldPosition(new THREE.Vector3()),
    });
    const drag = createDragController(ribbon.restLength * 0.26);
    const grab = new THREE.Vector3(0, 0.5, 0);
    let maxSpeed = 0;
    let maxDistance = 0;
    for (let i = 0; i < 600; i++) {
      chain.advanceEntrance(1 / 60);
      chain.advanceTerminalOrientation(1 / 60);
      if (i >= 25 && i < 100) drag(badge, grab, target, 1 / 60, grab.y + 0.15);
      world.step();
      const speed = new THREE.Vector3().copy(badge.linvel()).length();
      const distance = new THREE.Vector3().copy(badge.translation()).length();
      assert.ok(Number.isFinite(speed) && Number.isFinite(distance), `non-finite at ${i}`);
      maxSpeed = Math.max(maxSpeed, speed);
      maxDistance = Math.max(maxDistance, distance);
      assert.ok(
        chain
          .sample()
          .every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)),
      );
    }
    console.log(
      `Entrance drag: max speed ${maxSpeed.toFixed(3)}, max distance ${maxDistance.toFixed(3)}, final ${badge.translation().y.toFixed(3)}`,
    );
    assert.ok(maxSpeed < 8 && maxDistance < 4);
    assert.ok(new THREE.Vector3().copy(badge.translation()).length() < 0.5);
    chain.dispose();
    assert.equal(world.impulseJoints.len(), 0);
    ribbon.dispose();
    world.free();
  }
});

test('lateral drags swing back and settle in both directions', async () => {
  await RAPIER.init();
  for (const direction of [-1, 1]) {
    const scene = await referenceScene();
    const ribbon = createRibbonFromReference(scene);
    const points = Array.from({ length: 17 }, (_, i) =>
      ribbon.root.localToWorld(ribbon.centers[i * 11].clone()),
    );
    const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
      scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
    );
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    const badge = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setLinearDamping(badgeMotion.linearDamping)
        .setAngularDamping(badgeMotion.angularDamping),
    );
    const bounds = new THREE.Box3().setFromObject(scene.getObjectByName('SM_Card'));
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, Math.max(size.z / 2, 0.01))
        .setTranslation(center.x, center.y, center.z)
        .setMass(1),
      badge,
    );
    const anchor = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(points[8].x, points[8].y, points[8].z),
    );
    const chain = createLanyardPhysics({
      world,
      rapier: RAPIER,
      badge,
      anchor,
      points,
      joins,
      upperElastic: true,
      terminalJoin: scene.getObjectByName('Strap_Join').getWorldPosition(new THREE.Vector3()),
    });
    const drag = createDragController(ribbon.restLength * 0.26);
    const grab = center.clone();
    for (let i = 0; i < 240; i++) {
      chain.advanceTerminalOrientation(1 / 60);
      world.step();
    }
    const rest = badge.translation().x;
    const target = grab.clone().add(new THREE.Vector3(direction * 0.6, 0, 0));
    for (let i = 0; i < 90; i++) {
      drag(badge, grab, target, 1 / 60, grab.y + 0.15);
      chain.advanceTerminalOrientation(1 / 60, false);
      world.step();
    }
    const released = badge.translation().x;
    let opposite = 0;
    let maxSpeed = 0;
    let maxAngle = 0;
    let maxSuspensionLength = 0;
    for (let i = 0; i < 360; i++) {
      chain.advanceTerminalOrientation(1 / 60);
      world.step();
      const pos = badge.translation();
      const speed = new THREE.Vector3().copy(badge.linvel()).length();
      const tilt = new THREE.Vector3(0, 1, 0).applyQuaternion(badge.rotation());
      assert.ok(Number.isFinite(speed) && Number.isFinite(pos.x));
      opposite = Math.max(opposite, -direction * (pos.x - rest));
      maxSpeed = Math.max(maxSpeed, speed);
      maxAngle = Math.max(maxAngle, Math.abs(tilt.x));
      const top = new THREE.Vector3()
        .copy(anchor.translation())
        .add(new THREE.Vector3(0, suspension.restLength, 0));
      maxSuspensionLength = Math.max(
        maxSuspensionLength,
        top.distanceTo(chain.upperSupport.translation()),
      );
    }
    console.log(
      `Lateral ${direction}: released ${released.toFixed(3)}, opposite ${opposite.toFixed(3)}, tilt ${maxAngle.toFixed(3)}, speed ${maxSpeed.toFixed(3)}, final ${(badge.translation().x - rest).toFixed(3)}`,
    );
    assert.ok(maxSpeed < 4 && Math.abs(badge.translation().x - rest) < 0.15);
    assert.ok(opposite > 0.3, 'the released badge should retain a noticeable swing');
    assert.ok(maxSpeed > 0.75, 'the released badge should respond promptly to gravity');
    assert.ok(maxAngle > 0.15, 'the badge should tilt during the swing');
    assert.ok(maxSuspensionLength < suspension.maxLength + 0.01);
    assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(badge.rotation()).z > 0.95);
    chain.dispose();
    assert.equal(world.impulseJoints.len(), 0);
    ribbon.dispose();
    world.free();
  }
});

test('flipping the card pivot does not move the strap anchors', async () => {
  const scene = await referenceScene();
  const core = scene.getObjectByName('SM_Core.001');
  const nodes = ['Strap_Join', 'Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
    scene.getObjectByName(name),
  );
  const rest = nodes.map((node) => node.getWorldPosition(new THREE.Vector3()));
  const base = core.quaternion.clone();
  for (const angle of [-Math.PI / 2, -Math.PI]) {
    core.quaternion
      .copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle))
      .multiply(base);
    scene.updateMatrixWorld(true);
    nodes.forEach((node, i) =>
      assert.ok(node.getWorldPosition(new THREE.Vector3()).distanceTo(rest[i]) < 1e-7),
    );
  }
});

test('common terminal joint rotates, reconnects and remains stable', async () => {
  await RAPIER.init();
  const scene = await referenceScene();
  const ribbon = createRibbonFromReference(scene);
  const points = Array.from({ length: 17 }, (_, i) =>
    ribbon.root.localToWorld(ribbon.centers[i * 11].clone()),
  );
  const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
    scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
  );
  const terminalJoin = scene.getObjectByName('Strap_Join').getWorldPosition(new THREE.Vector3());
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const badge = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setLinearDamping(badgeMotion.linearDamping)
      .setAngularDamping(badgeMotion.angularDamping),
  );
  const bounds = new THREE.Box3().setFromObject(scene.getObjectByName('SM_Card'));
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(size.x / 2, size.y / 2, Math.max(size.z / 2, 0.01))
      .setTranslation(center.x, center.y, center.z)
      .setMass(1),
    badge,
  );
  const anchor = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(points[8].x, points[8].y, points[8].z),
  );
  const chain = createLanyardPhysics({
    world,
    rapier: RAPIER,
    badge,
    anchor,
    points,
    joins,
    upperElastic: true,
    terminalJoin,
  });
  const terminalBadgeJoints = [];
  world.impulseJoints.forEach((joint) => {
    if (joint.body1().handle === chain.terminal.handle && joint.body2().handle === badge.handle)
      terminalBadgeJoints.push(joint);
  });
  assert.equal(terminalBadgeJoints.length, 1, 'a single joint must connect the terminal and badge');
  assert.equal(terminalBadgeJoints[0].contactsEnabled(), false);
  const drag = createDragController(ribbon.restLength * 0.26);
  for (let i = 0; i < 240; i++) world.step();
  badge.applyTorqueImpulse({ x: 0.003, y: 0.06, z: 0.003 }, true);
  let maximumRelative = 0;
  let maxGap = 0;
  let maxSpeed = 0;
  let maxDistance = 0;
  let maxAngularSpeed = 0;
  const relativeAxes = new THREE.Vector3();
  for (let i = 0; i < 1200; i++) {
    if (i >= 360 && i < 720)
      drag(badge, center, new THREE.Vector3(i < 540 ? 5 : -5, -2, 0), 1 / 60, center.y + 0.15);
    chain.advanceTerminalOrientation(1 / 60, !(i >= 360 && i < 720));
    world.step();
    const terminalRotation = new THREE.Quaternion().copy(chain.terminal.rotation());
    const badgeRotation = new THREE.Quaternion().copy(badge.rotation());
    maximumRelative = Math.max(maximumRelative, terminalRotation.angleTo(badgeRotation));
    const relativeRotation = terminalRotation.clone().invert().multiply(badgeRotation);
    relativeAxes.x = Math.max(relativeAxes.x, Math.abs(relativeRotation.x));
    relativeAxes.y = Math.max(relativeAxes.y, Math.abs(relativeRotation.y));
    relativeAxes.z = Math.max(relativeAxes.z, Math.abs(relativeRotation.z));
    for (const join of joins) {
      const endpointTerminal = join
        .clone()
        .sub(terminalJoin)
        .applyQuaternion(terminalRotation)
        .add(chain.terminal.translation());
      const endpointBadge = join.clone().applyQuaternion(badgeRotation).add(badge.translation());
      maxGap = Math.max(maxGap, endpointTerminal.distanceTo(endpointBadge));
    }
    const speed = new THREE.Vector3().copy(badge.linvel()).length();
    const distance = new THREE.Vector3().copy(badge.translation()).length();
    assert.ok(Number.isFinite(speed) && Number.isFinite(distance), `invalid state at ${i}`);
    maxSpeed = Math.max(maxSpeed, speed);
    maxDistance = Math.max(maxDistance, distance);
    const angularSpeed = new THREE.Vector3().copy(badge.angvel()).length();
    assert.ok(Number.isFinite(angularSpeed));
    maxAngularSpeed = Math.max(maxAngularSpeed, angularSpeed);
    if (i === 359) {
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(badge.rotation());
      console.log('Terminal rest forward', forward.toArray());
      assert.ok(Math.abs(forward.x) < 0.025, 'badge should return to the scene front');
    }
    if (distance > 5) break;
  }
  console.log(
    `Terminal: relative ${maximumRelative.toFixed(3)}, gap ${maxGap.toFixed(5)}, speed ${maxSpeed.toFixed(3)}, angular ${maxAngularSpeed.toFixed(3)}, distance ${maxDistance.toFixed(3)}, forward ${new THREE.Vector3(
      0,
      0,
      1,
    )
      .applyQuaternion(badge.rotation())
      .toArray()
      .map((x) => x.toFixed(3))}`,
  );
  assert.ok(maximumRelative > 0.1, 'joint should provide rotation');
  assert.ok(
    relativeAxes.x > 0.01 && relativeAxes.y > 0.01 && relativeAxes.z > 0.01,
    'joint should permit rotation on all three axes',
  );
  console.log(
    `Terminal relative axis components ${relativeAxes.toArray().map((x) => x.toFixed(4))}`,
  );
  assert.ok(maxGap < 0.00104, `terminal edge gap ${maxGap}`);
  assert.ok(maxSpeed < 5 && maxDistance < 2);
  assert.ok(maxAngularSpeed < 15);
  assert.ok(new THREE.Vector3(0, 0, 1).applyQuaternion(badge.rotation()).z > 0.99);
  assert.ok(new THREE.Vector3().copy(badge.linvel()).length() < 0.1, 'badge should settle');
  assert.ok(new THREE.Vector3().copy(badge.angvel()).length() < 0.1, 'badge should stop vibrating');
  chain.dispose();
  assert.equal(world.impulseJoints.len(), 0);
  ribbon.dispose();
  world.free();
});

test('upper suspension supports repeated pulls and recovers', async () => {
  await RAPIER.init();
  for (const branchElastic of [true, false]) {
    const scene = await referenceScene();
    const ribbon = createRibbonFromReference(scene);
    const points = Array.from({ length: 17 }, (_, i) =>
      ribbon.root.localToWorld(ribbon.centers[i * 11].clone()),
    );
    const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
      scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
    );
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = 1 / 60;
    const badge = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setLinearDamping(badgeMotion.linearDamping)
        .setAngularDamping(badgeMotion.angularDamping),
    );
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.15, 0.2, 0.01).setTranslation(0, 0.5, 0).setMass(1),
      badge,
    );
    const anchor = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(points[8].x, points[8].y, points[8].z),
    );
    const chain = createLanyardPhysics({
      world,
      rapier: RAPIER,
      badge,
      anchor,
      points,
      joins,
      upperElastic: true,
      branchElastic,
      terminalJoin: scene.getObjectByName('Strap_Join').getWorldPosition(new THREE.Vector3()),
    });
    const drag = createDragController(ribbon.restLength * 0.26);
    const grab = new THREE.Vector3(0, 0.5, 0);
    for (let i = 0; i < 180; i++) {
      chain.advanceTerminalOrientation(1 / 60);
      world.step();
    }
    const rest = badge.translation().y;
    const supportRest = chain.upperSupport.translation().y;
    let peakSpeed = 0;
    let maxDistance = 0;
    let pulled = 0;
    let rebound = -Infinity;
    let maxSuspensionLength = 0;
    for (let i = 0; i < 900; i++) {
      if (i < 180 || (i >= 360 && i < 600)) {
        const target =
          i < 180
            ? new THREE.Vector3(0, -0.5, 0)
            : new THREE.Vector3(i % 120 < 60 ? 5 : -5, i % 90 < 45 ? -5 : 2, 0);
        drag(badge, grab, target, 1 / 60, grab.y + 0.15);
      }
      chain.advanceTerminalOrientation(1 / 60, !(i < 180 || (i >= 360 && i < 600)));
      world.step();
      const speed = new THREE.Vector3().copy(badge.linvel()).length();
      const distance = new THREE.Vector3().copy(badge.translation()).length();
      assert.ok(Number.isFinite(speed) && Number.isFinite(distance), `non-finite at ${i}`);
      const samples = chain.sample();
      assert.ok(
        samples.every(
          (point) =>
            Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z),
        ),
      );
      assert.ok(
        Math.abs(samples[7].distanceTo(samples[9]) - points[7].distanceTo(points[9])) < 1e-4,
      );
      peakSpeed = Math.max(peakSpeed, speed);
      maxDistance = Math.max(maxDistance, distance);
      const top = new THREE.Vector3()
        .copy(anchor.translation())
        .add(new THREE.Vector3(0, suspension.restLength, 0));
      maxSuspensionLength = Math.max(
        maxSuspensionLength,
        top.distanceTo(chain.upperSupport.translation()),
      );
      if (i === 179) {
        pulled = badge.translation().y;
        console.log(
          `Upper suspension: rest ${rest}, pulled ${pulled}, support rest ${supportRest}, pulled ${chain.upperSupport.translation().y}`,
        );
      }
      if (i >= 180 && i < 360) rebound = Math.max(rebound, badge.translation().y);
    }
    console.log(
      `Upper suspension: speed ${peakSpeed}, distance ${maxDistance}, max length ${maxSuspensionLength}, rebound ${rebound - pulled}, final ${badge.translation().y}`,
    );
    assert.ok(peakSpeed < 4 && maxDistance < 2);
    assert.ok(
      rest - pulled > (branchElastic ? 0.1 : 0.08),
      'downward pull should stretch the suspension',
    );
    assert.ok(
      rebound - pulled > (branchElastic ? 0.23 : 0.19),
      'release should produce a visible recovery',
    );
    assert.ok(
      maxSuspensionLength < suspension.maxLength + 0.01,
      `upper suspension overextended: ${maxSuspensionLength}`,
    );
    assert.ok(Math.abs(badge.translation().y - rest) < 0.15);
    chain.dispose();
    assert.equal(world.impulseJoints.len(), 0);
    ribbon.dispose();
    world.free();
  }
});

test('downward pull and release remain bounded', async () => {
  await RAPIER.init();
  const scene = await referenceScene();
  const ribbon = createRibbonFromReference(scene);
  const points = Array.from({ length: 17 }, (_, i) =>
    ribbon.root.localToWorld(ribbon.centers[i * 11].clone()),
  );
  const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
    scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
  );
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const badge = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setLinearDamping(badgeMotion.linearDamping)
      .setAngularDamping(badgeMotion.angularDamping),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.15, 0.2, 0.01).setTranslation(0, 0.5, 0).setMass(1),
    badge,
  );
  const anchor = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(points[8].x, points[8].y, points[8].z),
  );
  const chain = createLanyardPhysics({ world, rapier: RAPIER, badge, anchor, points, joins });
  const applyDrag = createDragController(ribbon.restLength * 0.26);
  const grab = new THREE.Vector3(0, 0.5, 0);
  for (let i = 0; i < 180; i++) world.step();
  const restY = badge.translation().y;
  const target = new THREE.Vector3(0, grab.y - 1, 0);
  for (let i = 0; i < 180; i++) {
    applyDrag(badge, grab, target, 1 / 60, grab.y + 0.15);
    world.step();
  }
  const pulledY = badge.translation().y;
  let peakY = pulledY;
  let peakSpeed = 0;
  for (let i = 0; i < 300; i++) {
    world.step();
    const position = badge.translation();
    const speed = new THREE.Vector3().copy(badge.linvel()).length();
    assert.ok(Number.isFinite(position.y) && Number.isFinite(speed));
    peakY = Math.max(peakY, position.y);
    peakSpeed = Math.max(peakSpeed, speed);
  }
  console.log(
    `Downward pull: rest ${restY.toFixed(4)}, pulled ${pulledY.toFixed(4)}, peak ${peakY.toFixed(4)}, speed ${peakSpeed.toFixed(4)}`,
  );
  assert.ok(peakSpeed < 3);
  assert.ok(restY - pulledY > 0.02, 'downward drag should stretch the ribbon');
  assert.ok(peakY - pulledY > 0.03, 'badge should rebound after release');
  assert.ok(Math.abs(badge.translation().y - restY) < 0.1);
  chain.dispose();
  ribbon.dispose();
  world.free();
});

test('upward and lateral pulls stay bounded and the assembly recovers', async () => {
  await RAPIER.init();
  const scene = await referenceScene();
  const ribbon = createRibbonFromReference(scene);
  const points = Array.from({ length: 17 }, (_, i) =>
    ribbon.root.localToWorld(ribbon.centers[i * 11].clone()),
  );
  const joins = ['Strap_Join_Front', 'Strap_Join_Back'].map((name) =>
    scene.getObjectByName(name).getWorldPosition(new THREE.Vector3()),
  );
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / 60;
  const badge = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setLinearDamping(badgeMotion.linearDamping)
      .setAngularDamping(badgeMotion.angularDamping),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.15, 0.2, 0.01).setTranslation(0, 0.5, 0).setMass(1),
    badge,
  );
  const anchor = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(points[8].x, points[8].y, points[8].z),
  );
  const chain = createLanyardPhysics({ world, rapier: RAPIER, badge, anchor, points, joins });
  const grab = new THREE.Vector3(0.1, 0.5, 0);
  const applyDrag = createDragController(ribbon.restLength * 0.26);
  let peakSpeed = 0;
  let baselinePeakSpeed = 0;
  let maxDistance = 0;
  let minDot = 1;
  const maxTargetY = grab.y + 0.15;
  for (let frame = 0; frame < 1650; frame++) {
    if (
      (frame >= 120 && frame < 180) ||
      (frame >= 300 && frame < 660) ||
      (frame >= 1050 && frame < 1350)
    ) {
      const target =
        frame < 180
          ? new THREE.Vector3(0.1, 1.5, 0)
          : frame < 660
            ? new THREE.Vector3(frame < 480 ? 5 : -5, -0.5, 0)
            : new THREE.Vector3(frame % 120 < 60 ? 5 : -5, frame % 90 < 45 ? -5 : 2, 0);
      applyDrag(badge, grab, target, 1 / 60, maxTargetY);
    }
    world.step();
    if (frame % 10 === 0) {
      scene.position.copy(badge.translation());
      scene.quaternion.copy(badge.rotation());
      scene.updateMatrixWorld(true);
      const physical = chain.sample().map((point) => ribbon.root.worldToLocal(point));
      physical[0].copy(ribbon.centers[0]);
      physical[16].copy(ribbon.centers[176]);
      const visual = ribbon.update({ physicalPoints: physical });
      for (let i = 1; i < visual.length - 1; i++) {
        const first = visual[i].clone().sub(visual[i - 1]);
        const second = visual[i + 1].clone().sub(visual[i]);
        if (first.lengthSq() > 1e-10 && second.lengthSq() > 1e-10) {
          minDot = Math.min(minDot, first.normalize().dot(second.normalize()));
        }
      }
    }
    const speed = new THREE.Vector3().copy(badge.linvel()).length();
    const distance = new THREE.Vector3().copy(badge.translation()).length();
    assert.ok(Number.isFinite(speed) && Number.isFinite(distance), `non-finite state at ${frame}`);
    for (const body of chain.bodies) {
      const p = body.translation();
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
    }
    peakSpeed = Math.max(peakSpeed, speed);
    if (frame < 1050) baselinePeakSpeed = Math.max(baselinePeakSpeed, speed);
    maxDistance = Math.max(maxDistance, distance);
    assert.ok(distance < 5, `escaped at ${frame}: ${distance}`);
  }
  console.log(
    `Pull peak speed ${peakSpeed.toFixed(3)}, max displacement ${maxDistance.toFixed(3)}, min tangent dot ${minDot.toFixed(3)}`,
  );
  assert.ok(baselinePeakSpeed < 3, `unstable speed in original scenarios: ${baselinePeakSpeed}`);
  assert.ok(peakSpeed < 3.5, `unstable speed in alternating extreme pulls: ${peakSpeed}`);
  assert.ok(maxDistance < 1.5, `excessive displacement: ${maxDistance}`);
  assert.ok(
    new THREE.Vector3().copy(badge.translation()).length() < 0.3,
    'badge did not settle after release',
  );
  assert.ok(minDot > 0, `visual ribbon reverses direction: ${minDot}`);
  chain.dispose();
  ribbon.dispose();
  world.free();
});
