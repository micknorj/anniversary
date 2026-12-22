export function createClock() {
  const jobs = new Set();
  let frame = null;
  let previous = null;

  function schedule() {
    if (frame === null && jobs.size && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    frame = null;
    const delta = previous === null ? 0 : now - previous;
    previous = now;
    for (const job of [...jobs]) job(delta);
    if (!jobs.size) previous = null;
    schedule();
  }

  document.addEventListener('visibilitychange', () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    previous = null;
    schedule();
  });

  function tween(duration, update, signal) {
    if (signal?.aborted) return Promise.resolve(false);
    if (duration === 0) {
      update(1);
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let elapsed = 0;
      const job = (delta) => {
        elapsed = Math.min(elapsed + delta, duration);
        update(elapsed / duration);
        if (elapsed === duration) finish(true);
      };
      function finish(completed) {
        jobs.delete(job);
        signal?.removeEventListener('abort', abort);
        resolve(completed);
      }
      function abort() {
        finish(false);
      }
      signal?.addEventListener('abort', abort, { once: true });
      jobs.add(job);
      schedule();
    });
  }

  function after(duration, callback) {
    let elapsed = 0;
    const job = (delta) => {
      elapsed += delta;
      if (elapsed < duration) return;
      jobs.delete(job);
      callback();
    };
    jobs.add(job);
    schedule();
    return () => jobs.delete(job);
  }

  return { tween, after };
}
