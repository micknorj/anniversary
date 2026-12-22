import * as THREE from 'three';
import { memoryFont } from './typography.js';
import { COMPACT_LCD } from './scene/dimensions.js';
import { pauseWhenHidden } from './audio.js';

export function makeVideo(url, view, controls, {
  original, completeOnPlay = true, exclusive = false, audibleAfter, canDuck
} = {}) {
  const video = document.createElement('video');
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.controls = controls;
  video.preload = 'auto';
  video.disablePictureInPicture = true;
  let retry;
  let metadataTimeout;
  let canStream = original && url.startsWith('blob:');
  let resumable = false;
  let recovering = false;
  let attempts = 0;
  let position = 0;
  view.setLoading?.(true);
  if (completeOnPlay) video.addEventListener('playing', () => view.complete('play'), { signal: view.signal });
  video.addEventListener('playing', () => { resumable = true; }, { signal: view.signal });
  video.addEventListener('pause', () => {
    if (!document.hidden && navigator.onLine && !video.error && !recovering) resumable = false;
  }, { signal: view.signal });
  video.addEventListener('timeupdate', () => {
    if (!recovering) position = video.currentTime;
  }, { signal: view.signal });
  video.addEventListener('loadedmetadata', () => {
    clearTimeout(metadataTimeout);
    if (recovering && position > 0) video.currentTime = Math.min(position, video.duration || position);
  }, { signal: view.signal });
  video.addEventListener('loadeddata', () => {
    view.setLoading?.(false);
    if (!recovering) return;
    recovering = false;
    if (!document.hidden && (resumable || !controls)) video.play().catch(() => {});
  }, { signal: view.signal });
  function recover() {
    if (!recovering || !navigator.onLine || document.hidden || view.signal.aborted) return;
    attempts++;
    video.load();
  }
  function useOriginal() {
    if (!canStream || view.signal.aborted) return false;
    canStream = false;
    clearTimeout(metadataTimeout);
    const shouldPlay = !video.paused;
    video.src = original;
    if (shouldPlay) video.play().catch(() => {
      if (!view.signal.aborted) video.controls = true;
    });
    return true;
  }
  video.addEventListener('error', () => {
    if (useOriginal()) return;
    const recoverable = video.error?.code === 2 || !navigator.onLine;
    if (recoverable && (!navigator.onLine || attempts < 2)) {
      recovering = true;
      view.setLoading?.(true);
      if (navigator.onLine) {
        clearTimeout(retry);
        retry = setTimeout(recover, 600);
      }
      return;
    }
    if (view.signal.aborted) return;
    recovering = false;
    view.setLoading?.(false);
    view.reportError();
  }, { signal: view.signal });
  window.addEventListener('online', () => {
    attempts = 0;
    recover();
  }, { signal: view.signal });
  document.addEventListener('visibilitychange', recover, { signal: view.signal });
  let releaseDuck;
  function restoreBackground() {
    releaseDuck?.();
    releaseDuck = undefined;
  }
  if (!exclusive) {
    video.addEventListener('playing', () => {
      if (!canDuck || canDuck()) releaseDuck ??= view.duckBackground();
    }, { signal: view.signal });
    for (const event of ['pause', 'ended', 'error', 'waiting']) {
      video.addEventListener(event, restoreBackground, { signal: view.signal });
    }
  }
  pauseWhenHidden(video, view.signal);
  video.src = url;
  if (canStream) metadataTimeout = setTimeout(useOriginal, 3000);
  const unroute = view.routeMedia(video, exclusive ? 'final' : 'scene', undefined, audibleAfter);
  view.cleanup(() => {
    clearTimeout(retry);
    clearTimeout(metadataTimeout);
    view.setLoading?.(false);
    if (import.meta.env.DEV && video.getVideoPlaybackQuality) {
      const quality = video.getVideoPlaybackQuality();
      console.debug('Memory Desk decode sample', JSON.stringify({
        frames: quality.totalVideoFrames,
        dropped: quality.droppedVideoFrames,
        width: video.videoWidth,
        height: video.videoHeight
      }));
    }
    video.pause();
    restoreBackground();
    unroute();
    video.removeAttribute('src');
    video.load();
  });
  return video;
}

export function containVideo(width, height, aspect) {
  return {
    width: Math.min(width, height * aspect),
    height: Math.min(height, width / aspect)
  };
}

export function refreshVideoFrames(video, view) {
  let frame;
  let lastTime = -1;
  const canScheduleVideo = typeof video.requestVideoFrameCallback === 'function';

  function drawFrame() {
    frame = undefined;
    if (view.signal.aborted || document.hidden) return;
    if (canScheduleVideo || video.currentTime !== lastTime) {
      lastTime = video.currentTime;
      view.draw();
    }
    if (!video.paused && !video.ended) {
      frame = canScheduleVideo ? video.requestVideoFrameCallback(drawFrame) : requestAnimationFrame(drawFrame);
    }
  }

  function cancelFrame() {
    if (frame === undefined) return;
    if (canScheduleVideo) video.cancelVideoFrameCallback(frame);
    else cancelAnimationFrame(frame);
    frame = undefined;
  }

  video.addEventListener('playing', () => {
    cancelFrame();
    drawFrame();
  }, { signal: view.signal });
  for (const event of ['pause', 'ended']) {
    video.addEventListener(event, () => {
      cancelFrame();
      view.draw();
    }, { signal: view.signal });
  }
  view.cleanup(cancelFrame);
}

function compactEndCaption(message) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = Math.round(canvas.width * COMPACT_LCD.height / COMPACT_LCD.width);
  const context = canvas.getContext('2d');
  context.fillStyle = '#000';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.font = `44px ${memoryFont}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const maxWidth = canvas.width - 144;
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  const lines = [];
  for (const paragraph of message.split('\n')) {
    const words = segmenter
      ? Array.from(segmenter.segment(paragraph), ({ segment }) => segment)
      : Array.from(paragraph);
    let line = '';
    for (const word of words) {
      if (line && context.measureText(line + word).width > maxWidth) {
        lines.push(line.trim());
        line = '';
      }
      line += line ? word : word.trimStart();
    }
    lines.push(line);
  }
  const lineHeight = Math.min(63, (canvas.height - 96) / lines.length);
  context.font = `${Math.min(44, lineHeight * 0.7)}px ${memoryFont}`;
  lines.forEach((line, index) => {
    const y = canvas.height / 2 + (index - (lines.length - 1) / 2) * lineHeight;
    context.fillText(line, canvas.width / 2, y, maxWidth);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function showCompactVideo(view, content, label, arrival, playLabel) {
  let arrived = false;
  let playButton;
  const video = makeVideo(view.url(content.video), view, false, {
    original: view.originalUrl?.(content.video), completeOnPlay: false,
    audibleAfter: arrival, canDuck: () => arrived
  });
  video.className = 'compact-source';
  video.setAttribute('aria-label', label);
  video.tabIndex = -1;
  view.panel.append(video);

  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const geometry = new THREE.PlaneGeometry(1, 1);
  const picture = new THREE.Mesh(geometry, material);
  const { x, y, z, width, height } = COMPACT_LCD;
  const camera = view.prop('suan-somdet');
  picture.position.set(x, y, z);
  picture.visible = false;
  picture.raycast = () => {};
  camera.add(picture);
  const black = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const shutters = [-1, 1].map((side) => {
    const shutter = new THREE.Mesh(geometry, black);
    shutter.position.set(x, y + side * height / 2, z + 0.0005);
    shutter.visible = false;
    shutter.raycast = () => {};
    camera.add(shutter);
    return shutter;
  });
  const message = content.message?.trim();
  const announcement = document.createElement('p');
  announcement.className = 'visually-hidden';
  announcement.setAttribute('role', 'status');
  if (message) view.panel.append(announcement);
  let endCaption;
  refreshVideoFrames(video, view);

  function displayFrame() {
    if (!arrived || !video.videoWidth) return;
    const fit = containVideo(width, height, video.videoWidth / video.videoHeight);
    picture.scale.set(fit.width, fit.height, 1);
    picture.visible = true;
    view.draw();
  }

  video.addEventListener('loadeddata', displayFrame, { signal: view.signal });
  video.addEventListener('playing', () => {
    if (!arrived) {
      video.pause();
      video.currentTime = 0;
      return;
    }
    displayFrame();
    if (playButton) playButton.hidden = true;
    view.complete('play');
  }, { signal: view.signal });
  video.addEventListener('ended', async () => {
    if (!arrived) return;
    const finished = await view.animate(580, (progress) => {
      const covered = height * progress / 2;
      shutters.forEach((shutter, index) => {
        shutter.visible = covered > 0;
        shutter.scale.set(width, covered, 1);
        shutter.position.y = y + (index === 0 ? -1 : 1) * (height - covered) / 2;
      });
    });
    if (!finished || view.signal.aborted) return;
    endCaption = message ? compactEndCaption(message) : null;
    material.map = endCaption;
    material.color.setHex(endCaption ? 0xffffff : 0x000000);
    material.needsUpdate = true;
    picture.scale.set(width, height, 1);
    for (const shutter of shutters) shutter.visible = false;
    if (message) announcement.textContent = message;
    view.draw();
  }, { signal: view.signal, once: true });

  // Establish playback permission on this element during the selection gesture.
  // The LCD and story completion wait for the camera to reach the viewing position.
  video.play().catch(() => {});
  arrival.then(() => {
    if (view.signal.aborted) return;
    arrived = true;
    displayFrame();
    video.play().catch((error) => {
      if (error.name !== 'NotAllowedError' || view.signal.aborted) return;
      playButton = view.bindPart('play-video', playLabel, () => {
        video.play().catch(() => view.reportError());
      }, true);
    });
  });
  view.cleanup(() => {
    picture.removeFromParent();
    for (const shutter of shutters) shutter.removeFromParent();
    geometry.dispose();
    material.dispose();
    black.dispose();
    texture.dispose();
    endCaption?.dispose();
  });
}
