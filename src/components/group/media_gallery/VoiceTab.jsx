// ==========================================
// VoiceTab.jsx — Ovozli va video xabarlar (Liquid Glass)
// ==========================================

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Mic,
  Video,
  VideoOff,
  X,
  Volume2,
  VolumeX,
  LayoutGrid,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { supabase } from '../../../config/supabaseClient';
import { formatDuration, formatMessageTime } from '../../../utils/formatters';
import { applyLiquidGlass } from '../../../utils/liquidGlass';
import { showToast, triggerHaptic } from '../../../utils/notificationManager';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI
// 1) CLEAR (default): inline ro'yxat, filtr va tugmalar — maksimal shaffoflik
// 2) MODAL-DARK: video xabar oynasi — iOS dark media viewer kabi tutunli Liquid Glass
// ===========================================================================

const LIQUID_PILL_CONFIG = {
  glassThickness: 78,
  bezelWidth: 22,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const LIQUID_CARD_CONFIG = {
  glassThickness: 66,
  bezelWidth: 20,
  ior: 1.56,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

// Video ko'ruvchi modalidagi boshqaruv pill'i (oq matn har doim aniq o'qiladi)
const LIQUID_MODAL_PILL_CONFIG = {
  glassThickness: 42,
  bezelWidth: 15,
  ior: 1.45,
  scaleRatio: 1.08,
  blur: 10,
  saturate: 1.24,
  chromatic: true,
  dispersion: 0.07,
  specularOpacity: 0.86,
  balancedSpecular: true,
};

// Video ko'ruvchi modalidagi X yopish tugmasi
const LIQUID_MODAL_CLOSE_CONFIG = {
  glassThickness: 38,
  bezelWidth: 14,
  ior: 1.48,
  scaleRatio: 1.1,
  blur: 6,
  saturate: 1.3,
  chromatic: true,
  dispersion: 0.09,
  specularOpacity: 0.9,
  balancedSpecular: true,
};

// Dark viewer bo'lgani uchun light/dark mavzuda ham birdek tutunli qoramtir shisha ishlatiladi
const LIQUID_VARIANT_VEIL = {
  default: '',
  'modal-dark':
    'bg-gradient-to-b from-[#2b2f3a]/[0.72] via-[#171a22]/[0.66] to-[#111319]/[0.74]',
  'modal-dark-control':
    'bg-gradient-to-b from-[#2b2f3a]/[0.68] to-[#14171f]/[0.68]',
  'modal-dark-solid':
    'bg-[#161820]/[0.94]',
};

const LIQUID_VARIANT_FRAME = {
  default: '',
  'modal-dark':
    'ring-1 ring-inset ring-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.24)]',
  'modal-dark-control':
    'ring-1 ring-inset ring-white/22 shadow-[0_12px_30px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.24)]',
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

const PAGE_SIZE = 30;
const BAR_COUNT = 28;

// ===========================================================================
// YORDAMCHI FUNKSIYALAR
// ===========================================================================

const resolveMediaUrl = (rawUrl) => {
  const raw = (rawUrl || '').toString().trim();
  if (!raw) return '';
  if (/^(https?:|data:|blob:|\/)/i.test(raw)) return raw;
  try {
    const { data } = supabase.storage.from('media').getPublicUrl(raw);
    return data?.publicUrl || raw;
  } catch {
    return raw;
  }
};

const getVideoPreviewSrc = (url) => {
  if (!url || /^(data:|blob:)/i.test(url) || url.includes('#')) return url;
  return `${url}#t=0.001`;
};

const getSafeDuration = (val) => (Number.isFinite(val) && val > 0 ? val : 0);

const getSenderName = (profiles) => {
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  if (!profile) return 'Foydalanuvchi';
  return `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() || 'Foydalanuvchi';
};

// iOS Accessibility: "Reduce Transparency" yoqilgan bo'lsa avtomatik aniqroq ko'rsatadi
const useReducedTransparency = () => {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();

    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener?.(sync);
    return () => mq.removeListener?.(sync);
  }, []);

  return reduced;
};

// ===========================================================================
// LIQUID CAPSULE WRAPPER
// ===========================================================================

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_PILL_CONFIG,
  variant = 'default',
  radius = 999,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const reducedTransparency = useReducedTransparency();
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    const inst = applyLiquidGlass(hostRef.current, config);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      inst?.destroy();
    };
  }, [config]);

  const handlePointerEnter = useCallback(
    (e) => {
      onPointerEnter?.(e);
      const el = hostRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      rectRef.current = {
        left: rect.left,
        top: rect.top,
        scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
        scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
      };
    },
    [onPointerEnter]
  );

  const handlePointerMove = useCallback(
    (e) => {
      onPointerMove?.(e);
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
    },
    [onPointerMove]
  );

  const handlePointerLeave = useCallback(
    (e) => {
      onPointerLeave?.(e);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ptRef.current = null;
      if (glowRef.current) glowRef.current.style.opacity = '0';
    },
    [onPointerLeave]
  );

  const veilKey =
    reducedTransparency && variant.startsWith('modal-dark')
      ? 'modal-dark-solid'
      : variant;
  const veilCls = LIQUID_VARIANT_VEIL[veilKey] || '';
  const frameCls = LIQUID_VARIANT_FRAME[variant] || '';

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto ${frameCls} ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {veilCls && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[inherit] transition-colors duration-200 ${veilCls}`}
        />
      )}
      {children}
    </Component>
  );
};

// ===========================================================================
// MINI WAVEFORM
// ===========================================================================

const MiniWave = memo(({ progress = 0, messageId }) => {
  const bars = useMemo(() => {
    const key = String(messageId ?? '1');
    let seed = key.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) || 1;
    return Array.from({ length: BAR_COUNT }, () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return 22 + (seed % 72);
    });
  }, [messageId]);

  return (
    <div className="flex items-center justify-between gap-[2px] h-6 w-full">
      {bars.map((h, i) => {
        const active = i / BAR_COUNT < progress;
        return (
          <span
            key={i}
            className={`flex-1 max-w-[3px] min-w-[2px] rounded-full transition-colors duration-75 ${
              active
                ? 'bg-[var(--accent)]'
                : 'bg-black/[0.16] dark:bg-white/[0.22]'
            }`}
            style={{ height: `${h}%`, minHeight: 3 }}
          />
        );
      })}
    </div>
  );
});

MiniWave.displayName = 'MiniWave';

// ===========================================================================
// VIDEO XABAR MODALI (PORTAL -> document.body, iOS Dark Liquid Glass)
// ===========================================================================

const RING_SIZE = 304;
const RING_STROKE = 4;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const VideoNoteModal = ({ item, onClose, canDownload = true }) => {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(getSafeDuration(item?.duration));
  const [hasError, setHasError] = useState(false);

  const resolvedUrl = resolveMediaUrl(item?.file_url);
  const senderName = getSenderName(item?.profiles);
  const timeText = item?.created_at ? formatMessageTime(item.created_at) : '';

  useEffect(() => {
    setHasError(false);
    setCur(0);
    setDur(getSafeDuration(item?.duration));
  }, [item?.id, item?.duration]);

  const togglePlay = useCallback(async () => {
    const v = videoRef.current;
    if (!v || hasError) return;
    triggerHaptic?.('light');
    if (!v.paused) {
      v.pause();
    } else {
      if (v.ended) v.currentTime = 0;
      try {
        await v.play();
      } catch {
        // autoplay bloklanganda foydalanuvchi qayta bosadi
      }
    }
  }, [hasError]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    triggerHaptic?.('light');
    v.muted = !v.muted;
    setMuted(v.muted);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      } else if (
        e.code === 'Space' &&
        !['BUTTON', 'A', 'INPUT'].includes(e.target?.tagName)
      ) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, togglePlay]);

  const progress = dur > 0 ? Math.min(1, cur / dur) : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${senderName} video xabari`}
      className="fixed inset-0 z-[1300] flex flex-col items-center justify-center p-4 gap-4"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      {/* Fon: alohida blur qatlam (LiquidCapsule effektini buzmaydi) */}
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-black/76 backdrop-blur-[10px]"
        onClick={onClose}
      />

      {/* Yopish tugmasi — alohida fixed wrapper ichida, qoraytirilgan Liquid Glass */}
      <div
        className="fixed z-20"
        style={{
          top: 'max(16px, env(safe-area-inset-top))',
          right: 'max(16px, env(safe-area-inset-right))',
        }}
      >
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_MODAL_CLOSE_CONFIG}
          variant="modal-dark-control"
          radius={999}
          initial={{ opacity: 0, scale: 0.86 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.86 }}
          whileTap={{ scale: 0.9 }}
          transition={springTransition}
          onClick={onClose}
          aria-label="Yopish"
          className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer overflow-hidden"
        >
          <X size={18} strokeWidth={2.4} className="relative z-10" />
        </LiquidCapsule>
      </div>

      {/* Doira video + progress halqasi */}
      <m.div
        initial={{ opacity: 0, scale: 0.88 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.88 }}
        transition={springTransition}
        className="relative z-10 flex items-center justify-center"
        style={{
          width: 'min(82vw, 304px)',
          height: 'min(82vw, 304px)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <svg
          viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
        >
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth={RING_STROKE}
          />
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_RADIUS}
            fill="none"
            stroke="var(--accent, #0a84ff)"
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            style={{
              transition: progress > 0 ? 'stroke-dashoffset 120ms linear' : 'none',
            }}
          />
        </svg>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "To'xtatish" : 'Ijro etish'}
          className="relative w-[94%] h-[94%] rounded-full overflow-hidden bg-black/85 border-0 p-0 outline-none cursor-pointer shadow-[0_24px_60px_rgba(0,0,0,0.6)]"
        >
          {hasError || !resolvedUrl ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/75">
              <VideoOff size={28} strokeWidth={1.8} />
              <span className="text-[12.5px] font-medium">Video ochilmadi</span>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                src={resolvedUrl}
                autoPlay
                playsInline
                muted={muted}
                controlsList={canDownload ? undefined : 'nodownload'}
                onContextMenu={(e) => !canDownload && e.preventDefault()}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => {
                  setPlaying(false);
                  setCur(0);
                }}
                onLoadedMetadata={(e) => {
                  const vDur = getSafeDuration(e.currentTarget.duration);
                  if (vDur) setDur(vDur);
                }}
                onTimeUpdate={(e) => setCur(e.currentTarget.currentTime || 0)}
                onError={() => setHasError(true)}
                className="w-full h-full object-cover"
              />
              {!playing && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/36">
                  <span className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
                    <Play size={24} fill="white" className="text-white ml-0.5" />
                  </span>
                </span>
              )}
            </>
          )}
        </button>
      </m.div>

      {/* Pastki ixcham boshqaruv pill — iOS Dark Regular Liquid Glass */}
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={springTransition}
        className="relative z-10 w-full max-w-[304px]"
        onClick={(e) => e.stopPropagation()}
      >
        <LiquidCapsule
          config={LIQUID_MODAL_PILL_CONFIG}
          variant="modal-dark"
          radius={999}
          className="relative w-full h-[52px] rounded-full px-2 flex items-center gap-2.5 overflow-hidden"
        >
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "To'xtatish" : 'Ijro etish'}
            className="relative z-10 w-9 h-9 rounded-full bg-white/[0.16] hover:bg-white/[0.26] active:scale-95 ring-1 ring-inset ring-white/15 text-white flex items-center justify-center border-0 cursor-pointer shrink-0 transition-all"
          >
            {playing ? (
              <Pause size={15.5} fill="currentColor" />
            ) : (
              <Play size={15.5} fill="currentColor" className="ml-0.5" />
            )}
          </button>

          <div className="relative z-10 flex-1 min-w-0">
            <p className="text-[13.5px] font-semibold text-white truncate leading-tight">
              {senderName}
            </p>
            <p className="text-[11.5px] font-medium text-white/75 truncate tabular-nums">
              {formatDuration(playing || cur > 0 ? cur : dur)}
              {timeText ? ` · ${timeText}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
            className="relative z-10 w-9 h-9 rounded-full bg-white/[0.12] hover:bg-white/[0.22] active:scale-95 ring-1 ring-inset ring-white/12 text-white flex items-center justify-center border-0 cursor-pointer shrink-0 transition-all"
          >
            {muted ? <VolumeX size={15.5} /> : <Volume2 size={15.5} />}
          </button>
        </LiquidCapsule>
      </m.div>
    </div>
  );
};

// ===========================================================================
// SKELETON
// ===========================================================================

const ListSkeleton = () => (
  <div className="px-3 pt-1 pb-2">
    <LiquidCapsule
      config={LIQUID_CARD_CONFIG}
      radius={22}
      className="relative w-full rounded-[22px] overflow-hidden"
    >
      <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-3.5 py-3">
            <div className="w-10 h-10 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse shrink-0" />
            <div className="flex-1 flex flex-col gap-2">
              <div className="h-3 w-1/3 rounded-full bg-black/[0.06] dark:bg-white/[0.07] animate-pulse" />
              <div className="h-4 w-full rounded-full bg-black/[0.045] dark:bg-white/[0.05] animate-pulse" />
            </div>
            <div className="w-9 h-3 rounded-full bg-black/[0.045] dark:bg-white/[0.05] animate-pulse shrink-0" />
          </div>
        ))}
      </div>
    </LiquidCapsule>
  </div>
);

// ===========================================================================
// OVOZLI XABAR QATORI
// ===========================================================================

const VoiceRow = memo(({ item, isActive, onRequestPlay, onStop, canDownload }) => {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(getSafeDuration(item.duration));

  const resolvedUrl = resolveMediaUrl(item.file_url);
  const senderName = getSenderName(item.profiles);
  const timeText = item.created_at ? formatMessageTime(item.created_at) : '';

  useEffect(() => {
    setPlaying(false);
    setCur(0);
    setDur(getSafeDuration(item.duration));
  }, [resolvedUrl, item.duration]);

  // Boshqa audio yoki video xabar boshlanganda shu qatorni to'xtatish
  useEffect(() => {
    const a = audioRef.current;
    if (!isActive && a && !a.paused) {
      a.pause();
    }
  }, [isActive]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return undefined;

    const onMeta = () => {
      const aDur = getSafeDuration(a.duration);
      setDur(aDur || getSafeDuration(item.duration));
    };
    const onTime = () => setCur(a.currentTime || 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setCur(0);
      onStop?.(item.id);
    };

    a.addEventListener('loadedmetadata', onMeta);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('ended', onEnded);

    return () => {
      a.removeEventListener('loadedmetadata', onMeta);
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('ended', onEnded);
    };
  }, [resolvedUrl, item.duration, item.id, onStop]);

  const toggle = useCallback(async () => {
    const a = audioRef.current;
    if (!a || !resolvedUrl) return;
    triggerHaptic?.('light');

    if (!a.paused) {
      a.pause();
      onStop?.(item.id);
      return;
    }

    onRequestPlay?.(item.id);
    try {
      await a.play();
    } catch (err) {
      console.error('Ovozli xabarni ijro etishda xatolik:', err);
      setPlaying(false);
      onStop?.(item.id);
      showToast("Ovozli xabarni ijro etib bo'lmadi", 'error');
    }
  }, [resolvedUrl, item.id, onRequestPlay, onStop]);

  const seek = useCallback(
    (e) => {
      const a = audioRef.current;
      const safeDur = getSafeDuration(a?.duration) || dur;
      if (!a || !safeDur) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const targetTime = ratio * safeDur;
      a.currentTime = targetTime;
      setCur(targetTime);
    },
    [dur]
  );

  const progress = dur > 0 ? Math.min(1, cur / dur) : 0;

  return (
    <div className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-colors">
      <audio
        ref={audioRef}
        src={resolvedUrl}
        preload="metadata"
        controlsList={canDownload ? undefined : 'nodownload'}
      />

      {/* Play/Pause tugmasi */}
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? `${senderName} — to'xtatish` : `${senderName} — ijro etish`}
        className={`shrink-0 w-10 h-10 rounded-full border flex items-center justify-center transition-all active:scale-90 cursor-pointer outline-none ${
          playing
            ? 'bg-[var(--accent)] border-[var(--accent)] text-white shadow-sm'
            : 'bg-[var(--accent)]/14 border-[var(--accent)]/24 text-[var(--accent)] hover:bg-[var(--accent)]/22'
        }`}
        style={{ WebkitTapHighlightColor: 'transparent' }}
      >
        {playing ? (
          <Pause size={15.5} fill="currentColor" />
        ) : (
          <Play size={15.5} fill="currentColor" className="ml-0.5" />
        )}
      </button>

      {/* Ma'lumot va Waveform */}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 min-w-0">
            <Mic size={11.5} strokeWidth={2.4} className="shrink-0 text-[var(--accent)] opacity-85" />
            <span className="text-[13.5px] font-semibold text-neutral-900 dark:text-white truncate leading-tight">
              {senderName}
            </span>
          </span>
          {timeText && (
            <span className="text-[10.5px] font-medium text-neutral-500 dark:text-white/45 shrink-0 tabular-nums">
              {timeText}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="flex-1 min-w-0 cursor-pointer py-0.5"
            onClick={seek}
            role="slider"
            aria-label="Ijro holati"
            aria-valuemin={0}
            aria-valuemax={Math.round(dur)}
            aria-valuenow={Math.round(cur)}
            tabIndex={0}
          >
            <MiniWave progress={progress} messageId={item.id} />
          </div>

          <span className="text-[11px] font-semibold text-neutral-600 dark:text-white/60 tabular-nums shrink-0 w-[34px] text-right">
            {formatDuration(playing || cur > 0 ? cur : dur)}
          </span>
        </div>
      </div>
    </div>
  );
});

VoiceRow.displayName = 'VoiceRow';

// ===========================================================================
// VIDEO XABAR QATORI
// ===========================================================================

const VideoNoteRow = memo(({ item, onOpen, canDownload }) => {
  const [thumbError, setThumbError] = useState(false);
  const resolvedUrl = resolveMediaUrl(item.file_url);
  const previewSrc = getVideoPreviewSrc(resolvedUrl);
  const senderName = getSenderName(item.profiles);
  const dur = getSafeDuration(item.duration);
  const timeText = item.created_at ? formatMessageTime(item.created_at) : '';
  const metaText = [dur ? formatDuration(dur) : '', timeText].filter(Boolean).join(' · ');

  useEffect(() => {
    setThumbError(false);
  }, [resolvedUrl]);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        triggerHaptic?.('light');
        onOpen(item);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerHaptic?.('light');
          onOpen(item);
        }
      }}
      className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-black/[0.035] dark:hover:bg-white/[0.055] active:bg-black/[0.06] dark:active:bg-white/[0.09] transition-colors cursor-pointer outline-none group"
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      {/* Doira thumbnail */}
      <div className="shrink-0 w-11 h-11 rounded-full overflow-hidden bg-black/[0.08] dark:bg-white/[0.1] border border-violet-500/35 relative flex items-center justify-center">
        {thumbError || !resolvedUrl ? (
          <Video size={17} strokeWidth={2} className="text-violet-500" />
        ) : (
          <>
            <video
              src={previewSrc}
              className="w-full h-full object-cover"
              preload="metadata"
              muted
              playsInline
              onError={() => setThumbError(true)}
              onContextMenu={(e) => !canDownload && e.preventDefault()}
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/32 group-hover:bg-black/42 transition-colors">
              <Play size={13.5} fill="white" className="text-white ml-0.5" />
            </span>
          </>
        )}
      </div>

      {/* Matn */}
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-semibold text-neutral-900 dark:text-white truncate leading-snug">
          {senderName}
        </p>
        {metaText && (
          <p className="text-[11.5px] font-medium text-neutral-600 dark:text-white/55 mt-0.5 truncate tabular-nums">
            {metaText}
          </p>
        )}
      </div>

      {/* Video xabar belgisi */}
      <span className="shrink-0 w-7 h-7 rounded-full bg-violet-500/12 border border-violet-500/22 flex items-center justify-center text-violet-600 dark:text-violet-400">
        <Video size={12.5} strokeWidth={2.2} />
      </span>
    </div>
  );
});

VideoNoteRow.displayName = 'VideoNoteRow';

// ===========================================================================
// ASOSIY KOMPONENT
// ===========================================================================

const VoiceTab = ({ groupId, canDownload = true }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [activeFilter, setActiveFilter] = useState('all');
  const [activeVoiceId, setActiveVoiceId] = useState(null);
  const [openedVideo, setOpenedVideo] = useState(null);

  const requestIdRef = useRef(0);

  const loadMessages = useCallback(
    async (startOffset = 0) => {
      if (!groupId) {
        setItems([]);
        setHasMore(false);
        setOffset(0);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      const reqId = ++requestIdRef.current;
      const isInitial = startOffset === 0;

      if (isInitial) {
        setLoading(true);
        setLoadError(false);
      } else {
        setLoadingMore(true);
      }

      try {
        const { data, error } = await supabase
          .from('messages')
          .select(
            'id, file_url, file_name, duration, message_type, created_at, profiles:user_id(first_name, last_name, avatar_url)'
          )
          .eq('group_id', groupId)
          .eq('is_deleted_for_all', false)
          .in('message_type', ['voice_note', 'video_note'])
          .order('created_at', { ascending: false })
          .range(startOffset, startOffset + PAGE_SIZE - 1);

        if (reqId !== requestIdRef.current) return;
        if (error) throw error;

        const rawRows = data ?? [];
        const validRows = rawRows.filter((row) => Boolean(row?.file_url));

        setItems((prev) => (isInitial ? validRows : [...prev, ...validRows]));
        setOffset(startOffset + rawRows.length);
        setHasMore(rawRows.length === PAGE_SIZE);
      } catch (err) {
        if (reqId !== requestIdRef.current) return;
        console.error('VoiceTab yuklashda xatolik:', err);
        if (isInitial) {
          setLoadError(true);
          setItems([]);
          setHasMore(false);
        } else {
          showToast("Keyingi xabarlarni yuklab bo'lmadi", 'error');
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [groupId]
  );

  useEffect(() => {
    setActiveFilter('all');
    setActiveVoiceId(null);
    setOpenedVideo(null);
    setOffset(0);
    setHasMore(false);
    loadMessages(0);
    return () => {
      requestIdRef.current += 1;
    };
  }, [groupId, loadMessages]);

  const counts = useMemo(() => {
    let voice = 0;
    let video = 0;
    for (const item of items) {
      if (item.message_type === 'video_note') video += 1;
      else voice += 1;
    }
    return { all: items.length, voice_note: voice, video_note: video };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeFilter === 'all') return items;
    return items.filter((item) => item.message_type === activeFilter);
  }, [items, activeFilter]);

  const handleStopVoice = useCallback((id) => {
    setActiveVoiceId((prev) => (prev === id ? null : prev));
  }, []);

  const handleOpenVideo = useCallback((item) => {
    setActiveVoiceId(null);
    setOpenedVideo(item);
  }, []);

  const handleFilterChange = useCallback((nextFilter) => {
    triggerHaptic?.('light');
    setActiveVoiceId(null);
    setActiveFilter(nextFilter);
  }, []);

  const canPortal = typeof document !== 'undefined';
  const showFilterBar = counts.voice_note > 0 && counts.video_note > 0;

  if (loading && items.length === 0) {
    return <ListSkeleton />;
  }

  if (loadError) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-12 px-4 flex flex-col items-center justify-center gap-3 text-center"
        >
          <AlertCircle size={24} strokeWidth={2} className="relative z-10 text-rose-500/90" />
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-700 dark:text-white/75">
            Ovozli xabarlarni yuklab bo&apos;lmadi
          </p>
          <button
            type="button"
            onClick={() => loadMessages(0)}
            className="relative z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent)]/14 text-[var(--accent)] text-[12.5px] font-semibold border border-[var(--accent)]/25 cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw size={13.5} strokeWidth={2.4} />
            <span>Qayta urinish</span>
          </button>
        </LiquidCapsule>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-14 px-4 flex flex-col items-center justify-center gap-2.5 text-center"
        >
          <span className="relative z-10 w-12 h-12 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.05] dark:border-white/[0.1] flex items-center justify-center text-neutral-500 dark:text-white/45">
            <Mic size={21} strokeWidth={2} />
          </span>
          <p className="relative z-10 text-[13.5px] font-medium text-neutral-600 dark:text-white/60">
            Ovozli xabarlar yo&apos;q
          </p>
        </LiquidCapsule>
      </div>
    );
  }

  const filterOptions = [
    { id: 'all', label: 'Hammasi', count: counts.all, Icon: LayoutGrid },
    { id: 'voice_note', label: 'Ovozli', count: counts.voice_note, Icon: Mic },
    { id: 'video_note', label: 'Video', count: counts.video_note, Icon: Video },
  ];

  return (
    <div className="flex flex-col gap-2.5 px-3 pt-1 pb-2">
      {/* Ixcham Liquid Glass filtr (ovozli va video xabarlar ikkalasi ham bo'lganda) */}
      {showFilterBar && (
        <LiquidCapsule
          config={LIQUID_PILL_CONFIG}
          radius={999}
          className="relative w-full rounded-full p-1 flex items-center"
        >
          <div className="relative z-10 grid grid-cols-3 gap-0.5 w-full">
            {filterOptions.map(({ id, label, count, Icon }) => {
              const isActive = activeFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleFilterChange(id)}
                  className={`relative flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-full text-[12px] font-semibold whitespace-nowrap transition-colors border-0 bg-transparent outline-none cursor-pointer ${
                    isActive
                      ? 'text-[var(--accent)]'
                      : 'text-neutral-600 dark:text-white/65 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  {isActive && (
                    <m.span
                      layoutId="voiceTabFilterPill"
                      transition={springTransition}
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 rounded-full border"
                      style={{
                        background:
                          'color-mix(in srgb, var(--accent, #0a84ff) 16%, transparent)',
                        borderColor:
                          'color-mix(in srgb, var(--accent, #0a84ff) 32%, transparent)',
                      }}
                    />
                  )}
                  <Icon size={13.5} strokeWidth={isActive ? 2.4 : 2} className="shrink-0" />
                  <span className="truncate">{label}</span>
                  <span className="text-[11px] opacity-65 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </LiquidCapsule>
      )}

      {/* Bitta ixcham Liquid Glass ro'yxat kartasi */}
      <LiquidCapsule
        config={LIQUID_CARD_CONFIG}
        radius={22}
        className="relative w-full rounded-[22px] overflow-hidden"
      >
        <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {filteredItems.map((item) =>
            item.message_type === 'video_note' ? (
              <VideoNoteRow
                key={item.id}
                item={item}
                canDownload={canDownload}
                onOpen={handleOpenVideo}
              />
            ) : (
              <VoiceRow
                key={item.id}
                item={item}
                canDownload={canDownload}
                isActive={activeVoiceId === item.id}
                onRequestPlay={setActiveVoiceId}
                onStop={handleStopVoice}
              />
            )
          )}
        </div>
      </LiquidCapsule>

      {/* Ko'proq ko'rish pill */}
      {hasMore && (
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_PILL_CONFIG}
          radius={999}
          whileTap={{ scale: 0.96 }}
          disabled={loadingMore}
          onClick={() => {
            triggerHaptic?.('light');
            loadMessages(offset);
          }}
          className="self-center h-10 px-5 mt-0.5 rounded-full flex items-center justify-center gap-2 text-[12.5px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer disabled:opacity-60 disabled:cursor-wait"
        >
          <span className="relative z-10 flex items-center gap-1.5">
            {loadingMore ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Yuklanmoqda...</span>
              </>
            ) : (
              <span>Ko&apos;proq ko&apos;rish</span>
            )}
          </span>
        </LiquidCapsule>
      )}

      {/* Video xabar modali -> Portal bilan document.body ga chiqariladi */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {openedVideo && (
              <VideoNoteModal
                item={openedVideo}
                canDownload={canDownload}
                onClose={() => setOpenedVideo(null)}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default memo(VoiceTab);