import React from 'react';
import { useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';

const SettingsSubHeader = ({ title, onBackOverride }) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBackOverride) {
      onBackOverride();
    } else {
      navigate('/settings');
    }
  };

  return (
    <div className="sticky top-0 z-30 w-full flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+10px)] pb-3 backdrop-blur-xl bg-transparent transition-colors duration-300 shrink-0 select-none">
      
      {/* iOS Liquid Glass Aylana Qaytish Tugmasi */}
      <m.button
        whileTap={{ scale: 0.9 }}
        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        onClick={handleBack}
        className="w-9 h-9 rounded-full flex items-center justify-center 
                   bg-black/5 dark:bg-white/15 
                   backdrop-blur-md 
                   border border-black/5 dark:border-white/15 
                   text-neutral-900 dark:text-white 
                   shadow-sm 
                   hover:bg-black/10 dark:hover:bg-white/25 
                   transition-all outline-none shrink-0"
        aria-label="Orqaga"
      >
        <ChevronLeft size={20} strokeWidth={2.5} className="-ml-0.5" />
      </m.button>

      {/* Markaziy iOS Uslubidagi Sahifa Sarlavhasi */}
      <h1 className="absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold text-neutral-900 dark:text-white tracking-tight truncate max-w-[60%] text-center">
        {title}
      </h1>

      {/* Simmetriya uchun bo'sh joy */}
      <div className="w-9 h-9 shrink-0" />
    </div>
  );
};

export default SettingsSubHeader;
