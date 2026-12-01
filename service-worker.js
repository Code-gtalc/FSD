const CACHE_NAME = 'logpulse-102-v14';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './dist/output.css',
  './app.js',
  './incident.js',
  './analysis.js',
  './worker.js',
  './service-worker.js',
  './src/main.jsx',
  './src/Header.jsx',
  './src/ProfileCard.jsx',
  './src/Counter.jsx',
  './src/ReactLab.jsx',
  './src/react-lab.css',
  './manifest.json',
  './icon.svg',
  './media/incident-wide.svg',
  './media/incident-phone.svg',
  './media/incident-phone-low.svg',
  './media/incident-wide-light.svg',
  './media/incident-phone-light.svg',
  './media/incident-phone-low-light.svg',
  './media/incident-alert.wav',
  './media/incident-alert.vtt'
];

self.addEventListener('install', (event) => {
  const requests = APP_SHELL.map((asset) => new Request(
    new URL(asset, self.registration.scope),
    { cache: 'reload' }
  ));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(requests)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('logpulse-102-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      if (event.request.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
