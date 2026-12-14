import React from 'react';
import { Toaster, resolveValue } from 'react-hot-toast';
import { m, AnimatePresence } from 'framer-motion';
import {
  Check,
  X,
  Info,
  Loader2,
  WifiOff,
} from 'lucide-react';

/**
 * TRUE LIQUID GLASS DYNAMIC ISLAND TOASTER
 * =========================================
 * - Haqiqiy shaffof shisha (Liquid Glass) optikasi (Qora fondan holi)
 * - Notch'dan mayda holatda unib chiqib, sekin-asta kengayuvchi elastik animatsiya
 * - Ultra-minimalist dizayn (ortiqcha yozuvlar olib tashlangan, faqat icon + matn)
 */

const STATUS_THEMES = {
  success: {
    icon: <Check size={15} className="stroke-[3] text-emerald-300" />,
    glassGlow: 'bg-emerald-500/25 shadow-emerald-500/20',
    borderHighlight: 'border-emerald-400/40',
    dotColor: 'bg-emerald-400',
  },
  error: {
    icon: <X size={15} className="stroke-[3] text-rose-300" />,
    glassGlow: 'bg-rose-500/25 shadow-rose-500/20',
    borderHighlight: 'border-rose-400/40',
    dotColor: 'bg-rose-400',
  },
  loading: {
    icon: <Loader2 size={15} className="animate-spin stroke-[2.5] text-cyan-300" />,
    glassGlow: 'bg-cyan-500/25 shadow-cyan-500/20',
    borderHighlight: 'border-cyan-400/40',
    dotColor: 'bg-cyan-400',
  },
  offline: {
    icon: <WifiOff size={15} className="stroke-[2.5] text-amber-300" />,
    glassGlow: 'bg-amber-500/25 shadow-amber-500/20',
    borderHighlight: 'border-amber-400/40',
    dotColor: 'bg-amber-400',
  },
  blank: {
    icon: <Info size={15} className="stroke-[2.5] text-indigo-300" />,
    glassGlow: 'bg-indigo-500/25 shadow-indigo-500/20',
    borderHighlight: 'border-indigo-400/40',
    dotColor: 'bg-indigo-400',
  },
};

export const DynamicIslandToaster = () => {
  return (
    <Toaster
      position="top-center"
      gutter={3000}
      containerStyle={{
        top: 'calc(env(safe-area-inset-top, 8px) + 8px)',
      }}
    >
      {(t) => {
        const isOffline = t.id === 'net-status' && t.type === 'error';
        const typeKey = isOffline
          ? 'offline'
          : t.type in STATUS_THEMES
          ? t.type
          : 'blank';
        const theme = STATUS_THEMES[typeKey];

        return (
          <AnimatePresence mode="wait">
            {t.visible && (
              <m.div
                key={t.id}
                /* Dynamic Island: Kichik nuqtadan sekin tekis kengayuvchi elastik animatsiya */
                initial={{
                  opacity: 0,
                  y: -32,
                  scaleX: 0.15,
                  scaleY: 0.2,
                  filter: 'blur(16px)',
                  transition: {
                    duration: 0.38,
                    ease: [0.32, 0, 0.15, 1],
                  },
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scaleX: 1,
                  scaleY: 1,
                  filter: 'blur(0px)',
                  transition: {
                    type: 'spring',
                    stiffness: 280,
                    damping: 24,
                    mass: 0.85,
                  },
                }}
                exit={{
                  opacity: 0,
                  y: -28,
                  scaleX: 0.2,
                  scaleY: 0.2,
                  filter: 'blur(12px)',
                  transition: {
                    duration: 0.38,
                    ease: [0.32, 0, 0.15, 1],
                  },
                }}
                style={{
                  ...t.style,
                  willChange: 'transform, opacity, filter',
                }}
                /* Crystal Clear Liquid Glass Shisha idishi */
                className="relative flex items-center gap-3 px-4 py-2.5 max-w-[90vw] sm:max-w-sm rounded-full bg-slate-900/40 dark:bg-black/40 backdrop-blur-3xl border border-white/30 dark:border-white/20 shadow-[0_20px_40px_rgba(0,0,0,0.35),_inset_0_1px_1px_rgba(255,255,255,0.6),_inset_0_-1px_1px_rgba(0,0,0,0.2)] overflow-hidden select-none"
              >
                {/* Real Liquid Specular Reflection Line (Shisha ustki nur chizig'i) */}
                <div className="absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none" />
                
                {/* Bottom Liquid Inner Edge Reflection */}
                <div className="absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

                {/* Suyuq rangli shaffof aura (Background Subtle Liquid Aura) */}
                <div
                  className={`absolute -left-6 -top-6 w-24 h-24 rounded-full blur-xl opacity-60 pointer-events-none ${theme.glassGlow}`}
                />

                {/* Left Minimalist Liquid Icon Badge */}
                <div
                  className={`relative flex items-center justify-center w-7 h-7 rounded-full border shadow-inner shrink-0 backdrop-blur-md transition-transform ${theme.glassGlow} ${theme.borderHighlight}`}
                >
                  {theme.icon}
                  {typeKey === 'loading' && (
                    <span
                      className={`absolute inset-0 rounded-full animate-ping opacity-25 ${theme.dotColor}`}
                    />
                  )}
                </div>

                {/* Center Content: Faqatgina minimalist, toza matn */}
                <div className="relative z-10 flex-1 min-w-0 pr-1">
                  <p className="text-[13.5px] font-medium text-white/95 leading-snug tracking-tight truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                    {resolveValue(t.message, t)}
                  </p>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        );
      }}
    </Toaster>
  );
};

export default DynamicIslandToaster;