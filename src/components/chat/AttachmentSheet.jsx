import React, { memo, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { Image, FileText, MapPin, BarChart3, X } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { triggerHaptic } from '../../utils/notificationManager';
import { useTranslation } from '../../i18n';

const OPTIONS = [
  {
    id: 'media',
    labelKey: 'attach.photo_video',
    Icon: Image,
    iconColor: 'text-purple-500 dark:text-purple-400',
    bgColor: 'bg-purple-500/12 dark:bg-purple-500/18',
    borderColor: 'border-purple-500/25',
  },
  {
    id: 'document',
    labelKey: 'attach.file',
    Icon: FileText,
    iconColor: 'text-blue-500 dark:text-blue-400',
    bgColor: 'bg-blue-500/12 dark:bg-blue-500/18',
    borderColor: 'border-blue-500/25',
  },
  {
    id: 'location',
    labelKey: 'attach.location',
    Icon: MapPin,
    iconColor: 'text-emerald-500 dark:text-emerald-400',
    bgColor: 'bg-emerald-500/12 dark:bg-emerald-500/18',
    borderColor: 'border-emerald-500/25',
  },
  {
    id: 'poll',
    labelKey: 'attach.poll',
    Icon: BarChart3,
    iconColor: 'text-amber-500 dark:text-amber-400',
    bgColor: 'bg-amber-500/12 dark:bg-amber-500/18',
    borderColor: 'border-amber-500/25',
  },
];

const AttachmentSheet = memo(({ isOpen, onClose, onSelect, allowLocation = true, allowPolls = true }) => {
  const { t } = useTranslation();
  useHistoryBackClose(isOpen, onClose);

  const filteredOptions = useMemo(
    () =>
      OPTIONS.filter(
        (o) => (o.id === 'location' ? allowLocation : true) && (o.id === 'poll' ? allowPolls : true)
      ),
    [allowLocation, allowPolls]
  );

  const handleSelectOption = useCallback(
    (id) => {
      triggerHaptic('light');
      onSelect?.(id);
      onClose?.();
    },
    [onSelect, onClose]
  );

  if (typeof window === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-md"
            onClick={onClose}
          />

          <m.div
            initial={{ y: '100%', scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: '100%', scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32, mass: 0.8 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full sm:max-w-sm glass-liquid-thick rounded-t-[34px] sm:rounded-[30px] p-5 pb-[max(env(safe-area-inset-bottom),20px)] border border-white/30 dark:border-white/12 shadow-2xl"
          >
            <div className="w-10 h-1 rounded-full bg-neutral-400/40 mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between mb-4">
              <span className="text-[16px] font-bold text-neutral-900 dark:text-white">
                {t('chat.share_title')}
              </span>
              <m.button
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-500 dark:text-white/70"
              >
                <X size={16} />
              </m.button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {filteredOptions.map(({ id, labelKey, Icon, iconColor, bgColor, borderColor }, idx) => (
                <m.button
                  key={id}
                  initial={{ opacity: 0, y: 12, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: idx * 0.04, type: 'spring', stiffness: 450, damping: 28 }}
                  whileTap={{ scale: 0.93 }}
                  onClick={() => handleSelectOption(id)}
                  className="flex flex-col items-center justify-center gap-2.5 p-4 rounded-[22px] glass-liquid-card border border-black/5 dark:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.08] transition-colors"
                >
                  <div className={`w-12 h-12 rounded-2xl ${bgColor} border ${borderColor} flex items-center justify-center ${iconColor}`}>
                    <Icon size={22} />
                  </div>
                  <span className="text-[13px] font-semibold text-neutral-800 dark:text-white/90">
                    {t(labelKey)}
                  </span>
                </m.button>
              ))}
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
});

AttachmentSheet.displayName = 'AttachmentSheet';

export default AttachmentSheet;
