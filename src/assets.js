import { networkRequest } from './network.js';

class AssetError extends Error {
  constructor(status) {
    super('Media request failed');
    this.status = status;
  }
}

export async function fetchAvailable(path, options) {
  const response = await networkRequest(() => fetch(path, { cache: 'no-store', ...options }));
  if (!response.ok) throw new AssetError(response.status);
  return response;
}

export function createAssets(config) {
  const items = {
    instagram: config.instagram.screenshots.map((path) => [path, 'image']),
    valentine: [[config.valentine.video, 'video']],
    cinema: [[config.cinema?.photo, 'image']],
    'suan-somdet': [[config.suanSomdet.video, 'video']],
    polaroid: [[config.polaroid.photo, 'image']],
    photobooth: [[config.photobooth.strip, 'image']],
    projector: [[config.projector?.video, 'video']]
  };
  const completed = new Map();
  const active = new Map();
  const absolute = (path) => new URL(path, document.baseURI).href;

  function load(path) {
    if (!path || completed.has(path)) return Promise.resolve();
    if (!active.has(path)) {
      const request = (async () => {
        // Include the body in the retry and keep a local URL for later playback.
        const blob = await networkRequest(async () => {
          const response = await fetch(absolute(path));
          if (!response.ok) throw new AssetError(response.status);
          return response.blob();
        });
        completed.set(path, URL.createObjectURL(blob));
      })().finally(() => active.delete(path));
      active.set(path, request);
    }
    return active.get(path);
  }

  function entries(memory) {
    return items[memory] ?? [];
  }

  async function warm(type, progress = () => {}) {
    const backlog = Object.values(items).flat().filter(([path, kind]) => path && kind === type);
    const total = backlog.length;
    let finished = 0;
    async function worker() {
      while (backlog.length) {
        const [path] = backlog.shift();
        try {
          await load(path);
        } catch {
          // The viewer can fall back to the original URL.
        } finally {
          progress(++finished / total);
        }
      }
    }
    await Promise.all([worker(), worker()]);
  }

  return {
    ready: (memory) => entries(memory).every(([path]) => !path || completed.has(path)),
    location: (path) => completed.get(path) ?? absolute(path),
    original: absolute,
    prepare: (memory) => Promise.all(entries(memory).map(([path]) => load(path))),
    image: load,
    first: () => load(config.instagram.screenshots[0]),
    warm
  };
}
