import { createPreviewAudio } from './audio.js';
import { createAssets, fetchAvailable } from './assets.js';
import { createClock } from './clock.js';
import { openingDate, relationshipDays, runEnding } from './ending.js';
import { createFinale } from './finale.js';
import { createMemoryViews } from './memories.js';
import { createPaperInteraction } from './photobooth.js';
import { createPopcornInteraction } from './popcorn.js';
import { mountDesk } from './scene/desk.js';
import { createSettings, readSettings } from './settings.js';
import { memoryActions, Story } from './story.js';
import './style.css';

const desk = document.querySelector('#desk');
const viewport = document.querySelector('#viewport');
const start = document.querySelector('#start');
const orientation = document.querySelector('#orientation');
const error = document.querySelector('#error');
const objects = document.querySelector('#object-controls');
const memoryControls = document.querySelector('#memory-controls');
const memoryPanel = document.querySelector('#memory-panel');
const actions = document.querySelector('#memory-actions');
const introduction = document.querySelector('#introduction');
const announcement = document.querySelector('#announcement');
const projectionLayer = document.querySelector('#projection-layer');
const endingScreen = document.querySelector('#ending-screen');
const projectorHint = document.querySelector('#projector-hint');
const memoryTip = document.querySelector('#memory-tip');
const finaleAlert = document.querySelector('#finale-alert');
const settingsRoot = document.querySelector('#settings');
const loader = document.querySelector('#loader');
const percent = document.querySelector('#load-percent');
const retryLoad = document.querySelector('#retry-load');
const sceneLoad = document.querySelector('#scene-load');
const portraitTouch = window.matchMedia('(orientation: portrait) and (any-pointer: coarse)');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

async function initialize() {
  const fontReady = document.fonts?.load('16px Mali', 'กข Mali').catch(() => {});
  const daysTogether = relationshipDays(openingDate());
  const preferences = readSettings();
  const audioSources = {};
  const audio = createPreviewAudio({ initialVolume: preferences.volume / 100, sources: audioSources });
  async function essential(task, completedPercent) {
    for (;;) {
      try {
        const result = await task();
        if (completedPercent != null) percent.value = `${completedPercent}%`;
        return result;
      } catch {
        loader.hidden = false;
        retryLoad.hidden = false;
        await new Promise((resolve) => retryLoad.addEventListener('click', resolve, { once: true }));
        retryLoad.hidden = true;
      }
    }
  }
  loader.hidden = false;
  desk.dataset.entry = 'loading';
  const copy = await essential(async () => (await fetchAvailable(new URL('content/ui.json', document.baseURI))).json());
  document.title = copy.title;
  start.textContent = copy.start;
  orientation.textContent = copy.orientation;
  error.textContent = copy.graphicsError;
  finaleAlert.textContent = copy.finale.notification;

  const story = new Story();
  const clock = createClock();
  const objectButtons = new Map();
  const paperButtons = new Map();
  const lampButton = document.createElement('button');
  lampButton.type = 'button';
  lampButton.className = 'object-button';
  lampButton.textContent = copy.lamp;
  lampButton.setAttribute('aria-pressed', 'true');
  lampButton.hidden = true;
  objects.append(lampButton);
  let scene;
  let activeView;
  let returnFocus = false;
  let introPending = false;
  let cancelIntro;
  let ready = false;
  let needsTap = false;
  let tryingAutoplay = false;
  let pendingMemory = false;
  let endingTap;
  const settings = createSettings(settingsRoot, preferences, (name, value) => {
    if (name === 'volume') audio.setVolume(value / 100);
    else scene.setQuality(value);
  });

  function syncButtons() {
    if (!scene) return;
    finaleAlert.hidden = !story.finaleWaiting;
    const locked = story.finaleLocked;
    desk.toggleAttribute('data-finale-locked', locked);
    desk.toggleAttribute('data-finale-waiting', story.finaleWaiting);
    settings.setVisible(locked || story.phase === 'desk' || story.phase === 'waiting');
    lampButton.hidden = story.phase !== 'desk' && story.phase !== 'waiting';
    if (!lampButton.hidden) {
      const [left, top] = scene.screenPoint('desk-lamp');
      lampButton.style.left = `${left}%`;
      lampButton.style.top = `${top}%`;
    }
    for (const [id, button] of objectButtons) {
      button.hidden = !story.canOpen(id);
      if (button.hidden) continue;
      const [left, top] = scene.screenPoint(id);
      button.style.left = `${left}%`;
      button.style.top = `${top}%`;
    }
    for (const [part, button] of paperButtons) {
      button.hidden = !story.canOpen('photobooth');
      if (button.hidden) continue;
      button.textContent = paper.label(part);
      const [left, top] = scene.screenPoint('photobooth', part);
      button.style.left = `${left}%`;
      button.style.top = `${top}%`;
    }
  }

  scene = await essential(async () => {
    await fontReady;
    return mountDesk(viewport, clock, reduceMotion, copy.notificationApp, syncButtons, preferences.quality);
  }, 33);
  const config = await essential(async () =>
    (await fetchAvailable(new URL('content/memories.json', document.baseURI))).json(), 67);
  const assets = createAssets(config);
  await essential(assets.first, 72);
  for (const name of ['ambience', 'rain', 'notification']) {
    if (typeof config.audio?.[name] === 'string') audioSources[name] = assets.location(config.audio[name]);
  }
  if (typeof config.audio?.music === 'string') audioSources.music = assets.location(config.audio.music);
  const paper = createPaperInteraction({ scene, story, clock, reduceMotion, audio, assets,
    content: config.photobooth, labels: copy.viewer });
  const popcorn = createPopcornInteraction({ scene, story, assets,
    content: config.cinema, labels: copy.viewer });
  const views = createMemoryViews({
    scene, clock, reduceMotion, audio, config, labels: copy.viewer, panel: memoryPanel, controls: actions, assets, paper, popcorn
  });
  const finale = createFinale({
    story, scene, clock, audio, reduceMotion, config, labels: copy.finale,
    panel: memoryPanel, layer: projectionLayer, hint: projectorHint, assets,
    setProjectionAction: settings.setProjectionAction
  });

  function syncGate() {
    const needsLandscape = ready && story.phase === 'start' && portraitTouch.matches;
    desk.dataset.mode = needsLandscape ? 'orient' : 'desk';
    orientation.hidden = !needsLandscape;
    start.hidden = !ready || story.phase !== 'start' || needsLandscape || !needsTap;
    if (ready && story.phase === 'start' && !needsLandscape && !needsTap && !tryingAutoplay && !document.hidden) {
      tryingAutoplay = true;
      audio.startMusic().then(
        () => begin(),
        (cause) => {
          if (cause.name === 'NotAllowedError') needsTap = true;
          else begin();
        }
      ).finally(() => {
        tryingAutoplay = false;
        syncGate();
      });
    }
  }

  function hideIntro() {
    cancelIntro?.();
    introduction.removeAttribute('data-visible');
    if (introduction.textContent) introduction.textContent = '';
  }

  function showIntroWhenReady() {
    if (!introPending) return;
    cancelIntro = clock.after(1500, () => {
      introPending = false;
      introduction.textContent = copy.introduction;
      introduction.setAttribute('data-visible', '');
      cancelIntro = clock.after(5000, () => {
        introduction.removeAttribute('data-visible');
        cancelIntro = clock.after(450, hideIntro);
      });
    });
  }

  function playProjector(atProp, keyboard) {
    audio.fadeMusic(1);
    finale.project(atProp, (letterRevealed) => {
      settings.close(true);
      syncButtons();
      if (keyboard) objectButtons.get(letterRevealed ? 'letter' : 'projector').focus({ preventScroll: true });
    });
    syncButtons();
    if (keyboard && !settingsRoot.contains(document.activeElement)) settings.focus();
  }

  async function open(id, keyboard = false, part) {
    if (pendingMemory || paper.moving() || !story.canOpen(id)) return;
    if (story.finaleWaiting) {
      if (!story.open(id)) return;
      audio.unlock();
      syncButtons();
      viewport.style.cursor = '';
      announcement.textContent = '';
      if (keyboard) settings.focus();
      await finale.showHint();
      playProjector(true, keyboard);
      return;
    }
    const atReveal = story.phase === 'reveal';
    const startsWithGesture = id === 'suan-somdet' || id === 'valentine';
    if (id === 'photobooth' || !assets.ready(id) && !startsWithGesture) {
      pendingMemory = true;
      sceneLoad.textContent = copy.viewer.sceneLoading;
      sceneLoad.hidden = false;
      const prepare = () => id === 'photobooth' ? paper.prepare() : assets.prepare(id);
      try {
        await prepare();
        sceneLoad.hidden = true;
      } catch {
        sceneLoad.textContent = copy.viewer.sceneRetry;
        clock.after(3800, () => {
          if (!pendingMemory && sceneLoad.textContent === copy.viewer.sceneRetry) sceneLoad.hidden = true;
        });
        return;
      } finally {
        pendingMemory = false;
        delete desk.dataset.entry;
      }
    }
    if (!story.open(id)) return;
    audio.unlock();
    returnFocus = keyboard;
    hideIntro();
    syncButtons();
    viewport.style.cursor = '';
    announcement.textContent = '';
    if (id === 'projector') {
      playProjector(false, keyboard);
      return;
    }
    memoryPanel.dataset.memory = id;
    memoryPanel.setAttribute('aria-label', copy.memories[id].object);
    if (id === 'letter') {
      activeView = await finale.readLetter(atReveal);
      memoryPanel.hidden = false;
      story.finishOpening();
      if (keyboard) activeView.focus();
      return;
    }
    if (id !== 'photobooth' && id !== 'cinema') audio.contact();
    const arrival = scene.approach(id).then(() => story.finishOpening());
    const complete = (action) => {
      story.perform(action);
      if (story.hasCompleted(id)) memoryTip.hidden = true;
    };
    if (startsWithGesture) activeView = views.open(id, complete, close, arrival);
    await arrival;
    memoryPanel.hidden = false;
    memoryControls.hidden = false;
    memoryControls.dataset.memory = id;
    memoryTip.textContent = copy.memories[id].tip || '';
    memoryTip.hidden = !memoryTip.textContent || story.hasCompleted(id);
    if (!startsWithGesture) activeView = views.open(id, complete, close);
    if (keyboard) activeView.focus();
    if (id === 'photobooth' && part) activeView.select(part);
  }

  async function close(keyboard = false) {
    if (paper.moving() || activeView?.busy?.()) return;
    if (!story.close()) return;
    const previous = story.memory;
    activeView?.close();
    activeView = null;
    sceneLoad.hidden = true;
    memoryTip.hidden = true;
    memoryPanel.hidden = true;
    memoryControls.hidden = true;
    viewport.style.cursor = '';
    await scene.retreat();
    if (story.finishClosing()) {
      introPending = true;
      scene.showNotification(false);
    }
    if (story.notifyFinale()) {
      hideIntro();
      scene.showNotification(true, copy.finale.phoneLabel);
      audio.notification();
      clock.tween(3200, audio.fadeMusic);
      announcement.textContent = copy.finale.notification;
      syncButtons();
      if (keyboard || returnFocus) objectButtons.get('instagram').focus({ preventScroll: true });
      return;
    }
    syncButtons();
    if (keyboard || returnFocus) (objectButtons.get(previous) || paperButtons.values().next().value)?.focus({ preventScroll: true });
    showIntroWhenReady();
  }

  async function startEnding(days = daysTogether) {
    if (!story.beginEnding()) return false;
    desk.setAttribute('data-ending', '');
    activeView?.close({ keepAmbience: true });
    activeView = null;
    memoryPanel.hidden = true;
    memoryControls.hidden = true;
    viewport.style.cursor = '';
    announcement.textContent = '';
    syncButtons();
    await runEnding({ scene, clock, layer: endingScreen, announcement, days });
    story.finishEnding();
    if (import.meta.env.DEV) scene.sampleEndingHold();
    return true;
  }

  for (const id of [...Object.keys(memoryActions), 'projector', 'letter']) {
    if (id === 'photobooth') continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'object-button';
    button.textContent = copy.memories[id].object;
    button.hidden = true;
    button.addEventListener('click', (event) => open(id, event.detail === 0));
    objectButtons.set(id, button);
    objects.append(button);
  }

  for (const part of ['strip', 'note']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'object-button';
    button.hidden = true;
    button.addEventListener('click', (event) => open('photobooth', event.detail === 0, part));
    paperButtons.set(part, button);
    objects.append(button);
  }

  viewport.addEventListener('pointerdown', (event) => {
    if (story.ending) return;
    const hit = scene.hit(event.clientX, event.clientY);
    if (story.readingLetter) {
      endingTap = !hit && event.isPrimary && event.button === 0
        ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
      return;
    }
    const label = activeView?.labelDrag?.();
    label?.beginDrag(event, viewport, hit);
    const canDrag = !pendingMemory && hit?.memory === 'photobooth'
      && (story.canOpen('photobooth') || story.memory === 'photobooth' && activeView?.canDragPaper());
    paper.begin(event, canDrag ? hit.part : undefined);
  });
  function endDrag(event, cancelled) {
    if (story.ending) return;
    if (story.readingLetter) {
      if (cancelled && endingTap?.id === event.pointerId) endingTap = undefined;
      return;
    }
    paper.end(event, cancelled);
    activeView?.labelDrag?.()?.endDrag(event, cancelled);
  }
  viewport.addEventListener('pointerup', (event) => endDrag(event, false));
  viewport.addEventListener('pointercancel', (event) => endDrag(event, true));
  viewport.addEventListener('lostpointercapture', (event) => endDrag(event, true));

  function toggleLamp() {
    const lit = scene.toggleLamp();
    lampButton.setAttribute('aria-pressed', String(lit));
    if (!lit) audio.lampSwitchOff();
  }
  lampButton.addEventListener('click', toggleLamp);

  viewport.addEventListener('click', (event) => {
    if (paper.consumeClick() || paper.moving() || activeView?.labelDrag?.()?.consumeClick()) return;
    if (!story.finaleWaiting && !['waiting', 'desk', 'memory', 'reveal'].includes(story.phase)) return;
    const hit = scene.hit(event.clientX, event.clientY);
    if (story.finaleWaiting) {
      open(hit?.memory);
      return;
    }
    if (story.readingLetter) {
      const start = endingTap;
      endingTap = undefined;
      if (!hit && start && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) startEnding();
      return;
    }
    if (hit?.memory === 'desk-lamp') {
      toggleLamp();
      return;
    }
    if (story.phase === 'waiting') return;
    if (hit?.memory === 'photobooth-decoration') return;
    if (story.phase === 'desk') open(hit?.memory, false, hit?.part);
    else if (story.phase === 'reveal' && story.canOpen(hit?.memory)) open(hit.memory);
    else if (hit?.memory === story.memory && activeView?.hasPart?.(hit.part)) activeView.select(hit.part);
    else if (hit?.memory !== story.memory) close();
  });
  viewport.addEventListener('pointermove', (event) => {
    if (story.ending) return;
    if (story.readingLetter) {
      if (endingTap?.id === event.pointerId && Math.hypot(event.clientX - endingTap.x, event.clientY - endingTap.y) >= 8) {
        endingTap = undefined;
      }
      return;
    }
    if (activeView?.labelDrag?.()?.moveDrag(event, viewport)) return;
    paper.move(event, viewport);
    if (paper.moving()) return;
    if (!story.finaleWaiting && !['waiting', 'desk', 'memory', 'reveal'].includes(story.phase)) return;
    const hit = scene.hit(event.clientX, event.clientY);
    const selectable = story.phase === 'memory'
      ? hit?.memory === story.memory && activeView?.hasPart?.(hit.part)
      : story.canOpen(hit?.memory);
    viewport.style.cursor = selectable || (!story.finaleWaiting && hit?.memory === 'desk-lamp') ? 'pointer' : '';
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || story.ending || story.readingLetter) return;
    if (settings.close(true) || settings.isFullscreen()) return;
    if (!story.finaleLocked) close(true);
  });

  portraitTouch.addEventListener('change', syncGate);
  function begin(event) {
    if (portraitTouch.matches && !event) return;
    if (!story.start()) return;
    audio.unlock();
    if (event) audio.startMusic();
    audio.startBackground();
    const keyboard = event?.detail === 0;
    syncGate();
    syncButtons();
    clock.after(4000, () => {
      if (!story.notify()) return;
      scene.showNotification(true);
      audio.notification();
      syncButtons();
      announcement.textContent = copy.notificationLabel;
      if (keyboard) objectButtons.get('instagram').focus({ preventScroll: true });
    });
  }
  start.addEventListener('click', begin);
  document.addEventListener('visibilitychange', syncGate);
  views.prewarmProps();
  assets.warm('image');
  await assets.warm('video', (progress) => { percent.value = `${Math.round(72 + 28 * progress)}%`; });
  desk.dataset.entry = 'ready';
  await clock.tween(reduceMotion.matches ? 0 : 1900, () => {});
  loader.hidden = true;
  delete desk.dataset.entry;
  ready = true;
  scene.startRain();
  syncGate();

  if (import.meta.env.DEV) {
    const { installDevTools } = await import('./dev-tools.js');
    installDevTools({ story, scene, assets, open, syncButtons, syncGate, startEnding });
  }
}

initialize().catch((cause) => {
  console.error('Desk initialization failed', cause);
  error.removeAttribute('hidden');
  error.textContent ||= 'เปิดฉากไม่ได้ ลองโหลดหน้าอีกครั้ง';
});
