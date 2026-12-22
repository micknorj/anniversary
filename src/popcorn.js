import { MathUtils, Vector3 } from 'three';
import { imageTexture } from './scene/paper.js';

export function createPopcornInteraction({ scene, story, assets, content, labels }) {
  const message = content.message?.trim() || labels.popcornPlaceholder;
  let prepared;

  function prepare() {
    prepared ??= (async () => {
      if (content.photo) {
        await assets.prepare('cinema');
        scene.popcorn.setPhoto(await imageTexture(assets.location(content.photo)));
      }
      scene.popcorn.setMessage(message);
      scene.render();
    })().catch((error) => {
      prepared = undefined;
      throw error;
    });
    return prepared;
  }

  function bind(view) {
    let moving = false;
    let drag;
    let suppressClick = false;
    const announcement = document.createElement('p');
    announcement.className = 'visually-hidden';
    announcement.setAttribute('role', 'status');
    view.panel.append(announcement);
    const writable = story.hasCinemaAction('read-label');
    if (writable) announcement.textContent = message;

    async function peel(start = 0) {
      if (moving || story.hasCinemaAction('peel')) return;
      moving = true;
      if (await view.animate(710 * (1 - start), (progress) => scene.popcorn.peel(MathUtils.lerp(start, 1, progress)))
        && await view.animate(620, scene.popcorn.settle)) {
        view.complete('peel');
        peelButton.hidden = true;
        readButton.hidden = false;
        announcement.textContent = labels.popcornPhotoShown;
      }
      moving = false;
    }

    function beginDrag(event, target, hit) {
      suppressClick = false;
      if (hit?.memory !== 'cinema' || !['peel', 'label-surface'].includes(hit.part)
        || drag || moving || story.hasCinemaAction('peel') || !event.isPrimary || event.button !== 0) return;
      const distance = MathUtils.clamp(target.clientHeight * 0.22, 76, 155);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance, progress: 0, active: false };
    }

    function moveDrag(event, target) {
      if (drag?.id !== event.pointerId) return false;
      const travel = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      if (!drag.active && travel < 7) return false;
      if (!drag.active) {
        drag.active = true;
        target.setPointerCapture(event.pointerId);
        target.style.cursor = 'grabbing';
      }
      drag.progress = MathUtils.clamp((travel - 7) / drag.distance, 0, 1);
      scene.popcorn.peel(drag.progress);
      scene.render(true);
      return true;
    }

    async function endDrag(event, cancelled) {
      if (drag?.id !== event.pointerId) return;
      const { active, progress } = drag;
      drag = undefined;
      if (!active) return;
      suppressClick = true;
      if (!cancelled && progress >= 0.42) {
        await peel(progress);
      } else {
        moving = true;
        await view.animate(210, (amount) => scene.popcorn.peel(progress * (1 - amount)));
        moving = false;
      }
    }

    async function readLabel() {
      if (moving || !story.hasCinemaAction('peel')) return;
      moving = true;
      const target = scene.popcorn.labelPosition();
      const shot = (aspect) => {
        const offset = new Vector3(0.028, 0.265, 0.101).multiplyScalar(Math.max(1, 0.95 / aspect));
        return { target, position: target.clone().add(offset) };
      };
      shot.focus = 4;
      await scene.approachTo(shot, 900);
      if (!story.hasCinemaAction('read-label') && await view.animate(680, scene.popcorn.flip)) {
        view.complete('read-label');
        readButton.textContent = labels.popcornRead;
        announcement.textContent = message;
      }
      moving = false;
    }

    const peelButton = view.bindPart('peel', labels.popcornPeel, () => peel());
    const readButton = view.bindPart('read-label', writable ? labels.popcornRead : labels.popcornFlip, readLabel);
    peelButton.hidden = story.hasCinemaAction('peel');
    readButton.hidden = !story.hasCinemaAction('peel');
    return {
      beginDrag, moveDrag, endDrag, isBusy: () => moving || Boolean(drag?.active),
      consumeClick() {
        const consumed = suppressClick;
        suppressClick = false;
        return consumed;
      }
    };
  }

  return { prepare, bind };
}
