import { MathUtils } from 'three';
import { imageTexture } from './scene/paper.js';
import { paperPlacement } from './scene/photobooth.js';

export function createPaperInteraction({ scene, story, clock, reduceMotion, audio, assets, content, labels }) {
  let imageRequest;
  let moving = false;
  let drag;
  let suppressClick = false;
  let refreshControls;
  scene.booth.setNarrative(content.narrative);

  function prepare() {
    imageRequest ??= assets.image(content.strip).then(() => imageTexture(assets.location(content.strip)))
      .then((map) => { scene.booth.setPhoto(map); scene.render(); })
      .catch((error) => { imageRequest = undefined; throw error; });
    return imageRequest;
  }

  function extracted(part) {
    return story.hasPaperAction(`extract-${part}`);
  }

  function label(part) {
    if (part === 'strip') return extracted(part) ? labels.inspectStrip : labels.extractStrip;
    return extracted(part) ? labels.openNote : labels.extractNote;
  }

  async function slide(part, start, target) {
    moving = true;
    if (target === 1) audio.paperSlide();
    await clock.tween(reduceMotion.matches ? 0 : 560, (progress) => {
      scene.booth.slide(part, MathUtils.lerp(start, target, MathUtils.smootherstep(progress, 0, 1)));
      scene.render(true);
    });
    if (target === 1) story.performPaper(`extract-${part}`);
    moving = false;
    refreshControls?.();
    scene.render();
  }

  function bind(view) {
    let inspecting;
    let transitioning = false;
    const spoken = document.createElement('p');
    spoken.className = 'visually-hidden';
    spoken.setAttribute('role', 'status');
    view.panel.append(spoken);
    const controls = {};
    async function select(part) {
      if (moving || transitioning || inspecting === part) return;
      if (!extracted(part)) {
        await slide(part, 0, 1);
        if (!inspecting) return;
      }
      transitioning = true;
      await scene.inspectPaper(part);
      if (part === 'note') {
        if (!story.hasPaperAction('unfold-note')) {
          audio.paperUnfold();
          await view.animate(650, scene.booth.unfold);
          story.performPaper('unfold-note');
        }
        spoken.textContent = content.narrative;
      } else {
        story.performPaper('inspect-strip');
        spoken.textContent = labels.strip;
      }
      transitioning = false;
      inspecting = part;
      refreshControls();
    }
    for (const part of ['strip', 'note']) {
      controls[part] = view.bindPart(part, label(part), () => select(part));
    }
    refreshControls = () => {
      for (const part of ['strip', 'note']) {
        controls[part].textContent = label(part);
        controls[part].hidden = inspecting === part;
      }
      if (inspecting) view.panel.focus({ preventScroll: true });
    };
    view.cleanup(() => { refreshControls = undefined; });
    return { select, canDrag: () => !transitioning && !inspecting, isBusy: () => transitioning };
  }

  function begin(event, part) {
    suppressClick = false;
    if (moving || drag || !part || extracted(part) || !event.isPrimary || event.button !== 0) return;
    const depth = scene.deskDepth(event.clientX, event.clientY);
    if (depth === undefined) return;
    drag = { part, id: event.pointerId, x: event.clientX, y: event.clientY, depth, progress: 0, active: false };
  }

  function move(event, target) {
    if (drag?.id !== event.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
      drag.active = true;
      target.setPointerCapture(event.pointerId);
      target.style.cursor = 'grabbing';
    }
    const depth = scene.deskDepth(event.clientX, event.clientY);
    if (depth === undefined) return;
    const { from, to } = paperPlacement[drag.part];
    drag.progress = MathUtils.clamp((depth - drag.depth) / (to - from), 0, 1);
    scene.booth.slide(drag.part, drag.progress);
    scene.render(true);
  }

  function end(event, cancelled) {
    if (drag?.id !== event.pointerId) return;
    const { active, part, progress } = drag;
    drag = undefined;
    if (!active) return;
    suppressClick = true;
    slide(part, progress, !cancelled && progress >= 0.55 ? 1 : 0);
  }

  return { prepare, bind, label, begin, move, end,
    moving: () => moving || Boolean(drag?.active),
    consumeClick() {
      const consumed = suppressClick;
      suppressClick = false;
      return consumed;
    }
  };
}
