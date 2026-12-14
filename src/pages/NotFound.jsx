import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { MessageSquare } from 'lucide-react';
import { useTranslation } from '../i18n';

const NotFound = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-white dark:bg-black transition-colors duration-300">
      <m.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="text-center max-w-sm"
      >
        <p className="text-8xl font-black text-neutral-200 dark:text-white/5 select-none mb-2">404</p>
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">
          {t('profile.not_found')}
        </h1>
        <div className="mt-6 flex items-center justify-center">
          <m.button
            whileTap={{ scale: 0.96 }}
            onClick={() => navigate('/')}
            className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold shadow-lg shadow-[var(--accent)]/25"
          >
            <MessageSquare size={16} />
            <span>{t('nav.chats')}</span>
          </m.button>
        </div>
      </m.div>
    </div>
  );
};

export default NotFound;
