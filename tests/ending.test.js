import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { createClock } from '../src/clock.js';
import { ceilingTravel, dayLabel, endingFrame, openingDate, relationshipDays, runEnding } from '../src/ending.js';
import { createCameraMotion } from '../src/scene/camera.js';

test('relationship days use the Bangkok calendar date, elapsed days and Gregorian leap years', () => {
  for (const [date, expected] of Object.entries({
    '2025-12-23': 0, '2025-12-24': 0, '2025-12-25': 1, '2026-01-01': 8,
    '2026-12-23': 364, '2026-12-24': 365, '2026-12-25': 366,
    '2027-12-24': 730, '2028-12-24': 1096
  })) assert.equal(relationshipDays(date), expected);
  assert.equal(dayLabel(0), '0 Days Together');
  assert.equal(dayLabel(1), '1 Day Together');
  assert.equal(openingDate(new Date('2026-12-23T16:59:59Z')), '2026-12-23');
  assert.equal(openingDate(new Date('2026-12-23T17:00:00Z')), '2026-12-24');
  assert.equal(openingDate(new Date('2026-12-24T00:00:00+07:00')), '2026-12-24');
  assert.throws(() => relationshipDays('2026-02-29'), RangeError);
});

test('ending timing keeps the first text and Chapter 02 separate and holds the full final message', () => {
  const frame = (ms) => endingFrame(ms, 365);
  assert.equal(frame(3000).primary, '');
  assert.equal(frame(4999).primary, '');
  assert.equal(frame(5000).primary, '0 Days Together');
  const count = (ms) => Number.parseInt(frame(ms).primary, 10);
  assert.ok(count(6000) - count(5000) > count(7000) - count(6000));
  assert.equal(frame(8000).primary, '365 Days Together');
  assert.equal(frame(7999).secondary, '');
  assert.equal(frame(12000).secondary, 'And counting...');
  assert.equal(frame(12000).primaryOpacity, 1);
  assert.ok(frame(14000).primaryOpacity < 0.5);
  assert.equal(frame(15000).primary, 'Chapter 02');
  assert.equal(frame(15000).primaryOpacity, 0);
  assert.equal(frame(16499).secondary, '');
  assert.equal(frame(16500).secondary, 'To Be Continued...');
  assert.equal(frame(16500).secondaryOpacity, 0);
  assert.deepEqual(frame(18000), frame(60000));
  assert.equal(frame(18000).secondaryOpacity, 1);
});

test('ceiling camera uses a dedicated three seconds without moving or zooming the camera', async () => {
  for (const reduced of [false, true]) {
    const camera = new PerspectiveCamera(39, 16 / 9);
    const durations = [];
    const directions = [];
    const clock = {
      async tween(duration, draw) {
        durations.push(duration);
        for (const progress of duration ? [0, 0.5, 1] : [1]) draw(progress);
      }
    };
    const motion = createCameraMotion(camera, clock, () => {
      motion.update();
      directions.push(camera.getWorldDirection(new Vector3()));
    }, { matches: reduced });
    motion.update();
    const start = camera.position.clone();
    await motion.lookUp(ceilingTravel);
    assert.deepEqual(durations, [reduced ? 0 : 3000]);
    if (!reduced) assert.ok(directions[0].y < directions[1].y && directions[1].y < directions[2].y);
    assert.ok(directions.at(-1).y > 0.8);
    assert.equal(camera.fov, 39);
    assert.ok(camera.position.equals(start));
    const end = camera.quaternion.clone();
    camera.aspect = 390 / 844;
    camera.updateProjectionMatrix();
    motion.update();
    assert.ok(camera.quaternion.equals(end) && camera.position.equals(start));
  }
});

test('the ending shares the visibility clock and leaves no running timeline in its final hold', async (t) => {
  const saved = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame };
  const page = Object.assign(new EventTarget(), { hidden: false });
  const pending = new Map();
  let id = 0;
  Object.assign(globalThis, {
    document: page,
    requestAnimationFrame(draw) { pending.set(++id, draw); return id; },
    cancelAnimationFrame(handle) { pending.delete(handle); }
  });
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const clock = createClock();
  const line = () => ({ textContent: '', style: {} });
  const layer = { hidden: true, children: [line(), line()] };
  const announcement = line();
  const running = runEnding({ scene: { lookAtCeiling: (time) => clock.tween(time, () => {}) },
    clock, layer, announcement, days: 365 });
  function frame(at) {
    const callbacks = [...pending.values()];
    pending.clear();
    for (const draw of callbacks) draw(at);
  }
  frame(0);
  frame(6200);
  const counter = layer.children[0].textContent;
  const opacity = layer.children[0].style.opacity;
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(pending.size, 0);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  frame(10000);
  assert.equal(layer.children[0].textContent, counter);
  assert.equal(layer.children[0].style.opacity, opacity);
  frame(11800);
  assert.equal(layer.children[0].textContent, '365 Days Together');
  frame(21800);
  await running;
  assert.equal(pending.size, 0);
  assert.deepEqual(layer.children.map(({ textContent }) => textContent), ['Chapter 02', 'To Be Continued...']);
});
