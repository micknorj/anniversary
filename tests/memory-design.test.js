import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Quaternion, Scene, Texture, TextureLoader, Vector3 } from 'three';
import { containVideo, showCompactVideo } from '../src/media.js';
import { createPaperInteraction } from '../src/photobooth.js';
import { createCameraMotion } from '../src/scene/camera.js';
import { COMPACT_LCD, INSTANT_SLOT } from '../src/scene/dimensions.js';
import { createInstantPhoto } from '../src/scene/paper.js';
import { compactCamera, instantCamera } from '../src/scene/props.js';
import { makePhotoboothSet, paperPlacement } from '../src/scene/photobooth.js';

test('the papers start under the static doll and move independently', () => {
  const scene = new Scene();
  const booth = makePhotoboothSet(scene);
  const doll = booth.doll.position.clone();
  const note = booth.items.note.position.clone();
  assert.equal(booth.doll.parent, scene);
  assert.equal(booth.items.note.parent, booth.papers);
  booth.slide('strip', 1);
  assert.equal(booth.items.strip.position.z, paperPlacement.strip.to);
  assert.ok(booth.items.note.position.equals(note));
  booth.slide('note', 1);
  const insideTop = booth.items.note.getObjectByName('note-inside-top');
  const insideBottom = booth.items.note.getObjectByName('note-inside-bottom');
  const center = (side) => side.getWorldPosition(new Vector3());
  const topNormal = () => new Vector3(0, 0, 1).applyQuaternion(insideTop.getWorldQuaternion(new Quaternion()));
  const topClosed = center(insideTop);
  const bottom = center(insideBottom);
  assert.ok(topNormal().y < -0.99);

  booth.unfold(0.5);
  assert.ok(insideTop.visible && insideBottom.visible);
  assert.ok(center(insideTop).y > topClosed.y);
  assert.ok(center(insideBottom).equals(bottom));

  booth.unfold(1);
  assert.ok(topNormal().y > 0.99);
  assert.ok(center(insideTop).z < bottom.z);
  assert.ok(booth.doll.position.equals(doll));
  assert.equal(booth.items.note.position.z, paperPlacement.note.to);
});

test('the Photobooth strip displays the full image without a backing border', () => {
  const booth = makePhotoboothSet(new Scene());
  const texture = new Texture({ width: 300, height: 900 });
  booth.setPhoto(texture);

  const { children } = booth.items.strip;
  assert.equal(children.length, 1);
  const [face] = children;
  assert.equal(face.material.map, texture);
  assert.equal(face.material.color.getHex(), 0xffffff);
  const { width, height } = face.geometry.parameters;
  assert.ok(Math.abs(width * face.scale.x / (height * face.scale.y) - 300 / 900) < 1e-12);
});

test('mouse and touch paper drags settle or return without dispatching a follow-up click', async () => {
  const positions = new Map();
  const extracted = new Set();
  const captures = [];
  const scene = {
    booth: { setNarrative() {}, slide: (part, progress) => positions.set(part, progress) },
    deskDepth: (_x, y) => y / 1000,
    render() {}
  };
  const controls = createPaperInteraction({ scene,
    story: { hasPaperAction: (action) => extracted.has(action), performPaper: (action) => extracted.add(action) },
    clock: { tween: async (_duration, draw) => draw(1) }, reduceMotion: { matches: false },
    audio: { paperSlide() {} }, content: { narrative: '' }, labels: {}
  });
  const target = { setPointerCapture: (id) => captures.push(id), style: {} };
  const input = (pointerId, pointerType, clientY) => ({ pointerId, pointerType, clientX: 0, clientY, isPrimary: true, button: 0 });
  controls.begin(input(1, 'mouse', 200), 'strip');
  controls.move(input(1, 'mouse', 225), target);
  controls.end(input(1, 'mouse', 225), false);
  await Promise.resolve();
  assert.equal(positions.get('strip'), 0);
  assert.equal(controls.consumeClick(), true);
  assert.equal(extracted.size, 0);

  controls.begin(input(2, 'touch', 200), 'note');
  controls.move(input(2, 'touch', 365), target);
  controls.end(input(2, 'touch', 365), false);
  await Promise.resolve();
  assert.equal(positions.get('note'), 1);
  assert.deepEqual([...extracted], ['extract-note']);
  assert.deepEqual(captures, [1, 2]);
  assert.equal(controls.consumeClick(), true);
});

test('the photo strip and note can be inspected in succession without returning to the desk', async (t) => {
  const originalDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ setAttribute() {} }) };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });

  const actions = new Set(['extract-strip']);
  const inspected = [];
  const buttons = new Map();
  let unfoldCount = 0;
  const paper = createPaperInteraction({
    scene: {
      booth: { setNarrative() {}, slide() {}, unfold: () => { unfoldCount += 1; } },
      inspectPaper: async (part) => inspected.push(part),
      render() {}
    },
    story: { hasPaperAction: (action) => actions.has(action), performPaper: (action) => actions.add(action) },
    clock: { tween: async (_duration, draw) => draw(1) },
    reduceMotion: { matches: false },
    audio: { paperSlide() {}, paperUnfold() {} },
    content: { narrative: '' },
    labels: {}
  });
  const view = paper.bind({
    panel: { append() {}, focus() {} },
    bindPart(part) {
      const button = {};
      buttons.set(part, button);
      return button;
    },
    animate: async (_duration, draw) => draw(1),
    cleanup() {}
  });

  await view.select('strip');
  assert.equal(buttons.get('note').hidden, false);
  await view.select('note');
  assert.equal(buttons.get('strip').hidden, false);
  await view.select('strip');
  await view.select('note');

  assert.deepEqual(inspected, ['strip', 'note', 'strip', 'note']);
  assert.ok(actions.has('extract-note'));
  assert.ok(actions.has('unfold-note'));
  assert.equal(unfoldCount, 1);
});

test('the digital camera belongs to Suan Somdet and opens at the LCD again on revisit', async () => {
  const camera = new PerspectiveCamera(39, 16 / 9);
  const prop = compactCamera(new Scene());
  assert.equal(prop.name, 'suan-somdet');
  const clock = {
    async tween(_duration, update) {
      update(1);
      return true;
    }
  };
  const motion = createCameraMotion(camera, clock, () => motion.update(), { matches: false });
  motion.update();
  const wide = camera.position.clone();
  await motion.travel(prop);
  const close = camera.position.clone();
  await motion.travel(null);
  assert.ok(camera.position.equals(wide));
  await motion.travel(prop);
  assert.ok(camera.position.equals(close));
});

test('landscape and portrait videos fit the LCD without changing their aspect ratios', () => {
  for (const aspect of [16 / 9, 9 / 16, 1, 2.35]) {
    const fit = containVideo(COMPACT_LCD.width, COMPACT_LCD.height, aspect);
    assert.ok(fit.width <= COMPACT_LCD.width);
    assert.ok(fit.height <= COMPACT_LCD.height);
    assert.ok(Math.abs(fit.width / fit.height - aspect) < 1e-12);
  }
});

test('the Polaroid moves out of its slot and flips the physical card to show centered writing', async (t) => {
  const texture = new Texture({ width: 354, height: 560 });
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => texture);
  const camera = instantCamera(new Scene());
  const childrenBeforePrint = camera.children.length;
  const durations = [];
  const commands = new Map();
  const cleanups = [];
  const completed = [];
  const ink = [];
  const context = { fillRect() {}, measureText: () => ({ width: 20 }),
    fillText(...args) { ink.push([this.textAlign, this.textBaseline, ...args]); } };
  const document = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context, setAttribute() {} }) };
  t.after(() => {
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
  });
  await createInstantPhoto()({
    signal: new AbortController().signal,
    url: (path) => path,
    prop: () => camera,
    cleanup: (cleanup) => cleanups.push(cleanup),
    panel: { append() {} },
    complete: (action) => completed.push(action),
    bindPart(part, label, action) {
      commands.set(part, action);
      return { setAttribute() {} };
    },
    effect() {},
    reduceMotion: false,
    async animate(duration, draw) {
      durations.push(duration);
      draw(1);
      return true;
    }
  }, { photo: '/print.jpg', message: 'A memory' }, { reverse: 'Flip' });

  const [print] = camera.children.slice(childrenBeforePrint);
  assert.equal(print.children.length, 2);
  const [face] = print.children;
  const { width, height } = face.geometry.parameters;
  assert.ok(Math.abs(width / height - 354 / 560) < 1e-12);
  assert.ok(width < INSTANT_SLOT.width);
  assert.equal(face.material.map, texture);
  assert.equal(face.material.toneMapped, false);
  assert.equal(face.material.color.getHex(), 0xffffff);
  assert.ok(print.position.z > INSTANT_SLOT.z);
  assert.deepEqual(durations, [320, 1170, 750]);
  await commands.get('inspect')();
  assert.ok(print.rotation.y > Math.PI);
  assert.deepEqual(completed, ['reverse']);
  assert.deepEqual(ink, [['center', 'middle', 'A memory', 384, Math.round(768 * height / width) / 2, 670]]);
  cleanups.reverse().forEach((cleanup) => cleanup());
  assert.equal(print.rotation.x, 0);
  assert.ok(Math.abs(print.position.y - 0.0015) < 1e-12);
});

test('the digital camera closes from both edges and shows its message inside the LCD after playback', async (t) => {
  const originalDocument = globalThis.document;
  const originalWindow = globalThis.window;
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  });
  const video = Object.assign(new EventTarget(), {
    setAttribute() {}, play: async () => {}, videoWidth: 1920, videoHeight: 1080, paused: true
  });
  const announcement = { setAttribute() {} };
  const printed = [];
  const context = {
    fillRect() {}, measureText: (text) => ({ width: text.length * 20 }),
    fillText: (text) => printed.push(text)
  };
  globalThis.document = Object.assign(new EventTarget(), {
    createElement(name) {
      if (name === 'video') return video;
      if (name === 'canvas') return { getContext: () => context };
      return announcement;
    }
  });
  globalThis.window = new EventTarget();
  const controller = new AbortController();
  const camera = compactCamera(new Scene());
  const before = camera.children.length;
  const completion = [];
  let finish;
  const message = 'ข้อความหลังวิดีโอ';
  showCompactVideo({
    signal: controller.signal, panel: { append() {} }, prop: () => camera,
    url: (path) => path, routeMedia: () => () => {}, cleanup() {}, draw() {},
    complete: (action) => completion.push(action), duckBackground: () => () => {},
    animate(_duration, draw) {
      draw(0.5);
      return new Promise((resolve) => {
        finish = () => { draw(1); resolve(true); };
      });
    }
  }, { video: '/clip.mp4', message }, 'LCD', Promise.resolve(), 'Play');
  await Promise.resolve();
  const [picture, lower, upper] = camera.children.slice(before);
  assert.ok(picture.visible);
  assert.ok(!lower.visible && !upper.visible);
  assert.equal(announcement.textContent, undefined);
  video.dispatchEvent(new Event('playing'));
  assert.deepEqual(completion, ['play']);
  assert.equal(announcement.textContent, undefined);

  video.dispatchEvent(new Event('ended'));
  assert.ok(lower.visible && upper.visible);
  assert.equal(lower.scale.y, COMPACT_LCD.height / 4);
  assert.equal(upper.scale.y, COMPACT_LCD.height / 4);
  assert.equal(lower.position.y - lower.scale.y / 2, COMPACT_LCD.y - COMPACT_LCD.height / 2);
  assert.equal(upper.position.y + upper.scale.y / 2, COMPACT_LCD.y + COMPACT_LCD.height / 2);
  assert.deepEqual(printed, []);
  finish();
  await Promise.resolve();
  assert.ok(!lower.visible && !upper.visible);
  assert.equal(picture.scale.y, COMPACT_LCD.height);
  assert.ok(picture.material.map.isCanvasTexture);
  assert.deepEqual(printed, [message]);
  assert.equal(announcement.textContent, message);
  controller.abort();
});
