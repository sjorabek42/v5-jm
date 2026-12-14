import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';

/**
 * TUZATILDI: endi document.body ga createPortal orqali chiqariladi.
 * Avval bu komponent chat daraxti ichida oddiy farzand sifatida render
 * bo'lardi — agar ота элементлардан birortasida transform/filter bo'lsa
 * (aynan shunday edi), position:fixed noto'g'ri hisoblanardi va modal
 * ko'rinmay yoki noto'g'ri joyda chiqardi. Portal bu muammoni butunlay
 * bartaraf qiladi, chunki endi u har doim <body> ning to'g'ridan-to'g'ri
 * farzandi bo'ladi.
 *
 * Shuningdek endi telefon "orqaga" tugmasi modalni yopadi (ilovadan
 * chiqib ketmaydi) — useHistoryBackClose orqali.
 */
const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'md',
  showCloseBtn = true,
}) => {
  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-2xl',
  };

  useHistoryBackClose(isOpen, onClose);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center p-4 sm:p-6"
          style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />

          <m.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            className={`relative w-full ${maxWidthClasses[maxWidth]} bg-white dark:bg-[#1c1e2a] rounded-2xl shadow-2xl shadow-black/40 flex flex-col max-h-[85vh] overflow-hidden border border-black/5 dark:border-white/10`}
            onClick={(e) => e.stopPropagation()}
          >
            {(title || showCloseBtn) && (
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-white/10 shrink-0">
                {title ? (
                  <h3 className="text-[17px] font-bold text-gray-900 dark:text-white">{title}</h3>
                ) : <div />}

                {showCloseBtn && (
                  <button
                    onClick={onClose}
                    className="p-1.5 text-gray-400 dark:text-slate-400 hover:text-gray-600 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10 rounded-full transition-colors active:scale-90"
                  >
                    <X size={20} />
                  </button>
                )}
              </div>
            )}

            <div className="p-5 overflow-y-auto custom-scrollbar overscroll-contain">
              {children}
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default Modal;
