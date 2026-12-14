import { useEffect } from 'react';

const BASE_TITLE = 'Jora Messenger';

/**
 * Brauzer/PWA tab sarlavhasini (document.title) yangilaydi. Ilgari bu HECH
 * QAYERDA ishlatilmagan edi — qaysi sahifada/suhbatda turishidan qat'iy
 * nazar sarlavha doim bir xil edi. Bu funksiya kichik, tashqi kutubxonasiz
 * (react-helmet kabi qo'shimcha bog'liqlik shart emas) — shunchaki
 * useEffect orqali document.title'ni to'g'ridan-to'g'ri yozadi.
 *
 * @param {string|null} title - berilsa "title — Jora Messenger", aks holda faqat "Jora Messenger"
 * @param {object} [opts]
 * @param {number} [opts.unreadCount] - berilsa "(N) " prefiksi qo'shiladi
 * @param {boolean} [opts.skip] - true bo'lsa sarlavhaga umuman tegilmaydi
 *   (masalan: global "umumiy o'qilmagan sanog'i" effekti, foydalanuvchi allaqachon
 *   aniq nomlangan sahifada — chat ichida — bo'lsa, u yerga aralashmasligi uchun)
 */
export function useDocumentTitle(title, opts = {}) {
  const { unreadCount = 0, skip = false } = opts;
  useEffect(() => {
    if (skip) return;
    const badge = unreadCount > 0 ? `(${unreadCount > 99 ? '99+' : unreadCount}) ` : '';
    document.title = title ? `${badge}${title} — ${BASE_TITLE}` : `${badge}${BASE_TITLE}`;
  }, [title, unreadCount, skip]);
}

export default useDocumentTitle;
