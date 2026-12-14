import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X, Download, Maximize2, Loader2, Lock, Play, Pause } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { useHistoryBackClose } from '../../../hooks/useHistoryBackClose';
import { showToast } from '../../../utils/notificationManager';

const GifBubble = (props) => {
  const { message, groupSettings } = props;
  const [showViewer, setShowViewer] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);

  const videoRef = useRef(null);

  useHistoryBackClose(showViewer, () => setShowViewer(false));

  // Guruhda media yuklab olish ruxsatini tekshirish
  const canDownload = groupSettings?.allow_download_media !== false;

  // GIF manzilini barcha turdagi ma'lumotlardan aniqlab olish
  const gifSrc = message?.gif_url || message.file_url || message.content;
  const isVideoFormat = typeof gifSrc === 'string' && (gifSrc.endsWith('.mp4') || gifSrc.endsWith('.webm'));

  const handleDownload = async (e) => {
    e.stopPropagation();
    if (!canDownload) {
      showToast("Media yuklab olish ushbu guruhda taqiqlangan", 'error');
      return;
    }
    if (!gifSrc) return;

    setIsDownloading(true);
    try {
      const response = await fetch(gifSrc);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = message.file_name || 'animation.gif';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showToast('Yuklashda xatolik yuz berdi', 'error');
    } finally {
      setIsDownloading(false);
    }
  };

  const togglePlay = (e) => {
    e.stopPropagation();
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  return (
    <>
      <BaseBubble {...props}>
        <div
          className="relative flex flex-col cursor-pointer group rounded-2xl overflow-hidden select-none bg-neutral-900/5 dark:bg-black/20"
          onClick={() => setShowViewer(true)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Main GIF Container */}
          <div className="relative flex items-center justify-center min-w-[200px] max-w-[280px] sm:max-w-[320px] min-h-[140px] max-h-[320px] overflow-hidden rounded-2xl">
            {hasError ? (
              <div className="w-[240px] h-[180px] flex items-center justify-center text-neutral-400 dark:text-white/30 text-[12px] bg-neutral-200/50 dark:bg-white/5">
                GIF yuklanmadi
              </div>
            ) : isVideoFormat ? (
              <video
                ref={videoRef}
                src={gifSrc}
                autoPlay
                loop
                muted
                playsInline
                onError={() => setHasError(true)}
                className="w-full h-full object-cover rounded-2xl pointer-events-none"
              />
            ) : (
              <img
                src={gifSrc}
                alt="Animation"
                loading="lazy"
                draggable="false"
                onError={() => setHasError(true)}
                className="w-full h-full object-cover rounded-2xl pointer-events-none"
              />
            )}

            {/* Telegram Style GIF Badge */}
            <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-black/40 backdrop-blur-md border border-white/10 text-[10px] font-black tracking-widest text-white uppercase select-none pointer-events-none">
              GIF
            </div>

            {/* Hover State Effect */}
            <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Maximize2 className="text-white drop-shadow-md" size={30} />
            </div>
          </div>

          {/* Izoh matni bo'lsa (Caption) */}
          {message.content && message.content !== gifSrc && (
            <div className="px-3 py-2 text-[15px] text-neutral-900 dark:text-white/90 break-words bg-neutral-100 dark:bg-[#1c1c1e] transition-colors duration-300">
              {message.content}
            </div>
          )}
        </div>
      </BaseBubble>

      {/* Fullscreen Lightbox / Modal */}
      {createPortal(
        <AnimatePresence>
          {showViewer && (
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              drag="y"
              dragConstraints={{ top: 0, bottom: 0 }}
              onDragEnd={(e, info) => {
                if (Math.abs(info.offset.y) > 120) setShowViewer(false);
              }}
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-white/95 dark:bg-black/95 backdrop-blur-2xl p-4 transition-colors duration-300"
              onClick={() => setShowViewer(false)}
              style={{
                paddingTop: 'env(safe-area-inset-top)',
                paddingBottom: 'env(safe-area-inset-bottom)',
              }}
            >
              <div
                className="relative inline-block max-w-full max-h-full"
                onClick={(e) => e.stopPropagation()}
              >
                {isVideoFormat ? (
                  <video
                    src={gifSrc}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
                  />
                ) : (
                  <img
                    src={gifSrc}
                    alt="Full GIF view"
                    className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
                  />
                )}

                {/* Yopish Tugmasi */}
                <div className="absolute -top-3 -right-3 flex gap-2">
                  <button
                    onClick={() => setShowViewer(false)}
                    className="p-3 bg-neutral-200/80 dark:bg-black/50 backdrop-blur-md rounded-full text-neutral-900 dark:text-white transition-all active:scale-90 border border-neutral-300 dark:border-white/10"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* Yuklab Olish Tugmasi */}
                <div className="absolute -bottom-3 -left-3">
                  <button
                    onClick={handleDownload}
                    disabled={isDownloading || !canDownload}
                    className={`p-3 rounded-full text-white transition-all active:scale-90 shadow-lg border border-white/10 ${
                      canDownload
                        ? 'bg-[var(--accent)] hover:brightness-110'
                        : 'bg-neutral-400 cursor-not-allowed'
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

export default GifBubble;