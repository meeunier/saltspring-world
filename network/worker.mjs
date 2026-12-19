// The build prefixes this file with the version, allowed asset paths and
// transfer helper. No API requests, query strings or external resources.
const prefix = 'salt-spring-world-';
const name = prefix + revision;
const assets = new Set(paths);
const store = caches.open(name);
const pending = new Map();

// Several tabs can share a download. Only cancel the network transfer once
// the last interested tab has moved on. An ordinary fetch keeps it alive.
async function asset(request, clientId) {
  const url = request.url;
  const id = request.headers.get('X-Boat-Request');
  const consumer = clientId && id ? clientId + '/' + id : null;
  const existing = pending.get(url);
  if (existing) {
    existing.consumers.add(consumer);
    return (await existing.work).clone();
  }
  const abort = new AbortController();
  if (consumer) {
    const headers = new Headers(request.headers);
    headers.delete('X-Boat-Request');
    request = new Request(request, { headers, signal: abort.signal });
  }
  const work = retrieve(request);
  pending.set(url, { consumers: new Set([consumer]), abort, work });
  try {
    return await work;
  } finally {
    // A quick return to the same boat may have started a fresh download.
    if (pending.get(url)?.work === work) pending.delete(url);
  }
}

async function retrieve(request) {
  const url = request.url;
  const cache = await store.catch(() => null);
  const hit = await cache?.match(url).catch(() => null);
  if (hit) return hit;
  const model = url.endsWith('.glb');
  const response = model
    ? await modelResponse(request, digests[new URL(url).pathname])
    : await fetch(request);
  if (
    cache &&
    response.status === 200 &&
    response.type !== 'opaque' &&
    !response.redirected &&
    !/no-store|private/i.test(response.headers.get('cache-control') || '') &&
    !response.headers.get('content-type')?.includes('text/html')
  ) {
    // Only publish a complete resource. Preserve the visible model until
    // the replacement can actually be decoded.
    await cache.put(url, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const page = await fetch('/', { cache: 'no-cache' });
      if (
        !page.ok ||
        page.redirected ||
        /no-store|private/i.test(page.headers.get('cache-control') || '') ||
        !(await page.clone().text()).includes(entry)
      )
        throw Error('Map changed during installation');
      await (await store).put('/', page);
      // Worker-script fetches can be absent from the page's resource timing
      // entries. The icon and texture generator are common to every route.
      const shared = paths.filter(
        (path) => path === '/island.svg' || path.startsWith('/assets/noise.worker-'),
      );
      await Promise.allSettled(
        shared.map((path) =>
          asset(new Request(new URL(path, self.location.origin), { cache: 'force-cache' })),
        ),
      );
    })(),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== name) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

function allowed(url) {
  return url.origin === self.location.origin && !url.search && assets.has(url.pathname);
}

// The first visit may have loaded the initial modules before activation.
// Reuse the HTTP cache instead of prefetching places the visitor never saw.
self.addEventListener('message', (event) => {
  if (event.source?.id && typeof event.data?.cancelBoat === 'string') {
    const consumer = event.source.id + '/' + event.data.cancelBoat;
    for (const [url, { consumers, abort }] of pending) {
      if (consumers.delete(consumer) && !consumers.size) {
        pending.delete(url);
        abort.abort();
      }
    }
    return;
  }
  const list = event.data?.visited;
  if (!Array.isArray(list)) return;
  event.waitUntil(
    Promise.allSettled(
      list
        .filter((path) => assets.has(path))
        .map((path) => asset(new Request(new URL(path, self.location.origin), { cache: 'force-cache' }))),
    ),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (allowed(url)) {
    event.respondWith(asset(request, event.clientId));
  } else if (
    request.mode === 'navigate' &&
    url.origin === self.location.origin &&
    /^\/(?:index\.html|(?:tour|fulford|drive)(?:\.html|\/)?)?$/.test(url.pathname) &&
    !url.search
  ) {
    // Ask for the latest HTML. Show the installed map if the link stalls.
    event.respondWith(
      (async () => {
        const live = fetch(request);
        const local = store.then((cache) => cache.match('/')).catch(() => null);
        live.catch(() => {});
        const cached = await local;
        if (!cached) return live;
        const response = await Promise.race([
          live.catch(() => cached),
          new Promise((resolve) => setTimeout(() => resolve(cached), 550)),
        ]);
        return response.status >= 500 ? cached : response;
      })(),
    );
  }
});
