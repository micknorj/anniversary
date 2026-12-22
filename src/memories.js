import { MathUtils } from 'three';
import { makeVideo, showCompactVideo } from './media.js';
import { createInstantPhoto } from './scene/paper.js';

function node(type, className, text) {
  const element = document.createElement(type);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function button(text, action, signal) {
  const control = node('button', '', text);
  control.type = 'button';
  control.addEventListener('click', action, { signal });
  return control;
}

function memoryCaption(message) {
  if (!message?.trim()) return null;
  const caption = node('p', 'memory-card memory-writing memory-caption', message);
  caption.tabIndex = 0;
  return caption;
}

function showInstagram(view, content, labels) {
  const pages = content.screenshots;
  if (!pages.length) {
    view.reportError();
    return;
  }
  const gallery = node('div', 'memory-card instagram-view');
  const scroll = node('div', 'instagram-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('aria-label', labels.screenshot);
  const image = node('img');
  const navigation = node('nav', 'screenshot-navigation');
  let page = 0;
  let loaded = false;
  const read = new Set();
  function navigate(index, event) {
    show(index);
    if (event.detail === 0) scroll.focus({ preventScroll: true });
  }
  const back = button(labels.previous, (event) => navigate(page - 1, event), view.signal);
  const next = button(labels.next, (event) => navigate(page + 1, event), view.signal);
  navigation.append(back, next);
  scroll.append(image);
  gallery.append(scroll);
  if (pages.length > 1) gallery.append(navigation);
  const caption = memoryCaption(content.message);
  if (caption) {
    const layout = node('div', 'instagram-layout');
    layout.append(gallery, caption);
    view.panel.append(layout);
  } else {
    view.panel.append(gallery);
  }

  function detectRead() {
    if (loaded && scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 5) {
      read.add(page);
      next.disabled = page === pages.length - 1;
      if (read.size === pages.length) view.complete('read');
    }
  }

  function show(index) {
    if (index < 0 || index >= pages.length) return;
    loaded = false;
    page = index;
    scroll.scrollTop = 0;
    image.alt = `${labels.screenshot} ${page + 1}`;
    image.src = view.url(pages[page]);
    back.disabled = page === 0;
    next.disabled = page === pages.length - 1 || !read.has(page);
  }
  image.addEventListener('load', () => {
    loaded = true;
    detectRead();
  }, { signal: view.signal });
  image.addEventListener('error', view.reportError, { signal: view.signal });
  scroll.addEventListener('scroll', detectRead, { passive: true, signal: view.signal });
  const size = new ResizeObserver(detectRead);
  size.observe(scroll);
  view.cleanup(() => size.disconnect());
  show(0);
}

function showValentine(view, content, arrival) {
  let arrived = false;
  const video = makeVideo(view.url(content.video), view, false, {
    completeOnPlay: false, audibleAfter: arrival, canDuck: () => arrived && !video.muted
  });
  const card = node('article', 'memory-card valentine-view');
  card.append(video, node('p', 'memory-writing', content.message));
  view.panel.append(card);

  video.addEventListener('playing', () => {
    if (arrived) {
      view.complete('play');
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, { signal: view.signal });

  // Request playback with the object click and start the visible clip once the camera arrives.
  video.play().catch(() => {});
  arrival.then(async () => {
    if (view.signal.aborted) return;
    arrived = true;
    try {
      await video.play();
    } catch (error) {
      if (error.name !== 'NotAllowedError' || view.signal.aborted) return;
      video.muted = true;
      await video.play().catch(view.reportError);
    }
  });
}

function inspectInstantPhoto(view, content, labels, place) {
  const card = node('article', 'memory-card instant-reader');
  function turn() {
    const reverse = flip.getAttribute('aria-pressed') === 'false';
    flip.setAttribute('aria-pressed', String(reverse));
    face.setAttribute('aria-pressed', String(reverse));
    image.setAttribute('aria-hidden', String(reverse));
    back.setAttribute('aria-hidden', String(!reverse));
    if (reverse) view.complete('reverse');
  }
  const flip = button(labels.reverse, turn, view.signal);
  flip.setAttribute('aria-pressed', 'false');
  const image = node('img', 'instant-front');
  image.alt = labels.instantPhoto;
  image.src = view.url(content.photo);
  const back = node('span', 'memory-writing instant-back', content.message);
  back.setAttribute('aria-hidden', 'true');
  back.setAttribute('aria-live', 'polite');
  const face = button('', turn, view.signal);
  face.className = 'instant-face';
  face.classList.toggle('instant-reduced', view.reduceMotion);
  face.setAttribute('aria-label', labels.instantPhoto);
  face.setAttribute('aria-pressed', 'false');
  const sides = node('span', 'instant-sides');
  sides.append(image, back);
  face.append(sides);
  const close = button(labels.closePhoto, async () => {
    flip.disabled = face.disabled = close.disabled = true;
    card.hidden = true;
    if (await place()) view.exit();
  }, view.signal);
  close.className = 'inline-close';
  flip.className = 'instant-flip';
  const controls = node('div', 'instant-actions');
  controls.append(flip, close);
  card.append(face, controls);
  view.panel.append(card);
  flip.focus({ preventScroll: true });
}

export function createMemoryViews({ scene, clock, reduceMotion, audio, config, labels, panel, controls, assets, paper, popcorn }) {
  const url = assets.location;
  const showInstantPhoto = createInstantPhoto();

  function prewarmProps() {
    popcorn.prepare().catch(() => {});
    paper.prepare().catch(() => {});
  }

  function open(id, complete, exit, arrival) {
    const controller = new AbortController();
    const { signal } = controller;
    const disposers = [];
    const parts = new Map();
    let mediaError;
    let interaction;

    function reportError() {
      if (signal.aborted || mediaError) return;
      mediaError = node('p', 'memory-error', labels.mediaError);
      mediaError.setAttribute('role', 'status');
      panel.append(mediaError);
    }

    const view = {
      signal, panel, controls, complete, exit, url, reportError, reduceMotion: reduceMotion.matches,
      setLoading: (loading) => {
        if (signal.aborted && loading) return;
        const indicator = document.querySelector('#scene-load');
        indicator.textContent = labels.sceneLoading;
        indicator.hidden = !loading;
      },
      routeMedia: audio.routeMedia,
      effect: audio.effect,
      duckBackground: audio.duckBackground,
      cleanup: (dispose) => disposers.push(dispose),
      prop: scene.prop,
      draw: scene.render,
      wait: (duration) => clock.tween(reduceMotion.matches ? 0 : duration, () => {}, signal),
      animate: (duration, draw) => clock.tween(reduceMotion.matches ? 0 : duration, (progress) => {
        draw(MathUtils.smootherstep(progress, 0, 1));
        scene.render(true);
      }, signal),
      bindPart(part, label, action, visible = false) {
        parts.set(part, action);
        const control = button(label, action, signal);
        if (!visible) control.className = 'paper-command';
        controls.append(control);
        return control;
      }
    };

    try {
      switch (id) {
        case 'instagram': showInstagram(view, config.instagram, labels); break;
        case 'valentine': showValentine(view, config.valentine, arrival); break;
        case 'cinema':
          popcorn.prepare().then(() => {
            if (!signal.aborted) interaction = popcorn.bind(view);
          }).catch(reportError);
          break;
        case 'suan-somdet':
          showCompactVideo(view, config.suanSomdet, labels.cameraVideo, arrival, labels.playCameraVideo);
          break;
        case 'polaroid':
          showInstantPhoto(view, config.polaroid, (place) => inspectInstantPhoto(view, config.polaroid, labels, place))
            .catch(reportError);
          break;
        case 'photobooth':
          interaction = paper.bind(view);
          break;
      }
    } catch {
      reportError();
    }

    return {
      canDragPaper: () => interaction?.canDrag?.(),
      labelDrag: () => id === 'cinema' ? interaction : undefined,
      busy: () => interaction?.isBusy(),
      hasPart: (part) => parts.has(part),
      select: (part) => parts.get(part)?.(),
      collapse() {
        const close = panel.querySelector('.inline-close');
        if (!close) return false;
        close.click();
        return true;
      },
      focus() {
        (panel.querySelector('video[controls], .instagram-scroll') || panel).focus({ preventScroll: true });
      },
      close() {
        controller.abort();
        disposers.reverse().forEach((dispose) => dispose());
        panel.replaceChildren();
        panel.removeAttribute('aria-label');
        controls.replaceChildren();
      }
    };
  }

  return { open, prewarmProps };
}
