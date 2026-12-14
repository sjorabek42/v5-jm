import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  X,
  Download,
  Lock,
  Play,
  Pause,
  Volume2,
  VolumeX,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { sanitizeUrl } from '../../utils/security';
import { formatDuration } from '../../utils/formatters';
import { useTranslation } from '../../i18n';
import Loader from './Loader';

const SPEED_STEPS = [1, 1.5, 2];

const isTextFile = (mime = '', name = '') => {
  const m = mime.toLowerCase();
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return (
    m.startsWith('text/') ||
    m.includes('json') ||
    ['txt', 'md', 'csv', 'json', 'js', 'ts', 'jsx', 'tsx', 'py', 'css', 'html', 'xml', 'log'].includes(ext)
  );
};

const isPdfFile = (mime = '', name = '') => {
  const m = mime.toLowerCase();
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return m.includes('pdf') || ext === 'pdf';
};

/**
 * Unified Responsive Media & File Viewer Modal (iOS 27 Liquid Glass)
 * Supports: image, video, pdf, text/code files, and generic file download.
 */
const MediaViewerModal = ({
  isOpen,
  onClose,
  type = 'image', // 'image' | 'video' | 'file'
  url,
  fileName = 'file',
  mimeType = '',
  canDownload = true,
  caption = null,
}) => {
  const { t } = useTranslation();
  useHistoryBackClose(isOpen, onClose);

  const safeUrl = sanitizeUrl(url);
  const [isDownloading, setIsDownloading] = useState(false);

  // Video state
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);

  // Text file preview state
  const [textPreview, setTextPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const speed = SPEED_STEPS[speedIdx];

  useEffect(() => {
    if (!isOpen) {
      setIsPlaying(false);
      setCurrentTime(0);
      setTextPreview(null);
      return;
    }

    if (type === 'file' && safeUrl && isTextFile(mimeType, fileName)) {
      setLoadingPreview(true);
      fetch(safeUrl)
        .then((res) => res.text())
        .then((txt) => setTextPreview(txt.slice(0, 100000)))
        .catch(() => setTextPreview(null))
        .finally(() => setLoadingPreview(false));
    }
  }, [isOpen, type, safeUrl, mimeType, fileName]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed]);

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
      const response = await fetch(safeUrl);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName || 'download';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      showToast(t('common.error'), 'error');
    } finally {
      setIsDownloading(false);
    }
  };

  const toggleVideoPlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlaying) {
      v.pause();
      setIsPlaying(false);
    } else {
      v.playbackRate = speed;
      await v.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleSeek = (e) => {
    if (!videoRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = ratio * duration;
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[99999] bg-black/92 backdrop-blur-2xl flex flex-col justify-between select-none"
          onClick={onClose}
        >
          {/* Top Glass Header */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between px-4 py-3 pt-[max(env(safe-area-inset-top),12px)] z-20"
          >
            <m.button
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xl border border-white/25 flex items-center justify-center text-white shadow-lg"
            >
              <X size={20} />
            </m.button>

            <span className="text-xs sm:text-sm font-semibold text-white drop-shadow truncate max-w-[55vw]">
              {fileName}
            </span>

            <div className="flex items-center gap-2">
              {canDownload ? (
                <m.button
                  whileTap={{ scale: 0.9 }}
                  disabled={isDownloading}
                  onClick={handleDownload}
                  className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xl border border-white/25 flex items-center justify-center text-white shadow-lg disabled:opacity-50"
                >
                  {isDownloading ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <Download size={18} />
                  )}
                </m.button>
              ) : (
                <div className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white/50">
                  <Lock size={16} />
                </div>
              )}
            </div>
          </div>

          {/* Center Content — Responsive to phone/tablet/desktop */}
          <m.div
            drag={type === 'image' ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.y) > 110) onClose?.();
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-hidden"
          >
            {type === 'image' && safeUrl && (
              <img
                src={safeUrl}
                alt={fileName}
                className="max-w-full max-h-[80dvh] w-auto h-auto object-contain rounded-2xl shadow-2xl"
                draggable={false}
              />
            )}

            {type === 'video' && safeUrl && (
              <div className="relative w-full max-w-4xl max-h-[78dvh] flex flex-col items-center justify-center rounded-2xl overflow-hidden bg-black shadow-2xl">
                <video
                  ref={videoRef}
                  src={safeUrl}
                  playsInline
                  autoPlay
                  onClick={toggleVideoPlay}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  className="max-w-full max-h-[72dvh] w-auto h-auto object-contain cursor-pointer"
                />

                {/* Video Player Controls */}
                <div className="w-full max-w-xl mt-3 px-4 py-2.5 rounded-full glass-liquid-pill flex items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleVideoPlay}
                    className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-white shrink-0 active:scale-90 transition-transform"
                  >
                    {isPlaying ? <Pause size={15} fill="white" /> : <Play size={15} fill="white" className="ml-0.5" />}
                  </button>

                  <span className="text-[11px] tabular-nums text-white/80 shrink-0">
                    {formatDuration(currentTime)}
                  </span>

                  <div
                    onClick={handleSeek}
                    className="flex-1 h-2 rounded-full bg-white/20 cursor-pointer relative overflow-hidden"
                  >
                    <div
                      className="h-full bg-[var(--accent)] rounded-full transition-all duration-75"
                      style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
                    />
                  </div>

                  <span className="text-[11px] tabular-nums text-white/60 shrink-0">
                    {formatDuration(duration)}
                  </span>

                  <button
                    type="button"
                    onClick={() => setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length)}
                    className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold text-white tabular-nums shrink-0"
                  >
                    {speed}x
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white/85 shrink-0"
                  >
                    {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>
                </div>
              </div>
            )}

            {type === 'file' && safeUrl && (
              <div className="w-full max-w-4xl h-[78dvh] rounded-3xl glass-liquid-thick border border-white/15 overflow-hidden flex flex-col">
                {isPdfFile(mimeType, fileName) ? (
                  <iframe
                    src={safeUrl}
                    title={fileName}
                    className="w-full h-full bg-white border-0"
                  />
                ) : loadingPreview ? (
                  <div className="flex-1 flex items-center justify-center">
                    <Loader />
                  </div>
                ) : textPreview !== null ? (
                  <pre className="flex-1 p-4 sm:p-6 overflow-auto text-xs sm:text-sm text-neutral-900 dark:text-neutral-100 font-mono whitespace-pre-wrap break-words custom-scrollbar">
                    {textPreview}
                  </pre>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
                    <div className="w-20 h-20 rounded-3xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
                      <FileText size={36} />
                    </div>
                    <div>
                      <p className="text-base font-semibold text-neutral-900 dark:text-white break-words">{fileName}</p>
                      <p className="text-xs text-neutral-500 dark:text-white/55 mt-1">{mimeType || 'Document'}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {canDownload && (
                        <m.button
                          whileTap={{ scale: 0.95 }}
                          onClick={handleDownload}
                          className="px-5 py-2.5 rounded-full bg-[var(--accent)] text-white text-sm font-semibold flex items-center gap-2 shadow-lg"
                        >
                          <Download size={16} />
                          <span>Yuklab olish</span>
                        </m.button>
                      )}
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-full bg-black/10 dark:bg-white/15 text-neutral-900 dark:text-white text-sm font-medium flex items-center gap-1.5"
                      >
                        <ExternalLink size={15} />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </m.div>

          {/* Optional Caption */}
          {caption && (
            <div className="px-6 pb-[max(env(safe-area-inset-bottom),20px)] text-center text-sm text-white/85 max-w-2xl mx-auto">
              {caption}
            </div>
          )}
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default MediaViewerModal;
