// Rapier world units. The rope caps the distance independently of spring force.
export const suspension = Object.freeze({
  restLength: 0.3,
  maxLength: 0.55,
  stiffness: 100,
  damping: 5,
  mass: 0.15,
  linearDamping: 2,
});
