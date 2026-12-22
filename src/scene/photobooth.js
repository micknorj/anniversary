import * as THREE from 'three';
import { addPaper, face, paperInk } from './paper.js';
import { box, surface } from './props.js';
import { createDollModel, dollPlacement } from './doll.js';

export const paperPlacement = Object.freeze({
  origin: [0.63, 0, -0.244],
  strip: { x: -0.053, from: 0.032, to: 0.169, width: 0.054, depth: 0.145 },
  note: { x: 0.041, from: 0.028, to: 0.213, width: 0.116, depth: 0.097 }
});

export function makePhotoboothSet(parent) {
  const papers = new THREE.Group();
  papers.name = 'photobooth';
  papers.position.set(...paperPlacement.origin);
  parent.add(papers);

  const doll = createDollModel();
  doll.name = 'photobooth-decoration';
  doll.position.copy(papers.position).add(new THREE.Vector3(...dollPlacement.position));
  doll.rotation.y = dollPlacement.rotation;
  doll.scale.setScalar(dollPlacement.scale);
  parent.add(doll);

  const { strip, note } = paperPlacement;
  const photo = new THREE.Group();
  photo.userData.memoryPart = 'strip';
  papers.add(photo);
  const photoWidth = strip.width - 0.002;
  const photoDepth = strip.depth - 0.002;
  const photoFace = face(photo, photoWidth, photoDepth, null);
  photoFace.material.color.setHex(0xe1d5be);
  const folded = addPaper(papers, 'note', note.width, note.depth);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.0011, -note.depth / 2);
  folded.add(hinge);
  box(hinge, surface(0xdbcbad, 0.96), note.width, 0.0015, note.depth, 0, 0.001, note.depth / 2, 0.0006);
  box(hinge, surface(0xbba78a, 0.94), note.width, 0.002, 0.0014, 0, 0, 0, 0.0005);
  const insideTop = face(hinge, note.width - 0.001, note.depth - 0.001, null, true);
  insideTop.name = 'note-inside-top';
  insideTop.position.set(0, 0.00015, note.depth / 2);
  insideTop.rotateZ(-Math.PI);
  const insideBottom = face(folded, note.width - 0.001, note.depth - 0.001, null);
  insideBottom.name = 'note-inside-bottom';

  // Each inner surface shows its half of the same printed sheet.
  const inside = [insideBottom, insideTop];
  inside.forEach((side, half) => {
    const uv = side.geometry.attributes.uv;
    for (let vertex = 0; vertex < uv.count; vertex++) {
      uv.setY(vertex, (uv.getY(vertex) + half) / 2);
    }
  });
  const items = { strip: photo, note: folded };

  function slide(part, progress) {
    const { x, from, to } = paperPlacement[part];
    items[part].position.set(x, 0.00135, THREE.MathUtils.lerp(from, to, progress));
  }

  slide('strip', 0);
  slide('note', 0);
  return {
    papers, doll, items, slide,
    setPhoto(map) {
      const aspect = map.image.width / map.image.height;
      const height = Math.min(photoDepth, photoWidth / aspect);
      photoFace.scale.set(height * aspect / photoWidth, height / photoDepth, 1);
      photoFace.material.color.setHex(0xffffff);
      photoFace.material.map = map;
      photoFace.material.needsUpdate = true;
    },
    setNarrative(text) {
      const map = paperInk(text, note.width, note.depth * 2, 48);
      for (const side of inside) {
        side.material.map = map;
        side.material.needsUpdate = true;
      }
    },
    unfold(progress) {
      hinge.rotation.x = -Math.PI * progress;
    },
    subject(part) {
      const point = items[part].getWorldPosition(new THREE.Vector3());
      if (part === 'note') point.z -= note.depth / 2;
      return point;
    }
  };
}
