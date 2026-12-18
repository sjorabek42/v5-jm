import { createContext, useContext } from 'react';

/**
 * MUHIM (Performance): Bu fayl ATAYLAB @stream-io/video-react-sdk'dan
 * HECH NARSA import qilmaydi. ChatHeader va ContactProfileModal kabi
 * TEZ-TEZ render bo'ladigan, asosiy bundle qismidagi componentlar
 * qo'ng'iroq boshlash imkoniyatiga shu YENGIL context orqali ega bo'ladi —
 * og'ir GetStream SDK kodi esa faqat GlobalCallLayer (lazy-loaded) orqali,
 * kerak bo me'yorda yuklanadi.
 */

/**
 * @typedef {Object} StartCallOptions
 * @property {boolean} [video=true] - Ovozli yoki Videoli qo'ng'iroqligini belgilaydi
 */

/**
 * @typedef {Object} CallContextType
 * @property {(targetUserId: string, options?: StartCallOptions) => Promise<void>} startCall
 * @property {boolean} hasActiveCall - Hozirda faol yoki kiruvchi qo'ng'iroq borligi
 * @property {boolean} isReady - SDK va klient tayyorligi
 */

export const CallContext = createContext({
  /**
   * @param {string} targetUserId - Chaqirilayotgan foydalanuvchi ID si
   * @param {StartCallOptions} [options] - Qo'ng'iroq sozlamalari ({ video: true/false })
   */
  startCall: async (targetUserId, options = { video: true }) => {
    console.warn("Qo'ng'iroq tizimi hali tayyor emas yoki yuklanmoqda...");
  },
  startGroupCall: async () => {
    console.warn("Guruh qo'ng'irog'i hali tayyor emas...");
  },
  endGroupCall: async () => {},
  hasActiveCall: false,
  isReady: false,
});

/**
 * ChatHeader, ContactProfileModal va boshqa komponentlar uchun hook.
 * @returns {CallContextType}
 */
export function useCallActions() {
  const context = useContext(CallContext);
  if (!context) {
    console.warn("useCallActions CallContext.Provider dan tashqarida ishlatildi!");
  }
  return context;
}

export default CallContext;
