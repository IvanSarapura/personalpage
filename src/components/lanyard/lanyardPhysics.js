import { Quaternion, Vector3 } from 'three';
import { suspension, terminalMotion } from './suspensionConfig.js';

// Rigid segments retain their lengths; two bounded spring links permit stretch.
// Two upper segments retain the curved return and separate the branches.
export function createLanyardPhysics({
  world,
  rapier,
  badge,
  anchor,
  points,
  joins,
  entranceHeight = 0,
  upperElastic = false,
  branchElastic = true,
  terminalJoin = null,
}) {
  const segmentCount = 16;
  if (points.length !== segmentCount + 1) throw new Error('Se requieren 17 puntos físicos');
  const bodies = [];
  const attachedColliders = [];
  const halfLengths = [];
  const starts = [];
  const ends = [];
  const axis = new Vector3(0, 1, 0);
  const badgeInverse = new Quaternion().copy(badge.rotation()).invert();
  const badgeOrigin = new Vector3().copy(badge.translation());
  const terminalOrigin = terminalJoin
    ? terminalJoin.clone().applyQuaternion(badge.rotation()).add(badgeOrigin)
    : null;
  const terminal = terminalOrigin
    ? world.createRigidBody(
        rapier.RigidBodyDesc.dynamic()
          .setTranslation(terminalOrigin.x, terminalOrigin.y, terminalOrigin.z)
          .setRotation(badge.rotation())
          .setAdditionalMassProperties(
            terminalMotion.mass,
            { x: 0, y: 0, z: 0 },
            { x: terminalMotion.inertia, y: terminalMotion.inertia, z: terminalMotion.inertia },
            { x: 0, y: 0, z: 0, w: 1 },
          )
          .setLinearDamping(terminalMotion.linearDamping)
          .setAngularDamping(terminalMotion.angularDamping)
          .setAdditionalSolverIterations(24),
      )
    : null;
  const terminalJoins = terminal ? joins.map((point) => point.clone().sub(terminalJoin)) : null;
  if (terminal) {
    const joint = world.createImpulseJoint(
      rapier.JointData.spherical({ x: 0, y: 0, z: 0 }, terminalJoin),
      terminal,
      badge,
      true,
    );
    joint.setContactsEnabled(false);
  }
  const supportOrigin = points[8].clone();
  const upperSupport = upperElastic
    ? world.createRigidBody(
        rapier.RigidBodyDesc.dynamic()
          .setTranslation(supportOrigin.x, supportOrigin.y, supportOrigin.z)
          .setAdditionalMass(suspension.mass)
          .lockRotations()
          .setLinearDamping(suspension.linearDamping)
          .setAdditionalSolverIterations(24),
      )
    : null;
  if (upperSupport) {
    const top = { x: 0, y: suspension.restLength, z: 0 };
    const bottom = { x: 0, y: 0, z: 0 };
    world.createImpulseJoint(
      rapier.JointData.spring(
        suspension.restLength,
        suspension.stiffness,
        suspension.damping,
        top,
        bottom,
      ),
      anchor,
      upperSupport,
      true,
    );
    world.createImpulseJoint(
      rapier.JointData.rope(suspension.maxLength, top, bottom),
      anchor,
      upperSupport,
      true,
    );
  }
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
    const desc = (
      isUpperReturn
        ? entranceHeight
          ? rapier.RigidBodyDesc.kinematicPositionBased()
          : rapier.RigidBodyDesc.fixed()
        : rapier.RigidBodyDesc.dynamic()
    )
      .setTranslation(center.x, center.y, center.z)
      .setRotation(rotation)
      .setLinearDamping(1.5)
      .setAngularDamping(2)
      .setAdditionalSolverIterations(24);
    const attached = i === 0 || i === segmentCount - 1;
    const sharedUpper = isUpperReturn && upperSupport;
    const body = attached
      ? terminal || badge
      : sharedUpper
        ? upperSupport
        : world.createRigidBody(desc);
    const toAttachment = (point) =>
      point
        .clone()
        .sub(terminalOrigin || badgeOrigin)
        .applyQuaternion(badgeInverse);
    starts.push(
      attached
        ? toAttachment(points[i])
        : sharedUpper
          ? points[i].clone().sub(supportOrigin)
          : new Vector3(0, -length / 2, 0),
    );
    ends.push(
      attached
        ? toAttachment(points[i + 1])
        : sharedUpper
          ? points[i + 1].clone().sub(supportOrigin)
          : new Vector3(0, length / 2, 0),
    );
    // The two branches collide with each other, not with their own neighbors.
    // Leave the last 15 mm at each join uncollided: the exported anchors are
    // only 2.6 mm apart and forcing thick colliders there would eject the cloth.
    const radius = 0.0006;
    const joinClearance = i === 0 || i === 15 ? 0.015 : 0;
    const collider = rapier.ColliderDesc.capsule(
      Math.max(0, (length - joinClearance) / 2 - radius),
      radius,
    )
      .setMass(attached ? 0 : 0.01)
      .setCollisionGroups(i < 7 ? 0x00020005 : i > 8 ? 0x00040003 : 0x00080001);
    const offset = new Vector3(
      0,
      i === 0 ? joinClearance / 2 : i === 15 ? -joinClearance / 2 : 0,
      0,
    );
    if (attached) {
      const localCenter = toAttachment(center.clone().add(offset.applyQuaternion(rotation)));
      const localRotation = badgeInverse.clone().multiply(rotation);
      collider
        .setTranslation(localCenter.x, localCenter.y, localCenter.z)
        .setRotation(localRotation);
    } else if (sharedUpper) {
      const localCenter = center.clone().add(offset.applyQuaternion(rotation)).sub(supportOrigin);
      collider.setTranslation(localCenter.x, localCenter.y, localCenter.z).setRotation(rotation);
    } else collider.setTranslation(offset.x, offset.y, offset.z);
    const createdCollider = world.createCollider(collider, body);
    if (attached) attachedColliders.push(createdCollider);
    bodies.push(body);
    halfLengths.push(length / 2);
  }
  const end = (i, sign) => (sign < 0 ? starts[i] : ends[i]);
  const joint = (a, b, pa, pb) =>
    world.createImpulseJoint(rapier.JointData.spherical(pa, pb), a, b, true);
  // Both end segments share one attachment body. This preserves their exit
  // frames without two nearly coincident fixed joints overconstraining it.
  for (let i = 1; i < segmentCount; i++) {
    if (i !== segmentCount / 2) {
      const a = bodies[i - 1];
      const b = bodies[i];
      const pa = end(i - 1, 1);
      const pb = end(i, -1);
      if (branchElastic && (i === 4 || i === 12)) {
        // Keep the spring anchors inside their segments so their rest distance
        // is nonzero, and cap separation with a rope constraint.
        const springA = pa.clone().add(new Vector3(0, -0.04, 0));
        const springB = pb.clone().add(new Vector3(0, 0.04, 0));
        const restLength = points[i - 1]
          .clone()
          .sub(points[i])
          .normalize()
          .multiplyScalar(0.04)
          .add(points[i + 1].clone().sub(points[i]).normalize().multiplyScalar(-0.04))
          .length();
        world.createImpulseJoint(
          rapier.JointData.spring(restLength, 100, 3, springA, springB),
          a,
          b,
          true,
        );
        world.createImpulseJoint(
          rapier.JointData.rope(restLength + 0.08, springA, springB),
          a,
          b,
          true,
        );
      } else joint(a, b, pa, pb);
    }
  }
  const pointOn = (body, local, out) =>
    out.copy(local).applyQuaternion(body.rotation()).add(body.translation());
  const temp = new Vector3();
  const terminalForward = new Vector3();
  const badgeForward = new Vector3();
  function sample() {
    const result = [pointOn(terminal || badge, terminalJoins?.[0] || joins[0], new Vector3())];
    for (let i = 1; i < segmentCount; i++) {
      if (i === segmentCount / 2)
        result.push(new Vector3().copy((upperSupport || anchor).translation()));
      else if (i === 7) result.push(pointOn(bodies[7], end(7, -1), new Vector3()));
      else if (i === 9) result.push(pointOn(bodies[8], end(8, 1), new Vector3()));
      else
        result.push(
          pointOn(bodies[i - 1], end(i - 1, 1), new Vector3())
            .add(pointOn(bodies[i], end(i, -1), temp))
            .multiplyScalar(0.5),
        );
    }
    result.push(pointOn(terminal || badge, terminalJoins?.[1] || joins[1], new Vector3()));
    return result;
  }
  const supports = upperSupport ? [anchor] : [anchor, bodies[7], bodies[8]];
  const supportStarts = supports.map((body) => ({ ...body.translation() }));
  const badgeDamping = { linear: badge.linearDamping(), angular: badge.angularDamping() };
  if (entranceHeight) {
    badge.setLinearDamping(badgeDamping.linear * 0.6);
    badge.setAngularDamping(badgeDamping.angular * 0.8);
  }
  let entranceTime = 0;
  return {
    bodies,
    upperSupport,
    terminal,
    halfLengths,
    sample,
    advanceTerminalOrientation: (dt, allowRestAlignment = true) => {
      if (!terminal) return;
      terminalForward.set(0, 0, 1).applyQuaternion(terminal.rotation());
      badgeForward.set(0, 0, 1).applyQuaternion(badge.rotation());
      if (
        terminalForward.x ** 2 + terminalForward.z ** 2 < 1e-4 ||
        badgeForward.x ** 2 + badgeForward.z ** 2 < 1e-4
      )
        return;
      const difference =
        Math.atan2(terminalForward.x, terminalForward.z) -
        Math.atan2(badgeForward.x, badgeForward.z);
      // A periodic torsional spring has no discontinuity across ±π.
      const error = Math.sin(difference);
      const relativeVelocity = badge.angvel().y - terminal.angvel().y;
      const torque = Math.max(
        -terminalMotion.maxTorque,
        Math.min(
          terminalMotion.maxTorque,
          error * terminalMotion.torsionStiffness -
            relativeVelocity * terminalMotion.torsionDamping,
        ),
      );
      if (Math.abs(torque) > 1e-4) {
        badge.applyTorqueImpulse({ x: 0, y: torque * dt, z: 0 }, true);
        terminal.applyTorqueImpulse({ x: 0, y: -torque * dt, z: 0 }, true);
      }
      if (!allowRestAlignment || (entranceHeight && entranceTime < 3)) return;
      // The camera is on the scene's +Z axis. Apply a bounded world-space
      // restoring torque only as motion settles; never steer during a drag.
      const linearVelocity = badge.linvel();
      const angularVelocity = badge.angvel();
      const linearSpeed = Math.hypot(linearVelocity.x, linearVelocity.y, linearVelocity.z);
      const angularSpeed = Math.hypot(angularVelocity.x, angularVelocity.y, angularVelocity.z);
      const restWeight = Math.max(
        0,
        1 -
          Math.max(
            linearSpeed / terminalMotion.frontLinearSpeed,
            angularSpeed / terminalMotion.frontAngularSpeed,
          ),
      );
      const heading = Math.atan2(terminalForward.x, terminalForward.z);
      const correction =
        Math.max(
          -terminalMotion.maxFrontTorque,
          Math.min(
            terminalMotion.maxFrontTorque,
            -Math.sin(heading) * terminalMotion.frontStiffness -
              terminal.angvel().y * terminalMotion.frontDamping,
          ),
        ) *
        restWeight *
        restWeight;
      if (Math.abs(correction) > 1e-4)
        terminal.applyTorqueImpulse({ x: 0, y: correction * dt, z: 0 }, true);
    },
    advanceEntrance: (dt) => {
      const descentDuration = 1.15;
      const recoveryDuration = 0.65;
      const settleDuration = 3;
      if (!entranceHeight || entranceTime >= settleDuration) return;
      entranceTime = Math.min(settleDuration, entranceTime + dt);
      const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      const dampingProgress = smooth(Math.max(0, entranceTime - 2));
      badge.setLinearDamping(badgeDamping.linear * (0.6 + 0.4 * dampingProgress));
      badge.setAngularDamping(badgeDamping.angular * (0.8 + 0.2 * dampingProgress));
      if (entranceTime - dt >= descentDuration + recoveryDuration) return;
      const supportTime = Math.min(entranceTime, descentDuration + recoveryDuration);
      // The support yields slightly below its final height and returns; the
      // dynamic badge responds through the joints instead of being animated.
      const descentPhase = Math.min(1, supportTime / descentDuration);
      const progress =
        supportTime <= descentDuration
          ? 1.06 * descentPhase * descentPhase * (3 - 2 * descentPhase)
          : 1.06 - 0.06 * smooth((supportTime - descentDuration) / recoveryDuration);
      supports.forEach((body, i) => {
        const start = supportStarts[i];
        body.setNextKinematicTranslation({
          x: start.x,
          y: start.y - entranceHeight * progress,
          z: start.z,
        });
      });
    },
    dispose: () => {
      if (entranceHeight) {
        badge.setLinearDamping(badgeDamping.linear);
        badge.setAngularDamping(badgeDamping.angular);
      }
      attachedColliders.forEach((collider) => world.removeCollider(collider, true));
      new Set(bodies.slice(1, -1)).forEach((body) => world.removeRigidBody(body));
      if (terminal) world.removeRigidBody(terminal);
    },
  };
}
