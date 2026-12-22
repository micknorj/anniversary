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
    valentine: [[config.valentine.video, 'stream']],
    cinema: [[config.cinema?.photo, 'image']],
    'suan-somdet': [[config.suanSomdet.video, 'stream']],
    polaroid: [[config.polaroid.photo, 'image']],
    photobooth: [[config.photobooth.strip, 'image']],
    projector: [[config.projector?.video, 'stream']]
  };
  const completed = new Map();
  const active = new Map();
  const absolute = (path) => new URL(path, document.baseURI).href;

  function load(path, type) {
    if (!path || completed.has(path)) return Promise.resolve();
    if (!active.has(path)) {
      const request = (async () => {
        if (type === 'image') {
          // Include the response body in the retry so a disconnected download can restart.
          const blob = await networkRequest(async () => {
            const response = await fetch(absolute(path), { cache: 'no-store' });
            if (!response.ok) throw new AssetError(response.status);
            return response.blob();
          });
          completed.set(path, URL.createObjectURL(blob));
        } else {
          await fetchAvailable(absolute(path), { method: 'HEAD' });
          completed.set(path, absolute(path));
        }
      })().finally(() => active.delete(path));
      active.set(path, request);
    }
    return active.get(path);
  }

  function entries(memory) {
    return items[memory] ?? [];
  }

  async function warm() {
    const backlog = Object.values(items).flat().filter(([path]) => path);
    async function worker() {
      while (backlog.length) {
        const [path, type] = backlog.shift();
        try {
          await load(path, type);
        } catch {
          // Opening the memory can retry a failed preload.
        }
      }
    }
    await Promise.all([worker(), worker()]);
  }

  return {
    ready: (memory) => entries(memory).every(([path]) => !path || completed.has(path)),
    location: (path) => completed.get(path) ?? absolute(path),
    prepare: (memory) => Promise.all(entries(memory).map(([path, type]) => load(path, type))),
    image: (path) => load(path, 'image'),
    first: () => load(config.instagram.screenshots[0], 'image'),
    warm
  };
}
