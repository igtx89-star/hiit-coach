// Serves the app from the stored copy, so it starts without a network. After each start the page asks
// for a refresh: a new version is fetched in the background and shows the next time the app opens.
// A new file of the app must be added to FILES, or it is missing offline.
const CACHE = 'hiit-coach';
const FILES = [
  './', 'app.js', 'coach.js', 'pwa.js', 'manifest.webmanifest',
  'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'
];
// addAll stores either every file or none. 'no-cache' asks the server whether a file has changed.
const refresh = async () => (await caches.open(CACHE)).addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })));

addEventListener('install', e => { skipWaiting(); e.waitUntil(refresh()); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('message', e => { if (e.data === 'refresh') e.waitUntil(refresh().catch(() => {})); });
addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(key, { ignoreSearch: true })).then(hit => hit || fetch(e.request)));
});
