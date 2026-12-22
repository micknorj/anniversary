import assert from 'node:assert/strict';
import test from 'node:test';
import { createClock } from '../src/clock.js';

test('leaving a scene cancels its paper motion without applying the final frame', async (t) => {
  const tab = Object.assign(new EventTarget(), { hidden: false });
  let requested;
  const original = {
    document: globalThis.document,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame
  };
  Object.assign(globalThis, {
    document: tab,
    requestAnimationFrame(callback) {
      requested = callback;
      return 1;
    },
    cancelAnimationFrame() {
      requested = null;
    }
  });
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const clock = createClock();
  const controller = new AbortController();
  const seen = [];
  const result = clock.tween(500, (progress) => seen.push(progress), controller.signal);
  requested(100);
  requested(225);
  tab.hidden = true;
  tab.dispatchEvent(new Event('visibilitychange'));
  assert.equal(requested, null);
  tab.hidden = false;
  tab.dispatchEvent(new Event('visibilitychange'));
  requested(4000);
  assert.deepEqual(seen, [0, 0.25, 0.25]);
  controller.abort();
  assert.equal(await result, false);
  requested(4300);
  assert.deepEqual(seen, [0, 0.25, 0.25]);
});
