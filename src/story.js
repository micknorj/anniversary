export const memoryActions = Object.freeze({
  instagram: ['read'],
  valentine: ['play'],
  cinema: ['peel', 'read-label'],
  'suan-somdet': ['play'],
  polaroid: ['reverse'],
  photobooth: ['extract-strip', 'inspect-strip', 'extract-note', 'unfold-note']
});

export class Story {
  phase = 'start';
  memory = null;
  #actions = new Set();
  #completed = new Set();
  #unlocked = false;
  #paperActions = new Set();
  #cinemaActions = new Set();
  #projector = 'hidden';
  #letter = 'hidden';

  get finalReady() {
    return this.phase === 'desk' && this.#completed.size === Object.keys(memoryActions).length;
  }

  get letterOpened() {
    return this.#letter === 'open';
  }

  get finaleWaiting() {
    return this.phase === 'final-notification';
  }

  get ending() {
    return this.phase === 'ending' || this.phase === 'ended';
  }

  get readingLetter() {
    return this.phase === 'memory' && this.memory === 'letter' && this.letterOpened;
  }

  get finaleLocked() {
    return this.finaleWaiting || this.phase === 'final-phone' || this.phase === 'projection' || this.phase === 'revealing'
      || (this.phase === 'opening' && this.memory === 'projector');
  }

  hasCompleted(memory) {
    return this.#completed.has(memory);
  }

  hasCinemaAction(action) {
    return this.#cinemaActions.has(action);
  }

  hasPaperAction(action) {
    return this.#paperActions.has(action);
  }

  performPaper(action) {
    const extracting = action === 'extract-strip' || action === 'extract-note';
    if (!memoryActions.photobooth.includes(action) || !this.#unlocked
      || !(this.phase === 'memory' && this.memory === 'photobooth' || this.phase === 'desk' && extracting)) return false;
    if ((action === 'inspect-strip' && !this.hasPaperAction('extract-strip'))
      || (action === 'unfold-note' && !this.hasPaperAction('extract-note'))) return false;
    this.#paperActions.add(action);
    if (memoryActions.photobooth.every((required) => this.#paperActions.has(required))) this.#completed.add('photobooth');
    return true;
  }

  notifyFinale() {
    if (!this.finalReady || this.#projector !== 'hidden') return false;
    this.#projector = 'notified';
    this.phase = 'final-notification';
    return true;
  }

  start() {
    if (this.phase !== 'start') return false;
    this.phase = 'waiting';
    return true;
  }

  notify() {
    if (this.phase !== 'waiting') return false;
    this.phase = 'desk';
    return true;
  }

  canOpen(memory) {
    if (this.finaleWaiting) return memory === 'instagram';
    if (this.phase === 'reveal') return memory === this.memory;
    if (this.phase === 'desk' && memory === 'projector') return this.#projector === 'visible';
    if (this.phase === 'desk' && memory === 'letter') return this.#letter !== 'hidden';
    return this.phase === 'desk' && Object.hasOwn(memoryActions, memory)
      && (memory === 'instagram' || this.#unlocked);
  }

  open(memory) {
    if (!this.canOpen(memory)) return false;
    if (this.finaleWaiting) {
      this.phase = 'final-phone';
      return true;
    }
    this.memory = memory;
    this.#actions.clear();
    if (memory === 'cinema') this.#cinemaActions.add('entered');
    this.phase = 'opening';
    return true;
  }

  finishOpening() {
    if (this.phase !== 'opening') return;
    this.phase = 'memory';
  }

  perform(action) {
    if (this.phase !== 'memory' || !memoryActions[this.memory]?.includes(action)) return false;
    if (this.memory === 'photobooth') return this.performPaper(action);
    const actions = this.memory === 'cinema' ? this.#cinemaActions : this.#actions;
    if (this.memory === 'cinema' && action === 'read-label' && !actions.has('peel')) return false;
    actions.add(action);
    if (memoryActions[this.memory].every((required) => actions.has(required))) {
      this.#completed.add(this.memory);
    }
    return true;
  }

  close() {
    if (this.readingLetter) return false;
    if (this.phase !== 'memory' && this.phase !== 'reveal') return false;
    this.phase = 'closing';
    return true;
  }

  finishClosing() {
    if (this.phase !== 'closing') return false;
    const unlocked = !this.#unlocked && this.#completed.has('instagram');
    if (unlocked) this.#unlocked = true;
    this.memory = null;
    this.phase = 'desk';
    return unlocked;
  }

  revealProjector() {
    if (this.phase !== 'final-phone') return false;
    this.#projector = 'visible';
    this.phase = 'revealing';
    this.memory = 'projector';
    return true;
  }

  finishReveal() {
    if (this.phase === 'revealing') this.phase = 'reveal';
  }

  startProjection() {
    if ((this.phase !== 'opening' && this.phase !== 'revealing') || this.memory !== 'projector') return false;
    this.phase = 'projection';
    return true;
  }

  finishProjection(ended) {
    if (this.phase !== 'projection') return false;
    this.phase = 'desk';
    this.memory = null;
    if (!ended || this.#letter !== 'hidden') return false;
    this.#letter = 'sealed';
    this.phase = 'revealing';
    this.memory = 'letter';
    return true;
  }

  markLetterOpen() {
    if (this.phase !== 'opening' || this.memory !== 'letter' || this.#letter !== 'sealed') return;
    this.#letter = 'open';
  }

  beginEnding() {
    if (!this.readingLetter) return false;
    this.memory = null;
    this.phase = 'ending';
    return true;
  }

  finishEnding() {
    if (this.phase === 'ending') this.phase = 'ended';
  }
}
