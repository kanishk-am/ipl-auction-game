// Nothing is cached, so every push reaches users. Only shows a message when offline.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response('<meta name="viewport" content="width=device-width"><p>No internet. Connect and reopen.</p>', {
          headers: { 'Content-Type': 'text/html' },
        }),
    ),
  );
});
