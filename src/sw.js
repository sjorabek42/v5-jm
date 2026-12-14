/**
 * Jora Messenger — Service Worker (Supabase Edge Function moslashtirilgan)
 */

// ==== SOZLAMALAR ====
const CONFIG = {
  // Supabase Edge Functions & Endpoints
  GETSTREAM_TOKEN_URL: 'https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token',
  CALL_DECLINE_ENDPOINT: 'https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token?action=decline',
  MARK_READ_ENDPOINT: 'https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token?action=mark-read',
  PUSH_UNSUBSCRIBE_ENDPOINT: 'https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token?action=unsubscribe',
  PUSH_RESUBSCRIBE_ENDPOINT: 'https://dswpheeugtozosdaguym.supabase.co/functions/v1/getstream-token?action=resubscribe',
  
  VAPID_PUBLIC_KEY: 'BIADi4fvH2A63DuVJ3pzDPJ7lhzPmCJ5GiJqRNUMWYyfUkxGzFFO8Q4lbNtOl7BB4efGTpKMlIaZXFhcqxM6lz4',
};

const APP_SHELL_CACHE = 'jora-app-shell-v6';
const SHARED_CACHE = 'shared-payload-cache';

const injectedManifest = self.__WB_MANIFEST || [];
const manifestUrls = injectedManifest.map(entry => typeof entry === 'string' ? entry : entry.url);

const URLS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  ...manifestUrls
];

// 1. Install & Activate
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then((cache) => {
      return Promise.allSettled(
        URLS_TO_CACHE.map(url => cache.add(url).catch(err => console.warn(`Keshlanmadi: ${url}`, err)))
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames.map((cache) => {
          if (cache !== APP_SHELL_CACHE && cache !== SHARED_CACHE) {
            return caches.delete(cache);
          }
          return undefined;
        })
      )
    ).then(() => self.clients.claim())
  );
});

// 2. Fetch Handling (SPA & Share Target)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (url.pathname === '/share-handler' && event.request.method === 'POST') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const file = formData.get('shared_file');
          const text = formData.get('text');
          const title = formData.get('title');
          const sharedUrl = formData.get('url');

          const cache = await caches.open(SHARED_CACHE);
          if (file && typeof file.arrayBuffer === 'function') {
            const headers = new Headers({
              'Content-Type': file.type || 'application/octet-stream',
              'X-File-Name': encodeURIComponent(file.name || `shared_${Date.now()}`),
            });
            await cache.put('/shared-file', new Response(file, { headers }));
          }
          if (text || title || sharedUrl) {
            await cache.put(
              '/shared-text',
              new Response(JSON.stringify({ title, text, url: sharedUrl }), {
                headers: { 'Content-Type': 'application/json' },
              })
            );
          }
        } catch (error) {
          console.error("Share target saqlashda xatolik:", error);
        }
        return Response.redirect('/?shared=true', 303);
      })()
    );
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(event.request);
          if (networkResponse && networkResponse.ok) {
            return networkResponse;
          }
        } catch (error) {
          // Offline navigation
        }

        const cachedIndex = (await caches.match('/index.html')) || (await caches.match('/'));
        if (cachedIndex) return cachedIndex;

        return new Response('Oflayn rejim', {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      })()
    );
    return;
  }

  if (event.request.method !== 'GET' || !url.protocol.startsWith('http')) return;
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request).catch(() => {});
    })
  );
});

// 3. Push Event (Stream Video Call & Chat Notification)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  event.waitUntil(
    handlePush(event).catch((error) => console.error('Push handling error:', error))
  );
});

async function handlePush(event) {
  let rawPayload = {};
  try {
    rawPayload = event.data.json();
  } catch (e) {
    rawPayload = { body: event.data.text() };
  }

  const data = rawPayload.data || rawPayload;
  const notification = rawPayload.notification || {};

  const typeStr = String(data.type || rawPayload.type || '').toLowerCase();
  const categoryStr = String(data.category || rawPayload.category || '').toLowerCase();
  const eventStr = String(data.event || rawPayload.event || '').toLowerCase();
  const callCid = data.call_cid || data.callCid || data.call_id || rawPayload.call_cid || rawPayload.callCid;

  const isCallPush = Boolean(
    callCid ||
    typeStr.includes('call') ||
    typeStr.includes('ring') ||
    eventStr.includes('call') ||
    eventStr.includes('ring') ||
    categoryStr.includes('call') ||
    data.sender === 'stream.video' ||
    rawPayload.stream_video
  );

  if (isCallPush) {
    await showCallNotification(data, notification, rawPayload, callCid);
  } else {
    await showChatNotification(data, notification);
  }
}

async function showCallNotification(data, notification, rawPayload, callCidRaw) {
  const callerName = data.caller_name || data.callerName || data.sender_name || notification.title || rawPayload.title || "Noma'lum foydalanuvchi";
  const title = `📞 Kiruvchi qo'ng'iroq: ${callerName}`;
  const cid = callCidRaw || 'stream-call';

  const options = {
    body: data.body || notification.body || "Sizga videomuloqot kelmoqda...",
    icon: data.caller_avatar || data.avatar || notification.icon || '/icon-192.png',
    badge: '/icon-192.png',
    vibrate: [1000, 300, 1000, 300, 1000, 300, 1000, 300],
    requireInteraction: true,
    renotify: true,
    tag: `incoming-call-${cid}`,
    data: {
      url: data.url || `/chats?callCid=${cid}`,
      callCid: cid,
      isCall: true,
      timestamp: Date.now(),
      chatId: data.chatId || data.chat_id || null,
    },
    actions: [
      { action: 'answer_call', title: "📞 Javob berish" },
      { action: 'decline_call', title: "❌ Rad etish" },
    ],
  };

  const allClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
  allClients.forEach((client) => {
    client.postMessage({ type: 'INCOMING_CALL_RING', callCid: cid, callerName });
  });

  await self.registration.showNotification(title, options);
}

async function showChatNotification(data, notification) {
  const senderName = data.sender_name || notification.title || data.title || 'Jora Messenger';
  const options = {
    body: notification.body || data.body || data.content || 'Sizda yangi xabar bor',
    icon: notification.icon || data.icon || data.avatar || '/icon-192.png',
    badge: '/icon-192.png',
    vibrate: [200, 100, 200],
    tag: data.tag || data.chatId || 'jora-chat-notification',
    renotify: true,
    data: {
      url: data.url || `/chat/${data.chatId || data.group_id || ''}`,
      chatId: data.chatId || data.group_id || null,
      isCall: false,
    },
    actions: [
      { action: 'open_chat', title: "💬 Ochish" },
      { action: 'mark_read', title: "✔️ O'qilgan" },
    ],
  };

  await self.registration.showNotification(senderName, options);
}

// 4. Notification Click Event
const recentlyHandledCallIds = new Set();

self.addEventListener('notificationclick', (event) => {
  const notificationData = event.notification.data || {};
  event.notification.close();
  event.waitUntil(handleNotificationClick(event, notificationData));
});

async function handleNotificationClick(event, notificationData) {
  const action = event.action;
  const isCall = Boolean(notificationData.isCall);

  if (isCall && notificationData.callCid) {
    recentlyHandledCallIds.add(notificationData.callCid);
    setTimeout(() => recentlyHandledCallIds.delete(notificationData.callCid), 60000);
  }

  const allClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });

  if (isCall) {
    allClients.forEach((client) => {
      client.postMessage({ type: 'STOP_CALL_RING', callCid: notificationData.callCid });
    });
  }

  if (action === 'decline_call') {
    allClients.forEach((client) => {
      client.postMessage({ type: 'DECLINE_CALL', callCid: notificationData.callCid });
    });
    await notifyServer(CONFIG.CALL_DECLINE_ENDPOINT, { callCid: notificationData.callCid });
    return;
  }

  if (action === 'mark_read') {
    allClients.forEach((client) => {
      client.postMessage({ type: 'MARK_AS_READ', chatId: notificationData.chatId });
    });
    await notifyServer(CONFIG.MARK_READ_ENDPOINT, { chatId: notificationData.chatId });
    return;
  }

  const rawUrl = notificationData.url || '/chats';
  const relativeTarget = action === 'answer_call'
    ? `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}autoAnswer=true`
    : rawUrl;

  const absoluteTargetUrl = new URL(relativeTarget, self.location.origin).href;

  for (const client of allClients) {
    if ('focus' in client) {
      if (action === 'answer_call') {
        client.postMessage({ type: 'ANSWER_CALL', callCid: notificationData.callCid });
      }
      if ('navigate' in client) {
        try { await client.navigate(absoluteTargetUrl); } catch (e) {}
      }
      return client.focus();
    }
  }

  if (clients.openWindow) {
    return clients.openWindow(absoluteTargetUrl);
  }
}

// Supabase Edge Function uchun universal API so'rovi
async function notifyServer(endpoint, payload) {
  if (!endpoint) return;
  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error(`Edge Function so'rovi xatosi (${endpoint}):`, err);
  }
}

// 5. Message Listeners (Logout & Subscription)
self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'LOGOUT' || msg.type === 'CLEAR_PUSH_SUBSCRIPTION') {
    event.waitUntil(clearPushSubscription());
  }
});

async function clearPushSubscription() {
  try {
    const subscription = await self.registration.pushManager.getSubscription();
    if (subscription) {
      await notifyServer(CONFIG.PUSH_UNSUBSCRIBE_ENDPOINT, { endpoint: subscription.endpoint });
      await subscription.unsubscribe();
    }
    await caches.delete(SHARED_CACHE);
  } catch (err) {
    console.error('Logout obunasini bekor qilishda xatolik:', err);
  }
}
