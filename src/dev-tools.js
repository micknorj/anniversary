import { memoryActions } from './story.js';
import { relationshipDays } from './ending.js';

export function installDevTools({ story, scene, assets, open, syncButtons, syncGate, startEnding }) {
  function desk() {
    if (story.phase === 'start') story.start();
    if (story.phase === 'waiting') story.notify();
    if (story.phase === 'reveal') {
      story.close();
      story.finishClosing();
    }
    if (story.phase !== 'desk') throw new Error('Return to the desk before using development tools.');
    syncGate();
    syncButtons();
  }

  function complete(memory) {
    if (!story.open(memory)) throw new Error('Development memory is locked.');
    story.finishOpening();
    for (const action of memoryActions[memory]) story.perform(action);
    story.close();
    story.finishClosing();
  }

  function unlock() {
    desk();
    if (!story.canOpen('cinema')) complete('instagram');
    syncButtons();
  }

  function projector() {
    unlock();
    if (!story.canOpen('projector')) {
      for (const memory of Object.keys(memoryActions)) complete(memory);
      story.notifyFinale();
      story.open('instagram');
      story.revealProjector();
      scene.reveal('projector');
      story.startProjection();
      story.finishProjection(false);
    }
    syncButtons();
  }

  function letter() {
    if (story.readingLetter) return Promise.resolve();
    projector();
    if (!story.canOpen('letter')) {
      story.open('projector');
      story.startProjection();
      story.finishProjection(true);
      scene.reveal('letter');
      story.finishReveal();
      desk();
    }
    return open('letter');
  }

  window.memoryDeskDev = Object.freeze({
    unlock,
    open(memory) {
      unlock();
      if (!Object.hasOwn(memoryActions, memory)) throw new Error('Unknown memory');
      return open(memory);
    },
    completeAll() {
      unlock();
      for (const memory of Object.keys(memoryActions)) complete(memory);
      return { finaleReady: story.finalReady };
    },
    projector() {
      projector();
      return open('projector');
    },
    letter,
    async ending({ openingDate } = {}) {
      const days = openingDate === undefined ? undefined : relationshipDays(openingDate);
      await letter();
      return startEnding(days);
    },
    simulateLoad(memory, outcome = 'delay') {
      const { ready, prepare } = assets;
      assets.ready = (id) => id === memory ? false : ready(id);
      assets.prepare = async (id) => {
        if (id !== memory) return prepare(id);
        assets.ready = ready;
        assets.prepare = prepare;
        if (outcome === 'error') throw new Error('Development fixture failure');
        await new Promise((resolve) => setTimeout(resolve, 1800));
        return prepare(id);
      };
    }
  });

  const preview = new URLSearchParams(location.search).get('endingPreview');
  if (preview !== null) {
    window.memoryDeskDev.ending({ openingDate: preview || undefined })
      .catch((error) => console.error('Ending preview failed', error));
  }
}
