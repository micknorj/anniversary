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

export function paperInk(message, width, length, fontSize = 34) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = Math.round(canvas.width * length / width);
  const context = canvas.getContext('2d');
  context.fillStyle = '#e4d9c3';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#483c36';
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  context.font = `${fontSize}px ${memoryFont}`;
  let y = 77;
  for (const paragraph of message.split('\n')) {
    let line = '';
    const words = segmenter ? Array.from(segmenter.segment(paragraph), ({ segment }) => segment) : Array.from(paragraph);
    for (const segment of words) {
      if (context.measureText(line + segment).width > 670 && line) {
        context.fillText(line.trim(), 49, y, 670);
        line = '';
        y += Math.round(fontSize * 1.44);
      }
      line += segment;
    }
    context.fillText(line.trim(), 49, y, 670);
    y += Math.round(fontSize * 1.44);
  }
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
  let slotHeight;

  function place(progress) {
    printedPhoto.position.set(THREE.MathUtils.lerp(x, 0.058, progress),
      THREE.MathUtils.lerp(slotHeight, 0.0015, progress) + 0.09 * Math.sin(Math.PI * progress),
      THREE.MathUtils.lerp(z, 0.192, progress));
    printedPhoto.rotation.x = (1 - progress) * Math.PI / 2;
    printedPhoto.rotation.y = -0.14 * progress;
  }

  return async function showInstantPhoto(view, content, openReader) {
    if (!printedPhoto) {
      const map = await imageTexture(view.url(content.photo));
      if (view.signal.aborted) {
        map.dispose();
        return;
      }
      const camera = view.prop('polaroid');
      const aspect = map.image.width / map.image.height;
      const length = Math.min(0.142, (INSTANT_SLOT.width - 0.009) / aspect);
      slotHeight = y + length / 2 + 0.001;
      const paper = new THREE.Group();
      paper.userData.memoryPart = 'inspect';
      paper.rotation.set(Math.PI / 2, 0, 0, 'YXZ');
      paper.position.set(x, y - length / 2, z);
      camera.add(paper);
      mesh(paper, new THREE.PlaneGeometry(length * aspect, length),
        new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide }),
        0, 0, 0, false).rotateX(-Math.PI / 2);
      view.cleanup(() => {
        camera.userData.setFlash(0);
        if (printedPhoto !== paper) {
          remove(paper);
          return;
        }
        place(1);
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
      if (!await view.wait(1700)) return;
    }

    if (!view.signal.aborted) {
      openReader(() => printedPhoto.rotation.x === 0 ? Promise.resolve(true) : view.animate(650, place));
    }
  };
}
