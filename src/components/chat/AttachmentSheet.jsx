import React, { memo, useMemo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence, useDragControls } from 'framer-motion';
import { Image, FileText, MapPin, BarChart3, X, ChevronRight } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { triggerHaptic } from '../../utils/notificationManager';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import { useTranslation } from '../../i18n';

// Yengil blur + yumshoq refraksiya — tugmalar va yozuvlar tiniq ko'rinadi
const SHEET_GLASS_CONFIG = {
  glassThickness: 72,
  bezelWidth: 28,
  ior: 1.48,
  scaleRatio: 1.12,
  blur: 10,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.12,
  specularOpacity: 0.78,
  balancedSpecular: false,
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

const LiquidSheet = ({
  radius = 30,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    const inst = applyLiquidGlass(hostRef.current, SHEET_GLASS_CONFIG);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      inst?.destroy();
    };
  }, []);

  const handlePointerEnter = useCallback((e) => {
    onPointerEnter?.(e);
    if (e.pointerType !== 'mouse') return;
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
      scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
    };
  }, [onPointerEnter]);

  const handlePointerMove = useCallback((e) => {
    onPointerMove?.(e);
    if (e.pointerType !== 'mouse') return;
    ptRef.current = { x: e.clientX, y: e.clientY };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const pt = ptRef.current;
        const glow = glowRef.current;
        if (!pt || !glow) return;
        const { left, top, scaleX, scaleY } = rectRef.current;
        const lx = (pt.x - left) * scaleX;
        const ly = (pt.y - top) * scaleY;
        glow.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
        glow.style.opacity = '1';
      });
    }
  }, [onPointerMove]);

  const handlePointerLeave = useCallback((e) => {
    onPointerLeave?.(e);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ptRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, [onPointerLeave]);

  return (
    <m.div
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-menu lg-chat-sheet pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </m.div>
  );
};

const OPTIONS = [
  {
    id: 'media',
    labelKey: 'attach.photo_video',
    Icon: Image,
    tileRgb: '168, 85, 247',
    iconColor: 'text-purple-600 dark:text-purple-300',
  },
  {
    id: 'document',
    labelKey: 'attach.file',
    Icon: FileText,
    tileRgb: '59, 130, 246',
    iconColor: 'text-blue-600 dark:text-blue-300',
  },
  {
    id: 'location',
    labelKey: 'attach.location',
    Icon: MapPin,
    tileRgb: '16, 185, 129',
    iconColor: 'text-emerald-600 dark:text-emerald-300',
  },
  {
    id: 'poll',
    labelKey: 'attach.poll',
    Icon: BarChart3,
    tileRgb: '245, 158, 11',
    iconColor: 'text-amber-600 dark:text-amber-300',
  },
];

const AttachmentSheet = memo(({
  isOpen,
  onClose,
  onSelect,
  allowLocation = true,
  allowPolls = true,
}) => {
  const { t } = useTranslation();
  const dragControls = useDragControls();
  const [isMobile, setIsMobile] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth < 640 : true)
  );

  useHistoryBackClose(isOpen, onClose);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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

  if (typeof document === 'undefined' || filteredOptions.length === 0) return null;

  const total = filteredOptions.length;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
          role="dialog"
          aria-modal="true"
          aria-label={t('chat.share_title')}
        >
          {/* Orqa fon — orqadagi chat matnlari tugmalarga xalaqit bermasligi uchun yetarlicha xiralashtirilgan */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/40 dark:bg-black/58 backdrop-blur-[6px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <LiquidSheet
            radius={30}
            initial={
              isMobile
                ? { y: '100%' }
                : { y: 18, scale: 0.94, opacity: 0 }
            }
            animate={
              isMobile
                ? { y: 0 }
                : { y: 0, scale: 1, opacity: 1 }
            }
            exit={
              isMobile
                ? { y: '100%' }
                : { y: 14, scale: 0.95, opacity: 0 }
            }
            transition={springTransition}
            drag={isMobile ? 'y' : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 85 || info.velocity.y > 450) {
                onClose?.();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full sm:max-w-[384px] rounded-t-[30px] sm:rounded-[30px] px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom,0px),20px)] sm:p-5 max-h-[85dvh] overflow-y-auto overscroll-contain"
          >
            <div className="relative z-10">
              {/* Drag hududi: handle + sarlavha (tugmalarga bosishga xalaqit bermaydi) */}
              <div
                className="touch-none sm:touch-auto"
                onPointerDown={(e) => {
                  if (isMobile) dragControls.start(e);
                }}
              >
                <div className="w-11 h-1.5 rounded-full bg-neutral-900/25 dark:bg-white/35 mx-auto mb-3.5 sm:hidden" />

                <div className="flex items-center justify-between gap-3 mb-4 px-0.5">
                  <span className="text-[17px] font-bold tracking-tight text-neutral-900 dark:text-white truncate">
                    {t('chat.share_title')}
                  </span>
                  <m.button
                    type="button"
                    whileTap={{ scale: 0.88 }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={onClose}
                    aria-label="Yopish"
                    className="lg-sheet-close w-9 h-9 rounded-full flex items-center justify-center text-neutral-700 dark:text-white/90 shrink-0 cursor-pointer"
                  >
                    <X size={18} strokeWidth={2.4} />
                  </m.button>
                </div>
              </div>

              {/* Variantlar gridi */}
              <div
                className={`grid gap-3 ${
                  total === 1 ? 'grid-cols-1' : 'grid-cols-2'
                }`}
              >
                {filteredOptions.map(({ id, labelKey, Icon, tileRgb, iconColor }, idx) => {
                  const isWide = total === 1 || (total % 2 === 1 && idx === total - 1);

                  return (
                    <m.button
                      key={id}
                      type="button"
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        delay: idx * 0.035,
                        type: 'spring',
                        stiffness: 460,
                        damping: 30,
                      }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleSelectOption(id)}
                      style={{ '--tile-rgb': tileRgb }}
                      className={`lg-sheet-tile rounded-[22px] flex items-center cursor-pointer outline-none ${
                        isWide
                          ? 'col-span-full flex-row justify-between gap-3.5 px-4 py-3.5 min-h-[72px]'
                          : 'flex-col justify-center gap-2.5 px-3 py-4 min-h-[108px] sm:min-h-[114px]'
                      }`}
                    >
                      <div
                        className={`flex items-center ${
                          isWide ? 'flex-row gap-3.5 min-w-0' : 'flex-col gap-2.5'
                        }`}
                      >
                        <div
                          className={`lg-sheet-icon w-[52px] h-[52px] rounded-[18px] flex items-center justify-center shrink-0 ${iconColor}`}
                        >
                          <Icon size={24} strokeWidth={2.2} />
                        </div>
                        <span className="text-[14px] font-semibold text-neutral-900 dark:text-white tracking-tight truncate">
                          {t(labelKey)}
                        </span>
                      </div>

                      {isWide && (
                        <ChevronRight
                          size={18}
                          strokeWidth={2.3}
                          className="text-neutral-500/70 dark:text-white/50 shrink-0"
                        />
                      )}
                    </m.button>
                  );
                })}
              </div>
            </div>
          </LiquidSheet>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
});

AttachmentSheet.displayName = 'AttachmentSheet';

export default AttachmentSheet;