import { Vector3 } from 'three';

// Reuse the same scratch vectors; drag impulses are applied once per solver step.
export function createDragController(maxHorizontalTravel) {
  if (!Number.isFinite(maxHorizontalTravel) || maxHorizontalTravel <= 0) {
    throw new Error('El alcance horizontal debe ser positivo');
  }
  const point = new Vector3();
  const velocity = new Vector3();
  const impulse = new Vector3();
  return (body, localGrab, target, timeStep, maximumTargetY = Infinity) => {
    point.copy(localGrab).applyQuaternion(body.rotation()).add(body.translation());
    velocity.copy(body.velocityAtPoint(point));
    impulse.copy(target);
    impulse.y = Math.min(impulse.y, maximumTargetY);
    // Limit unreachable pointer targets before they saturate the solver.
    impulse.x = Math.max(
      localGrab.x - maxHorizontalTravel,
      Math.min(localGrab.x + maxHorizontalTravel, impulse.x),
    );
    impulse.sub(point).multiplyScalar(25).addScaledVector(velocity, -5);
    // Extra tension is reserved for downward pulls; lateral and upward pulls
    // retain their original force limit. Blend to avoid a directional jump.
    const downwardRatio = Math.max(0, -impulse.y) / Math.max(impulse.length(), 1e-8);
    const downwardWeight = Math.max(0, Math.min(1, (downwardRatio - 0.7) / 0.3));
    impulse.clampLength(0, 10 + 6 * downwardWeight).multiplyScalar(timeStep);
    // Limit leverage on the long card while preserving off-center movement.
    point.lerp(body.worldCom(), 0.65);
    body.applyImpulseAtPoint(impulse, point, true);
  };
}
