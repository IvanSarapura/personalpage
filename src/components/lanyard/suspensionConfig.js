// Rapier world units. The rope caps the distance independently of spring force.
export const suspension = Object.freeze({
  restLength: 0.3,
  maxLength: 0.65,
  stiffness: 100,
  damping: 5,
  mass: 0.15,
  linearDamping: 2,
});

export const badgeMotion = Object.freeze({
  linearDamping: 0.8,
  angularDamping: 1.4,
});

// Tuned for the current scene units and badge mass, not measured material values.
export const terminalMotion = Object.freeze({
  mass: 0.15,
  inertia: 0.003,
  linearDamping: 1.5,
  angularDamping: 2,
  torsionStiffness: 0.06,
  torsionDamping: 0.025,
  maxTorque: 0.08,
  frontStiffness: 0.08,
  frontDamping: 0.02,
  maxFrontTorque: 0.02,
  frontLinearSpeed: 0.45,
  frontAngularSpeed: 1.5,
});
