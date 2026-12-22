const storageKey = 'memory-desk.settings';
const modes = ['auto', 'high', 'medium', 'low'];

export function readSettings(storage) {
  try {
    const saved = JSON.parse((storage || globalThis.localStorage).getItem(storageKey));
    return {
      quality: modes.includes(saved?.quality) ? saved.quality : 'auto',
      volume: Number.isFinite(saved?.volume) ? Math.max(0, Math.min(100, saved.volume)) : 100
    };
  } catch {
    return { quality: 'auto', volume: 100 };
  }
}

export function createSettings(root, values, apply) {
  const toggle = root.querySelector('#settings-toggle');
  const panel = root.querySelector('#settings-panel');
  const quality = root.querySelector('#quality');
  const volume = root.querySelector('#volume');
  const level = root.querySelector('#volume-level');
  const fullscreen = root.querySelector('#fullscreen');
  const projectionPlay = root.querySelector('#projection-play');
  const status = root.querySelector('#settings-status');
  const page = document.documentElement;
  let resumeProjection;
  quality.value = values.quality;
  volume.value = values.volume;
  level.value = `${values.volume}%`;

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function syncFullscreen() {
    const supported = (document.fullscreenEnabled && page.requestFullscreen)
      || (document.webkitFullscreenEnabled && page.webkitRequestFullscreen);
    fullscreen.hidden = !supported && !isFullscreen();
    fullscreen.textContent = isFullscreen() ? 'Exit Fullscreen' : 'Enter Fullscreen';
  }

  async function enterFullscreen() {
    if (isFullscreen() || fullscreen.hidden) return false;
    try {
      const request = document.fullscreenEnabled && page.requestFullscreen
        ? page.requestFullscreen : page.webkitRequestFullscreen;
      await request.call(page);
      return true;
    } catch {
      return false;
    }
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) status.textContent = '';
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return false;
    setOpen(false);
    if (restoreFocus) toggle.focus({ preventScroll: true });
    return true;
  }

  toggle.addEventListener('click', () => setOpen(panel.hidden));
  projectionPlay.addEventListener('click', () => resumeProjection?.());
  document.addEventListener('click', (event) => {
    if (!root.contains(event.target) && !root.closest('[data-finale-locked]')) close();
  });
  function change(name, value) {
    values[name] = value;
    apply(name, value);
    try {
      localStorage.setItem(storageKey, JSON.stringify(values));
    } catch {
      // Settings still apply when browser storage is disabled.
    }
  }
  quality.addEventListener('change', () => change('quality', quality.value));
  volume.addEventListener('input', () => {
    level.value = `${volume.value}%`;
    change('volume', Number(volume.value));
  });
  fullscreen.addEventListener('click', async () => {
    status.textContent = '';
    try {
      if (isFullscreen()) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        await exit.call(document);
      } else if (!await enterFullscreen()) {
        status.textContent = 'Fullscreen unavailable';
      }
    } catch {
      status.textContent = 'Fullscreen unavailable';
    }
    syncFullscreen();
  });
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(event, syncFullscreen);
  }
  syncFullscreen();
  return {
    close,
    focus: () => toggle.focus({ preventScroll: true }),
    setProjectionAction(label, action) {
      if (!action && document.activeElement === projectionPlay) toggle.focus({ preventScroll: true });
      resumeProjection = action;
      projectionPlay.textContent = label || '';
      projectionPlay.hidden = !action;
    },
    isFullscreen,
    enterFullscreen,
    setVisible(visible) {
      if (root.hidden === !visible) return;
      root.hidden = !visible;
      if (!visible) close();
    }
  };
}
