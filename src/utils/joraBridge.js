const pendingRequests = new Map();

// Flutter'dan keladigan javoblarni qabul qiluvchi global funksiya
window.__onJoraBridgeResponse = (response) => {
  const { id, success, data, error } = response;
  const handler = pendingRequests.get(id);
  if (!handler) return;

  pendingRequests.delete(id);
  if (success) {
    handler.resolve(data);
  } else {
    handler.reject(new Error(error || 'Nomaʼlum xatolik'));
  }
};

function callNative(action, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!window.JoraBridge) {
      reject(new Error('Ilova muhiti aniqlanmadi (oddiy brauzer)'));
      return;
    }

    const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    pendingRequests.set(id, { resolve, reject });

    window.JoraBridge.postMessage(JSON.stringify({ id, action, payload }));

    // 15 soniyadan keyin javob kelmasa timeout
    setTimeout(() => {
      if (pendingRequests.has(id)) {
        pendingRequests.delete(id);
        reject(new Error('Soʻrov vaqti tugadi (Timeout)'));
      }
    }, 15000);
  });
}

export const JoraNative = {
  isApp: () => Boolean(window.JoraBridge),
  ping: () => callNative('PING'),
  showNotification: (title, body, data = null) =>
    callNative('SHOW_NOTIFICATION', { title, body, data }),
  getLocation: () => callNative('GET_LOCATION'),
  // Fayl tanlash (options: { allowMultiple, type, allowedExtensions, includeBase64 })
  pickFile: (options = {}) => callNative('PICK_FILE', options),

  // Faylni qurilmaga saqlash
  saveFile: (fileName, base64) =>
    callNative('SAVE_FILE', { fileName, base64 }),
};
