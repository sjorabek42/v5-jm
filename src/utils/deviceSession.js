import { supabase } from '../config/supabaseClient';

// ==========================================
// QURILMA ANIQLASH (Sozlamalar → Qurilmalar bo'limi uchun)
// ==========================================
// Eslatma: brauzer JS o'zining "haqiqiy" tashqi IP manzilini bilmaydi —
// buning uchun tashqi (bepul, kalitsiz) IP-geolokatsiya xizmatidan
// foydalanamiz (ipapi.co). Bu xizmat ishlamay qolsa yoki limit tugasa,
// shunchaki IP/joylashuv bo'sh qoladi — qurilma nomi/OS/brauzer baribir
// to'g'ri ko'rsatiladi.

const DEVICE_ID_KEY = 'jora_device_id';

export const getOrCreateDeviceId = () => {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev_' + Math.random().toString(36).slice(2);
  }
};

const parseUserAgent = (ua) => {
  let os = 'Noma\'lum';
  let browser = 'Noma\'lum';
  let deviceName = 'Noma\'lum qurilma';

  if (/iPhone/i.test(ua)) { os = 'iOS'; deviceName = 'iPhone'; }
  else if (/iPad/i.test(ua)) { os = 'iPadOS'; deviceName = 'iPad'; }
  else if (/Android/i.test(ua)) {
    os = 'Android';
    deviceName = 'Android qurilma';
  }
  else if (/Windows/i.test(ua)) { os = 'Windows'; deviceName = 'Windows kompyuter'; }
  else if (/Macintosh|Mac OS/i.test(ua)) { os = 'macOS'; deviceName = 'Mac'; }
  else if (/Linux/i.test(ua)) { os = 'Linux'; deviceName = 'Linux kompyuter'; }

  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/OPR\//i.test(ua)) browser = 'Chrome';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';

  return { os, browser, deviceName: `${deviceName} · ${browser}` };
};

const fetchIpLocation = async () => {
  try {
    const cachedRaw = localStorage.getItem('jora_ip_geo_cache');
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000) {
        return cached.data || {};
      }
    }
    const res = await fetch('https://ipapi.co/json/');
    if (!res.ok) return {};
    const data = await res.json();
    const result = {
      ip_address: data.ip || null,
      location_city: data.city || null,
      location_country: data.country_name || null,
    };
    localStorage.setItem('jora_ip_geo_cache', JSON.stringify({ ts: Date.now(), data: result }));
    return result;
  } catch {
    return {};
  }
};

/**
 * Login bo'lganda chaqiriladi — joriy qurilmani user_sessions jadvaliga
 * yozadi/yangilaydi. Xato bo'lsa ham ilovaning qolgan qismiga ta'sir
 * qilmasligi uchun hamma joyda try/catch bilan o'ralgan.
 */
export const registerDeviceSession = async (userId) => {
  if (!userId) return;
  try {
    const deviceId = getOrCreateDeviceId();
    const { os, browser, deviceName } = parseUserAgent(navigator.userAgent);
    const ipInfo = await fetchIpLocation();

    await supabase.from('user_sessions').upsert(
      {
        user_id: userId,
        device_id: deviceId,
        device_name: deviceName,
        os,
        browser,
        user_agent: navigator.userAgent,
        last_active: new Date().toISOString(),
        ...ipInfo,
      },
      { onConflict: 'user_id,device_id' }
    );
  } catch (err) {
    console.warn('Qurilma sessiyasini yozishda xato (muhim emas):', err.message);
  }
};

/** Har necha daqiqada bir marta shu qurilmaning "faol" vaqtini yangilaydi */
export const heartbeatDeviceSession = async (userId) => {
  if (!userId) return;
  try {
    const deviceId = getOrCreateDeviceId();
    await supabase
      .from('user_sessions')
      .update({ last_active: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('device_id', deviceId);
  } catch {
    /* jim o'tamiz */
  }
};

export const removeDeviceSession = async (userId, deviceId) => {
  try {
    await supabase.from('user_sessions').delete().eq('user_id', userId).eq('device_id', deviceId);
    localStorage.removeItem(DEVICE_ID_KEY)
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
};
