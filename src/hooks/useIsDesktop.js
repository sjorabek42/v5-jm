import { useState, useEffect } from 'react';

// Tailwind'ning `lg:` breakpoint'i bilan bir xil (1024px) — CSS va JS bir xil
// chegarani ishlatishi muhim, aks holda "yarim mobil, yarim desktop" holat
// paydo bo'lishi mumkin.
export const DESKTOP_BREAKPOINT = 1024;
const QUERY = `(min-width: ${DESKTOP_BREAKPOINT}px)`;

/**
 * Ilova bo'ylab yagona javobgarlik nuqtasi: "biz hozir desktop
 * (chatlist+chat yonma-yon) rejimidamizmi yoki mobil (bitta ekran, stack
 * navigatsiya) rejimidamizmi?"
 *
 * matchMedia'ning o'z "change" hodisasidan foydalanadi — bu oddiy
 * window.resize listener'idan farqli o'laroq, faqat chegaradan
 * o'tilganda ishga tushadi, har bir piksel siljishida emas (kamroq
 * re-render, tekinroq).
 */
export function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mql = window.matchMedia(QUERY);
    const handleChange = (e) => setIsDesktop(e.matches);

    // Safari < 14 uchun orqaga moslik (addListener deprecated, lekin ba'zi
    // eski WebView'larda addEventListener yo'q)
    if (mql.addEventListener) mql.addEventListener('change', handleChange);
    else mql.addListener(handleChange);

    setIsDesktop(mql.matches);

    return () => {
      if (mql.removeEventListener) mql.removeEventListener('change', handleChange);
      else mql.removeListener(handleChange);
    };
  }, []);

  return isDesktop;
}

export default useIsDesktop;
