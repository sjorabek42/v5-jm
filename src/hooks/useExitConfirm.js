import { useEffect, useRef } from 'react';
import { pushOverlay, forgetOverlay } from '../utils/overlayHistory';
import { showToast } from '../utils/notificationManager';

/**
 * "Chiqish uchun yana bir marta orqaga bosing" — Android uslubidagi orqaga qaytish tasdiqlovi.
 *
 * TUZATISH: bu hook ilgari pushOverlay() dan qaytgan "entry" obyektini xato
 * ravishda funksiya sifatida chaqirmoqchi bo'lardi (`cleanupOverlayRef.current()`)
 * — bu unmount bo'lganda "is not a function" xatosiga olib kelardi, shuning
 * uchun hech qayerda ishlatilmagan edi. Endi utils/overlayHistory.js'ning
 * to'g'ri API'si (forgetOverlay) orqali tozalanadi — xuddi shu faylning
 * boshqa joylarda ishlatiladigan qardoshi useHistoryBackClose kabi.
 */
export const useExitConfirm = (enabled = true) => {
  const armedRef = useRef(false);
  const timerRef = useRef(null);
  const entryRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;

    const arm = () => {
      entryRef.current = pushOverlay(handleBack);
    };

    function handleBack() {
      if (armedRef.current) {
        armedRef.current = false;
        if (timerRef.current) clearTimeout(timerRef.current);
        return; // Ikkinchi bosish — chiqishga ruxsat beriladi
      }

      armedRef.current = true;
      showToast("Chiqish uchun yana bir marta orqaga bosing", 'info', { duration: 2000 });

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        armedRef.current = false;
      }, 2000);

      arm(); // Keyingi orqaga bosishni ushlash uchun qayta tiklaymiz
    }

    arm();

    return () => {
      armedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
      if (entryRef.current) {
        forgetOverlay(entryRef.current);
        entryRef.current = null;
      }
    };
  }, [enabled]);
};

export default useExitConfirm;
