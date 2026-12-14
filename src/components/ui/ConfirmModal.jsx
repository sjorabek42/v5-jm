import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { triggerHaptic } from '../../utils/notificationManager';

/**
 * iOS 27 Liquid Glass Confirmation Modal
 * Replaces native browser window.confirm() with fluid spring physics and tactile feedback.
 */
const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  destructive = false,
  loading = false,
}) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, loading, onClose]);

  if (typeof window === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => !loading && onClose?.()}
          className="fixed inset-0 z-[999999] bg-black/50 backdrop-blur-md flex items-center justify-center p-5"
        >
          <m.div
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[320px] rounded-[28px] glass-liquid-thick p-6 text-center shadow-2xl border border-white/25 dark:border-white/12"
          >
            {destructive && (
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-red-500/15 border border-red-500/25 flex items-center justify-center text-red-500">
                <AlertTriangle size={22} />
              </div>
            )}

            <h3 className="text-[17px] font-semibold text-neutral-900 dark:text-white tracking-tight">
              {title}
            </h3>

            {message && (
              <p className="mt-2 text-[13.5px] leading-relaxed text-neutral-600 dark:text-white/65">
                {message}
              </p>
            )}

            <div className="mt-5 flex flex-col gap-2">
              <m.button
                whileTap={{ scale: 0.96 }}
                disabled={loading}
                onClick={() => {
                  triggerHaptic(destructive ? 'heavy' : 'medium');
                  onConfirm?.();
                }}
                className={`w-full py-3 rounded-2xl text-[15px] font-semibold transition-all disabled:opacity-50 ${
                  destructive
                    ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/25'
                    : 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/25'
                }`}
              >
                {loading ? '...' : confirmText}
              </m.button>

              <m.button
                whileTap={{ scale: 0.96 }}
                disabled={loading}
                onClick={() => {
                  triggerHaptic('light');
                  onClose?.();
                }}
                className="w-full py-3 rounded-2xl text-[15px] font-medium bg-black/5 dark:bg-white/10 text-neutral-800 dark:text-white/85 hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
              >
                {cancelText}
              </m.button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ConfirmModal;
