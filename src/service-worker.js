/* global BUILD_FILES, BUILD_VERSION */

const scope = self.registration.scope;
const cachePrefix = `miPlantel:${scope}:`;
const cacheName = cachePrefix + BUILD_VERSION;
const shell = new URL('index.html', scope).href;
const buildUrls = new Map(BUILD_FILES.map(([file, integrity]) => [new URL(file, scope).href, integrity]));

self.addEventListener('install', event => {
    // addAll rejects the entire precache if any response does not match its build digest.
    event.waitUntil(caches.open(cacheName).then(cache =>
        cache.addAll([...buildUrls].map(([url, integrity]) =>
            new Request(url, { cache: 'reload', integrity })
        ))
    ));
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        // An update activates after tabs using the previous worker have closed.
        const keys = await caches.keys();
        await Promise.all(keys.filter(key =>
            key.startsWith(cachePrefix) && key !== cacheName
        ).map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const { request } = event;
    if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

    // Direct visits to React Router routes need the same version of the HTML and bundles.
    let cacheUrl = request.url;
    if (!buildUrls.has(cacheUrl)) {
        if (request.mode !== 'navigate') return;
        cacheUrl = shell;
    }

    event.respondWith(caches.match(cacheUrl, { cacheName }).then(cached => cached || fetch(request)));
});
