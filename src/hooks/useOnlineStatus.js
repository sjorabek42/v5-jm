import { useState, useEffect } from 'react';

/**
 * Internet aloqasi holatini kuzatadi. Ilgari ilovada BUTUNLAY bunday
 * kuzatuv yo'q edi — aloqa uzilganda foydalanuvchi hech qanday signal
 * ko'rmasdi, xabarlar "jo'natilmoqda..." holatida abadiy osilib qolganday
 * tuyulishi mumkin edi (Telegram/WhatsApp'da bu doim ko'rsatiladi).
 */
export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export default useOnlineStatus;
