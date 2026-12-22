import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { networkRequest } from '../src/network.js';

test('GitHub Pages includes all ten original media files under relative URLs', async () => {
  const root = new URL('../assets/public/', import.meta.url);
  const config = JSON.parse(await readFile(new URL('content/memories.json', root), 'utf8'));
  const { instagram, valentine, cinema, suanSomdet, polaroid, photobooth, projector, audio } = config;
  const urls = [...instagram.screenshots, valentine.video, cinema.photo, suanSomdet.video,
    polaroid.photo, photobooth.strip, projector.video, audio.music, audio.rain, audio.notification];
  assert.equal(new Set(urls).size, 10);
  assert.deepEqual([...urls].sort(), (await readdir(new URL('media/', root))).map((name) => 'media/' + name).sort());
  for (const url of urls) {
    assert.match(url, /^media\/[\w-]+\.(jpg|mp3|mp4)$/);
    assert.ok((await stat(new URL(url, root))).size > 0, url);
  }
});

test('an interrupted loader waits offline, then resumes only the failed request', async (t) => {
  const properties = ['navigator', 'window'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  const network = { onLine: true };
  const events = new EventTarget();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: network });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: events });
  t.after(() => {
    for (const [name, descriptor] of properties) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });

  let completedCalls = 0;
  let interruptedCalls = 0;
  const ready = await networkRequest(() => ++completedCalls);
  const pending = networkRequest(() => {
    if (++interruptedCalls === 1) {
      network.onLine = false;
      throw new TypeError('Fixture network disconnected');
    }
    return 'loaded';
  });
  assert.equal(ready, 1);
  assert.equal(interruptedCalls, 1);
  network.onLine = true;
  events.dispatchEvent(new Event('online'));
  assert.equal(await pending, 'loaded');
  assert.equal(interruptedCalls, 2);
  assert.equal(completedCalls, 1);
});

