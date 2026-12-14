import { useEffect, useRef } from 'react';
import { pushOverlay, popOverlay, forgetOverlay } from '../utils/overlayHistory';

/**
 * Modal, sidebar va boshqa overlay'lar uchun "Orqaga" (Back) tugmasini ushlash huki.
 * `isOpen` true bo'lganda tarixga belgi qo'yadi va "Orqaga" bosilganda `onClose` chaqiriladi.
 */
export const useHistoryBackClose = (isOpen, onClose) => {
  const entryRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Callback havolasini re-render'larda doimiy va xavfsiz yangilab boramiz
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Overlay ochiq/yopiqlik holatiga qarab tarixni boshqarish
  useEffect(() => {
    if (isOpen && !entryRef.current) {
      entryRef.current = pushOverlay(() => onCloseRef.current?.());
    } else if (!isOpen && entryRef.current) {
      popOverlay(entryRef.current);
      entryRef.current = null;
    }
  }, [isOpen]);

  // Komponent kutilmaganda unmount bo'lganda tarix zanjirini buzmaslik uchun tozalash
  useEffect(() => {
    return () => {
      if (entryRef.current) {
        forgetOverlay(entryRef.current);
        entryRef.current = null;
      }
    };
  }, []);
};

export default useHistoryBackClose;
