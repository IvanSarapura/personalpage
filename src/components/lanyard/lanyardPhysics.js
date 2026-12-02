import { Quaternion, Vector3 } from 'three';

// Sixteen rigid segments keep their own lengths; spherical joints allow bending.
// Two fixed segments retain the curved upper return and separate the branches.
export function createLanyardPhysics({ world, rapier, badge, anchor, points, joins }) {
  const segmentCount = 16;
  if (points.length !== segmentCount + 1) throw new Error('Se requieren 17 puntos físicos');
  const bodies = [];
  const halfLengths = [];
  const axis = new Vector3(0, 1, 0);
  for (let i = 0; i < segmentCount; i++) {
    const delta = points[i + 1].clone().sub(points[i]);
    const length = delta.length();
    if (length < 1e-5) throw new Error('Segmento degenerado');
    const rotation = new Quaternion().setFromUnitVectors(axis, delta.normalize());
    const center = points[i]
      .clone()
      .add(points[i + 1])
      .multiplyScalar(0.5);
    const isUpperReturn = i === 7 || i === 8;
    const desc = (isUpperReturn ? rapier.RigidBodyDesc.fixed() : rapier.RigidBodyDesc.dynamic())
      .setTranslation(center.x, center.y, center.z)
      .setRotation(rotation)
      .setLinearDamping(1.5)
      .setAngularDamping(2)
      .setAdditionalSolverIterations(24);
    const body = world.createRigidBody(desc);
    // The two branches collide with each other, not with their own neighbors.
    // Leave the last 15 mm at each join uncollided: the exported anchors are
    // only 2.6 mm apart and forcing thick colliders there would eject the cloth.
    const radius = 0.0006;
    const joinClearance = i === 0 || i === 15 ? 0.015 : 0;
    const collider = rapier.ColliderDesc.capsule(
      Math.max(0, (length - joinClearance) / 2 - radius),
      radius,
    )
      .setTranslation(0, i === 0 ? joinClearance / 2 : i === 15 ? -joinClearance / 2 : 0, 0)
      .setMass(0.01)
      .setCollisionGroups(i < 7 ? 0x00020005 : i > 8 ? 0x00040003 : 0x00080001);
    world.createCollider(collider, body);
    bodies.push(body);
    halfLengths.push(length / 2);
  }
  const end = (i, sign) => ({ x: 0, y: sign * halfLengths[i], z: 0 });
  const joint = (a, b, pa, pb) =>
    world.createImpulseJoint(rapier.JointData.spherical(pa, pb), a, b, true);
  // Preserve the two measured exit frames at the folded textile join. A ball
  // joint here lets both nearly coincident branches swivel through each other.
  const attach = (index, badgePoint, segmentEnd) => {
    const relative = new Quaternion()
      .copy(badge.rotation())
      .invert()
      .multiply(new Quaternion().copy(bodies[index].rotation()));
    world.createImpulseJoint(
      rapier.JointData.fixed(badgePoint, relative, segmentEnd, new Quaternion()),
      badge,
      bodies[index],
      true,
    );
  };
  attach(0, joins[0], end(0, -1));
  for (let i = 1; i < segmentCount; i++) {
    if (i !== segmentCount / 2) {
      joint(bodies[i - 1], bodies[i], end(i - 1, 1), end(i, -1));
    }
  }
  attach(segmentCount - 1, joins[1], end(segmentCount - 1, 1));
  const pointOn = (body, local, out) =>
    out.copy(local).applyQuaternion(body.rotation()).add(body.translation());
  const temp = new Vector3();
  function sample() {
    const result = [pointOn(badge, joins[0], new Vector3())];
    for (let i = 1; i < segmentCount; i++) {
      if (i === segmentCount / 2) result.push(new Vector3().copy(anchor.translation()));
      else if (i === 7) result.push(pointOn(bodies[7], end(7, -1), new Vector3()));
      else if (i === 9) result.push(pointOn(bodies[8], end(8, 1), new Vector3()));
      else
        result.push(
          pointOn(bodies[i - 1], end(i - 1, 1), new Vector3())
            .add(pointOn(bodies[i], end(i, -1), temp))
            .multiplyScalar(0.5),
        );
    }
    result.push(pointOn(badge, joins[1], new Vector3()));
    return result;
  }
  return {
    bodies,
    halfLengths,
    sample,
    dispose: () => bodies.forEach((body) => world.removeRigidBody(body)),
  };
}
