import { m, AnimatePresence } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

/**
 * Aloqa uzilganda ekran tepasida chiqadigan yupqa, liquid-glass uslubidagi
 * banner. App shell'ning eng yuqorisida, hamma narsadan ustida turadi —
 * shu bilan foydalanuvchi nega xabarlar jo'natilmayotganini tushunadi.
 */
const ConnectionBanner = () => {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <m.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="fixed top-0 inset-x-0 z-[9998] flex justify-center pt-[env(safe-area-inset-top)] pointer-events-none"
        >
          <div className="mt-2 flex items-center gap-2 px-4 py-2 rounded-full bg-black/80 dark:bg-white/90 backdrop-blur-xl shadow-lg pointer-events-auto">
            <WifiOff size={14} className="text-white dark:text-black shrink-0" />
            <span className="text-[12.5px] font-semibold text-white dark:text-black">
              Internet aloqasi yo'q
            </span>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default ConnectionBanner;
