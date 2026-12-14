import React from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import Avatar from '../ui/Avatar';

/**
 * Reaksiya bildirganlar ro'yxati (iOS Liquid Glass style).
 * Kim, qaysi emoji bilan reaksiya bildirganini aniq ko'rsatadi.
 */
const ReactionViewersSheet = ({ isOpen, emoji, reactors = [], onClose }) => {
  useHistoryBackClose(isOpen, onClose);

  return createPortal(
    <AnimatePresence>
      {/* iOS Liquid Glass Backdrop Overlay */}
      {isOpen && (
        <m.div
          key="reactors-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[1200] bg-black/40 dark:bg-black/60 backdrop-blur-md"
          onClick={onClose}
        />
      )}

      {/* Liquid Glass Bottom Sheet / Modal */}
      {isOpen && (
        <m.div
          key="reactors-sheet"
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          className="fixed bottom-0 left-0 right-0 sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2 z-[1201] w-full sm:max-w-md bg-white/90 dark:bg-[#121216]/90 backdrop-blur-2xl border-t sm:border border-white/40 dark:border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.15)] dark:shadow-[0_10px_40px_rgba(0,0,0,0.7)] rounded-t-[28px] sm:rounded-[28px] max-h-[75vh] flex flex-col overflow-hidden"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
        >
          {/* iOS Drag Handle (Mobil uchun) */}
          <div className="w-10 h-1 bg-neutral-300/80 dark:bg-white/20 rounded-full mx-auto mt-2.5 shrink-0 sm:hidden" />

          {/* Sarlavha (Header) */}
          <div className="px-5 py-3.5 flex items-center justify-between border-b border-neutral-200/50 dark:border-white/5 shrink-0">
            <div className="flex items-center gap-3">
              {/* Glass Emoji Container */}
              <div className="w-10 h-10 rounded-2xl bg-neutral-200/50 dark:bg-white/10 border border-white/20 dark:border-white/10 flex items-center justify-center text-2xl shadow-sm backdrop-blur-md shrink-0">
                {emoji}
              </div>
              <div>
                <h3 className="text-[16px] font-bold text-neutral-900 dark:text-white tracking-tight leading-tight">
                  Reaksiyalar
                </h3>
                <p className="text-xs font-medium text-neutral-500 dark:text-white/50">
                  {reactors.length} kishi reaksiya bildirdi
                </p>
              </div>
            </div>

            {/* iOS Glass Close Button */}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-neutral-200/50 dark:bg-white/10 backdrop-blur-md border border-white/20 dark:border-white/10 flex items-center justify-center text-neutral-500 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white transition-all active:scale-90"
            >
              <X size={16} />
            </button>
          </div>

          {/* Foydalanuvchilar Ro'yxati */}
          <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-1">
            {reactors.map((r) => (
              <div
                key={r.user_id}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl hover:bg-neutral-200/40 dark:hover:bg-white/5 active:bg-neutral-200/60 dark:active:bg-white/10 transition-colors"
              >
                <Avatar
                  src={r.profiles?.avatar_url}
                  firstName={r.profiles?.first_name}
                  lastName={r.profiles?.last_name}
                  userId={r.user_id}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <span className="text-[14.5px] font-semibold text-neutral-900 dark:text-white/90 truncate block">
                    {r.profiles?.first_name} {r.profiles?.last_name}
                  </span>
                </div>
                <span className="text-xl shrink-0 pl-2">{r.reaction || emoji}</span>
              </div>
            ))}
          </div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ReactionViewersSheet;
