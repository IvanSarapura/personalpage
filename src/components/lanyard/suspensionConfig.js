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
  linearDamping: 1,
  angularDamping: 1.6,
});
