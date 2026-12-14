/**
 * OVERLAY BACK-BUTTON BOSHQARUVCHISI
 * ===================================
 * MUAMMO EDI: Har qanday modal/sidebar/context-menu ochiq turganda
 * telefondan "orqaga" tugmasi bosilsa, ular yopilish o'rniga to'g'ridan-to'g'ri
 * ilovadan chiqib ketilardi.
 *
 * YECHIM: Har bir overlay ochilganda brauzer tarixiga bitta "belgi" qo'shiladi.
 * "Orqaga" bosilganda biz buni ilova ichida ushlab qolamiz va ENG OXIRGI
 * ochilgan overlayni yopamiz (stek — LIFO tartibida), sahifadan chiqib
 * ketilmaydi. Agar ochiq overlay bo'lmasa, orqaga tugmasi normal ishlayveradi
 * (masalan ilovani background'ga tushiradi — bu to'g'ri, standart xatti-harakat).
 *
 * Bir nechta overlay bir vaqtda ochiq bo'lsa ham (masalan modal ichidan yana
 * bir tasdiqlash oynasi), faqat bitta global popstate listener ishlatiladi —
 * shunda ikkalasi ham bir vaqtda yopilib qolish xatosi bo'lmaydi.
 */

const stack = [];
let listenerAttached = false;

const ensureListener = () => {
  if (listenerAttached) return;
  listenerAttached = true;
  window.addEventListener('popstate', () => {
    const top = stack.pop();
    if (top) {
      top.poppedByBack = true;
      top.onClose();
    }
  });
};

/**
 * Overlay ochilganda chaqiriladi. Yopish funksiyasini qaytaradi.
 * @param {Function} onClose - overlay yopilishi kerak bo'lganda chaqiriladigan callback
 * @returns {object} entry - keyinroq popOverlay ga berish uchun
 */
export const pushOverlay = (onClose) => {
  ensureListener();
  const entry = { onClose, poppedByBack: false };
  stack.push(entry);
  try {
    window.history.pushState({ __overlay: true }, '');
  } catch {
    /* ba'zi brauzerlarda pushState cheklangan bo'lishi mumkin — jim o'tamiz */
  }
  return entry;
};

/**
 * Overlay boshqa yo'l bilan (backdrop bosish, X tugma) yopilganda chaqiriladi.
 */
export const popOverlay = (entry) => {
  if (!entry) return;
  const idx = stack.indexOf(entry);
  if (idx === -1) return; // allaqachon "orqaga" tugmasi orqali olib tashlangan
  stack.splice(idx, 1);
  if (!entry.poppedByBack) {
    // Foydalanuvchi orqaga tugmasini bosmadi — qo'shilgan tarix yozuvini
    // shovqinsiz olib tashlaymiz, aks holda keyingi orqaga bosish
    // "bo'sh" harakat bo'lib qoladi
    try {
     
    } catch {
      /* noop */
    }
  }
};

/**
 * Komponent kutilmaganda unmount bo'lsa (masalan sahifa almashsa) — tarixga
 * tegmasdan faqat stekdan olib tashlaymiz.
 */
export const forgetOverlay = (entry) => {
  if (!entry) return;
  const idx = stack.indexOf(entry);
  if (idx !== -1) stack.splice(idx, 1);
};

export const hasOpenOverlays = () => stack.length > 0;
