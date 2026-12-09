// 푸시 알림만 담당한다(화면 캐시는 두지 않음).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || '모임 기록', {
    body: d.body || '장소와 만난 사람을 적어 주세요', icon: 'icon-180.png', tag: d.key || 'meet', data: { key: d.key || '' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const key = e.notification.data?.key;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(x => x.url.startsWith(self.registration.scope));
    if (c) { if (key) c.postMessage({ open: key }); return c.focus(); }
    return self.clients.openWindow(self.registration.scope + (key ? '?e=' + encodeURIComponent(key) : ''));
  }));
});
