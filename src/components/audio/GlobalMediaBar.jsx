import React, { useEffect, useState, useRef, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Play, Pause, X, Mic, Volume2 } from 'lucide-react';
import { subscribeToPlayer, getCurrent, stopAll } from '../../utils/mediaPlayerRegistry';
import { formatDuration } from '../../utils/formatters';
import { triggerHaptic } from '../../utils/notificationManager';

const SPEED_STEPS = [1, 1.5, 2];

const GlobalMediaBar = () => {
  const [active, setActive] = useState(() => getCurrent());
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const thumbVideoRef = useRef(null);

  useEffect(() => {
    const syncElement = (entry) => {
      setActive(entry);
      if (!entry?.element) {
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        return;
      }
      const el = entry.element;
      setIsPlaying(!el.paused);
      setCurrentTime(el.currentTime || 0);
      setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    };

    syncElement(getCurrent());
    return subscribeToPlayer(syncElement);
  }, []);

  useEffect(() => {
    const el = active?.element;
    if (!el) return undefined;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTime = () => {
      setCurrentTime(el.currentTime || 0);
      if (Number.isFinite(el.duration)) setDuration(el.duration);
      if (thumbVideoRef.current && Math.abs(thumbVideoRef.current.currentTime - el.currentTime) > 0.35) {
        thumbVideoRef.current.currentTime = el.currentTime;
      }
    };
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);

    return () => {
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
    };
  }, [active]);

  const togglePlay = useCallback(() => {
    const el = active?.element;
    if (!el) return;
    triggerHaptic('light');
    if (el.paused) {
      el.play().catch(() => {});
      thumbVideoRef.current?.play?.().catch(() => {});
    } else {
      el.pause();
      thumbVideoRef.current?.pause?.();
    }
  }, [active]);

  const cycleSpeed = useCallback(() => {
    const el = active?.element;
    if (!el) return;
    triggerHaptic('light');
    const nextIdx = (speedIdx + 1) % SPEED_STEPS.length;
    setSpeedIdx(nextIdx);
    el.playbackRate = SPEED_STEPS[nextIdx];
  }, [active, speedIdx]);

  const handleClose = useCallback(() => {
    triggerHaptic('light');
    stopAll();
  }, []);

  if (!active || !active.element) return null;

  const isVideoNote = active.type === 'video_note';
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const title =
    active.meta?.senderName ||
    active.meta?.title ||
    (isVideoNote ? 'Video xabar' : active.type === 'voice_note' ? 'Ovozli xabar' : 'Audio');

  return (
    <AnimatePresence>
      <m.div
        initial={{ opacity: 0, y: -24, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -24, scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="fixed left-1/2 -translate-x-1/2 z-[120] w-[min(94vw,420px)] pointer-events-auto"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 64px)' }}
      >
        <div className="lg-chat-capsule lg-fallback relative rounded-full px-3 py-1.5 flex items-center gap-2.5 overflow-hidden">
          <span className="lg-chat-tint" aria-hidden="true" />

          {/* Dumaloq video nota yoki ovoz ikonkasi */}
          <div className="relative z-10 shrink-0">
            {isVideoNote && active.meta?.url ? (
              <div className="w-9 h-9 rounded-full overflow-hidden border border-white/40 bg-black shadow-sm">
                <video
                  ref={thumbVideoRef}
                  src={active.meta.url}
                  muted
                  playsInline
                  autoPlay={isPlaying}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="w-9 h-9 rounded-full bg-[var(--accent)]/18 border border-[var(--accent)]/35 flex items-center justify-center text-[var(--accent)] dark:text-[var(--accent-light)]">
                {active.type === 'voice_note' ? <Mic size={16} /> : <Volume2 size={16} />}
              </div>
            )}
          </div>

          {/* Sarlavha + progress chizig'i */}
          <div className="relative z-10 flex-1 min-w-0 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-[12px] font-bold text-neutral-900 dark:text-white truncate">
                {title}
              </span>
              <span className="text-[10.5px] font-semibold tabular-nums text-neutral-600 dark:text-white/70 shrink-0">
                {formatDuration(currentTime)}
                {duration > 0 ? ` / ${formatDuration(duration)}` : ''}
              </span>
            </div>
            <div className="w-full h-[3px] rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--accent)] dark:bg-[var(--accent-light)] transition-[width] duration-100"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Tezlik, Play/Pause va Yopish */}
          <div className="relative z-10 flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={cycleSpeed}
              className="px-2 py-1 rounded-full text-[10.5px] font-bold bg-black/8 dark:bg-white/12 text-neutral-800 dark:text-white border-0 cursor-pointer tabular-nums"
            >
              {SPEED_STEPS[speedIdx]}x
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "To'xtatish" : 'Ijro etish'}
              className="w-8 h-8 rounded-full bg-[var(--accent)] text-white flex items-center justify-center border-0 cursor-pointer active:scale-90 transition-transform"
            >
              {isPlaying ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Yopish"
              className="w-7 h-7 rounded-full bg-black/8 dark:bg-white/12 text-neutral-700 dark:text-white/80 flex items-center justify-center border-0 cursor-pointer active:scale-90 transition-transform"
            >
              <X size={13} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </m.div>
    </AnimatePresence>
  );
};

export default GlobalMediaBar;
