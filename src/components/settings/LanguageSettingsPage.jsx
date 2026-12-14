import React from 'react';
import { Check, Globe } from 'lucide-react';
import { m } from 'framer-motion';
import SettingsSubHeader from './SettingsSubHeader';
import { useTranslation } from '../../i18n';
import { triggerHaptic, showToast } from '../../utils/notificationManager';

const LanguageSettingsPage = () => {
  const { t, lang, setLanguage, languages } = useTranslation();

  const handleSelect = (code, label) => {
    if (code === lang) return;
    triggerHaptic('light');
    setLanguage(code);
    showToast(label, 'success');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-black transition-colors duration-300">
      <SettingsSubHeader title={t('settings.language')} />
      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-5 py-5 space-y-2.5 pb-safe">
        <div className="flex items-center gap-2 px-2 pb-1 text-xs font-medium text-neutral-500 dark:text-white/45">
          <Globe size={14} className="text-[var(--accent)]" />
          <span>{t('settings.language_desc')}</span>
        </div>

        <div className="space-y-2">
          {languages.map((l, idx) => {
            const isSelected = lang === l.code;
            return (
              <m.button
                key={l.code}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.02, type: 'spring', stiffness: 420, damping: 32 }}
                whileTap={{ scale: 0.975 }}
                onClick={() => handleSelect(l.code, l.label)}
                className={`w-full flex items-center gap-3.5 p-3.5 rounded-[20px] transition-all border ${
                  isSelected
                    ? 'bg-[var(--accent)]/12 border-[var(--accent)]/40 shadow-sm'
                    : 'glass-liquid-card border-black/5 dark:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.06]'
                }`}
              >
                <span className="text-2xl leading-none select-none">{l.flag}</span>
                <div className="flex-1 text-left min-w-0">
                  <div className="text-[15px] font-semibold text-neutral-900 dark:text-white truncate">
                    {l.label}
                  </div>
                  <div className="text-[12px] text-neutral-500 dark:text-white/45 truncate">
                    {l.native}
                  </div>
                </div>
                {isSelected && (
                  <m.div
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                    className="w-6 h-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0 shadow-md shadow-[var(--accent)]/30"
                  >
                    <Check size={14} strokeWidth={3} />
                  </m.div>
                )}
              </m.button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default LanguageSettingsPage;
