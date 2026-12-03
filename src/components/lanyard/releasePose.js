import { Quaternion, Vector3 } from 'three';

// Rotate the complete rest configuration about its fixed support. This keeps
// all initial joint distances intact and lets gravity start the swing.
export function createReleasePose(support, angle = -0.38, height = 0) {
  const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle);
  const position = support.clone().sub(support.clone().applyQuaternion(rotation));
  position.y += height;
  return { position, rotation };
}
