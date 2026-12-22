import assert from 'node:assert/strict';
import test from 'node:test';
import { createPreviewAudio, pauseWhenHidden } from '../src/audio.js';

test('audio distinguishes background ducking, projector isolation, and letter reading', async (t) => {
  const gains = [];
  const tracks = new Map();
  const switchFilters = [];
  const compressor = {
    threshold: {}, knee: {}, ratio: {}, attack: {}, release: {},
    connect(node) { this.destination = node; }
  };
  let switchBursts = 0;
  class AudioContext {
    state = 'running';
    currentTime = 1;
    destination = {};
    sampleRate = 10;

    async suspend() { this.state = 'suspended'; }
    async resume() { this.state = 'running'; }

    createGain() {
      const bus = {
        connect(node) { return node; },
        gain: {
          setTargetAtTime(value) { this.value = value; },
          setValueAtTime(value) { this.value = value; },
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {}
        }
      };
      gains.push(bus);
      return bus;
    }

    createBuffer() {
      return { getChannelData: () => new Float32Array(3) };
    }

    createDynamicsCompressor() { return compressor; }

    createBufferSource() {
      return { connect(node) { return node; }, start() { switchBursts++; } };
    }

    createBiquadFilter() {
      const filter = { frequency: {}, Q: {}, connect(node) { return node; } };
      switchFilters.push(filter);
      return filter;
    }
  }

  class Audio {
    paused = true;
    plays = 0;
    constructor(source) { this.source = source; tracks.set(source, this); }
    pause() { this.paused = true; }
    async play() {
      this.plays++;
      if (this.source === 'music.wav' && this.plays === 1) throw new DOMException('autoplay', 'NotAllowedError');
      this.paused = false;
    }
  }
  const original = { document: globalThis.document, window: globalThis.window };
  const page = Object.assign(new EventTarget(), { hidden: false });
  Object.assign(globalThis, { document: page, window: { AudioContext, Audio } });
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const audio = createPreviewAudio({ initialVolume: 0.5, sources: { ambience: 'room.wav', rain: 'rain.wav', music: 'music.wav',
    notification: 'instagram.mp3' } });
  audio.startMusic();
  const song = tracks.get('music.wav');
  assert.ok(song.loop && song.paused);
  assert.equal(tracks.size, 1);
  page.dispatchEvent(new Event('keydown'));
  await Promise.resolve();
  assert.equal(song.paused, false);
  audio.unlock();
  assert.equal(compressor.destination, gains[0]);
  assert.equal(compressor.threshold.value, -20);
  assert.equal(compressor.ratio.value, 3);
  audio.startBackground();
  audio.notification();
  const notification = tracks.get('instagram.mp3');
  assert.equal(notification.plays, 1);
  notification.pause();
  const rain = tracks.get('rain.wav');
  assert.ok(rain.loop && !rain.paused);
  assert.equal(rain.volume, 0.5 * 0.24);
  assert.ok(!tracks.get('room.wav').paused);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(rain.paused, true);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(rain.paused, false);
  const { music, ambience } = audio.background;
  const ordinary = {};
  const finale = {};
  audio.routeMedia(ordinary);
  audio.routeMedia(finale, 'final');
  assert.equal(ordinary.volume, 0.5 * 0.86);
  assert.equal(finale.volume, 0.5 * 0.9);
  const restore = audio.duckBackground();
  assert.equal(music.gain.value, 0.28);
  assert.equal(ambience.gain.value, 0.28);
  assert.equal(rain.volume, 0.5 * 0.24 * 0.28);
  restore();
  restore();
  assert.equal(music.gain.value, 1);
  assert.equal(ambience.gain.value, 1);
  assert.equal(rain.volume, 0.5 * 0.24);
  audio.isolateVideo(true);
  assert.equal(gains[1].gain.value, 0);
  assert.equal(ordinary.volume, 0);
  assert.equal(ordinary.muted, true);
  assert.equal(rain.volume, 0);
  assert.equal(rain.muted, true);
  assert.equal(tracks.get('room.wav').volume, 0);
  assert.equal(tracks.get('music.wav').volume, 0);
  assert.equal(finale.volume, 0.5 * 0.9);
  audio.setVolume(0.2);
  assert.equal(finale.volume, 0.2 * 0.9);
  audio.isolateVideo(false);
  assert.equal(gains[1].gain.value, 1);
  assert.equal(gains[0].gain.value, 0.2);
  assert.equal(ordinary.volume, 0.2 * 0.86);
  assert.equal(ordinary.muted, false);
  assert.equal(rain.volume, 0.2 * 0.24);
  assert.equal(rain.muted, false);
  audio.readLetter(true);
  assert.equal(music.gain.value, 0);
  assert.equal(ambience.gain.value, 1);
  audio.readLetter(false);
  assert.equal(music.gain.value, 1);
  audio.notification();
  assert.equal(notification.plays, 2);
  assert.equal(notification.currentTime, 0);
  audio.fadeMusic(0.5);
  assert.equal(song.volume, 0.2 * 0.25 * 0.5);
  assert.equal(rain.volume, 0.2 * 0.24);
  audio.lampSwitchOff();
  assert.equal(switchBursts, 2);
  assert.deepEqual(switchFilters.map((filter) => filter.frequency.value), [2550, 760]);
  audio.fadeMusic(1);
  audio.isolateVideo(true);
  audio.lampSwitchOff();
  assert.equal(switchBursts, 2);
  assert.equal(song.volume, 0);
  assert.equal(song.paused, true);
  audio.isolateVideo(false);
  audio.startMusic();
  assert.equal(song.plays, 3);
  assert.equal(song.volume, 0);
  assert.equal(rain.volume, 0.2 * 0.24);
});

test('media resumes only when it was playing before the page was hidden', (t) => {
  const original = globalThis.document;
  const page = Object.assign(new EventTarget(), { hidden: false });
  globalThis.document = page;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  const media = {
    paused: false, ended: false, currentTime: 3,
    pause() { this.paused = true; },
    async play() { this.paused = false; }
  };
  const controller = new AbortController();
  pauseWhenHidden(media, controller.signal);
  function visible(value) {
    page.hidden = !value;
    page.dispatchEvent(new Event('visibilitychange'));
  }
  visible(false);
  assert.equal(media.paused, true);
  visible(true);
  assert.equal(media.paused, false);
  assert.equal(media.currentTime, 3);
  media.pause();
  visible(false);
  visible(true);
  assert.equal(media.paused, true);
  controller.abort();
  media.paused = false;
  visible(false);
  assert.equal(media.paused, false);
});

test('personal music replaces the sample loop on the same routed player', (t) => {
  const previous = { document: globalThis.document, window: globalThis.window };
  const players = [];
  class Audio {
    constructor(src) { this.src = src; players.push(this); }
    async play() { this.lastPlayed = this.src; }
    pause() {}
  }
  Object.assign(globalThis, { document: new EventTarget(), window: { Audio } });
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  const audio = createPreviewAudio({ sources: { music: '/public.wav' } });
  audio.startMusic();
  assert.equal(players[0].lastPlayed, '/public.wav');
  audio.setMusic('/media/music.mp3');
  assert.equal(players.length, 1);
  assert.equal(players[0].lastPlayed, '/media/music.mp3');
  assert.equal(players[0].loop, true);
});
