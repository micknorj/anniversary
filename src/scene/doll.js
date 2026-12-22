import * as THREE from 'three';
import { mesh, surface } from './props.js';

export const dollPlacement = Object.freeze({
  position: [0.012, 0.004, -0.013], rotation: -0.16, scale: 1
});

// Replace this factory with a model rooted at the bottom of its seated pose.
export function createDollModel() {
  const doll = new THREE.Group();
  const linen = surface(0xa68c72, 0.94);
  const paws = surface(0xc1a88b, 0.95);
  const clothes = surface(0x686952, 0.91);
  const thread = surface(0x2c2520, 0.88);

  function piece(material, position, scale, tilt = 0) {
    const part = mesh(doll, new THREE.SphereGeometry(1, 24, 16), material, ...position);
    part.scale.set(...scale);
    part.rotation.z = tilt;
  }

  piece(clothes, [0, 0.054, 0], [0.048, 0.052, 0.042]);
  piece(linen, [0, 0.121, 0.011], [0.047, 0.043, 0.039]);
  piece(paws, [0, 0.103, 0.046], [0.024, 0.016, 0.009]);
  piece(thread, [0, 0.107, 0.055], [0.007, 0.004, 0.003]);
  for (const side of [-1, 1]) {
    piece(linen, [side * 0.037, 0.151, 0.003], [0.017, 0.019, 0.013]);
    piece(paws, [side * 0.037, 0.152, 0.014], [0.011, 0.012, 0.004]);
    piece(thread, [side * 0.018, 0.125, 0.046], [0.004, 0.005, 0.003]);
    piece(linen, [side * 0.043, 0.058, 0.015], [0.016, 0.031, 0.019], side * 0.43);
    piece(linen, [side * 0.027, 0.018, 0.035], [0.022, 0.018, 0.029]);
  }
  return doll;
}
