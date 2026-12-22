import * as THREE from 'three';
import { memoryFont } from '../typography.js';
import { box, cylinder, mesh, surface } from './props.js';

export function miniatureProjector(scene) {
  const prop = new THREE.Group();
  prop.name = 'projector';
  prop.position.set(0.825, 0, -0.385);
  prop.rotation.y = 0.62;
  scene.add(prop);

  const shell = surface(0x716556, 0.51, 0.28);
  const inset = surface(0x242420, 0.75);
  const metal = surface(0xa08d72, 0.32, 0.67);
  box(prop, inset, 0.148, 0.008, 0.104, 0, 0.004, 0, 0.004);
  box(prop, shell, 0.159, 0.061, 0.112, 0, 0.035, 0, 0.008);
  box(prop, inset, 0.146, 0.042, 0.006, 0, 0.035, -0.055, 0.004);
  for (const x of [-0.062, -0.055, -0.048, -0.041, -0.034, -0.027, -0.020]) {
    box(prop, inset, 0.003, 0.002, 0.040, x, 0.066, 0.008, 0.001);
  }
  for (const y of [0.021, 0.028, 0.035, 0.042, 0.049]) {
    box(prop, inset, 0.002, 0.002, 0.043, 0.078, y, 0.014, 0.001);
  }
  const lens = new THREE.Group();
  lens.position.set(0.035, 0.036, -0.057);
  lens.rotation.x = 0.32;
  prop.add(lens);
  cylinder(lens, metal, 0.023, 0.023, 0.009, 0, 0, -0.002).rotateX(Math.PI / 2);
  cylinder(lens, inset, 0.019, 0.019, 0.006, 0, 0, -0.007).rotateX(Math.PI / 2);
  const optics = new THREE.MeshPhysicalMaterial({
    color: 0x102020, roughness: 0.22, clearcoat: 0.8, emissive: 0xcfe3fd, emissiveIntensity: 0
  });
  cylinder(lens, optics, 0.015, 0.015, 0.003, 0, 0, -0.011).rotateX(Math.PI / 2);
  cylinder(prop, inset, 0.010, 0.010, 0.004, 0.051, 0.068, 0.021);
  const status = new THREE.MeshStandardMaterial({ color: 0x635541, emissive: 0xf4bd74, emissiveIntensity: 0 });
  cylinder(prop, status, 0.0027, 0.0027, 0.002, 0.064, 0.067, -0.019);
  prop.visible = false;
  return {
    prop,
    origin() {
      return lens.localToWorld(new THREE.Vector3(0, 0, -0.013));
    },
    power(on) {
      optics.emissiveIntensity = on ? 1.35 : 0;
      status.emissiveIntensity = on ? 1.75 : 0;
    }
  };
}

function paperSurface(base, width = 256, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = base;
  context.fillRect(0, 0, width, height);
  for (let i = 0; i < 1500; i++) {
    const x = (i * 83.298) % width;
    const y = (i * i * 0.163) % height;
    context.fillStyle = i % 3 ? 'rgba(140,112,86,0.075)' : 'rgba(255,255,255,0.18)';
    context.fillRect(x, y, 1 + i % 4, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.96, side: THREE.DoubleSide });
}

function triangle(parent, material, points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(
    points.flatMap(([x, , z]) => [(x + 0.12) / 0.24, (z + 0.075) / 0.18]), 2
  ));
  geometry.computeVertexNormals();
  return mesh(parent, geometry, material, 0, 0, 0, false);
}

export async function dropEnvelope({ object, shadow }, clock, reduced, render, onImpact) {
  const height = object.position.y;
  const tilt = object.rotation.x;
  const roll = object.rotation.z;
  const opacity = shadow.material.opacity;
  const size = shadow.scale.clone();
  const dropHeight = 0.84;
  const duration = 1000 * Math.sqrt(2 * dropHeight / 7);
  object.visible = true;
  shadow.visible = true;
  await clock.tween(reduced ? 0 : duration, (progress) => {
    const aboveDesk = dropHeight * (1 - progress * progress);
    object.position.y = height + aboveDesk;
    shadow.material.opacity = opacity / (1 + aboveDesk * 9);
    shadow.scale.copy(size).multiplyScalar(1 + aboveDesk * 0.8);
    render(true);
  });
  onImpact();
  await clock.tween(reduced ? 0 : 285, (progress) => {
    const bounce = Math.sin(Math.PI * progress) * (1 - progress);
    object.position.y = height + 0.016 * bounce;
    object.rotation.x = tilt + 0.085 * bounce * Math.cos(2 * Math.PI * progress);
    object.rotation.z = roll - 0.045 * bounce;
    shadow.material.opacity = opacity * (1 - 0.26 * bounce);
    render(true);
  });
  object.position.y = height;
  object.rotation.x = tilt;
  object.rotation.z = roll;
  shadow.material.opacity = opacity;
  shadow.scale.copy(size);
  render();
}

export async function fadeInProjector({ object, shadow }, clock, reduced) {
  if (object.visible) return;
  const opacity = shadow.material.opacity;
  const meshes = [];
  const materials = new Set();
  object.traverse((child) => {
    if (!child.isMesh) return;
    if (child.castShadow) meshes.push(child);
    materials.add(child.material);
  });
  for (const material of materials) {
    material.opacity = 0;
    material.transparent = true;
    material.needsUpdate = true;
  }
  for (const mesh of meshes) mesh.castShadow = false;
  shadow.material.opacity = 0;
  object.visible = shadow.visible = true;
  await clock.tween(reduced ? 0 : 1250, (progress) => {
    const amount = THREE.MathUtils.smoothstep(progress, 0.18, 1);
    for (const material of materials) material.opacity = amount;
    shadow.material.opacity = opacity * amount;
  });
  for (const material of materials) {
    material.transparent = false;
    material.needsUpdate = true;
  }
  for (const mesh of meshes) mesh.castShadow = true;
}

export function anniversaryEnvelope(scene) {
  const prop = new THREE.Group();
  prop.name = 'letter';
  prop.position.set(0.076, 0, 0.183);
  prop.rotation.y = -0.14;
  scene.add(prop);
  const envelope = paperSurface('#aa8a69');
  const fold = paperSurface('#b99b7a');
  const sheet = paperSurface('#e2d7bd');
  const pocket = new THREE.Group();
  pocket.name = 'envelope-pocket';
  pocket.rotation.y = Math.PI;
  prop.add(pocket);
  box(pocket, envelope, 0.237, 0.004, 0.143, 0, 0.002, 0, 0.002);
  // The two corner folds leave a V-shaped opening where the sheet is visible.
  const leftMouth = [-0.116, 0.010, -0.07];
  const rightMouth = [0.116, 0.010, -0.07];
  const leftBack = [-0.116, 0.010, 0.07];
  const rightBack = [0.116, 0.010, 0.07];
  const notch = [0, 0.010, -0.025];
  triangle(pocket, envelope, [leftBack, rightBack, notch]);
  triangle(pocket, fold, [leftMouth, leftBack, notch]).name = 'envelope-left-fold';
  triangle(pocket, fold, [rightMouth, notch, rightBack]).name = 'envelope-right-fold';
  const flap = new THREE.Group();
  flap.name = 'envelope-flap';
  flap.position.set(0, 0.0115, -0.07);
  pocket.add(flap);
  const flapTip = 0.096;
  triangle(flap, fold, [[-0.116, 0, 0], [0.116, 0, 0], [0, 0, flapTip]]);
  const seal = surface(0x67342d, 0.72);
  cylinder(flap, seal, 0.014, 0.014, 0.0025, 0, 0.001, flapTip - 0.002).name = 'envelope-seal';

  const paper = new THREE.Group();
  paper.name = 'anniversary-sheet';
  const pocketHeight = 0.0058;
  const tuckedPosition = 0.012;
  paper.position.set(0, pocketHeight, tuckedPosition);
  prop.add(paper);
  box(paper, sheet, 0.184, 0.0015, 0.078, 0, 0, 0, 0.001);
  const hinge = new THREE.Group();
  const foldClearance = 0.0019;
  hinge.position.set(0, foldClearance, 0.039);
  hinge.rotation.x = -Math.PI;
  paper.add(hinge);
  box(hinge, sheet, 0.184, 0.0015, 0.078, 0, 0, 0.039, 0.001);
  box(paper, surface(0xc7b597), 0.181, 0.0008, 0.0011, 0, 0.00085, 0.0385, 0.0003);
  prop.visible = false;
  return {
    prop,
    write(text) {
      const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
      const pageWidth = 1024;
      const pageHeight = 427;
      const margin = 52;
      const lineWidth = pageWidth - 2 * margin;
      const pages = [0, 1].map(() => paperSurface('#e2d7bd', pageWidth, pageHeight));
      const measure = pages[0].map.image.getContext('2d');
      const paragraphs = text.split('\n').map((paragraph) => [...segmenter.segment(paragraph)]);
      let fontSize = 52;
      let lines;
      let rowsPerPage;
      do {
        measure.font = `${fontSize}px ${memoryFont}`;
        rowsPerPage = 1 + Math.floor((pageHeight - 2 * margin - fontSize) / (fontSize * 1.42));
        lines = [];
        for (const paragraph of paragraphs) {
          let line = '';
          for (const { segment } of paragraph) {
            if (line.trim() && measure.measureText(line + segment).width > lineWidth) {
              lines.push(line.trim());
              line = '';
            }
            line += segment;
          }
          lines.push(line.trim());
        }
        if (lines.length <= 2 * rowsPerPage || fontSize <= 12) break;
        fontSize -= 2;
      } while (true);

      pages.forEach((ink, index) => {
        ink.side = THREE.FrontSide;
        ink.map.anisotropy = 8;
        const context = ink.map.image.getContext('2d');
        context.font = `${fontSize}px ${memoryFont}`;
        context.fillStyle = '#36291f';
        lines.slice(index * rowsPerPage, (index + 1) * rowsPerPage).forEach((line, row) => {
          context.fillText(line, margin, margin + fontSize + row * fontSize * 1.42, lineWidth);
        });
      });
      const printedFace = new THREE.PlaneGeometry(0.180, 0.075);
      mesh(paper, printedFace, pages[0], 0, 0.00085, 0, false).rotateX(-Math.PI / 2);
      mesh(hinge, printedFace, pages[1], 0, 0.00085, 0.039, false).rotateX(-Math.PI / 2);
    },
    openFlap(progress) {
      flap.rotation.x = -Math.PI * progress;
      const lower = THREE.MathUtils.smoothstep(progress, 0.65, 1);
      flap.position.y = THREE.MathUtils.lerp(0.0115, 0.0043, lower);
    },
    slide(progress) {
      const advance = THREE.MathUtils.smoothstep(progress, 0, 0.84);
      const settle = THREE.MathUtils.smoothstep(progress, 0.8, 1);
      paper.position.z = THREE.MathUtils.lerp(tuckedPosition, 0.216, advance);
      paper.position.y = THREE.MathUtils.lerp(pocketHeight, 0.003, settle);
    },
    unfold(progress) {
      hinge.rotation.x = THREE.MathUtils.lerp(-Math.PI, 0, progress);
      hinge.position.y = foldClearance * (1 - progress);
    },
    subject() {
      return paper.localToWorld(new THREE.Vector3(0, 0.00085, 0.039));
    }
  };
}
