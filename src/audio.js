const levels = Object.freeze({
  music: 0.25, ambience: 0.28, rain: 0.24, notification: 0.42, scene: 0.86, final: 0.9
});

export function pauseWhenHidden(media, signal) {
  let resume = false;
  const update = () => {
    if (document.hidden) {
      resume = !media.paused && !media.ended;
      media.pause();
    } else if (resume) {
      resume = false;
      media.play().catch(() => {});
    }
  };
  document.addEventListener('visibilitychange', update, { signal });
}

export function createPreviewAudio({ initialVolume = 1, sources = {} } = {}) {
  let context;
  let master;
  let mix;
  let output;
  let paper;
  let volume = initialVolume;
  let activeVideo = 0;
  let isolated = false;
  let reading = false;
  let musicLevel = 1;
  let music;
  let musicGesture;
  const background = {};
  const fallback = new Map();
  let backgroundStarted = false;
  let notificationMedia;
  let notificationBuffer;

  function backgroundGain(name) {
    const duck = activeVideo ? 0.28 : 1;
    return name === 'music' ? (reading ? 0 : musicLevel * duck) : duck;
  }

  function updateBackground() {
    for (const [name, bus] of Object.entries(background)) {
      bus.gain.setTargetAtTime(backgroundGain(name), context.currentTime, 0.09);
    }
    updateFallback();
  }

  function updateFallback() {
    for (const [media, options] of fallback) {
      const { route, level } = options;
      const backgroundTrack = route === 'music' || route === 'ambience';
      const multiplier = isolated && route !== 'final' ? 0 : backgroundTrack ? backgroundGain(route) : 1;
      const gain = volume * level * multiplier;
      media.volume = gain;
      if (gain === 0 && !media.muted) {
        media.muted = true;
        options.masterMuted = true;
      } else if (gain > 0 && options.masterMuted) {
        media.muted = false;
        options.masterMuted = false;
      }
    }
  }

  function setVolume(value) {
    volume = Math.max(0, Math.min(1, value));
    if (master) master.gain.setValueAtTime(volume, context.currentTime);
    updateFallback();
  }

  function routeMedia(media, route = 'scene', level = levels[route] ?? 1, audibleAfter) {
    const destination = route === 'final' ? output : background[route] || mix;
    if (destination && typeof context.createMediaElementSource === 'function') {
      try {
        const source = context.createMediaElementSource(media);
        if (level === 1 && !audibleAfter) {
          source.connect(destination);
        } else {
          const trim = context.createGain();
          trim.gain.value = audibleAfter ? 0 : level;
          source.connect(trim).connect(destination);
          audibleAfter?.then(() => { trim.gain.value = level; });
          return () => { source.disconnect(); trim.disconnect(); };
        }
        return () => source.disconnect();
      } catch {
        // Use the browser's native media volume when routing is unavailable.
      }
    }
    const track = { route, level: audibleAfter ? 0 : level };
    fallback.set(media, track);
    audibleAfter?.then(() => {
      if (!fallback.has(media)) return;
      track.level = level;
      updateFallback();
    });
    updateFallback();
    return () => fallback.delete(media);
  }

  function isolateVideo(on) {
    isolated = on;
    if (mix) mix.gain.setValueAtTime(on ? 0 : 1, context.currentTime);
    updateFallback();
  }

  function readLetter(on) {
    reading = on;
    updateBackground();
  }

  function duckBackground() {
    activeVideo++;
    updateBackground();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      activeVideo--;
      updateBackground();
    };
  }

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = volume;
        master.connect(context.destination);
        output = master;
        if (typeof context.createDynamicsCompressor === 'function') {
          const compressor = context.createDynamicsCompressor();
          compressor.threshold.value = -20;
          compressor.knee.value = 16;
          compressor.ratio.value = 3;
          compressor.attack.value = 0.008;
          compressor.release.value = 0.22;
          compressor.connect(master);
          output = compressor;
        }
        mix = context.createGain();
        mix.gain.value = isolated ? 0 : 1;
        mix.connect(output);
        for (const track of ['music', 'ambience']) {
          const bus = context.createGain();
          bus.gain.value = backgroundGain(track);
          bus.connect(mix);
          background[track] = bus;
        }
        paper = context.createBuffer(1, Math.round(context.sampleRate * 0.26), context.sampleRate);
        const samples = paper.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
      }
      if (context.state === 'suspended' || context.state === 'interrupted') context.resume().catch(() => {});
      if (music && fallback.has(music) && typeof context.createMediaElementSource === 'function') {
        fallback.delete(music);
        music.muted = false;
        routeMedia(music, 'music');
        if (!fallback.has(music)) music.volume = 1;
      }
    } catch {
      // Browsers can disable Web Audio or require a new gesture.
    }
  }

  function startMusic() {
    if (!sources.music || musicLevel === 0) return Promise.resolve();
    if (!music) {
      music = new window.Audio(sources.music);
      music.loop = true;
      routeMedia(music, 'music');
      pauseWhenHidden(music);
    }
    return playMusic();
  }

  function playMusic() {
    musicGesture?.abort();
    const gesture = new AbortController();
    musicGesture = gesture;
    const { signal } = gesture;
    function play(event) {
      if (document.hidden || signal.aborted) return Promise.resolve();
      if (event && event.type !== 'visibilitychange') unlock();
      const attempt = music.play();
      attempt.then(() => gesture.abort(), () => {});
      return attempt;
    }
    for (const event of ['pointerup', 'click', 'keydown', 'visibilitychange']) {
      document.addEventListener(event, play, { signal, capture: true });
    }
    return play();
  }

  function setMusic(source) {
    if (!source || source === sources.music || musicLevel === 0) return;
    sources.music = source;
    if (music) {
      music.pause();
      music.src = source;
      playMusic();
    } else {
      startMusic();
    }
  }

  function fadeMusic(progress) {
    if (musicLevel === 0) return;
    musicLevel = 1 - progress;
    updateBackground();
    if (musicLevel === 0) {
      musicGesture?.abort();
      music?.pause();
    }
  }

  function startBackground() {
    if (backgroundStarted) return;
    backgroundStarted = true;
    if (!music) startMusic();
    for (const name of ['ambience', 'rain']) {
      if (!sources[name]) continue;
      const track = new window.Audio(sources[name]);
      track.loop = true;
      routeMedia(track, 'ambience', levels[name]);
      pauseWhenHidden(track);
      track.play().catch(() => {});
    }
    if (sources.notification) {
      notificationMedia = new window.Audio(sources.notification);
      routeMedia(notificationMedia, 'scene', levels.notification);
      pauseWhenHidden(notificationMedia);
      if (context?.decodeAudioData) {
        fetch(sources.notification).then(async (response) => {
          if (response.ok) notificationBuffer = await context.decodeAudioData(await response.arrayBuffer());
        }).catch(() => {});
      }
    }
  }

  function rustle(frequency, resonance, peak, duration, attack = 0.036) {
    if (isolated || reading || context?.state !== 'running' || document.hidden) return;
    const now = context.currentTime;
    const noise = context.createBufferSource();
    noise.buffer = paper;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = resonance;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.001, now);
    envelope.gain.linearRampToValueAtTime(peak, now + attack);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter).connect(envelope).connect(mix);
    noise.start();
  }

  function effect(mechanical = false) {
    if (mechanical) rustle(760, 1.9, 0.16, 0.25);
    else rustle(1850, 0.63, 0.12, 0.17);
  }

  function notification() {
    if (isolated || reading || document.hidden) return;
    if (notificationBuffer && context.state === 'running') {
      const sound = context.createBufferSource();
      const level = context.createGain();
      sound.buffer = notificationBuffer;
      level.gain.value = levels.notification;
      sound.connect(level).connect(mix);
      sound.addEventListener('ended', () => { sound.disconnect(); level.disconnect(); }, { once: true });
      sound.start();
      return;
    }
    if (notificationMedia) {
      notificationMedia.currentTime = 0;
      notificationMedia.play().catch(chime);
      return;
    }
    chime();
  }

  function chime() {
    if (context?.state !== 'running' || isolated || reading || document.hidden) return;
    const now = context.currentTime;
    for (const [index, frequency] of [620, 790].entries()) {
      const tone = context.createOscillator();
      const envelope = context.createGain();
      const start = now + index * 0.12;
      tone.frequency.value = frequency;
      envelope.gain.setValueAtTime(0.002, start);
      envelope.gain.linearRampToValueAtTime(0.055, start + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
      tone.connect(envelope).connect(mix);
      tone.start(start);
      tone.stop(start + 0.2);
    }
  }

  function contact() {
    if (isolated || reading || context?.state !== 'running' || document.hidden) return;
    const now = context.currentTime;
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.frequency.setValueAtTime(176, now);
    tone.frequency.exponentialRampToValueAtTime(89, now + 0.067);
    envelope.gain.setValueAtTime(0.052, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.079);
    tone.connect(envelope).connect(mix);
    tone.start(now);
    tone.stop(now + 0.082);
  }

  function letterImpact() {
    if (isolated || reading || context?.state !== 'running' || document.hidden) return;
    rustle(1420, 0.77, 0.115, 0.15, 0.008);
    const now = context.currentTime;
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.frequency.setValueAtTime(130, now);
    tone.frequency.exponentialRampToValueAtTime(67, now + 0.062);
    envelope.gain.setValueAtTime(0.074, now);
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.078);
    tone.connect(envelope).connect(mix);
    tone.start(now);
    tone.stop(now + 0.08);
  }

  function lampSwitchOff() {
    rustle(2550, 1.25, 0.23, 0.027, 0.002);
    rustle(760, 1.6, 0.105, 0.045, 0.003);
  }

  document.addEventListener('visibilitychange', () => {
    if (!context || context.state === 'closed') return;
    (document.hidden ? context.suspend() : context.resume()).catch(() => {});
  });

  return {
    unlock, effect, contact, letterImpact, lampSwitchOff, setVolume, routeMedia, background, duckBackground, isolateVideo,
    readLetter, notification, startMusic, setMusic, fadeMusic, startBackground,
    paperSlide: () => rustle(1160, 0.76, 0.09, 0.29),
    paperUnfold: () => rustle(2180, 0.7, 0.11, 0.25)
  };
}
