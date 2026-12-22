import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COMPACT_LCD, INSTANT_SLOT } from './dimensions.js';

export function surface(color, roughness = 0.6, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function mesh(parent, geometry, material, x, y, z, shadow = true) {
  const part = new THREE.Mesh(geometry, material);
  part.position.set(x, y, z);
  part.castShadow = shadow;
  part.receiveShadow = shadow;
  parent.add(part);
  return part;
}

export function box(parent, material, w, h, d, x, y, z, radius = 0.006) {
  return mesh(parent, new RoundedBoxGeometry(w, h, d, 3, radius), material, x, y, z);
}

export function cylinder(parent, material, top, bottom, height, x, y, z, open = false) {
  return mesh(parent, new THREE.CylinderGeometry(top, bottom, height, 64, 1, open), material, x, y, z, !open);
}

function bar(parent, material, radius, from, to) {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const direction = end.clone().sub(start);
  const midpoint = start.clone().addScaledVector(direction, 0.5);
  const part = cylinder(parent, material, radius, radius, direction.length(), ...midpoint.toArray());
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  return part;
}

function group(parent, name, x, z, rotation = 0) {
  const prop = new THREE.Group();
  prop.name = name;
  prop.position.set(x, 0, z);
  prop.rotation.y = rotation;
  parent.add(prop);
  return prop;
}

export function lamp(parent) {
  const fixture = group(parent, 'desk-lamp', -0.645, -0.293);
  const enamel = surface(0x2c352d, 0.39, 0.2);
  const brass = surface(0x9a7547, 0.39, 0.62);
  const dark = surface(0x25241e);
  cylinder(fixture, dark, 0.114, 0.115, 0.009, 0, 0.005, 0);
  cylinder(fixture, enamel, 0.1, 0.115, 0.028, 0, 0.021, 0);
  cylinder(fixture, brass, 0.098, 0.108, 0.003, 0, 0.035, 0);
  const joints = [[0, 0.036, 0], [-0.038, 0.276, -0.038], [0.067, 0.411, 0.012]];
  bar(fixture, brass, 0.011, joints[0], joints[1]);
  bar(fixture, brass, 0.011, joints[1], joints[2]);
  for (const [x, y, z] of joints) {
    mesh(fixture, new THREE.SphereGeometry(0.017, 24, 16), enamel, x, y, z);
  }
  cylinder(fixture, brass, 0.011, 0.015, 0.014, 0.068, 0.042, 0.035);

  const shade = new THREE.Group();
  shade.position.set(0.105, 0.394, 0.053);
  shade.rotation.set(-0.43, 0, 0.21);
  fixture.add(shade);
  const profile = [[0.028, 0.033], [0.038, 0.03], [0.053, 0.02], [0.074, 0.002],
    [0.093, -0.02], [0.109, -0.049], [0.113, -0.054]];
  mesh(shade, new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 72),
    new THREE.MeshStandardMaterial({ color: 0x344136, roughness: 0.37, metalness: 0.2,
      side: THREE.DoubleSide }), 0, 0, 0, false);
  const liner = new THREE.MeshStandardMaterial({
    color: 0xeee3c7, emissive: 0xffbf77, emissiveIntensity: 0.38, side: THREE.BackSide
  });
  mesh(shade, new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x - 0.002, y - 0.001)), 72
  ), liner, 0, 0, 0, false);
  mesh(shade, new THREE.TorusGeometry(0.112, 0.0025, 12, 72), brass, 0, -0.054, 0, false)
    .rotation.x = Math.PI / 2;
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffdfaa });
  mesh(shade, new THREE.SphereGeometry(0.026, 32, 20), bulb, 0, -0.023, 0, false).scale.y = 0.88;
  return { fixture, setLit(lit) {
    liner.emissiveIntensity = lit ? 0.38 : 0;
    bulb.color.setHex(lit ? 0xffdfaa : 0x51463a);
  } };
}

export function phone(parent) {
  const prop = group(parent, 'instagram', -0.57, 0.24, -0.16);
  const metal = surface(0x4a4949, 0.25, 0.7);
  const screen = new THREE.MeshPhysicalMaterial({
    color: 0x0c1013, roughness: 0.24, clearcoat: 0.55, clearcoatRoughness: 0.18
  });
  box(prop, metal, 0.122, 0.015, 0.238, 0, 0.008, 0, 0.012);
  box(prop, surface(0x151416), 0.118, 0.004, 0.234, 0, 0.015, 0, 0.011);
  box(prop, screen, 0.111, 0.002, 0.225, 0, 0.018, 0, 0.01);
  box(prop, surface(0x151719), 0.035, 0.001, 0.008, 0, 0.0192, -0.096, 0.004);
  box(prop, metal, 0.003, 0.005, 0.027, 0.061, 0.01, -0.036);
  box(prop, metal, 0.003, 0.005, 0.019, -0.061, 0.01, -0.057);
  box(prop, metal, 0.003, 0.005, 0.019, -0.061, 0.01, -0.033);
  return prop;
}

export function chocolate(parent) {
  const prop = group(parent, 'valentine', -0.245, 0.289, 0.18);
  const paper = surface(0x64332d, 0.81);
  const satin = surface(0xa97451, 0.64, 0.12);
  const foil = surface(0xaf9672, 0.46, 0.54);
  const cocoa = surface(0x3d2018, 0.47);
  box(prop, foil, 0.152, 0.013, 0.223, 0, 0.008, -0.006);
  box(prop, paper, 0.166, 0.017, 0.151, 0, 0.009, 0.043);
  box(prop, satin, 0.168, 0.019, 0.008, 0, 0.009, -0.014);
  box(prop, satin, 0.168, 0.019, 0.003, 0, 0.009, 0.091);
  for (const x of [-0.049, 0, 0.049]) {
    for (const z of [-0.092, -0.054]) {
      box(prop, cocoa, 0.044, 0.012, 0.034, x, 0.019, z, 0.004);
    }
  }
  return prop;
}

function lensRing(parent, material, radius, depth, x, y, z) {
  return cylinder(parent, material, radius, radius, depth, x, y, z).rotateX(Math.PI / 2);
}

export function instantCamera(parent) {
  const prop = group(parent, 'polaroid', -0.14, -0.214, -0.14);
  const shell = surface(0xd884a0, 0.43);
  const front = surface(0xe398b0, 0.46);
  const lip = surface(0xf2bdce, 0.36);
  const seam = surface(0xa55472, 0.65);
  const recess = surface(0x30232d, 0.72);
  const trim = surface(0xe9c9d1, 0.34, 0.28);
  const optics = new THREE.MeshPhysicalMaterial({
    color: 0x121d27, roughness: 0.18, metalness: 0.18, clearcoat: 1
  });
  box(prop, shell, 0.231, 0.173, 0.104, 0, 0.0875, -0.002, 0.029);
  box(prop, front, 0.224, 0.171, 0.055, 0, 0.086, 0.026, 0.024);
  box(prop, shell, 0.058, 0.155, 0.081, -0.083, 0.080, 0.028, 0.023);

  const slot = INSTANT_SLOT;
  box(prop, seam, slot.width + 0.023, 0.013, 0.029, slot.x, slot.y - 0.009, slot.z, 0.006);
  box(prop, recess, slot.width, 0.0025, slot.depth, slot.x, slot.y - 0.003, slot.z, 0.001);
  for (const side of [-1, 1]) {
    box(prop, lip, slot.width + 0.012, 0.007, 0.006,
      slot.x, slot.y - 0.0035, slot.z + side * (slot.depth + 0.006) / 2, 0.003);
  }

  lensRing(prop, seam, 0.069, 0.013, 0.023, 0.072, 0.052);
  lensRing(prop, lip, 0.067, 0.023, 0.023, 0.072, 0.065);
  lensRing(prop, front, 0.056, 0.006, 0.023, 0.072, 0.078);
  lensRing(prop, trim, 0.043, 0.003, 0.023, 0.072, 0.082);
  lensRing(prop, lip, 0.041, 0.003, 0.023, 0.072, 0.083);
  lensRing(prop, recess, 0.028, 0.004, 0.023, 0.072, 0.085);
  lensRing(prop, optics, 0.025, 0.003, 0.023, 0.072, 0.087);

  box(prop, seam, 0.024, 0.035, 0.006, -0.085, 0.131, 0.059, 0.004);
  box(prop, recess, 0.015, 0.023, 0.005, -0.085, 0.132, 0.063, 0.003);
  box(prop, trim, 0.029, 0.05, 0.01, -0.048, 0.143, 0.051, 0.006);
  const flashFace = surface(0xe6e0d3, 0.3);
  flashFace.emissive.setHex(0xffecd3);
  flashFace.emissiveIntensity = 0;
  box(prop, flashFace, 0.023, 0.042, 0.007, -0.048, 0.143, 0.057, 0.004);
  const flash = new THREE.PointLight(0xffecd3, 0, 0.7);
  flash.position.set(-0.048, 0.143, 0.085);
  prop.add(flash);
  prop.userData.setFlash = (amount) => {
    flashFace.emissiveIntensity = amount * 3;
    flash.intensity = amount * 0.42;
  };
  for (const y of [0.15, 0.138]) lensRing(prop, recess, 0.0045, 0.003, 0.001, y, 0.054);
  lensRing(prop, seam, 0.014, 0.004, -0.081, 0.084, 0.068);
  lensRing(prop, lip, 0.012, 0.005, -0.081, 0.084, 0.071);
  return prop;
}

export function compactCamera(parent) {
  const prop = group(parent, 'suan-somdet', 0.261, -0.025, 0.1);
  const shell = surface(0x414749, 0.46, 0.44);
  const satin = surface(0x9c9c92, 0.34, 0.66);
  const polymer = surface(0x262724, 0.82);
  const recess = surface(0x121515, 0.64);
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x131c20, roughness: 0.22, clearcoat: 0.78, clearcoatRoughness: 0.2
  });
  box(prop, polymer, 0.165, 0.006, 0.047, 0, 0.003, 0, 0.003);
  box(prop, shell, 0.181, 0.111, 0.056, 0, 0.058, 0, 0.01);
  box(prop, satin, 0.176, 0.011, 0.053, 0, 0.109, 0, 0.004);
  box(prop, polymer, 0.027, 0.096, 0.012, 0.074, 0.059, -0.026, 0.009);
  lensRing(prop, satin, 0.038, 0.009, -0.021, 0.057, -0.029);
  lensRing(prop, recess, 0.033, 0.008, -0.021, 0.057, -0.035);
  lensRing(prop, shell, 0.028, 0.006, -0.021, 0.057, -0.04);
  lensRing(prop, glass, 0.021, 0.002, -0.021, 0.057, -0.044);
  box(prop, recess, 0.034, 0.017, 0.003, 0.052, 0.093, -0.029, 0.003);
  box(prop, satin, 0.027, 0.012, 0.001, 0.052, 0.093, -0.031, 0.002);
  cylinder(prop, shell, 0.014, 0.014, 0.007, 0.051, 0.117, -0.004);
  cylinder(prop, satin, 0.01, 0.011, 0.003, 0.051, 0.122, -0.004);
  box(prop, polymer, 0.015, 0.0025, 0.008, 0.017, 0.115, -0.004, 0.002);

  const screen = COMPACT_LCD;
  box(prop, recess, screen.width + 0.010, screen.height + 0.010, 0.005, screen.x, screen.y, 0.028, 0.003);
  box(prop, glass, screen.width, screen.height, 0.002, screen.x, screen.y, 0.030, 0.001);
  lensRing(prop, satin, 0.013, 0.004, 0.066, 0.050, 0.030);
  lensRing(prop, polymer, 0.0108, 0.003, 0.066, 0.050, 0.032);
  lensRing(prop, shell, 0.0051, 0.003, 0.066, 0.050, 0.034);
  for (const y of [0.027, 0.074, 0.089]) {
    box(prop, polymer, 0.018, 0.007, 0.003, 0.066, y, 0.030, 0.003);
  }
  for (const x of [-0.061, -0.055, -0.049]) {
    box(prop, recess, 0.002, 0.002, 0.001, x, 0.015, 0.028, 0.001);
  }
  return prop;
}
