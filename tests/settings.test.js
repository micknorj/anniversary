import assert from 'node:assert/strict';
import test from 'node:test';
import { readSettings } from '../src/settings.js';
import { createAdaptiveQuality } from '../src/scene/quality.js';

test('preferences default independently and recover from corrupt values or denied storage', () => {
  assert.deepEqual(readSettings({ getItem: () => null }), { quality: 'auto', volume: 100 });
  assert.deepEqual(readSettings({ getItem: () => '{"volume":300,"quality":"low"}' }), { quality: 'low', volume: 100 });
  assert.deepEqual(readSettings({ getItem: () => 'broken' }), { quality: 'auto', volume: 100 });
  assert.deepEqual(readSettings({ getItem() { throw new Error('blocked'); } }), { quality: 'auto', volume: 100 });
});

test('auto uses motion frames, waits before switching again, and leaves manual modes fixed', () => {
  const tiers = [];
  const quality = createAdaptiveQuality((tier) => tiers.push(tier));
  let time = 0;
  function sample(count, duration) {
    for (let frame = 0; frame < count; frame++) {
      time += duration;
      quality.sample(time);
    }
  }
  quality.set('auto');
  sample(60, 900);
  assert.deepEqual(tiers, ['high']);
  sample(35, 34);
  assert.deepEqual(tiers, ['high', 'medium']);
  sample(80, 36);
  assert.deepEqual(tiers, ['high', 'medium']);
  sample(190, 36);
  assert.deepEqual(tiers, ['high', 'medium', 'low']);
  sample(650, 16);
  assert.equal(tiers.at(-1), 'medium');
  quality.set('high');
  sample(1000, 45);
  assert.equal(tiers.at(-1), 'high');
});
