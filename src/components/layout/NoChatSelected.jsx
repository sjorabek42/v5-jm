import { m } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { useTranslation } from '../../i18n';

const NoChatSelected = () => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center h-full w-full bg-slate-50/60 dark:bg-[#09090b] select-none px-8">
      <m.div
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="flex flex-col items-center text-center max-w-sm"
      >
        <div className="w-20 h-20 rounded-[28px] glass-liquid-card border border-black/[0.05] dark:border-white/[0.08] flex items-center justify-center mb-5">
          <MessageCircle size={34} strokeWidth={1.75} className="text-[var(--accent)]" />
        </div>
        <p className="text-[17px] font-semibold text-neutral-800 dark:text-white/90">
          {t('chat.no_chat_selected')}
        </p>
        <p className="text-[13.5px] text-neutral-400 dark:text-white/40 mt-1.5 leading-relaxed">
          {t('chat.no_chat_selected_desc')}
        </p>
      </m.div>
    </div>
  );
};

export default NoChatSelected;
