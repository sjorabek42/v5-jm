// src/lib/getStream.js
//
// GetStream Video hamda Web Push (FCM/VAPID) bildirishnomalari uchun mijoz-tomon (client-side) yordamchi funksiyalar.

import { supabase } from '../config/supabaseClient';

export const GETSTREAM_API_KEY = import.meta.env.VITE_GETSTREAMIO_API_KEY || '';
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY || '';

/**
 * Base64 VAPID kalitini Web Push API tushunadigan Uint8Array formatiga o'tkazuvchi yordamchi.
 * @param {string} base64String
 * @returns {Uint8Array}
 */
function urlBase64ToUint8Array(base64String) {
  if (!base64String) return new Uint8Array();
  try {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  } catch (err) {
    console.error('VAPID kalitini dekodlashda xatolik:', err);
    return new Uint8Array();
  }
}

/**
 * Supabase Edge Function orqali GetStream tokenini oladi.
 * @returns {Promise<{ token: string }>}
 */
export async function fetchStreamToken() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

  if (sessionError || !sessionData?.session?.access_token) {
    throw new Error("GetStream token olish uchun avval tizimga kirish kerak.");
  }

  const { data, error } = await supabase.functions.invoke('getstream-token', {
    body: { action: 'token' },
  });

  if (error) {
    throw new Error(`GetStream token olishda xatolik: ${error.message || error}`);
  }

  if (!data?.token) {
    throw new Error('GetStream token server javobida topilmadi');
  }

  return data;
}

/**
 * Qo'ng'iroq boshlanishidan oldin suhbatdosh GetStream'da yaratilganini kafolatlaydi.
 * @param {string|number} userId - Suhbatdosh ID si
 */
export async function ensureStreamUser(userId) {
  if (!userId) return null;

  const { data, error } = await supabase.functions.invoke('getstream-token', {
    body: { action: 'ensure-user', userId: String(userId) },
  });

  if (error) {
    console.warn('ensureStreamUser ogohlantirish:', error.message || error);
    return null;
  }

  return data;
}

/**
 * Suhbatdosh ilovani yopib qo'ygan bo'lsa ham, uning barcha qurilmalariga Push bildirishnoma yuboradi.
 * @param {Object} params
 * @param {string|number} params.targetUserId
 * @param {string} params.callId
 * @param {boolean} [params.isVideo=true]
 */
export async function sendCallNotification({ targetUserId, callId, isVideo = true }) {
  if (!targetUserId || !callId) {
    console.warn('sendCallNotification: targetUserId va callId bo\'lishi shart.');
    return null;
  }

  const { data, error } = await supabase.functions.invoke('getstream-token', {
    body: {
      action: 'send-notification',
      targetUserId: String(targetUserId),
      callId: String(callId),
      isVideo: Boolean(isVideo),
    },
  });

  if (error) {
    console.error('Push xabarnoma yuborishda xatolik:', error.message || error);
    return null;
  }

  return data;
}

/**
 * Foydalanuvchi brauzeridan Push xabarnoma uchun ruxsat oladi va muayyan qurilma uchun saqlaydi.
 * @returns {Promise<boolean>}
 */
export async function subscribeToWebPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.warn("Bu brauzer Web Push xabarnomalarini qo'llab-quvvatlamaydi.");
    return false;
  }

  if (!VAPID_PUBLIC_KEY) {
    console.error('VITE_VAPID_PUBLIC_KEY .env faylda topilmadi.');
    return false;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.warn('Foydalanuvchi Push xabarnomaga ruxsat bermadi.');
      return false;
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      const convertedKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey,
      });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const subJson = subscription.toJSON();
    
    // Brauzerdan kelgan kalitlarni ajratib olamiz
    const p256dh = subJson.keys?.p256dh;
    const auth = subJson.keys?.auth;

    if (!p256dh || !auth) {
      console.error('Push kalitlari (p256dh yoki auth) topilmadi.');
      return false;
    }

    // Ko'p qurilmali tizim: user_id va endpoint bo'yicha saqlash (p256dh va auth larni qo'shgan holda)
    const { error } = await supabase
      .from('user_push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          endpoint: subJson.endpoint,
          p256dh: p256dh,
          auth: auth,
          subscription: subJson,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id, endpoint' }
      );

    if (error) {
      console.error('Push subscription saqlashda xatolik:', error.message);
      return false;
    }

    console.log('Push subscription muvaffaqiyatli saqlandi!');
    return true;
  } catch (err) {
    console.error("Web Push obuna bo'lishda xatolik:", err);
    return false;
  }
}
