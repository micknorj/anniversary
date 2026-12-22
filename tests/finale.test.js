import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, FrontSide, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { containVideo } from '../src/media.js';
import { createCameraMotion } from '../src/scene/camera.js';
import { RAIN_WINDOW, ROOM_WALL_Z } from '../src/scene/dimensions.js';
import { anniversaryEnvelope, dropEnvelope, fadeInProjector, miniatureProjector } from '../src/scene/final-props.js';
import { projectionFraming } from '../src/scene/projection.js';
import { buildRainyRoom } from '../src/scene/rainy-room.js';
import { memoryActions, Story } from '../src/story.js';

test('the sheet is inside the envelope and its corner folds cover the sheet during extraction', (t) => {
  const originalDocument = globalThis.document;
  globalThis.document = { createElement() {
    const lines = [];
    const context = {
      fillRect() {}, fillText: (text) => lines.push(text), measureText: (text) => ({ width: text.length * 24 })
    };
    return { lines, getContext: () => context };
  } };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const letter = anniversaryEnvelope(new Scene());
  const flap = letter.prop.getObjectByName('envelope-flap');
  const seal = flap.getObjectByName('envelope-seal');
  const sheet = letter.prop.getObjectByName('anniversary-sheet');
  const hinge = sheet.children[1];
  const pocket = letter.prop.getObjectByName('envelope-pocket');
  const localPosition = (object) => letter.prop.worldToLocal(object.getWorldPosition(new Vector3()));
  function topHit(x, z) {
    const origin = letter.prop.localToWorld(new Vector3(x, 1, z));
    letter.prop.updateWorldMatrix(true, true);
    return new Raycaster(origin, new Vector3(0, -1, 0)).intersectObject(letter.prop, true)[0]?.object;
  }
  const mouthZ = localPosition(flap).z;
  assert.ok(mouthZ > 0);
  assert.ok(Math.abs(seal.position.z - 0.096) <= 0.0021);
  letter.write('ข้อความบนกระดาษ');
  const [foldedPaper, lowerInk] = hinge.children;
  const upperInk = sheet.children.at(-1);
  assert.equal(hinge.children.length, 2);
  assert.equal(upperInk.material.side, FrontSide);
  assert.equal(lowerInk.material.side, FrontSide);
  assert.deepEqual(upperInk.material.map.image.lines, ['ข้อความบนกระดาษ']);
  const tucked = sheet.position.clone();
  assert.equal(sheet.visible, true);
  assert.equal(topHit(0, 0.047).parent, flap);
  letter.openFlap(1);
  assert.equal(flap.rotation.x, -Math.PI);
  assert.ok(sheet.position.equals(tucked));
  assert.equal(topHit(0, 0.047), foldedPaper);
  assert.equal(topHit(-0.08, 0.047).parent, pocket);

  letter.slide(0);
  assert.ok(sheet.position.equals(tucked));
  assert.ok(sheet.position.z + 0.039 < mouthZ);
  letter.slide(0.36);
  assert.ok(sheet.position.z - 0.039 < mouthZ && sheet.position.z + 0.039 > mouthZ);
  assert.ok(new Box3().setFromObject(sheet).min.y > new Box3().setFromObject(flap).max.y);
  assert.equal(topHit(-0.08, 0.047).name, 'envelope-right-fold');
  assert.equal(topHit(0, 0.08), foldedPaper);
  const slideHeight = sheet.position.y;
  letter.slide(0.9);
  const flapTip = flap.localToWorld(new Vector3(0, 0, 0.096));
  assert.ok(letter.prop.worldToLocal(flapTip).z < sheet.position.z - 0.039);
  assert.ok(sheet.position.y < slideHeight && sheet.position.y > 0.003);
  letter.slide(1);
  assert.ok(sheet.position.z - 0.039 > mouthZ);
  assert.equal(sheet.position.y, 0.003);
  assert.equal(sheet.rotation.y, 0);
  letter.unfold(1);
  assert.equal(hinge.position.y, 0);
  assert.equal(sheet.position.y, 0.003);
  assert.equal(topHit(0, sheet.position.z), upperInk);
  assert.equal(topHit(0, sheet.position.z + 0.078), lowerInk);
  assert.ok(letter.subject().distanceTo(sheet.localToWorld(new Vector3(0, 0.00085, 0.039))) < 1e-12);
});

test('the projector and its contact shadow fade in before projection', async () => {
  const { prop: object } = miniatureProjector(new Scene());
  const shadow = { visible: false, material: { opacity: 0.76 } };
  const { material } = object.children[0];
  const clock = {
    async tween(duration, draw) {
      assert.equal(duration, 1250);
      assert.equal(material.opacity, 0);
      assert.equal(shadow.material.opacity, 0);
      draw(0.5);
      assert.ok(material.opacity > 0 && material.opacity < 1);
      assert.equal(shadow.material.opacity, material.opacity * 0.76);
      draw(1);
    }
  };
  await fadeInProjector({ object, shadow }, clock, false);
  assert.ok(object.visible && shadow.visible && object.children[0].castShadow);
  assert.equal(material.opacity, 1);
  assert.equal(shadow.material.opacity, 0.76);
  assert.equal(material.transparent, false);
});

test('the finale, projector replay before reading and terminal ending require distinct story milestones', () => {
  const story = new Story();
  story.start();
  story.notify();
  assert.equal(story.canOpen('projector'), false);
  assert.equal(story.canOpen('letter'), false);
  assert.equal(story.beginEnding(), false);
  assert.equal(story.notifyFinale(), false);
  assert.equal(story.finaleWaiting, false);
  for (const [id, requirements] of Object.entries(memoryActions)) {
    assert.ok(story.open(id));
    story.finishOpening();
    for (const action of requirements) story.perform(action);
    assert.equal(story.hasCompleted(id), true);
    assert.equal(story.notifyFinale(), false);
    story.close();
    story.finishClosing();
  }
  assert.equal(story.canOpen('projector'), false);
  assert.equal(story.notifyFinale(), true);
  assert.equal(story.finaleWaiting, true);
  assert.equal(story.finaleLocked, true);
  assert.equal(story.notifyFinale(), false);
  assert.equal(story.canOpen('projector'), false);
  for (const object of Object.keys(memoryActions)) assert.equal(story.canOpen(object), object === 'instagram');
  assert.equal(story.close(), false);
  assert.equal(story.revealProjector(), false);
  assert.ok(story.open('instagram'));
  assert.equal(story.finaleWaiting, false);
  assert.equal(story.finaleLocked, true);
  assert.equal(story.open('instagram'), false);
  assert.ok(story.revealProjector());
  assert.equal(story.finaleWaiting, false);
  assert.equal(story.finaleLocked, true);
  assert.equal(story.canOpen('projector'), false);
  assert.ok(story.startProjection());
  assert.equal(story.finaleLocked, true);
  assert.equal(story.finishProjection(false), false);
  assert.equal(story.finaleLocked, false);
  assert.equal(story.canOpen('letter'), false);
  assert.ok(story.open('projector'));
  assert.ok(story.startProjection());
  assert.ok(story.finishProjection(true));
  assert.equal(story.finaleLocked, true);
  story.finishReveal();
  assert.equal(story.finaleLocked, false);
  assert.equal(story.beginEnding(), false);
  assert.ok(story.close());
  story.finishClosing();
  assert.ok(story.open('projector'));
  assert.ok(story.startProjection());
  assert.equal(story.finishProjection(true), false);
  assert.ok(story.canOpen('letter'));
  assert.ok(story.open('letter'));
  story.markLetterOpen();
  assert.equal(story.beginEnding(), false);
  story.finishOpening();
  assert.ok(story.readingLetter);
  assert.equal(story.close(), false);
  assert.equal(story.ending, false);
  assert.ok(story.beginEnding());
  assert.equal(story.beginEnding(), false);
  for (const memory of [...Object.keys(memoryActions), 'letter', 'projector']) assert.equal(story.open(memory), false);
  story.finishEnding();
  assert.equal(story.phase, 'ended');
  assert.equal(story.close(), false);
  assert.equal(story.beginEnding(), false);
  assert.equal(new Story().ending, false);
});

test('the wall image and contained fullscreen video match at the handoff in either orientation', () => {
  const mediaAspect = 16 / 9;
  const fit = containVideo(0.71, 0.385, mediaAspect);
  for (const aspect of [16 / 9, 4 / 3, 390 / 844, 844 / 390]) {
    const { position, target, fov } = projectionFraming(fit, aspect);
    const camera = new PerspectiveCamera(fov, aspect);
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const corner = target.clone().add(new Vector3(fit.width / 2, fit.height / 2, 0)).project(camera);
    assert.ok(Math.abs(corner.x - Math.min(1, mediaAspect / aspect)) < 1e-10);
    assert.ok(Math.abs(corner.y - Math.min(1, aspect / mediaAspect)) < 1e-10);
  }
});

test('the envelope accelerates to the desk, sounds once on contact and settles at its original pose', async () => {
  for (const reduced of [false, true]) {
    const object = { position: new Vector3(0.076, 0, 0.183), rotation: { x: 0, z: 0 }, visible: false };
    const shadow = { material: { opacity: 0.62 }, scale: new Vector3(1, 1, 1), visible: false };
    const samples = [];
    let impacts = 0;
    const clock = {
      async tween(duration, draw) {
        const frames = duration ? [0, 0.25, 0.5, 0.75, 1] : [1];
        for (const time of frames) { draw(time); samples.push(object.position.y); }
      }
    };
    await dropEnvelope({ object, shadow }, clock, reduced, () => {}, () => {
      assert.equal(object.position.y, 0);
      impacts++;
    });
    assert.equal(impacts, 1);
    if (reduced) assert.deepEqual(samples, [0, 0]);
    else {
      assert.ok(samples[0] - samples[1] < samples[1] - samples[2]);
      assert.ok(samples[1] - samples[2] < samples[2] - samples[3]);
      assert.equal(samples[4], 0);
      assert.ok(samples[6] > 0);
    }
    assert.ok(object.position.equals(new Vector3(0.076, 0, 0.183)));
    assert.deepEqual(object.rotation, { x: 0, z: 0 });
    assert.equal(shadow.material.opacity, 0.62);
    assert.ok(object.visible && shadow.visible);
  }
});

test('the original desk camera sees the wet glass and the complete projection fits on solid wall', (t) => {
  const originalDocument = globalThis.document;
  const gradient = { addColorStop() {} };
  const context = { createLinearGradient: () => gradient, createRadialGradient: () => gradient, fillRect() {} };
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const scene = new Scene();
  const glass = buildRainyRoom(scene);
  const wall = scene.getObjectByName('projection-wall');
  scene.updateMatrixWorld(true);
  const wallBounds = new Box3().setFromObject(wall);
  const glassBounds = new Box3().setFromObject(glass);
  assert.ok(Math.abs(wallBounds.max.z - ROOM_WALL_Z) < 1e-7);
  assert.ok(glassBounds.max.z < ROOM_WALL_Z);
  for (const aspect of [4 / 3, 16 / 9, 844 / 390, 390 / 844]) {
    const camera = new PerspectiveCamera(39, aspect, 0.04, 16);
    createCameraMotion(camera, {}, () => {}, { matches: false }).update();
    const visiblePane = new Vector3(RAIN_WINDOW.right - 0.23, 0.39, glassBounds.max.z);
    const ndc = visiblePane.clone().project(camera);
    assert.ok(Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1);
    const ray = new Raycaster(camera.position, visiblePane.sub(camera.position).normalize());
    assert.equal(ray.intersectObject(scene, true)[0].object, glass);
    const largest = { width: 0.71, height: 0.385 };
    const { target } = projectionFraming(largest, aspect);
    assert.ok(glassBounds.max.x < target.x - largest.width / 2);
    for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const point = target.clone().add(new Vector3(x * largest.width / 2, y * largest.height / 2, 0));
      const backing = new Raycaster(point, new Vector3(0, 0, -1)).intersectObject(scene, true)[0];
      assert.equal(backing.object, wall);
      assert.ok(Math.abs(backing.distance - 0.005) < 1e-7);
    }
  }
});
