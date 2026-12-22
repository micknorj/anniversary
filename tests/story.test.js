import assert from 'node:assert/strict';
import test from 'node:test';
import { Story } from '../src/story.js';

function enter(story, memory) {
  assert.equal(story.open(memory), true);
  story.finishOpening();
}

function leave(story) {
  assert.equal(story.close(), true);
  return story.finishClosing();
}

function start(story) {
  assert.equal(story.start(), true);
  assert.equal(story.notify(), true);
}

test('phone unlocks after notification and the other memories unlock only after a completed return', () => {
  const story = new Story();
  assert.equal(story.canOpen('instagram'), false);
  assert.equal(story.start(), true);
  assert.equal(story.open('instagram'), false);
  assert.equal(story.notify(), true);
  assert.equal(story.open('cinema'), false);
  assert.equal(story.open('constructor'), false);
  assert.equal(story.open('instagram'), true);
  assert.equal(story.perform('read'), false);
  assert.equal(story.close(), false);
  story.finishOpening();
  assert.equal(leave(story), false);
  assert.equal(story.canOpen('valentine'), false);

  enter(story, 'instagram');
  assert.equal(story.perform('read'), true);
  assert.equal(story.close(), true);
  assert.equal(story.canOpen('cinema'), false);
  assert.equal(story.finishClosing(), true);
  for (const memory of ['cinema', 'valentine', 'suan-somdet', 'polaroid', 'photobooth']) {
    assert.equal(story.canOpen(memory), true);
  }
  assert.equal(story.notify(), false);
});

test('popcorn needs a peel and a separate label reveal across visits before the finale is ready', () => {
  const story = new Story();
  start(story);
  enter(story, 'instagram');
  story.perform('read');
  leave(story);

  enter(story, 'cinema');
  assert.equal(story.hasCinemaAction('entered'), true);
  assert.equal(story.perform('read-label'), false);
  assert.equal(story.hasCompleted('cinema'), false);
  assert.equal(story.perform('peel'), true);
  assert.equal(story.hasCompleted('cinema'), false);
  leave(story);

  for (const [memory, action] of [
    ['polaroid', 'reverse'], ['suan-somdet', 'play'], ['valentine', 'play']
  ]) {
    enter(story, memory);
    assert.equal(story.perform(action), true);
    leave(story);
  }
  assert.equal(story.performPaper('extract-note'), true);
  enter(story, 'photobooth');
  assert.equal(story.perform('inspect-strip'), false);
  assert.equal(story.perform('unfold-note'), true);
  assert.equal(story.hasCompleted('photobooth'), false);
  leave(story);
  assert.equal(story.performPaper('extract-strip'), true);
  enter(story, 'photobooth');
  assert.equal(story.perform('inspect-strip'), true);
  assert.equal(story.hasCompleted('photobooth'), true);
  leave(story);
  assert.equal(new Story().hasPaperAction('unfold-note'), false);
  assert.equal(story.finalReady, false);

  enter(story, 'cinema');
  assert.equal(story.hasCinemaAction('peel'), true);
  assert.equal(story.perform('read-label'), true);
  assert.equal(story.finalReady, false);
  assert.equal(story.close(), true);
  assert.equal(story.finalReady, false);
  story.finishClosing();
  assert.equal(story.finalReady, true);
  enter(story, 'cinema');
  assert.equal(story.hasCinemaAction('read-label'), true);
  leave(story);
  assert.equal(story.finalReady, true);
  assert.equal(new Story().finalReady, false);
  assert.equal(new Story().hasCinemaAction('peel'), false);
});
