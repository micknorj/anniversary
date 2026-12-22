export async function networkRequest(run) {
  let retries = 0;
  for (;;) {
    if (!navigator.onLine) {
      await new Promise((resolve) => window.addEventListener('online', resolve, { once: true }));
      retries = 0;
    }
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      if (!navigator.onLine) continue;
      if (++retries > 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 400 * retries));
    }
  }
}
