// Replaced by the production build with an exact list of the versioned app shell.
const CACHE = 'gitrealms-development';
const APP_SHELL = ['./', './index.html'];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('gitrealms-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin)
    return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // The shell is public and same-origin. Dev/static hosts can add Vary: Origin;
      // a module's CORS request must still match its precached installation request.
      const cached = await cache.match(event.request, { ignoreVary: true });
      if (cached) return cached;
      try {
        return await fetch(event.request);
      } catch {
        if (event.request.mode === 'navigate')
          return (await cache.match('./index.html')) || Response.error();
        return Response.error();
      }
    }),
  );
});
