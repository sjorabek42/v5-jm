import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { showToast, triggerHaptic } from '../utils/notificationManager';

export const useNotificationPermission = () => {
  // Boshlang'ich holatni lazy-initialization orqali faqat 1 marta hisoblash
  const [permission, setPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return undefined;

    const check = () => {
      const current = Notification.permission;
      // Faqat ruxsat holati haqiqatdan ham o'zgargan bo'lsagina setState chaqiriladi
      setPermission((prev) => (prev !== current ? current : prev));
    };

    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const requestPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast("Brauzeringiz bildirishnomalarni qo'llab-quvvatlamaydi", 'error');
      return false;
    }

    if (Notification.permission === 'granted') {
      return true;
    }

    try {
      let result;
      const request = Notification.requestPermission();

      // Eski brauzerlar/Safari bilan muammosiz Promise ishlashi uchun
      if (request && typeof request.then === 'function') {
        result = await request;
      } else {
        result = await new Promise((resolve) => Notification.requestPermission(resolve));
      }

      if (isMountedRef.current) {
        setPermission(result);
      }

      const isGranted = result === 'granted';
      triggerHaptic(isGranted ? 'success' : 'error');
      showToast(
        isGranted ? 'Bildirishnomalar yoqildi' : 'Ruxsat berilmadi',
        isGranted ? 'success' : 'error'
      );

      return isGranted;
    } catch (err) {
      console.error('Bildirishnoma ruxsatida xato:', err);
      return false;
    }
  }, []);

  // Hukdan qaytayotgan ob'ekt havolasini qotirish (qo'llayotgan komponent keraksiz re-render bo'lmaydi)
  return useMemo(
    () => ({
      permission,
      requestPermission,
    }),
    [permission, requestPermission]
  );
};

export default useNotificationPermission;
