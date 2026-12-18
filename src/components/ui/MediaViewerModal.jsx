import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  useLayoutEffect,
} from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { ZipReader, BlobReader, BlobWriter } from '@zip.js/zip.js';
import {
  X, Download, Lock, Play, Pause, Volume2, VolumeX, FileText, ExternalLink,
  Maximize, Minimize, RotateCw, RotateCcw, ZoomIn, ZoomOut, FlipHorizontal,
  Repeat, SkipBack, SkipForward, Copy, Check, Code2, Eye, Search, Music,
  Table2, FileCode2, Folder, File as FileIcon, Home, KeyRound, ArrowLeft,
  ChevronRight,
} from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import { sanitizeUrl } from '../../utils/security';
import { formatDuration } from '../../utils/formatters';
import { useTranslation } from '../../i18n';
import Loader from './Loader';
import {
  SPEED_STEPS, getExt, guessMime, detectCategory,
  clampZoom, fmtSize, parseCsv, renderSimpleMarkdown, highlightLine,
} from './mediaUtils';

const CHROME_HIDE_MS = 3000;
const TEXT_LIMIT = 2_000_000;
const CSV_PREVIEW_ROWS = 2000;
const SEARCH_LIMIT = 5000;
const ROW_H_CODE = 20;
const ROW_H_ARCHIVE = 44;
const OVERSCAN = 12;

// ===========================================================================
// iOS DARK LIQUID GLASS KONFIGURATSIYALARI (VoiceTab / MembersList bilan bir xil)
// ===========================================================================

const LIQUID_MODAL_SURFACE_CONFIG = {
  glassThickness: 48,
  bezelWidth: 16,
  ior: 1.46,
  scaleRatio: 1.09,
  blur: 10,
  saturate: 1.26,
  chromatic: true,
  dispersion: 0.08,
  specularOpacity: 0.86,
  balancedSpecular: false,
};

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

const LIQUID_VARIANT_VEIL = {
  default: '',
  'modal-dark':
    'bg-gradient-to-b from-[#2b2f3a]/[0.72] via-[#171a22]/[0.66] to-[#111319]/[0.74]',
  'modal-dark-surface':
    'bg-gradient-to-b from-[#252936]/[0.76] via-[#141720]/[0.70] to-[#0f1118]/[0.78]',
  'modal-dark-control':
    'bg-gradient-to-b from-[#2b2f3a]/[0.68] to-[#14171f]/[0.68]',
  'modal-dark-solid':
    'bg-[#161820]/[0.94]',
};

const LIQUID_VARIANT_FRAME = {
  default: '',
  'modal-dark':
    'ring-1 ring-inset ring-white/20 shadow-[0_18px_46px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.24)]',
  'modal-dark-surface':
    'ring-1 ring-inset ring-white/18 shadow-[0_24px_64px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.24)]',
  'modal-dark-control':
    'ring-1 ring-inset ring-white/22 shadow-[0_12px_30px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.24)]',
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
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

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_MODAL_PILL_CONFIG,
  variant = 'modal-dark',
  radius = 999,
  interactive = true,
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
    if (!hostRef.current) return undefined;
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
      className={`lg-chat-capsule overflow-hidden ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      } ${frameCls} ${className}`}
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

// Shisha ortidan sinib ko'rinishi uchun yengil ambient yorug'lik (faqat kartali ko'rinishlarda)
const AmbientAura = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    <div
      className="absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full opacity-28 blur-[110px]"
      style={{ background: 'var(--accent, #0a84ff)' }}
    />
    <div className="absolute -bottom-28 right-1/4 w-[320px] h-[320px] rounded-full bg-purple-600/25 blur-[110px]" />
  </div>
);

/* ------------------------------------------------------------------ */
/* Virtualizatsiya: faqat ko'rinadigan qatorlar render bo'ladi        */
/* ------------------------------------------------------------------ */

const VirtualList = ({ count, rowHeight, renderRow, wide = false, empty = null }) => {
  const scrollRef = useRef(null);
  const [view, setView] = useState({ top: 0, height: 0 });
  const isEmpty = count === 0;

  const sync = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setView((prev) =>
      prev.top === el.scrollTop && prev.height === el.clientHeight
        ? prev
        : { top: el.scrollTop, height: el.clientHeight }
    );
  }, []);

  useLayoutEffect(() => {
    sync();
  }, [count, sync]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sync, isEmpty]);

  if (isEmpty) return empty;

  const start = Math.max(0, Math.floor(view.top / rowHeight) - OVERSCAN);
  const end = Math.min(count, Math.ceil((view.top + view.height) / rowHeight) + OVERSCAN);

  const items = [];
  for (let i = start; i < end; i++) {
    items.push(
      <div
        key={i}
        style={{
          position: 'absolute',
          top: i * rowHeight,
          height: rowHeight,
          left: 0,
          right: 0,
          ...(wide ? { width: 'max-content', minWidth: '100%' } : {}),
        }}
      >
        {renderRow(i)}
      </div>
    );
  }

  return (
    <div ref={scrollRef} onScroll={sync} className="h-full overflow-auto custom-scrollbar">
      <div style={{ height: count * rowHeight, position: 'relative', minWidth: '100%' }}>{items}</div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Matn yuklash                                                       */
/* ------------------------------------------------------------------ */

const useText = (url) => {
  const [st, setSt] = useState({ loading: true, text: null, truncated: false, err: false });
  useEffect(() => {
    let alive = true;
    setSt({ loading: true, text: null, truncated: false, err: false });
    (async () => {
      try {
        const blob = await (await fetch(url)).blob();
        const truncated = blob.size > TEXT_LIMIT;
        const text = await blob.slice(0, TEXT_LIMIT).text();
        if (alive) setSt({ loading: false, text, truncated, err: false });
      } catch {
        if (alive) setSt({ loading: false, text: null, truncated: false, err: true });
      }
    })();
    return () => { alive = false; };
  }, [url]);
  return st;
};

/* ------------------------------------------------------------------ */
/* Rasm: to'liq ekran, zoom, aylantirish + Liquid Glass toolbar       */
/* ------------------------------------------------------------------ */

const ImageView = ({ url, name, showChrome, onActivity, onClose }) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === '+' || e.key === '=') setZoom((z) => clampZoom(z + 0.25));
      else if (e.key === '-') setZoom((z) => clampZoom(z - 0.25));
      else if (e.key.toLowerCase() === 'r') setRotation((r) => (r + 90) % 360);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onWheel = (e) => {
    const next = clampZoom(zoom + (e.deltaY < 0 ? 0.2 : -0.2));
    setZoom(next);
    if (next <= 1) setPan({ x: 0, y: 0 });
  };

  const onPointerDown = (e) => {
    if (zoom <= 1) return;
    dragRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };
  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    setPan({ x: e.clientX - dragRef.current.x, y: e.clientY - dragRef.current.y });
  };
  const onPointerUp = () => { dragRef.current = null; };

  const reset = () => { setZoom(1); setRotation(0); setFlipH(false); setPan({ x: 0, y: 0 }); };

  return (
    <div className="absolute inset-0 overflow-hidden bg-black" onWheel={onWheel} onClick={onActivity}>
      <m.div
        className="absolute inset-0 flex items-center justify-center"
        drag={zoom <= 1 ? 'y' : false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.5}
        onDragEnd={(_, info) => { if (Math.abs(info.offset.y) > 120) onClose?.(); }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        style={{ cursor: zoom > 1 ? 'grab' : 'default' }}
      >
        <img
          src={url}
          alt={name}
          draggable={false}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg) scaleX(${flipH ? -1 : 1})`,
            transition: dragRef.current ? 'none' : 'transform 0.2s ease-out',
          }}
          className="max-w-full max-h-full w-auto h-auto object-contain select-none"
        />
      </m.div>

      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-[max(env(safe-area-inset-bottom),16px)] left-1/2 -translate-x-1/2 z-20 transition-opacity duration-300 ${
          showChrome ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <LiquidCapsule
          config={LIQUID_MODAL_PILL_CONFIG}
          variant="modal-dark"
          radius={999}
          interactive={showChrome}
          className="relative px-2 py-1.5 rounded-full flex items-center gap-0.5 sm:gap-1"
        >
          <div className="relative z-10 flex items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.25))}
              aria-label="Kichiklashtirish"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 text-white border-0 bg-transparent cursor-pointer transition-all"
            >
              <ZoomOut size={16} />
            </button>
            <span className="text-[11.5px] font-bold tabular-nums text-white/90 min-w-[42px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.25))}
              aria-label="Kattalashtirish"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 text-white border-0 bg-transparent cursor-pointer transition-all"
            >
              <ZoomIn size={16} />
            </button>

            <div className="w-px h-5 bg-white/18 mx-1" />

            <button
              type="button"
              onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
              aria-label="Chapga burish"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 text-white border-0 bg-transparent cursor-pointer transition-all"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              aria-label="O'ngga burish"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 text-white border-0 bg-transparent cursor-pointer transition-all"
            >
              <RotateCw size={16} />
            </button>
            <button
              type="button"
              onClick={() => setFlipH((f) => !f)}
              aria-label="Aks ettirish"
              className={`w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 border-0 bg-transparent cursor-pointer transition-all ${
                flipH ? 'text-[var(--accent)] bg-white/10' : 'text-white'
              }`}
            >
              <FlipHorizontal size={16} />
            </button>
            <button
              type="button"
              onClick={reset}
              className="px-3 h-8 ml-0.5 rounded-full bg-white/[0.14] hover:bg-white/[0.24] active:scale-95 ring-1 ring-inset ring-white/15 text-[11.5px] font-semibold text-white border-0 cursor-pointer transition-all"
            >
              Reset
            </button>
          </div>
        </LiquidCapsule>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Video: to'liq ekran + floating Liquid Glass dock                   */
/* ------------------------------------------------------------------ */

const VideoView = ({ url, showChrome, onActivity, onPlayingChange }) => {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [loop, setLoop] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(2);
  const speed = SPEED_STEPS[speedIdx];

  useEffect(() => { if (ref.current) ref.current.playbackRate = speed; }, [speed]);
  useEffect(() => { onPlayingChange?.(playing); }, [playing, onPlayingChange]);

  const togglePlay = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const skip = useCallback((sec) => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + sec));
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (e.key === ' ' || k === 'k') { e.preventDefault(); togglePlay(); }
      else if (e.key === 'ArrowRight') skip(10);
      else if (e.key === 'ArrowLeft') skip(-10);
      else if (k === 'm' && ref.current) { ref.current.muted = !ref.current.muted; setMuted(ref.current.muted); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, skip]);

  const handleVolume = (e) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    if (ref.current) {
      ref.current.volume = v;
      ref.current.muted = v === 0;
      setMuted(v === 0);
    }
  };

  const handleSeek = (e) => {
    const v = ref.current;
    if (!v || !dur) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    v.currentTime = ratio * dur;
  };

  const fullscreenVideo = () => {
    const v = ref.current;
    if (v?.requestFullscreen) v.requestFullscreen().catch(() => {});
  };

  const controlsVisible = showChrome || !playing;

  return (
    <div className="absolute inset-0 bg-black" onClick={onActivity}>
      <video
        ref={ref}
        src={url}
        playsInline
        autoPlay
        loop={loop}
        onClick={(e) => { e.stopPropagation(); togglePlay(); }}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        className="absolute inset-0 w-full h-full object-contain bg-black"
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 px-3 sm:px-6 pb-[max(env(safe-area-inset-bottom),16px)] pt-12 bg-gradient-to-t from-black/65 to-transparent transition-opacity duration-300 flex justify-center ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="w-full max-w-2xl">
          <LiquidCapsule
            config={LIQUID_MODAL_PILL_CONFIG}
            variant="modal-dark"
            radius={26}
            interactive={controlsVisible}
            className="relative w-full rounded-[26px] px-4 py-3"
          >
            <div className="relative z-10 flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-medium tabular-nums text-white/90 shrink-0 min-w-[34px]">
                  {formatDuration(cur)}
                </span>
                <div
                  onClick={handleSeek}
                  className="flex-1 py-2 cursor-pointer flex items-center group"
                >
                  <div className="w-full h-1.5 group-hover:h-2 rounded-full bg-white/22 overflow-hidden transition-all">
                    <div
                      className="h-full bg-[var(--accent)] rounded-full"
                      style={{ width: `${dur > 0 ? (cur / dur) * 100 : 0}%` }}
                    />
                  </div>
                </div>
                <span className="text-[11px] font-medium tabular-nums text-white/65 shrink-0 min-w-[34px] text-right">
                  {formatDuration(dur)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => skip(-10)}
                    aria-label="10 soniya orqaga"
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 text-white/90 border-0 bg-transparent cursor-pointer transition-all"
                  >
                    <SkipBack size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? "To'xtatish" : 'Ijro etish'}
                    className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center active:scale-90 border-0 cursor-pointer transition-transform shadow-sm"
                  >
                    {playing ? (
                      <Pause size={16} fill="currentColor" />
                    ) : (
                      <Play size={16} fill="currentColor" className="ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => skip(10)}
                    aria-label="10 soniya oldinga"
                    className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 text-white/90 border-0 bg-transparent cursor-pointer transition-all"
                  >
                    <SkipForward size={16} />
                  </button>

                  <div className="hidden sm:flex items-center gap-1.5 ml-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (ref.current) {
                          ref.current.muted = !muted;
                          setMuted(!muted);
                        }
                      }}
                      aria-label={muted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/12 border-0 bg-transparent cursor-pointer transition-colors"
                    >
                      {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={muted ? 0 : volume}
                      onChange={handleVolume}
                      className="w-16 accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setLoop((l) => !l)}
                    aria-label="Takrorlash"
                    className={`w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-90 border-0 cursor-pointer transition-all ${
                      loop
                        ? 'text-[var(--accent)] bg-white/12'
                        : 'text-white/80 bg-transparent'
                    }`}
                  >
                    <Repeat size={15.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length)}
                    className="px-3 h-8 rounded-full bg-white/[0.14] hover:bg-white/[0.24] active:scale-95 ring-1 ring-inset ring-white/14 text-[11.5px] font-bold text-white tabular-nums border-0 cursor-pointer transition-all"
                  >
                    {speed}x
                  </button>
                </div>
              </div>
            </div>
          </LiquidCapsule>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Audio — iOS Dark Liquid Glass card                                 */
/* ------------------------------------------------------------------ */

const AudioView = ({ url, name, ext, onPlayingChange }) => {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [loop, setLoop] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2);
  const speed = SPEED_STEPS[speedIdx];

  useEffect(() => { if (ref.current) ref.current.playbackRate = speed; }, [speed]);
  useEffect(() => { onPlayingChange?.(playing); }, [playing, onPlayingChange]);

  const togglePlay = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  };

  const handleSeek = (e) => {
    const a = ref.current;
    if (!a || !dur) return;
    const rect = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * dur;
  };

  const jump = (sec) => {
    const a = ref.current;
    if (!a) return;
    a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + sec));
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center p-4">
      <AmbientAura />
      <div className="relative z-10 w-full max-w-md">
        <LiquidCapsule
          config={LIQUID_MODAL_SURFACE_CONFIG}
          variant="modal-dark-surface"
          radius={30}
          className="relative w-full p-6 sm:p-8 rounded-[30px]"
        >
          <div className="relative z-10 flex flex-col items-center gap-5">
            <div
              className={`w-28 h-28 rounded-[26px] bg-gradient-to-br from-[var(--accent)]/45 to-purple-500/35 ring-1 ring-inset ring-white/25 shadow-[0_14px_34px_rgba(0,0,0,0.4)] flex items-center justify-center text-white ${
                playing ? 'animate-pulse' : ''
              }`}
            >
              <Music size={46} />
            </div>

            <div className="text-center max-w-full px-2">
              <p className="text-base font-bold text-white truncate">{name}</p>
              <p className="text-[11px] font-semibold text-white/60 uppercase tracking-wider mt-1">
                {ext || 'AUDIO'}
              </p>
            </div>

            <audio
              ref={ref}
              src={url}
              loop={loop}
              onLoadedMetadata={(e) => setDur(e.currentTarget.duration || 0)}
              onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
            />

            <div className="w-full flex items-center gap-3">
              <span className="text-[11px] font-medium tabular-nums text-white/85 min-w-[34px]">
                {formatDuration(cur)}
              </span>
              <div
                onClick={handleSeek}
                className="flex-1 py-2 cursor-pointer flex items-center group"
              >
                <div className="w-full h-1.5 group-hover:h-2 rounded-full bg-white/20 overflow-hidden transition-all">
                  <div
                    className="h-full bg-[var(--accent)] rounded-full"
                    style={{ width: `${dur > 0 ? (cur / dur) * 100 : 0}%` }}
                  />
                </div>
              </div>
              <span className="text-[11px] font-medium tabular-nums text-white/60 min-w-[34px] text-right">
                {formatDuration(dur)}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => jump(-10)}
                aria-label="10 soniya orqaga"
                className="w-11 h-11 rounded-full flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] active:scale-90 text-white/90 ring-1 ring-inset ring-white/12 border-0 cursor-pointer transition-all"
              >
                <SkipBack size={19} />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? "To'xtatish" : 'Ijro etish'}
                className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center active:scale-92 border-0 cursor-pointer transition-transform shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
              >
                {playing ? (
                  <Pause size={24} fill="currentColor" />
                ) : (
                  <Play size={24} fill="currentColor" className="ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => jump(10)}
                aria-label="10 soniya oldinga"
                className="w-11 h-11 rounded-full flex items-center justify-center bg-white/[0.08] hover:bg-white/[0.16] active:scale-90 text-white/90 ring-1 ring-inset ring-white/12 border-0 cursor-pointer transition-all"
              >
                <SkipForward size={19} />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setLoop((l) => !l)}
                aria-label="Takrorlash"
                className={`w-9 h-9 rounded-full flex items-center justify-center ring-1 ring-inset ring-white/14 border-0 cursor-pointer transition-colors ${
                  loop
                    ? 'bg-[var(--accent)]/25 text-[var(--accent)]'
                    : 'bg-white/[0.1] hover:bg-white/[0.18] text-white/80'
                }`}
              >
                <Repeat size={15} />
              </button>
              <button
                type="button"
                onClick={() => setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length)}
                className="px-3.5 h-9 rounded-full bg-white/[0.12] hover:bg-white/[0.2] ring-1 ring-inset ring-white/14 text-xs font-bold text-white tabular-nums border-0 cursor-pointer transition-colors"
              >
                {speed}x
              </button>
            </div>
          </div>
        </LiquidCapsule>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Noma'lum fayl, Office                                              */
/* ------------------------------------------------------------------ */

const UnknownCard = ({ url, name, mimeType, canDownload, onDownload }) => (
  <div className="absolute inset-0 flex items-center justify-center p-6">
    <AmbientAura />
    <div className="relative z-10 w-full max-w-md">
      <LiquidCapsule
        config={LIQUID_MODAL_SURFACE_CONFIG}
        variant="modal-dark-surface"
        radius={30}
        className="relative w-full p-8 rounded-[30px]"
      >
        <div className="relative z-10 flex flex-col items-center text-center gap-4">
          <div className="w-20 h-20 rounded-[24px] bg-[var(--accent)]/22 ring-1 ring-inset ring-white/18 text-[var(--accent)] flex items-center justify-center shadow-[0_12px_28px_rgba(0,0,0,0.35)]">
            <FileText size={38} />
          </div>
          <div className="max-w-full">
            <p className="text-base font-bold text-white break-words">{name}</p>
            <p className="text-xs font-medium text-white/60 mt-1">
              {mimeType || getExt(name).toUpperCase() || 'Document'}
            </p>
          </div>
          <div className="flex items-center gap-2.5 pt-1">
            {canDownload && onDownload && (
              <button
                type="button"
                onClick={onDownload}
                className="px-5 h-10 rounded-full bg-[var(--accent)] hover:brightness-110 active:scale-95 text-white text-sm font-semibold flex items-center gap-2 border-0 cursor-pointer transition-all shadow-sm"
              >
                <Download size={16} /> Yuklab olish
              </button>
            )}
            {url && !url.startsWith('blob:') && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Yangi oynada ochish"
                className="w-10 h-10 rounded-full bg-white/[0.14] hover:bg-white/[0.24] ring-1 ring-inset ring-white/16 text-white flex items-center justify-center transition-colors"
              >
                <ExternalLink size={16} />
              </a>
            )}
          </div>
        </div>
      </LiquidCapsule>
    </div>
  </div>
);

const OfficeView = ({ url, name, ext, canDownload, onDownload }) => {
  const [engine, setEngine] = useState('microsoft');

  if (url.startsWith('blob:')) {
    return (
      <UnknownCard
        url={url}
        name={name}
        mimeType=""
        canDownload={canDownload}
        onDownload={onDownload}
      />
    );
  }

  const encoded = encodeURIComponent(url);
  const src =
    engine === 'microsoft'
      ? `https://view.officeapps.live.com/op/embed.aspx?src=${encoded}`
      : `https://docs.google.com/gview?url=${encoded}&embedded=true`;

  return (
    <div className="absolute inset-0 flex flex-col gap-2">
      <LiquidCapsule
        config={LIQUID_MODAL_PILL_CONFIG}
        variant="modal-dark"
        radius={20}
        className="relative w-full rounded-[20px] px-3.5 py-2 shrink-0"
      >
        <div className="relative z-10 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-white/90">
            <FileText size={14} className="text-[var(--accent)]" />
            <span className="font-bold uppercase tracking-wide">{ext} hujjat</span>
          </div>
          <div className="flex items-center bg-black/35 ring-1 ring-inset ring-white/10 rounded-full p-0.5 gap-0.5">
            {['microsoft', 'google'].map((e) => {
              const active = engine === e;
              return (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEngine(e)}
                  className={`relative px-3 py-1 rounded-full text-[11px] font-semibold border-0 bg-transparent cursor-pointer transition-colors ${
                    active ? 'text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {active && (
                    <m.span
                      layoutId="viewerOfficeEnginePill"
                      transition={springTransition}
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 rounded-full bg-[var(--accent)]"
                    />
                  )}
                  {e === 'microsoft' ? 'Office Viewer' : 'Google Viewer'}
                </button>
              );
            })}
          </div>
        </div>
      </LiquidCapsule>

      <div className="relative flex-1 min-h-0 rounded-[22px] overflow-hidden ring-1 ring-white/10 bg-white">
        <iframe src={src} title={name} className="w-full h-full bg-white border-0" />
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Matn / kod / CSV / Markdown / HTML                                 */
/* ------------------------------------------------------------------ */

const PREVIEWABLE = ['html', 'svg', 'markdown', 'json', 'csv'];

const TextView = ({ url, name, category, ext }) => {
  const { loading, text, truncated, err } = useText(url);
  const [viewMode, setViewMode] = useState(PREVIEWABLE.includes(category) ? 'preview' : 'code');
  const [query, setQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => {
    if (text == null) return [];
    if (category === 'json' && viewMode === 'preview') {
      try { return JSON.stringify(JSON.parse(text), null, 2).split('\n'); }
      catch { return text.split('\n'); }
    }
    return text.split('\n');
  }, [text, category, viewMode]);

  const csvRows = useMemo(() => {
    if (category !== 'csv' || !text) return [];
    return parseCsv(text, ext === 'tsv' ? '\t' : ',');
  }, [category, text, ext]);

  const matchIdx = useMemo(() => {
    if (!query.trim()) return null;
    const q = query.toLowerCase();
    const out = [];
    lines.forEach((l, i) => { if (l.toLowerCase().includes(q)) out.push(i); });
    return out;
  }, [lines, query]);

  const rowCount = matchIdx ? matchIdx.length : lines.length;
  const usesList = !(viewMode === 'preview' && ['html', 'svg', 'markdown', 'csv'].includes(category));
  const hasPreview = PREVIEWABLE.includes(category);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      triggerHaptic('light');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Nusxa olib bo'lmadi", 'error');
    }
  };

  let body;
  if (loading) {
    body = <div className="h-full flex items-center justify-center"><Loader /></div>;
  } else if (err || text == null) {
    body = (
      <div className="h-full flex items-center justify-center text-white/65 text-sm p-6 text-center">
        Faylni o&apos;qib bo&apos;lmadi. Yuklab olish tugmasidan foydalaning.
      </div>
    );
  } else if (viewMode === 'preview' && category === 'html') {
    body = (
      <iframe
        srcDoc={text}
        sandbox="allow-scripts allow-forms"
        title={name}
        className="absolute inset-0 w-full h-full bg-white border-0"
      />
    );
  } else if (viewMode === 'preview' && category === 'svg') {
    body = (
      <div className="h-full flex items-center justify-center bg-neutral-900 p-6 overflow-auto">
        <img src={url} alt={name} className="max-w-full max-h-full object-contain" />
      </div>
    );
  } else if (viewMode === 'preview' && category === 'markdown') {
    body = (
      <div className="h-full overflow-auto custom-scrollbar p-5 sm:p-8 max-w-4xl mx-auto w-full">
        {renderSimpleMarkdown(text)}
      </div>
    );
  } else if (viewMode === 'preview' && category === 'csv') {
    const shown = csvRows.slice(0, CSV_PREVIEW_ROWS);
    body = (
      <div className="h-full overflow-auto custom-scrollbar">
        <table className="w-full text-left border-collapse text-xs text-white/90">
          <thead className="bg-[#161b22] sticky top-0 z-10">
            <tr>
              <th className="px-3 py-2 border-b border-white/10 text-white/40 font-mono">#</th>
              {shown[0]?.map((head, i) => (
                <th
                  key={i}
                  className="px-3 py-2 border-b border-r border-white/10 font-bold whitespace-nowrap"
                >
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(1).map((r, ri) => (
              <tr key={ri} className="hover:bg-white/5 border-b border-white/5">
                <td className="px-3 py-1.5 text-white/35 font-mono border-r border-white/10">
                  {ri + 1}
                </td>
                {r.map((cell, ci) => (
                  <td key={ci} className="px-3 py-1.5 border-r border-white/5 whitespace-nowrap">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {csvRows.length > CSV_PREVIEW_ROWS && (
          <p className="p-3 text-xs text-white/50">
            Birinchi {CSV_PREVIEW_ROWS} qator ko&apos;rsatilmoqda.
          </p>
        )}
      </div>
    );
  } else {
    body = (
      <VirtualList
        count={rowCount}
        rowHeight={ROW_H_CODE}
        wide
        renderRow={(r) => {
          const i = matchIdx ? matchIdx[r] : r;
          const line = lines[i];
          if (line === undefined) return null;
          return (
            <div className="flex hover:bg-white/5 font-mono text-xs sm:text-[13px] leading-5">
              <span className="w-12 pr-3 text-right text-white/30 select-none shrink-0 tabular-nums">
                {i + 1}
              </span>
              <span className="text-neutral-200 whitespace-pre">{highlightLine(line)}</span>
            </div>
          );
        }}
      />
    );
  }

  return (
    <div className="absolute inset-0 flex flex-col gap-2">
      <LiquidCapsule
        config={LIQUID_MODAL_PILL_CONFIG}
        variant="modal-dark"
        radius={20}
        className="relative w-full rounded-[20px] px-3 sm:px-3.5 py-2 shrink-0"
      >
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCode2 size={15} className="text-sky-400 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wide text-white/95">
              {ext || 'text'}
            </span>
            {hasPreview && (
              <div className="flex items-center bg-black/35 ring-1 ring-inset ring-white/10 rounded-full p-0.5 ml-1 gap-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`relative px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 border-0 bg-transparent cursor-pointer transition-colors ${
                    viewMode === 'preview' ? 'text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {viewMode === 'preview' && (
                    <m.span
                      layoutId="viewerTextModePill"
                      transition={springTransition}
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 rounded-full bg-white/20"
                    />
                  )}
                  {category === 'csv' ? <Table2 size={12} /> : <Eye size={12} />}
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('code')}
                  className={`relative px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 border-0 bg-transparent cursor-pointer transition-colors ${
                    viewMode === 'code' ? 'text-white' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {viewMode === 'code' && (
                    <m.span
                      layoutId="viewerTextModePill"
                      transition={springTransition}
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 rounded-full bg-white/20"
                    />
                  )}
                  <Code2 size={12} />
                  <span>Kod</span>
                </button>
              </div>
            )}
            {truncated && (
              <span className="text-[10.5px] font-medium text-amber-300">
                2 MB gacha ko&apos;rsatilmoqda
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {showSearch && usesList && (
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Qidirish..."
                className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent)]/60 w-32 sm:w-44"
              />
            )}
            <button
              type="button"
              onClick={() => {
                setShowSearch((s) => !s);
                setQuery('');
              }}
              aria-label="Qidirish"
              className={`w-8 h-8 rounded-full flex items-center justify-center ring-1 ring-inset ring-white/12 border-0 cursor-pointer transition-colors ${
                showSearch
                  ? 'bg-[var(--accent)] text-white'
                  : 'bg-white/[0.12] hover:bg-white/[0.2] text-white/85'
              }`}
            >
              <Search size={14} />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 h-8 rounded-full bg-white/[0.12] hover:bg-white/[0.22] active:scale-95 ring-1 ring-inset ring-white/12 text-white text-[11px] font-semibold flex items-center gap-1.5 border-0 cursor-pointer transition-all"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              <span className="hidden sm:inline">{copied ? 'Nusxalandi' : 'Nusxa'}</span>
            </button>
          </div>
        </div>
      </LiquidCapsule>

      <div className="relative flex-1 min-h-0 rounded-[22px] overflow-hidden ring-1 ring-white/10 bg-[#0d1117]">
        {body}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* ZIP: papka indeksi (bir marta quriladi)                            */
/* ------------------------------------------------------------------ */

const buildFolderIndex = (entries) => {
  const map = new Map();
  const node = (p) => {
    if (!map.has(p)) map.set(p, { dirs: new Set(), files: [] });
    return map.get(p);
  };
  node('');

  for (const e of entries) {
    const clean = e.filename.replace(/\/+$/, '');
    if (!clean) continue;
    const parts = clean.split('/');
    const isDir = e.directory;
    const upto = isDir ? parts.length : parts.length - 1;

    let parent = '';
    for (let i = 0; i < upto; i++) {
      const cur = parts.slice(0, i + 1).join('/') + '/';
      node(parent).dirs.add(parts[i]);
      node(cur);
      parent = cur;
    }
    if (!isDir) node(parent).files.push(e);
  }
  return map;
};

const fileRow = (e, label) => ({
  kind: 'file',
  full: e.filename,
  label,
  entry: e,
  size: e.uncompressedSize,
  encrypted: e.encrypted,
});

const pickProbeEntry = (list) => {
  const enc = list.filter((e) => e.encrypted && !e.directory);
  if (!enc.length) return null;
  const nonEmpty = enc.filter((e) => e.uncompressedSize > 0);
  const pool = nonEmpty.length ? nonEmpty : enc;
  return pool.reduce((a, b) => (b.uncompressedSize < a.uncompressedSize ? b : a));
};

/* ------------------------------------------------------------------ */
/* ZIP arxiv ko'rgich (parol, papkalar, ichki fayllar, nested ZIP)    */
/* ------------------------------------------------------------------ */

const ArchiveBrowser = ({ url, name, canDownload = true }) => {
  const readerRef = useRef(null);
  const entriesRef = useRef([]);
  const previewUrlRef = useRef(null);

  const [status, setStatus] = useState('loading');
  const [entries, setEntries] = useState([]);
  const [password, setPassword] = useState('');
  const [pwInput, setPwInput] = useState('');
  const [pwError, setPwError] = useState('');
  const [path, setPath] = useState('');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(null);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setStatus('loading');
        const blob = await (await fetch(url)).blob();
        if (!alive) return;
        const reader = new ZipReader(new BlobReader(blob));
        readerRef.current = reader;
        const list = await reader.getEntries();
        if (!alive) return;
        entriesRef.current = list;
        setEntries(list);
        setStatus(pickProbeEntry(list) ? 'password' : 'ready');
      } catch (err) {
        if (alive) {
          setErrMsg(err?.message || "Arxivni o'qib bo'lmadi");
          setStatus('error');
        }
      }
    })();
    return () => {
      alive = false;
      readerRef.current?.close?.().catch?.(() => {});
      readerRef.current = null;
    };
  }, [url]);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const folderIndex = useMemo(() => buildFolderIndex(entries), [entries]);

  const verifyPassword = async (pw) => {
    const probe = pickProbeEntry(entriesRef.current);
    if (!probe) return true;
    try {
      await probe.getData(new BlobWriter(), { password: pw });
      return true;
    } catch {
      return false;
    }
  };

  const unlock = async () => {
    if (!pwInput) {
      setPwError('Parolni kiriting');
      return;
    }
    const ok = await verifyPassword(pwInput);
    if (ok) {
      setPassword(pwInput);
      setPwError('');
      setStatus('ready');
    } else {
      setPwError("Parol noto'g'ri");
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const out = [];
      for (const e of entries) {
        if (e.directory) continue;
        if (e.filename.toLowerCase().includes(q)) {
          out.push(fileRow(e, e.filename));
          if (out.length >= SEARCH_LIMIT) break;
        }
      }
      return out;
    }

    const node = folderIndex.get(path);
    if (!node) return [];
    const dirs = [...node.dirs]
      .sort((a, b) => a.localeCompare(b))
      .map((n) => ({ kind: 'dir', label: n, full: path + n + '/' }));
    const files = node.files
      .map((e) => fileRow(e, e.filename.split('/').pop()))
      .sort((a, b) => a.label.localeCompare(b.label));
    return [...dirs, ...files];
  }, [entries, folderIndex, path, query]);

  const closePreview = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreview(null);
  }, []);

  const openEntry = async (item) => {
    setBusy(item.full);
    try {
      const mime = guessMime(item.entry.filename);
      const opts = item.entry.encrypted ? { password } : {};
      const blob = await item.entry.getData(new BlobWriter(mime), opts);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const objUrl = URL.createObjectURL(blob);
      previewUrlRef.current = objUrl;
      const base = item.entry.filename.split('/').pop();
      setPreview({ url: objUrl, name: base, mime, category: detectCategory('', mime, base) });
    } catch (err) {
      if (/password|encrypt/i.test(err?.message || '')) {
        setPassword('');
        setPwInput('');
        setPwError("Parol noto'g'ri yoki kerak");
        setStatus('password');
      } else {
        showToast(`Ochib bo'lmadi: ${item.label}`, 'error');
      }
    } finally {
      setBusy(null);
    }
  };

  const openItem = (item) => {
    if (item.kind === 'dir') {
      setPath(item.full);
      setQuery('');
    } else {
      openEntry(item);
    }
  };

  const downloadPreview = () => {
    if (!preview || !canDownload) return;
    const a = document.createElement('a');
    a.href = preview.url;
    a.download = preview.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const crumbs = path.split('/').filter(Boolean);

  if (preview) {
    return (
      <div className="absolute inset-0 flex flex-col gap-2">
        <LiquidCapsule
          config={LIQUID_MODAL_PILL_CONFIG}
          variant="modal-dark"
          radius={20}
          className="relative w-full rounded-[20px] px-3 py-2 shrink-0"
        >
          <div className="relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={closePreview}
              className="px-3 h-8 rounded-full bg-white/[0.14] hover:bg-white/[0.24] active:scale-95 ring-1 ring-inset ring-white/14 text-white text-xs font-semibold flex items-center gap-1.5 border-0 cursor-pointer transition-all shrink-0"
            >
              <ArrowLeft size={14} /> Arxivga qaytish
            </button>
            <span className="text-xs font-semibold text-white/90 truncate flex-1 text-center">
              {preview.name}
            </span>
            {canDownload ? (
              <button
                type="button"
                onClick={downloadPreview}
                aria-label="Yuklab olish"
                className="w-8 h-8 rounded-full bg-white/[0.14] hover:bg-white/[0.24] active:scale-90 ring-1 ring-inset ring-white/14 text-white flex items-center justify-center border-0 cursor-pointer transition-all shrink-0"
              >
                <Download size={14} />
              </button>
            ) : (
              <span className="w-8 shrink-0" />
            )}
          </div>
        </LiquidCapsule>

        <div className="relative flex-1 min-h-0 rounded-[22px] overflow-hidden ring-1 ring-white/10 bg-[#0d1117]">
          <Stage
            key={preview.url}
            url={preview.url}
            name={preview.name}
            mimeType={preview.mime}
            category={preview.category}
            canDownload={canDownload}
            showChrome
            onActivity={() => {}}
            onPlayingChange={() => {}}
            onClose={closePreview}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 flex flex-col gap-2">
      <LiquidCapsule
        config={LIQUID_MODAL_PILL_CONFIG}
        variant="modal-dark"
        radius={20}
        className="relative w-full rounded-[20px] px-3 sm:px-3.5 py-2 shrink-0"
      >
        <div className="relative z-10 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 text-xs text-white/85 min-w-0 flex-1 overflow-x-auto whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                setPath('');
                setQuery('');
              }}
              aria-label="Bosh papka"
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/14 text-white/90 border-0 bg-transparent cursor-pointer shrink-0 transition-colors"
            >
              <Home size={14} />
            </button>
            {crumbs.map((c, i) => (
              <React.Fragment key={i}>
                <ChevronRight size={12} className="text-white/40 shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setPath(crumbs.slice(0, i + 1).join('/') + '/');
                    setQuery('');
                  }}
                  className="px-2 py-0.5 rounded-full hover:bg-white/14 text-white/90 font-medium border-0 bg-transparent cursor-pointer transition-colors"
                >
                  {c}
                </button>
              </React.Fragment>
            ))}
          </div>

          {status === 'ready' && (
            <>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Arxivdan qidirish..."
                className="px-3 py-1 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent)]/60 w-40 sm:w-56"
              />
              <span className="text-[11px] font-semibold text-white/55 tabular-nums shrink-0">
                {rows.length} ta
              </span>
            </>
          )}
        </div>
      </LiquidCapsule>

      <div className="relative flex-1 min-h-0 rounded-[22px] overflow-hidden ring-1 ring-white/10 bg-[#0d1117]">
        {status === 'loading' && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white/65 text-sm">
            <Loader />
            <span>Arxiv o&apos;qilmoqda...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="h-full flex items-center justify-center p-6 text-center text-sm text-rose-300">
            {errMsg}
          </div>
        )}

        {status === 'password' && (
          <div className="relative h-full flex items-center justify-center p-4 overflow-hidden">
            <AmbientAura />
            <div className="relative z-10 w-full max-w-[340px]">
              <LiquidCapsule
                config={LIQUID_MODAL_SURFACE_CONFIG}
                variant="modal-dark-surface"
                radius={28}
                className="relative w-full p-6 rounded-[28px]"
              >
                <div className="relative z-10 flex flex-col items-center gap-3.5 text-center">
                  <div className="w-16 h-16 rounded-[20px] bg-[var(--accent)]/22 ring-1 ring-inset ring-white/18 text-[var(--accent)] flex items-center justify-center">
                    <KeyRound size={28} />
                  </div>
                  <p className="text-sm font-semibold text-white/90">
                    Bu arxiv parol bilan himoyalangan
                  </p>
                  <input
                    type="password"
                    autoFocus
                    value={pwInput}
                    onChange={(e) => setPwInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') unlock();
                    }}
                    placeholder="Parolni kiriting"
                    className="px-4 py-2.5 w-full rounded-full bg-white/[0.08] border border-white/[0.16] text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[var(--accent)]/70"
                  />
                  {pwError && <p className="text-xs font-medium text-rose-400">{pwError}</p>}
                  <button
                    type="button"
                    onClick={unlock}
                    className="px-6 h-10 rounded-full bg-[var(--accent)] hover:brightness-110 active:scale-95 text-white text-sm font-semibold flex items-center gap-2 border-0 cursor-pointer transition-all"
                  >
                    <Lock size={14} /> Ochish
                  </button>
                </div>
              </LiquidCapsule>
            </div>
          </div>
        )}

        {status === 'ready' &&
          (rows.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-white/50">
              {query.trim() ? 'Hech narsa topilmadi' : "Bu papka bo'sh"}
            </div>
          ) : (
            <div className="h-full p-1.5">
              <VirtualList
                count={rows.length}
                rowHeight={ROW_H_ARCHIVE}
                renderRow={(i) => {
                  const item = rows[i];
                  if (!item) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => openItem(item)}
                      disabled={busy === item.full}
                      className="w-full h-full flex items-center gap-3 px-3 text-left text-sm text-white/90 hover:bg-white/[0.08] active:bg-white/[0.12] rounded-xl bg-transparent border-0 cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {item.kind === 'dir' ? (
                        <Folder size={17} className="text-amber-300 shrink-0" />
                      ) : (
                        <FileIcon size={16} className="text-sky-300 shrink-0" />
                      )}
                      <span className="truncate flex-1">{item.label}</span>
                      {item.encrypted && <Lock size={12} className="text-white/40 shrink-0" />}
                      {item.kind === 'file' && (
                        <span className="text-[11px] text-white/45 tabular-nums shrink-0">
                          {fmtSize(item.size)}
                        </span>
                      )}
                      {busy === item.full && (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                      )}
                    </button>
                  );
                }}
              />
            </div>
          ))}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Sahna: kategoriyaga qarab ko'rgich                                 */
/* ------------------------------------------------------------------ */

const Stage = ({
  url,
  name,
  mimeType,
  category,
  canDownload,
  showChrome,
  onActivity,
  onPlayingChange,
  onClose,
}) => {
  const ext = getExt(name);

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  let body;
  switch (category) {
    case 'image':
      body = (
        <ImageView
          url={url}
          name={name}
          showChrome={showChrome}
          onActivity={onActivity}
          onClose={onClose}
        />
      );
      break;
    case 'video':
      body = (
        <VideoView
          url={url}
          showChrome={showChrome}
          onActivity={onActivity}
          onPlayingChange={onPlayingChange}
        />
      );
      break;
    case 'audio':
      body = (
        <AudioView
          url={url}
          name={name}
          ext={ext}
          onPlayingChange={onPlayingChange}
        />
      );
      break;
    case 'pdf':
      body = (
        <div className="w-full h-full rounded-[22px] overflow-hidden ring-1 ring-white/10 bg-white">
          <iframe src={url} title={name} className="w-full h-full bg-white border-0" />
        </div>
      );
      break;
    case 'office':
      body = (
        <OfficeView
          url={url}
          name={name}
          ext={ext}
          canDownload={canDownload}
          onDownload={handleDownload}
        />
      );
      break;
    case 'archive':
      body = <ArchiveBrowser url={url} name={name} canDownload={canDownload} />;
      break;
    case 'html':
    case 'svg':
    case 'markdown':
    case 'json':
    case 'csv':
    case 'code':
      body = <TextView url={url} name={name} category={category} ext={ext} />;
      break;
    default:
      body = (
        <UnknownCard
          url={url}
          name={name}
          mimeType={mimeType}
          canDownload={canDownload}
          onDownload={handleDownload}
        />
      );
  }

  return <div className="relative w-full h-full">{body}</div>;
};

/* ------------------------------------------------------------------ */
/* Asosiy modal                                                       */
/* ------------------------------------------------------------------ */

const MediaViewerModal = ({
  isOpen,
  onClose,
  type = 'image',
  url,
  fileName = 'file',
  mimeType = '',
  canDownload = true,
  caption = null,
}) => {
  const { t } = useTranslation();
  useHistoryBackClose(isOpen, onClose);

  const safeUrl = sanitizeUrl(url);
  const ext = getExt(fileName);
  const category = useMemo(() => detectCategory(type, mimeType, fileName), [type, mimeType, fileName]);
  const immersive = category === 'image' || category === 'video';

  const containerRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [activity, setActivity] = useState(0);
  const [playing, setPlaying] = useState(false);

  const poke = useCallback(() => {
    setChromeVisible(true);
    setActivity((a) => a + 1);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setChromeVisible(true);
      setPlaying(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!immersive || !chromeVisible) return undefined;
    const autoHide = category === 'image' || playing;
    if (!autoHide) return undefined;
    const timer = setTimeout(() => setChromeVisible(false), CHROME_HIDE_MS);
    return () => clearTimeout(timer);
  }, [immersive, chromeVisible, playing, activity, category]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (containerRef.current || document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // e'tiborsiz
    }
  }, []);

  const handleDownload = async (e) => {
    e?.stopPropagation();
    if (!canDownload) {
      showToast(t('common.error'), 'error');
      return;
    }
    if (!safeUrl) return;
    setIsDownloading(true);
    triggerHaptic('light');
    try {
      const blob = await (await fetch(safeUrl)).blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
    } catch {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setIsDownloading(false);
    }
  };

  if (typeof document === 'undefined') return null;

  const showHeader = !immersive || chromeVisible;

  const captionBottomClass =
    category === 'image'
      ? 'bottom-[calc(max(env(safe-area-inset-bottom),16px)+72px)]'
      : category === 'video'
      ? 'bottom-[calc(max(env(safe-area-inset-bottom),16px)+126px)]'
      : 'bottom-[max(env(safe-area-inset-bottom),16px)]';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          ref={containerRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`fixed inset-0 z-[99999] overflow-hidden select-none ${
            immersive ? 'bg-black' : 'bg-[#07090e]'
          }`}
          onPointerDown={poke}
          onMouseMove={poke}
        >
          {/* Floating Liquid Glass Header */}
          <div
            className={`absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-5 pt-[max(env(safe-area-inset-top),12px)] pb-6 transition-opacity duration-300 ${
              immersive ? 'bg-gradient-to-b from-black/65 to-transparent' : ''
            } ${showHeader ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_MODAL_CLOSE_CONFIG}
                variant="modal-dark-control"
                radius={999}
                interactive={showHeader}
                whileTap={{ scale: 0.9 }}
                transition={springTransition}
                onClick={onClose}
                aria-label="Yopish"
                className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer shrink-0"
              >
                <X size={19} strokeWidth={2.3} className="relative z-10" />
              </LiquidCapsule>

              <LiquidCapsule
                config={LIQUID_MODAL_PILL_CONFIG}
                variant="modal-dark"
                radius={999}
                interactive={showHeader}
                className="relative h-10 px-3.5 rounded-full flex items-center min-w-0 max-w-full"
              >
                <div className="relative z-10 flex items-center gap-2 min-w-0">
                  <span className="text-[13.5px] font-semibold text-white truncate max-w-[42vw] sm:max-w-[56vw]">
                    {fileName}
                  </span>
                  {ext && (
                    <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-white/[0.14] ring-1 ring-inset ring-white/15 text-[10px] font-bold uppercase tracking-wider text-white/90 shrink-0">
                      {ext}
                    </span>
                  )}
                </div>
              </LiquidCapsule>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_MODAL_CLOSE_CONFIG}
                variant="modal-dark-control"
                radius={999}
                interactive={showHeader}
                whileTap={{ scale: 0.9 }}
                transition={springTransition}
                onClick={toggleFullscreen}
                title="To'liq ekran"
                aria-label="To'liq ekran"
                className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer"
              >
                <span className="relative z-10 flex items-center justify-center">
                  {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
                </span>
              </LiquidCapsule>

              {canDownload ? (
                <LiquidCapsule
                  as={m.button}
                  type="button"
                  config={LIQUID_MODAL_CLOSE_CONFIG}
                  variant="modal-dark-control"
                  radius={999}
                  interactive={showHeader}
                  whileTap={{ scale: 0.9 }}
                  transition={springTransition}
                  disabled={isDownloading}
                  onClick={handleDownload}
                  aria-label="Yuklab olish"
                  className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer disabled:opacity-50"
                >
                  <span className="relative z-10 flex items-center justify-center">
                    {isDownloading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <Download size={18} />
                    )}
                  </span>
                </LiquidCapsule>
              ) : (
                <LiquidCapsule
                  config={LIQUID_MODAL_CLOSE_CONFIG}
                  variant="modal-dark-control"
                  radius={999}
                  interactive={false}
                  className="relative w-10 h-10 rounded-full flex items-center justify-center text-white/55"
                >
                  <Lock size={16} className="relative z-10" />
                </LiquidCapsule>
              )}
            </div>
          </div>

          {/* Asosiy sahna */}
          <div
            className={`absolute inset-0 ${
              immersive
                ? ''
                : 'pt-[calc(max(env(safe-area-inset-top),12px)+4rem)] pb-[max(env(safe-area-inset-bottom),12px)] px-2.5 sm:px-4'
            }`}
          >
            {safeUrl && (
              <Stage
                key={`${safeUrl}|${fileName}`}
                url={safeUrl}
                name={fileName}
                mimeType={mimeType}
                category={category}
                canDownload={canDownload}
                showChrome={chromeVisible}
                onActivity={poke}
                onPlayingChange={setPlaying}
                onClose={onClose}
              />
            )}
          </div>

          {/* Izoh (caption) — Liquid Glass pill, toolbar bilan ustma-ust tushmaydi */}
          {caption && (
            <div
              className={`absolute left-1/2 -translate-x-1/2 z-20 w-full max-w-[min(92vw,560px)] flex justify-center transition-opacity duration-300 pointer-events-none ${captionBottomClass} ${
                showHeader ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <LiquidCapsule
                config={LIQUID_MODAL_PILL_CONFIG}
                variant="modal-dark"
                radius={20}
                interactive={showHeader}
                className="relative px-4 py-2 rounded-[20px] text-center max-w-full"
              >
                <p className="relative z-10 text-[13.5px] font-medium text-white/90 leading-snug break-words">
                  {caption}
                </p>
              </LiquidCapsule>
            </div>
          )}
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default MediaViewerModal;