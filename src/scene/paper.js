import * as THREE from 'three';
import { memoryFont } from '../typography.js';
import { INSTANT_SLOT } from './dimensions.js';
import { box, mesh, surface } from './props.js';

export function imageTexture(url) {
  return new THREE.TextureLoader().loadAsync(url).then((texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
}

export function paperInk(message, width, length, fontSize = 34, centered = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = Math.round(canvas.width * length / width);
  const context = canvas.getContext('2d');
  context.fillStyle = '#e4d9c3';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#483c36';
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  context.font = `${fontSize}px ${memoryFont}`;
  const lines = [];
  for (const paragraph of message.split('\n')) {
    let line = '';
    const words = segmenter ? Array.from(segmenter.segment(paragraph), ({ segment }) => segment) : Array.from(paragraph);
    for (const segment of words) {
      if (context.measureText(line + segment).width > 670 && line) {
        lines.push(line.trim());
        line = '';
      }
      line += segment;
    }
    lines.push(line.trim());
  }
  const lineHeight = centered
    ? Math.min(Math.round(fontSize * 1.44), (canvas.height - 98) / lines.length)
    : Math.round(fontSize * 1.44);
  if (centered) {
    context.font = `${Math.min(fontSize, lineHeight / 1.44)}px ${memoryFont}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
  }
  const top = centered ? (canvas.height - (lines.length - 1) * lineHeight) / 2 : 77;
  lines.forEach((line, index) => context.fillText(line, centered ? 384 : 49, top + index * lineHeight, 670));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function addPaper(parent, part, width, length) {
  const paper = new THREE.Group();
  paper.userData.memoryPart = part;
  parent.add(paper);
  box(paper, surface(0xe1d5be, 0.85), width, 0.0019, length, 0, 0, 0, 0.001);
  return paper;
}

export function face(paper, width, length, map, back = false) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.81, polygonOffset: true,
    polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const side = mesh(paper, new THREE.PlaneGeometry(width, length), material, 0, back ? -0.00115 : 0.00115, 0, false);
  side.rotateX(back ? Math.PI / 2 : -Math.PI / 2);
  if (back) side.rotateZ(Math.PI);
  return side;
}

function remove(paper) {
  paper.removeFromParent();
  paper.traverse((child) => {
    if (!child.isMesh) return;
    child.material.map?.dispose();
    child.material.dispose();
    child.geometry.dispose();
  });
}

export function createInstantPhoto() {
  let printedPhoto;
  const { x, y, z } = INSTANT_SLOT;

  return async function showInstantPhoto(view, content, labels) {
    if (!printedPhoto) {
      const map = await imageTexture(view.url(content.photo));
      if (view.signal.aborted) {
        map.dispose();
        return;
      }
      const camera = view.prop('polaroid');
      const aspect = map.image.width / map.image.height;
      const length = Math.min(0.142, (INSTANT_SLOT.width - 0.009) / aspect);
      const width = length * aspect;
      const paper = new THREE.Group();
      paper.userData.memoryPart = 'inspect';
      paper.rotation.set(Math.PI / 2, 0, 0, 'YXZ');
      paper.position.set(x, y - length / 2, z);
      camera.add(paper);
      const geometry = new THREE.PlaneGeometry(width, length);
      mesh(paper, geometry,
        new THREE.MeshBasicMaterial({ map, toneMapped: false }),
        0, 0, 0, false).rotateX(-Math.PI / 2);
      const back = paperInk(content.message ?? '', width, length, 45, true);
      const reverseFace = mesh(paper, geometry.clone(),
        new THREE.MeshBasicMaterial({ map: back, toneMapped: false }), 0, 0, 0, false);
      reverseFace.rotateX(Math.PI / 2);
      reverseFace.rotateZ(Math.PI);
      view.cleanup(() => {
        camera.userData.setFlash(0);
        if (printedPhoto !== paper) remove(paper);
      });
      view.effect(true);
      if (!view.reduceMotion) {
        const flashed = await view.animate(320, (progress) => {
          camera.userData.setFlash(Math.sin(Math.PI * progress));
        });
        camera.userData.setFlash(0);
        if (!flashed) return;
      }
      const ejected = await view.animate(1170, (progress) => {
        paper.position.y = y + (progress - 0.5) * length + 0.001 * progress;
      });
      if (!ejected) return;

      printedPhoto = paper;
    }

    const photo = printedPhoto;
    const position = photo.position.clone();
    const tilt = photo.rotation.x;
    view.cleanup(() => {
      photo.position.set(0.058, 0.0015, 0.192);
      photo.rotation.set(0, -0.14, 0);
    });
    const readingPosition = new THREE.Vector3(0.075, 0.19, 0.175);
    const shown = await view.animate(750, (progress) => {
      photo.position.lerpVectors(position, readingPosition, progress);
      photo.rotation.x = THREE.MathUtils.lerp(tilt, Math.PI / 2, progress);
      photo.rotation.y = THREE.MathUtils.lerp(-0.14, 0.05, progress);
    });
    if (!shown || view.signal.aborted) return;

    const message = document.createElement('p');
    message.className = 'visually-hidden';
    message.setAttribute('role', 'status');
    view.panel.append(message);
    let reversed = false;
    const flip = view.bindPart('inspect', labels.reverse, async () => {
      if (flip.disabled) return;
      flip.disabled = true;
      const from = photo.rotation.y;
      const to = reversed ? 0.05 : Math.PI + 0.05;
      if (!await view.animate(480, (progress) => { photo.rotation.y = THREE.MathUtils.lerp(from, to, progress); })) return;
      reversed = !reversed;
      flip.setAttribute('aria-pressed', String(reversed));
      message.textContent = reversed ? content.message : '';
      if (reversed) view.complete('reverse');
      flip.disabled = false;
    }, true);
    flip.setAttribute('aria-pressed', 'false');
    view.bindPart('put-photo-down', labels.closePhoto, () => view.exit(), true);
  };
}
