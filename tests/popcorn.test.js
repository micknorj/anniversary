import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Quaternion, Scene, Texture, Vector3 } from 'three';
import { createPopcornInteraction } from '../src/popcorn.js';
import { makePopcorn } from '../src/scene/popcorn.js';
import { Story } from '../src/story.js';

test('popcorn exposes the photo and turns the physical label only on separate selections', async (t) => {
  const original = globalThis.document;
  const context = { fillRect() {}, strokeRect() {}, fillText() {}, measureText: (text) => ({ width: text.length }) };
  globalThis.document = { createElement: () => ({ getContext: () => context, setAttribute() {} }) };
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  const popcorn = makePopcorn(new Scene());
  const label = popcorn.prop.getObjectByName('popcorn-label');
  const photo = popcorn.prop.getObjectByName('popcorn-photo');
  const kernels = popcorn.prop.getObjectByName('static-popcorn');
  const originalKernel = new Matrix4();
  kernels.getMatrixAt(10, originalKernel);
  const [front, back, corner] = label.children;
  const originalPaper = front.geometry.attributes.position.array.slice();
  const originalPose = label.position.clone();
  const story = new Story();
  story.start();
  story.notify();
  story.open('instagram');
  story.finishOpening();
  story.perform('read');
  story.close();
  story.finishClosing();
  story.open('cinema');
  story.finishOpening();

  const controls = new Map();
  const runs = [];
  let readingShot;
  const interaction = createPopcornInteraction({
    scene: { popcorn, render() {}, approachTo: async (shot) => { readingShot = shot; } },
    story, content: { message: 'ข้อความทดสอบ' }, labels: {}
  });
  await interaction.prepare();
  const view = interaction.bind({
    panel: { append() {} },
    bindPart(part, _label, click) {
      const button = { click };
      controls.set(part, button);
      return button;
    },
    async animate(duration, draw) {
      runs.push(duration);
      const beforeFlip = duration === 680 ? readingShot(16 / 9) : null;
      draw(0.5);
      if (beforeFlip) {
        const duringFlip = readingShot(16 / 9);
        assert.ok(popcorn.labelPosition().y > beforeFlip.target.y);
        assert.ok(duringFlip.target.equals(beforeFlip.target));
        assert.ok(duringFlip.position.equals(beforeFlip.position));
      }
      await Promise.resolve();
      draw(1);
      return true;
    },
    complete: (action) => story.perform(action)
  });
  assert.equal(photo.visible, false);
  assert.ok(label.position.equals(originalPose));
  assert.equal(controls.get('read-label').hidden, true);
  await controls.get('read-label').click();
  assert.deepEqual(runs, []);
  const portrait = new Texture({ width: 100, height: 200 });
  popcorn.setPhoto(portrait);
  assert.equal(photo.children[1].scale.x / photo.children[1].scale.y, 0.5);
  const [mount, image] = photo.children;
  assert.ok(Math.abs(mount.scale.x / image.scale.x - 1.1) < 1e-9);
  assert.ok(Math.abs(mount.scale.y / image.scale.y - 1.1) < 1e-9);
  assert.ok(Math.abs(front.scale.x * front.geometry.parameters.width - mount.scale.x) < 1e-9);
  assert.ok(Math.abs(front.scale.y * front.geometry.parameters.height - mount.scale.y) < 1e-9);

  const input = (x) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: 0 });
  const target = { clientHeight: 600, setPointerCapture() {}, style: {} };
  view.beginDrag(input(0), target, { memory: 'cinema', part: 'label-surface' });
  assert.equal(view.moveDrag(input(23), target), true);
  assert.equal(photo.visible, true);
  await view.endDrag(input(23), false);
  assert.equal(photo.visible, false);
  assert.equal(view.consumeClick(), true);
  assert.deepEqual(runs.splice(0), [210]);

  const peel = controls.get('peel').click();
  assert.ok(view.isBusy());
  assert.equal(photo.visible, true);
  assert.notDeepEqual(front.geometry.attributes.position.array, originalPaper);
  await controls.get('peel').click();
  await peel;
  assert.deepEqual(runs, [710, 620]);
  assert.equal(corner.visible, false);
  assert.equal(back.material.map, null);
  assert.equal(story.hasCompleted('cinema'), false);
  assert.ok(label.position.y < 0.002);
  assert.ok(label.position.x > originalPose.x);

  await controls.get('read-label').click();
  assert.deepEqual(runs, [710, 620, 680]);
  assert.ok(back.material.map.isCanvasTexture);
  const frontNormal = new Vector3(0, 0, 1).applyQuaternion(label.getWorldQuaternion(new Quaternion()));
  assert.ok(frontNormal.y < -0.99);
  assert.equal(story.hasCompleted('cinema'), true);
  const after = new Matrix4();
  kernels.getMatrixAt(10, after);
  assert.ok(originalKernel.equals(after));
  assert.equal(view.isBusy(), false);
});
