import { MathUtils, Vector3 } from 'three';
import { makeVideo, refreshVideoFrames } from './media.js';

export function createFinale({ story, scene, clock, audio, reduceMotion, config, labels, panel, layer, hint, assets, setProjectionAction }) {
  const wait = (duration) => clock.tween(duration, () => {});
  const motionTime = (duration) => reduceMotion.matches ? 0 : duration;
  const fades = 240;

  async function showHint() {
    await scene.approach('instagram');
    scene.showNotification(true, labels.hint);
    hint.textContent = labels.hint;
    hint.hidden = false;
    await wait(2650);
    hint.hidden = true;
    scene.showNotification(false);
    story.revealProjector();
    await scene.approachProjector();
  }

  function project(atProp, onReturn) {
    story.startProjection();
    const controller = new AbortController();
    const { signal } = controller;
    layer.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    const cleanups = [];
    const view = { signal, routeMedia: audio.routeMedia, draw: scene.render,
      cleanup: (dispose) => cleanups.push(dispose), reportError: showProblem };
    let projection;
    let film;
    let status;
    let started = false;
    let returning = false;
    let failed = false;
    let movement = Promise.resolve();
    let fullscreen = false;

    async function finish(ended) {
      if (returning) return;
      returning = true;
      setProjectionAction();
      status?.remove();
      await movement;
      if (fullscreen) {
        layer.classList.remove('full-film');
        await wait(motionTime(fades));
      }
      await scene.retreat();
      controller.abort();
      projection?.close();
      cleanups.reverse().forEach((dispose) => dispose());
      layer.replaceChildren();
      audio.isolateVideo(false);
      const first = story.finishProjection(ended);
      if (first) {
        await scene.dropLetter(audio.letterImpact);
        await scene.approachTo('letter', 1850);
        story.finishReveal();
      }
      scene.render();
      onReturn(first, ended);
    }

    function showPrompt(message) {
      status?.remove();
      status = document.createElement('p');
      status.className = 'projection-prompt';
      status.textContent = message;
      status.setAttribute('role', 'status');
      layer.append(status);
    }

    async function showProblem() {
      if (returning || failed) return;
      failed = true;
      setProjectionAction();
      showPrompt(labels.error);
      await wait(3000);
      finish(false);
    }

    function play() {
      audio.isolateVideo(true);
      film.play().catch((cause) => {
        if (returning || failed || !navigator.onLine) return;
        if (!started) audio.isolateVideo(false);
        if (cause.name === 'NotAllowedError') {
          showPrompt(labels.playInSettings);
          setProjectionAction(labels.play, play);
        } else if (cause.name !== 'AbortError') {
          showProblem();
        }
      });
    }

    if (!config.projector?.video) {
      showProblem();
      return;
    }
    film = makeVideo(assets.location(config.projector.video), view, false, {
      original: assets.original(config.projector.video), completeOnPlay: false, exclusive: true
    });
    film.className = 'projection-film';
    film.inert = true;
    film.disableRemotePlayback = true;
    layer.append(film);
    projection = scene.createProjection(film);
    refreshVideoFrames(film, view);
    film.addEventListener('playing', () => {
      if (returning || failed) return;
      setProjectionAction();
      status?.remove();
      if (started) return;
      started = true;
      projection.illuminate();
      scene.render();
      movement = (async () => {
        // Once the film is playing, keep the replay camera timing in sync with the projection.
        if (!atProp) await scene.travel('projector', 950);
        await wait(motionTime(850));
        if (returning) return;
        await scene.travelTo(projection.frame, 2300);
        if (returning) return;
        fullscreen = true;
        layer.classList.add('full-film');
      })();
    }, { signal });
    film.addEventListener('ended', () => finish(true), { once: true, signal });
    play();
  }

  async function readLetter(atReveal) {
    if (!atReveal) await scene.approach('letter');
    const animate = (duration, update) => clock.tween(motionTime(duration), (progress) => {
      update(MathUtils.smootherstep(progress, 0, 1));
      scene.render(true);
    });
    const message = config.letter?.text || labels.letterFallback;
    if (!story.letterOpened) {
      scene.letter.write(message);
      audio.effect();
      await animate(580, scene.letter.openFlap);
      audio.effect();
      await animate(730, scene.letter.slide);
      audio.effect();
      await animate(780, scene.letter.unfold);
      story.markLetterOpen();
    }
    await scene.approachTo((aspect) => {
      const target = scene.letter.subject();
      const offset = new Vector3(0, 0.297, 0.032).multiplyScalar(Math.max(1, 1.04 / aspect));
      return { target, position: target.clone().add(offset) };
    }, 900);
    const text = document.createElement('article');
    text.className = 'visually-hidden';
    text.tabIndex = 0;
    text.textContent = message;
    panel.append(text);
    audio.readLetter(true);
    return {
      focus: () => text.focus({ preventScroll: true }),
      close({ keepAmbience = false } = {}) {
        text.remove();
        if (!keepAmbience) audio.readLetter(false);
      }
    };
  }

  return { showHint, project, readLetter };
}
