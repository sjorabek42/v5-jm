import React, { memo, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { Image, FileText, MapPin, BarChart3, X } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';

/**
 * Har bir variant uchun static konfiguratsiya (re-render'larda qayta yaratilmasligi uchun tashqarida)
 */
const OPTIONS = [
  { 
    id: 'media', 
    label: 'Rasm / Video', 
    Icon: Image, 
    iconColor: 'text-purple-500 dark:text-purple-400',
    bgColor: 'bg-purple-500/10 dark:bg-purple-500/15',
    borderColor: 'border-purple-500/20 dark:border-purple-500/30'
  },
  { 
    id: 'document', 
    label: 'Hujjat', 
    Icon: FileText, 
    iconColor: 'text-blue-500 dark:text-blue-400',
    bgColor: 'bg-blue-500/10 dark:bg-blue-500/15',
    borderColor: 'border-blue-500/20 dark:border-blue-500/30'
  },
  { 
    id: 'location', 
    label: 'Joylashuv', 
    Icon: MapPin, 
    iconColor: 'text-emerald-500 dark:text-emerald-400',
    bgColor: 'bg-emerald-500/10 dark:bg-emerald-500/15',
    borderColor: 'border-emerald-500/20 dark:border-emerald-500/30'
  },
  { 
    id: 'poll', 
    label: "So'rovnoma", 
    Icon: BarChart3, 
    iconColor: 'text-amber-500 dark:text-amber-400',
    bgColor: 'bg-amber-500/10 dark:bg-amber-500/15',
    borderColor: 'border-amber-500/20 dark:border-amber-500/30'
  },
];

const AttachmentSheet = memo(({ isOpen, onClose, onSelect, allowLocation = true, allowPolls = true }) => {
  useHistoryBackClose(isOpen, onClose);

  // Variantlar ro'yxatini qayta hisoblashni keshlaymiz
  const filteredOptions = useMemo(() => {
    return OPTIONS.filter(
      (o) => (o.id === 'location' ? allowLocation : true) && (o.id === 'poll' ? allowPolls : true)
    );
  }, [allowLocation, allowPolls]);

  // Bosish callback funksiyasini keshlaymiz
  const handleSelectOption = useCallback((id) => {
    if (onSelect) onSelect(id);
    if (onClose) onClose();
  }, [onSelect, onClose]);

  if (typeof window === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Orqa fonda xira backdrop overlay */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed inset-0 z-[900] bg-black/40 dark:bg-black/60 backdrop-blur-sm transform-gpu"
            onClick={onClose}
          />

          {/* Pastki menyu oynasi (Bottom Sheet) */}
          <m.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="fixed bottom-0 left-0 right-0 z-[901] bg-white/95 dark:bg-[#121212]/95 backdrop-blur-xl border-t border-neutral-200/80 dark:border-white/10 rounded-t-3xl shadow-2xl p-5 sm:p-6 transform-gpu translate-z-0"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
          >
            {/* Tepasidagi surish indikatori */}
            <div className="w-10 h-1 bg-neutral-300 dark:bg-white/20 rounded-full mx-auto mb-4" />

            {/* Sarlavha va yopish tugmasi */}
            <div className="flex items-center justify-between mb-4 px-1">
              <span className="text-xs font-semibold text-neutral-500 dark:text-white/50 uppercase tracking-wider">
                Biriktirish
              </span>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-700 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors transform-gpu"
              >
                <X size={16} />
              </button>
            </div>

            {/* Har bir variant alohida border va kartochka ko'rinishida */}
            <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
              {filteredOptions.map(({ id, label, Icon, iconColor, bgColor, borderColor }) => (
                <button
                  key={id}
                  onClick={() => handleSelectOption(id)}
                  className="group flex flex-col items-center justify-center p-3 sm:p-3.5 rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.03] hover:bg-neutral-100/80 dark:hover:bg-white/[0.08] active:scale-95 transition-all duration-200 shadow-sm transform-gpu"
                >
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center border ${bgColor} ${borderColor} ${iconColor} mb-2 group-hover:scale-105 transition-transform duration-200 transform-gpu`}
                  >
                    <Icon size={22} strokeWidth={2} />
                  </div>
                  <span className="text-[11.5px] font-medium text-neutral-800 dark:text-neutral-200 text-center leading-tight">
                    {label}
                  </span>
                </button>
              ))}
            </div>
          </m.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
});

AttachmentSheet.displayName = 'AttachmentSheet';

export default AttachmentSheet;
