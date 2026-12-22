import * as THREE from 'three';
import { memoryFont } from '../typography.js';
import { mesh, surface } from './props.js';
import { paperInk } from './paper.js';

const labelWidth = 0.124;
const labelHeight = 0.111;
const front = new THREE.Vector3(0, 0.099, 0.061);
const rest = new THREE.Vector3(0.165, 0.0012, 0.042);
const faceTilt = Math.atan2(0.018, 0.185);

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeBox(prop) {
  const print = paint(256, 256, (context) => {
    context.fillStyle = '#dcc59f';
    context.fillRect(0, 0, 256, 256);
    context.fillStyle = '#944b42';
    for (let x = 11; x < 256; x += 47) context.fillRect(x, 0, 24, 256);
    for (let y = 0; y < 256; y++) {
      context.fillStyle = y % 3 === 0 ? '#bca58319' : '#eee0bb13';
      context.fillRect(0, y, 256, 1);
    }
    context.fillStyle = '#842f294d';
    context.fillRect(0, 233, 256, 3);
  });
  const cardboard = new THREE.MeshStandardMaterial({ map: print, roughness: 0.93, side: THREE.DoubleSide });
  const kraft = new THREE.MeshStandardMaterial({ color: 0xbba479, roughness: 0.96, side: THREE.DoubleSide });
  const cut = surface(0xdcc6a4, 0.89);
  const points = (width, depth, y) => [
    [-width, y, depth], [width, y, depth], [width, y, -depth], [-width, y, -depth]
  ];
  const base = points(0.066, 0.050, 0.003);
  const rim = points(0.085, 0.068, 0.188);
  const insideBase = points(0.063, 0.047, 0.005);
  const insideRim = points(0.082, 0.065, 0.188);
  const positions = [], uv = [], indices = [];
  const geometry = new THREE.BufferGeometry();
  function quad(a, b, c, d, material) {
    const index = positions.length / 3;
    geometry.addGroup(indices.length, 6, material);
    positions.push(...a, ...b, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(index, index + 1, index + 2, index, index + 2, index + 3);
  }
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(base[i], base[j], rim[j], rim[i], 0);
    quad(insideBase[j], insideBase[i], insideRim[i], insideRim[j], 1);
    quad(insideRim[i], rim[i], rim[j], insideRim[j], 2);
  }
  quad(...insideBase, 1);
  // Batch matching cardboard surfaces into three groups.
  const groups = geometry.groups;
  const sorted = [];
  geometry.clearGroups();
  for (const material of [0, 1, 2]) {
    const start = sorted.length;
    for (const group of groups.filter((group) => group.materialIndex === material)) {
      sorted.push(...indices.slice(group.start, group.start + group.count));
    }
    geometry.addGroup(start, sorted.length - start, material);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(sorted);
  geometry.computeVertexNormals();
  mesh(prop, geometry, [cardboard, kraft, cut], 0, 0, 0);

  let seed = 5249;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const kernels = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), surface(0xffffff, 0.96), 144);
  const lobe = new THREE.Object3D();
  for (let i = 0; i < 48; i++) {
    const x = ((i % 8 + 0.5) / 8 - 0.5) * 0.145 + (random() - 0.5) * 0.010;
    const z = ((Math.floor(i / 8) + 0.5) / 6 - 0.5) * 0.113 + (random() - 0.5) * 0.009;
    const y = 0.186 + 0.019 * (1 - Math.min(1, Math.hypot(x / 0.079, z / 0.065))) + random() * 0.006;
    const color = new THREE.Color().setHSL(0.100 + random() * 0.025, 0.38 + random() * 0.23, 0.76 + random() * 0.14);
    for (let j = 0; j < 3; j++) {
      const angle = j * 2.094 + i * 1.8;
      lobe.position.set(x + 0.0045 * Math.cos(angle), y - random() * 0.006, z + 0.0045 * Math.sin(angle));
      lobe.scale.set(0.007 + random() * 0.004, 0.005 + random() * 0.005, 0.007 + random() * 0.004);
      lobe.rotation.set(random() * 3, angle, random() * 3);
      lobe.updateMatrix();
      kernels.setMatrixAt(i * 3 + j, lobe.matrix);
      kernels.setColorAt(i * 3 + j, color);
    }
  }
  kernels.name = 'static-popcorn';
  kernels.castShadow = true;
  kernels.raycast = () => {};
  prop.add(kernels);
}

export function makePopcorn(parent) {
  const prop = new THREE.Group();
  prop.name = 'cinema';
  prop.position.set(0.662, 0, 0.258);
  prop.rotation.y = -0.12;
  parent.add(prop);
  makeBox(prop);

  const photo = new THREE.Group();
  photo.name = 'popcorn-photo';
  photo.position.copy(front).z -= 0.0010;
  photo.rotation.x = faceTilt;
  photo.visible = false;
  prop.add(photo);
  const mount = mesh(photo, new THREE.PlaneGeometry(1, 1), surface(0xd8c6a8, 0.9), 0, 0, 0, false);
  const placeholder = paint(512, 424, (context) => {
    context.fillStyle = '#493a34';
    context.fillRect(0, 0, 512, 424);
    context.strokeStyle = '#9d8068';
    context.lineWidth = 3;
    context.strokeRect(34, 32, 444, 360);
    context.fillStyle = '#f0dfbe';
    context.font = `36px ${memoryFont}`;
    context.textAlign = 'center';
    context.fillText('รูปตัวอย่าง', 256, 225);
  });
  const picture = mesh(photo, new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({ map: placeholder, roughness: 0.87 }), 0, 0, 0.0003, false);

  const label = new THREE.Group();
  label.name = 'popcorn-label';
  label.position.copy(front);
  label.rotation.x = faceTilt;
  prop.add(label);
  const outer = paint(512, 457, (context) => {
    context.fillStyle = '#e7d7b7';
    context.fillRect(0, 0, 512, 457);
    context.strokeStyle = '#9b5b493b';
    context.lineWidth = 3;
    context.strokeRect(28, 25, 456, 407);
  });
  const reverse = surface(0xe4d9c3, 0.91);
  reverse.side = THREE.BackSide;
  const paper = new THREE.PlaneGeometry(labelWidth, labelHeight, 16, 8);
  const backPaper = paper.clone();
  // The back is read from the opposite side and must not mirror the printed text.
  const backUv = backPaper.attributes.uv;
  for (let i = 0; i < backUv.count; i++) backUv.setX(i, 1 - backUv.getX(i));
  const labelFront = mesh(label, paper, new THREE.MeshStandardMaterial({ map: outer, roughness: 0.93 }), 0, 0, 0.00028, false);
  labelFront.userData.memoryPart = 'label-surface';
  const labelBack = mesh(label, backPaper, reverse, 0, 0, -0.00028, false);
  const corner = mesh(label, new THREE.PlaneGeometry(0.046, 0.048),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }), 0.044, 0.038, 0.009, false);
  corner.userData.memoryPart = 'peel';
  const flat = paper.attributes.position.array.slice();
  let printed;
  const size = new THREE.Vector2();

  function fitPhoto(aspect) {
    const height = Math.min(labelHeight, labelWidth / aspect);
    size.set(height * aspect, height);
    mount.scale.set(size.x, size.y, 1);
    picture.scale.set(size.x / 1.1, size.y / 1.1, 1);
    for (const side of [labelFront, labelBack]) side.scale.set(size.x / labelWidth, size.y / labelHeight, 1);
    corner.position.x = size.x / 2 - 0.014;
    corner.position.y = size.y / 2 - 0.014;
  }
  fitPhoto(512 / 424);

  function deform(amount, cornerLift) {
    const positions = paper.attributes.position;
    const back = backPaper.attributes.position;
    const radius = 0.019;
    for (let i = 0; i < positions.count; i++) {
      const x = flat[i * 3];
      const y = flat[i * 3 + 1];
      const raised = Math.max(0, x - labelWidth / 2 + amount * labelWidth + cornerLift * (0.5 + y / labelHeight) ** 4);
      const bend = Math.min(raised / radius, 2.25);
      const end = Math.max(0, raised - radius * 2.25);
      const rolledX = x - raised + radius * Math.sin(bend) + end * Math.cos(bend);
      const rolledZ = radius * (1 - Math.cos(bend)) + end * Math.sin(bend);
      positions.setXYZ(i, rolledX, y, rolledZ);
      back.setXYZ(i, rolledX, y, rolledZ);
    }
    for (const side of [paper, backPaper]) {
      side.attributes.position.needsUpdate = true;
      side.computeVertexNormals();
      side.computeBoundingSphere();
    }
  }
  deform(0, 0.015);

  return {
    prop,
    setPhoto(map) {
      fitPhoto(map.image.width / map.image.height);
      picture.material.map = map;
      picture.material.needsUpdate = true;
      placeholder.dispose();
    },
    setMessage(message) {
      printed = paperInk(message, size.x, size.y, 42);
    },
    peel(progress) {
      photo.visible = progress > 0;
      deform(progress, 0.015 * (1 - progress));
    },
    settle(progress) {
      corner.visible = false;
      deform(1 - progress, 0);
      label.position.lerpVectors(front, rest, progress);
      label.position.y += 0.038 * Math.sin(Math.PI * progress);
      label.rotation.x = THREE.MathUtils.lerp(faceTilt, -Math.PI / 2, progress);
      if (progress === 1) {
        labelFront.userData.memoryPart = 'read-label';
        label.userData.memoryPart = 'read-label';
      }
    },
    flip(progress) {
      if (!reverse.map) {
        reverse.map = printed;
        reverse.color.setHex(0xffffff);
        reverse.needsUpdate = true;
      }
      label.position.y = rest.y + 0.067 * Math.sin(Math.PI * progress);
      label.rotation.z = THREE.MathUtils.lerp(0, Math.PI, progress);
      label.rotation.order = 'ZXY';
    },
    labelPosition: () => label.getWorldPosition(new THREE.Vector3())
  };
}
