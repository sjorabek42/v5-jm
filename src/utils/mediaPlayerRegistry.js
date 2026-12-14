/**
 * MEDIA PLAYER REGISTRY
 * =====================
 * MUAMMO: har bir ovozli/video xabar o'zining alohida <audio>/<video>
 * elementini boshqarardi — birini ijro etib, boshqasini bossangiz,
 * ikkalasi BIR VAQTDA jaranglardi (overlaping audio). Bundan tashqari,
 * "chatdan boshqa audiolar bo'lsa otkazadigan" va tepada mini-player
 * ko'rsatish uchun "hozir nima ijro etilyapti" degan yagona, umumiy
 * ma'lumot kerak edi.
 *
 * Bu modul: hozir ijro etilayotgan bitta media haqida global holatni
 * yuritadi. Yangi media play bo'lganda, avvalgisi avtomatik pauza qilinadi.
 */

let current = null; // { id, element, pause, meta, type }
const listeners = new Set();

const notify = () => {
  listeners.forEach((cb) => cb(current ? { ...current } : null));
};

export const registerPlaying = ({ id, element, meta, type }) => {
  if (current && current.id !== id) {
    try { current.element?.pause?.(); } catch { /* noop */ }
  }
  current = { id, element, meta, type };
  notify();
};

export const registerStopped = (id) => {
  if (current?.id === id) {
    current = null;
    notify();
  }
};

export const getCurrent = () => current;

export const subscribeToPlayer = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const stopAll = () => {
  try { current?.element?.pause?.(); } catch { /* noop */ }
  current = null;
  notify();
};
