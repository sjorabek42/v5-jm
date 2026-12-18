import { useState, useRef, useCallback, useEffect, memo } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  X,
  Download,
  Maximize2,
  Loader2,
  Lock,
  Play,
  Pause,
  Power,
  RotateCw,
} from 'lucide-react';
import BaseBubble from './BaseBubble';
import { useHistoryBackClose } from '../../../hooks/useHistoryBackClose';
import { showToast, triggerHaptic } from '../../../utils/notificationManager';
import { selectUser } from '../../../redux/authSlice';

const GifBubble = (props) => {
  const { message, groupSettings } = props;
  const currentUser = useSelector(selectUser);
  const isMe = message?.user_id === currentUser?.id;

  const [showViewer, setShowViewer] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [viewerPlaying, setViewerPlaying] = useState(true);
  const [retryNonce, setRetryNonce] = useState(0);

  const videoRef = useRef(null);
  const viewerVideoRef = useRef(null);

  useHistoryBackClose(showViewer, () => setShowViewer(false));

  const canDownload = groupSettings?.allow_download_media !== false;
  const rawSrc = message?.gif_url || message?.file_url || message?.content || '';
  const isVideoFormat =
    typeof rawSrc === 'string' && /\.(mp4|webm|mov)(\?.*)?$/i.test(rawSrc);

  const mediaSrc =
    retryNonce > 0 && rawSrc
      ? `${rawSrc}${rawSrc.includes('?') ? '&' : '?'}_retry=${retryNonce}`
      : rawSrc;

  useEffect(() => {
    setHasError(!rawSrc);
    setRetryNonce(0);
  }, [rawSrc]);

  const handleRetry = useCallback(
    (e) => {
      e?.stopPropagation();
      if (!rawSrc) return;
      triggerHaptic('light');
      setHasError(false);
      setRetryNonce((n) => n + 1);
    },
    [rawSrc]
  );

  const handleDownload = useCallback(
    async (e) => {
      e.stopPropagation();
      if (!canDownload) {
        showToast('Media yuklab olish ushbu guruhda taqiqlangan', 'error');
        return;
      }
      if (!rawSrc || isDownloading) return;

      triggerHaptic('light');
      setIsDownloading(true);
      try {
        const response = await fetch(rawSrc);
        if (!response.ok) throw new Error('Download failed');
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = message?.file_name || (isVideoFormat ? 'animation.mp4' : 'animation.gif');
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } catch {
        showToast('Yuklashda xatolik yuz berdi', 'error');
      } finally {
        setIsDownloading(false);
      }
    },
    [canDownload, rawSrc, isDownloading, message?.file_name, isVideoFormat]
  );

  const toggleViewerPlay = useCallback((e) => {
    e.stopPropagation();
    const vid = viewerVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
      setViewerPlaying(true);
    } else {
      vid.pause();
      setViewerPlaying(false);
    }
  }, []);

  const openViewer = useCallback(() => {
    if (hasError || !mediaSrc) return;
    triggerHaptic('light');
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setIsPlaying(false);
    }
    setViewerPlaying(true);
    setShowViewer(true);
  }, [hasError, mediaSrc]);

  const closeViewer = useCallback(() => {
    setShowViewer(false);
    if (isVideoFormat && videoRef.current) {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  }, [isVideoFormat]);

  const caption =
    message?.content && message.content !== rawSrc ? message.content : null;

  return (
    <>
      <BaseBubble {...props} isMe={isMe}>
        <div
          className="flex flex-col w-full max-w-[260px] sm:max-w-[320px] min-w-0 select-none"
          onContextMenu={(e) => e.preventDefault()}
        >
          <div
            role={!hasError && mediaSrc ? 'button' : undefined}
            tabIndex={!hasError && mediaSrc ? 0 : undefined}
            onClick={openViewer}
            onKeyDown={(e) => {
              if (!hasError && mediaSrc && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                openViewer();
              }
            }}
            className="group relative flex items-center justify-center w-full min-h-[156px] max-h-[340px] rounded-[14px] overflow-hidden border border-white/20 dark:border-white/15 bg-black/10 dark:bg-black/35 cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
          >
            {hasError || !mediaSrc ? (
              <div className="w-full h-[180px] flex flex-col items-center justify-center gap-2 px-4 text-center backdrop-blur-md bg-white/45 dark:bg-white/[0.06]">
                <div className="w-10 h-10 rounded-full bg-black/8 dark:bg-white/10 border border-black/10 dark:border-white/15 flex items-center justify-center text-neutral-600 dark:text-white/70">
                  <Power size={18} />
                </div>
                <span className="text-[12.5px] font-semibold text-neutral-700 dark:text-white/80">
                  GIF yuklanmadi
                </span>
                {rawSrc && (
                  <button
                    type="button"
                    onClick={handleRetry}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-black/10 hover:bg-black/15 dark:bg-white/15 dark:hover:bg-white/25 border border-black/10 dark:border-white/20 text-neutral-900 dark:text-white backdrop-blur-md cursor-pointer transition-all active:scale-95"
                  >
                    <RotateCw size={12} /> Qayta yuklash
                  </button>
                )}
              </div>
            ) : isVideoFormat ? (
              <video
                ref={videoRef}
                src={mediaSrc}
                autoPlay
                loop
                muted
                playsInline
                onError={() => {
                  setIsPlaying(false);
                  setHasError(true);
                }}
                className="w-full h-auto max-h-[340px] object-cover block pointer-events-none"
              />
            ) : (
              <img
                src={mediaSrc}
                alt={caption || 'GIF animatsiya'}
                loading="lazy"
                draggable="false"
                onError={() => setHasError(true)}
                className="w-full h-auto max-h-[340px] object-cover block pointer-events-none transition-transform duration-300 group-hover:scale-[1.02]"
              />
            )}

            {/* Liquid Glass GIF badge */}
            <div className="pointer-events-none absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-[10px] font-black tracking-widest text-white uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
              GIF
            </div>

            {!hasError && mediaSrc && (
              <div className="pointer-events-none absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                <div className="w-11 h-11 rounded-full bg-black/40 backdrop-blur-md border border-white/30 flex items-center justify-center text-white shadow-lg">
                  <Maximize2 size={19} />
                </div>
              </div>
            )}
          </div>

          {caption && (
            <p className="lg-msg-text pt-2 px-0.5 text-[length:var(--msg-font-size)] leading-[var(--msg-line-height)] min-w-0 max-w-full">
              {caption}
            </p>
          )}
        </div>
      </BaseBubble>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {showViewer && (
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                drag="y"
                dragConstraints={{ top: 0, bottom: 0 }}
                onDragEnd={(_, info) => {
                  if (Math.abs(info.offset.y) > 120) closeViewer();
                }}
                className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 dark:bg-black/92 backdrop-blur-2xl p-4"
                onClick={closeViewer}
                style={{
                  paddingTop: 'env(safe-area-inset-top)',
                  paddingBottom: 'env(safe-area-inset-bottom)',
                }}
              >
                <div
                  className="relative inline-flex items-center justify-center max-w-full max-h-full"
                  onClick={(e) => e.stopPropagation()}
                >
                  {hasError ? (
                    <div className="w-[min(86vw,360px)] h-[240px] rounded-2xl bg-white/10 backdrop-blur-xl border border-white/20 flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                      <Power size={28} className="opacity-80" />
                      <p className="text-sm font-semibold">GIF ochilmadi</p>
                      <button
                        type="button"
                        onClick={handleRetry}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold bg-white/20 hover:bg-white/30 border border-white/25 cursor-pointer"
                      >
                        <RotateCw size={13} /> Qayta yuklash
                      </button>
                    </div>
                  ) : isVideoFormat ? (
                    <video
                      ref={viewerVideoRef}
                      src={mediaSrc}
                      autoPlay
                      loop
                      muted
                      playsInline
                      onError={() => setHasError(true)}
                      className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/15"
                    />
                  ) : (
                    <img
                      src={mediaSrc}
                      alt="Full GIF view"
                      onError={() => setHasError(true)}
                      className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl border border-white/15"
                    />
                  )}

                  {/* Yopish tugmasi */}
                  <button
                    type="button"
                    onClick={closeViewer}
                    aria-label="Yopish"
                    className="absolute -top-3 -right-3 p-3 bg-white/15 hover:bg-white/25 backdrop-blur-md rounded-full text-white transition-all active:scale-90 border border-white/25 shadow-lg cursor-pointer"
                  >
                    <X size={20} />
                  </button>

                  {/* Pastki Liquid Glass tugmalar */}
                  <div className="absolute -bottom-3 -left-3 flex items-center gap-2">
                    {isVideoFormat && !hasError && (
                      <button
                        type="button"
                        onClick={toggleViewerPlay}
                        aria-label={viewerPlaying ? "To'xtatish" : 'Ijro etish'}
                        className="p-3 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white transition-all active:scale-90 shadow-lg border border-white/25 cursor-pointer"
                      >
                        {viewerPlaying ? (
                          <Pause size={20} fill="currentColor" />
                        ) : (
                          <Play size={20} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleDownload}
                      disabled={isDownloading || !canDownload || hasError}
                      aria-label="Yuklab olish"
                      className={`p-3 rounded-full text-white backdrop-blur-md transition-all active:scale-90 shadow-lg border border-white/25 cursor-pointer ${
                        canDownload && !hasError
                          ? 'bg-[var(--accent)]/85 hover:bg-[var(--accent)]'
                          : 'bg-neutral-500/60 cursor-not-allowed'
                      }`}
                    >
                      {isDownloading ? (
                        <Loader2 size={20} className="animate-spin" />
                      ) : canDownload ? (
                        <Download size={20} />
                      ) : (
                        <Lock size={20} />
                      )}
                    </button>
                  </div>
                </div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};

export default memo(GifBubble)