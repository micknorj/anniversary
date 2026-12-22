import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { createCameraMotion } from '../src/scene/camera.js';

test('contact is restored before camera travel, and retreat restores the wide pose after resizing', async () => {
  const camera = new PerspectiveCamera(39, 16 / 9, 0.04, 16);
  const phone = new Group();
  phone.name = 'instagram';
  phone.position.set(-0.57, 0, 0.24);
  const shadow = { material: { opacity: 0.8 } };
  const durations = [];
  const clock = {
    async tween(duration, update) {
      durations.push(duration);
      if (duration) update(0.5);
      update(1);
    }
  };
  const preference = { matches: false };
  const motion = createCameraMotion(camera, clock, () => motion.update(), preference);
  motion.update();
  const wide = camera.position.clone();
  await motion.press(phone, shadow);
  assert.equal(camera.position.equals(wide), true);
  assert.equal(phone.rotation.x, 0);
  assert.equal(phone.position.y, 0);
  assert.equal(shadow.material.opacity, 0.8);

  await motion.approach(phone);
  assert.ok(camera.position.distanceTo(wide) > 0.5);
  assert.ok(motion.update().strength > 0);
  camera.aspect = 0.5;
  motion.update();
  preference.matches = true;
  await motion.travel(null);
  assert.equal(motion.update().strength, 0);
  assert.equal(camera.position.y, 0.74 * 1.48 / 0.5);
  await motion.press(phone, shadow);
  assert.deepEqual(durations, [200, 1750 / 1.5, 0, 0]);
  camera.aspect = 16 / 9;
  motion.update();
  assert.equal(camera.position.equals(wide), true);
});

test('approaches shorten only time and preserve the sampled camera path across repeated visits', async () => {
  const camera = new PerspectiveCamera(39, 16 / 9);
  const durations = [];
  const frames = [];
  const preference = { matches: false };
  const clock = {
    async tween(duration, update) {
      durations.push(duration);
      for (const progress of duration ? [0, 0.25, 0.5, 0.75, 1] : [1]) update(progress);
    }
  };
  const motion = createCameraMotion(camera, clock, () => {
    const focus = motion.update();
    frames.push([camera.position.toArray(), camera.quaternion.toArray(), camera.fov, focus]);
  }, preference);
  const prop = (name) => Object.assign(new Group(), { name });
  const inspection = (aspect) => ({ position: new Vector3(0.5, 0.4 / aspect, 0.2), target: new Vector3(0.5, 0, 0) });
  inspection.focus = 4;
  const approaches = ['instagram', 'valentine', 'cinema', 'suan-somdet', 'polaroid', 'photobooth', 'letter']
    .map((name) => [prop(name), undefined]);
  approaches.push([prop('projector'), 1950], [prop('letter'), 1850], [inspection, 900]);

  for (const aspect of [16 / 9, 390 / 844]) {
    camera.aspect = aspect;
    for (const [destination, duration] of approaches) {
      await motion.travel(null);
      frames.length = 0;
      await motion.travel(destination, duration);
      const originalFrames = frames.slice();
      const originalDuration = durations.at(-1);
      for (let visit = 0; visit < 2; visit++) {
        await motion.travel(null);
        assert.equal(durations.at(-1), 1750);
        frames.length = 0;
        await motion.approach(destination, duration);
        assert.equal(durations.at(-1), originalDuration / 1.5);
        assert.deepEqual(frames, originalFrames);
      }
    }
  }

  await motion.travel(prop('projector'), 950);
  await motion.travel(inspection, 2300);
  assert.deepEqual(durations.slice(-2), [950, 2300]);
  preference.matches = true;
  await motion.approach(inspection, 900);
  assert.equal(durations.at(-1), 0);
});
