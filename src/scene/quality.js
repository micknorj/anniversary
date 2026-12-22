export const qualityTiers = Object.freeze({
  high: Object.freeze({ ratio: 1.7, shadow: 1024, focusSamples: 12, rainDetail: 2, rainFps: 24 }),
  medium: Object.freeze({ ratio: 1.0, shadow: 512, focusSamples: 8, rainDetail: 1, rainFps: 16 }),
  low: Object.freeze({ ratio: 0.75, shadow: 256, focusSamples: 5, rainDetail: 0, rainFps: 10 })
});

export function createAdaptiveQuality(apply, autoCeiling = 'high') {
  const order = Object.keys(qualityTiers);
  const fastest = order.indexOf(autoCeiling);
  let selection = 'auto';
  let tier = 0;
  let previous;
  let switchedAt = -Infinity;
  let fastWindows = 0;
  let frames = [];

  function set(mode) {
    selection = mode;
    tier = mode === 'auto' ? fastest : Math.max(0, order.indexOf(mode));
    previous = undefined;
    switchedAt = -Infinity;
    fastWindows = 0;
    frames = [];
    apply(order[tier]);
  }

  function sample(now) {
    const interval = now - (previous ?? now);
    previous = now;
    if (interval < 4 || interval > 150) return;
    if (selection !== 'auto') return;
    frames.push(interval);
    if (frames.length < 32) return;
    frames.sort((a, b) => a - b);
    const p75 = frames[23];
    frames = [];
    fastWindows = p75 < 18 ? fastWindows + 1 : 0;
    if (now - switchedAt < 6500) return;
    const next = p75 > 28 ? Math.min(tier + 1, 2) : fastWindows >= 2 ? Math.max(fastest, tier - 1) : tier;
    if (next === tier) return;
    tier = next;
    fastWindows = 0;
    switchedAt = now;
    apply(order[tier]);
  }

  return { set, sample };
}
