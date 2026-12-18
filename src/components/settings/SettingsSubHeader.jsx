import { memo, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { applyLiquidGlass, CLOSE_GLASS_CONFIG } from '../../utils/liquidGlass';
import { triggerHaptic } from '../../utils/notificationManager';

const SettingsSubHeader = ({ title, onBackOverride }) => {
  const navigate = useNavigate();
  const backBtnRef = useRef(null);

  useEffect(() => {
    const lg = applyLiquidGlass(backBtnRef.current, CLOSE_GLASS_CONFIG);
    return () => lg?.destroy();
  }, []);

  const handleBack = useCallback(() => {
    triggerHaptic('light');
    if (onBackOverride) {
      onBackOverride();
    } else {
      navigate('/settings');
    }
  }, [onBackOverride, navigate]);

  return (
    <header className="sticky top-0 z-30 w-full shrink-0 select-none flex items-center justify-between gap-2 px-3.5 sm:px-5 pt-[calc(env(safe-area-inset-top)+10px)] pb-3 transition-colors duration-300">
      <m.button
        ref={backBtnRef}
        type="button"
        data-radius="9999"
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.9 }}
        transition={{ type: 'spring', stiffness: 460, damping: 26 }}
        onClick={handleBack}
        aria-label="Orqaga"
        className="lg-chat-capsule relative z-10 w-10 h-10 rounded-full overflow-hidden shrink-0 cursor-pointer flex items-center justify-center outline-none text-neutral-900 dark:text-white"
      >
        <span className="lg-chat-tint" aria-hidden="true" />
        <ChevronLeft size={20} strokeWidth={2.5} className="relative z-10 -ml-0.5" />
      </m.button>

      <h1 className="relative z-10 flex-1 min-w-0 text-center px-2 text-[16.5px] sm:text-[17.5px] font-semibold text-neutral-900 dark:text-white tracking-tight truncate">
        {title}
      </h1>

      <div className="w-10 h-10 shrink-0" aria-hidden="true" />
    </header>
  );
};

export default memo(SettingsSubHeader);