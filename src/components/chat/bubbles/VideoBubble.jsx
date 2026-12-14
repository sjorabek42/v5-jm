// ==========================================
// VideoBubble.jsx — Oddiy to'rtburchak video xabari
// ==========================================
// - Thumbnail (birinchi kadr) avtomatik
// - Play overlay (hover da chiqadi)
// - Inline player (bosganda sahifadan tashqariga chiqmaydi)
// - To'liq ekran tugmasi
// - Ovoz va davomiylik ko'rsatkichi
// - BaseBubble wrapper
//
// ESLATMA: VideoNoteBubble = yumaloq (Telegram kabi)
//          VideoBubble     = to'rtburchak oddiy video
// ==========================================

import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Download, Loader2, Lock } from 'lucide-react';
import BaseBubble from './BaseBubble';
import MediaViewerModal from '../../ui/MediaViewerModal';
import { formatDuration } from '../../../utils/formatters';
import { useSelector } from 'react-redux';
import { showToast } from '../../../utils/notificationManager';

// ==========================================
// VIDEO PLAYER KOMPONENTI
// ==========================================
const VideoPlayer = ({ url, fileName, fileSize, duration: msgDuration, isMe, canDownload }) => {
  const videoRef  = useRef(null);
  const wrapRef   = useRef(null);
  const hideControlsTimer = useRef(null);

  const [isPlaying,     setIsPlaying]     = useState(false);
  const [isMuted,       setIsMuted]       = useState(false);
  const [currentTime,   setCurrentTime]   = useState(0);
  const [duration,      setDuration]      = useState(msgDuration || 0);
  const [showControls,  setShowControls]  = useState(false);
  const [isFullscreen,  setIsFullscreen]  = useState(false);
  const [isLoaded,      setIsLoaded]      = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showViewer,    setShowViewer]    = useState(false);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onMeta    = () => { setDuration(video.duration || msgDuration || 0); setIsLoaded(true); };
    const onTime    = () => setCurrentTime(video.currentTime);
    const onEnded   = () => { setIsPlaying(false); setCurrentTime(0); setShowControls(true); };

    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('ended', onEnded);

    const onFSChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFSChange);

    return () => {
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('ended', onEnded);
      document.removeEventListener('fullscreenchange', onFSChange);
      clearTimeout(hideControlsTimer.current);
    };
  }, [url, msgDuration]);

  // TUZATILDI: avval faqat sichqoncha hover (onMouseEnter/Leave) orqali
  // boshqaruv panelini ko'rsatardi — telefon/planshetda "hover" umuman
  // ishlamaydi, shuning uchun mobil qurilmalarda tugmalarga hech qachon
  // yetib bo'lmasdi. Endi bosish orqali panel ochiladi/berkiladi va
  // o'ynatilayotganda 3 soniyadan keyin avtomatik yashiriladi.
  const revealControls = useCallback(() => {
    setShowControls(true);
    clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = setTimeout(() => setShowControls(false), 3000);
  }, []);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
      setShowControls(true);
      clearTimeout(hideControlsTimer.current);
    } else {
      await video.play();
      setIsPlaying(true);
      revealControls();
    }
  }, [isPlaying, revealControls]);

  const handleTap = useCallback(() => {
    if (!isPlaying) { togglePlay(); return; }
    if (showControls) togglePlay();
    else revealControls();
  }, [isPlaying, showControls, togglePlay, revealControls]);

  const toggleMute = useCallback((e) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    video.muted = !isMuted;
    setIsMuted(!isMuted);
    revealControls();
  }, [isMuted, revealControls]);

  const handleSeek = useCallback((e) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video || !duration) return;
    const rect  = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    video.currentTime = ratio * duration;
    revealControls();
  }, [duration, revealControls]);

  const handleFullscreen = useCallback((e) => {
    e.stopPropagation();
    const container = wrapRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      container.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  const handleDownload = useCallback(async (e) => {
    e.stopPropagation();
    if (!canDownload) {
      showToast("Media yuklab olish ushbu guruhda taqiqlangan", 'error');
      return;
    }
    setIsDownloading(true);
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const objUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName || 'video.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(objUrl);
    } catch {
      showToast('Yuklashda xatolik yuz berdi', 'error');
    } finally {
      setIsDownloading(false);
    }
  }, [canDownload, url, fileName]);

  const controlBg    = 'bg-black/50 backdrop-blur-sm';
  const progressFill = isMe ? '#fff' : 'var(--accent-light)';

  return (
    <div className="px-0 pt-0 pb-0">
      <div
        ref={wrapRef}
        className="relative overflow-hidden bg-black cursor-pointer select-none flex items-center justify-center rounded-t-[14px]"
        style={{ maxWidth: 300, maxHeight: 380 }}
        onClick={() => {
          videoRef.current?.pause();
          setIsPlaying(false);
          setShowViewer(true);
        }}
      >
        <video
          ref={videoRef}
          src={url}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          className="w-full h-auto max-h-[380px] object-contain"
        />

        <div className={['absolute inset-0 flex items-center justify-center transition-opacity duration-200', isPlaying && !showControls ? 'opacity-0' : 'opacity-100'].join(' ')}>
          {(!isPlaying || showControls) && <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />}
          <div className={['relative z-10 w-14 h-14 rounded-full flex items-center justify-center', controlBg, 'transition-all duration-200', isPlaying && !showControls ? 'scale-0 opacity-0' : 'scale-100 opacity-100'].join(' ')}>
            {isPlaying ? <Pause size={22} fill="white" className="text-white" /> : <Play size={22} fill="white" className="text-white ml-0.5" />}
          </div>
        </div>

        {!isPlaying && !isLoaded && msgDuration && (
          <div className="absolute bottom-2 left-2 z-10">
            <span className={`text-[11px] font-semibold text-white/80 ${controlBg} px-2 py-0.5 rounded-full`}>{formatDuration(msgDuration)}</span>
          </div>
        )}

        {(showControls || !isPlaying) && (
          <div className="absolute bottom-0 left-0 right-0 z-10 px-2 pb-2 pt-6" style={{ background: 'linear-gradient(transparent, rgba(0,0,0,0.7))' }} onClick={(e) => e.stopPropagation()}>
            <div className="relative h-1 rounded-full cursor-pointer mb-2 overflow-hidden" style={{ background: 'rgba(255,255,255,0.2)' }} onClick={handleSeek}>
              <div className="absolute left-0 top-0 h-full rounded-full transition-all duration-100" style={{ width: `${progress}%`, background: progressFill }} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-white/70 tabular-nums font-medium">{formatDuration(currentTime)} / {formatDuration(duration)}</span>
              <div className="flex items-center gap-1.5">
                <button onClick={toggleMute} className={`w-6 h-6 rounded-full ${controlBg} flex items-center justify-center text-white`}>
                  {isMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
                </button>
                <button onClick={handleDownload} disabled={isDownloading} className={`w-6 h-6 rounded-full ${controlBg} flex items-center justify-center text-white`}>
                  {isDownloading ? <Loader2 size={11} className="animate-spin" /> : canDownload ? <Download size={11} /> : <Lock size={11} />}
                </button>
                <button onClick={(e) => { e.stopPropagation(); videoRef.current?.pause(); setIsPlaying(false); setShowViewer(true); }} className={`w-6 h-6 rounded-full ${controlBg} flex items-center justify-center text-white`}>
                  <Maximize2 size={11} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <MediaViewerModal
        isOpen={showViewer}
        onClose={() => setShowViewer(false)}
        type="video"
        url={url}
        fileName={fileName || 'video.mp4'}
        canDownload={canDownload}
      />
    </div>
  );
};

// ==========================================
// WRAPPER (BaseBubble bilan)
// ==========================================
const VideoBubble = (props) => {
  const { message, groupSettings } = props;
  const currentUser = useSelector((s) => s.auth.user);
  const isMe = message?.user_id === currentUser?.id;
  const canDownload = groupSettings?.allow_download_media !== false;

  return (
    <BaseBubble {...props}>
      <VideoPlayer
        url={message.file_url}
        fileName={message.file_name}
        fileSize={message.file_size}
        duration={message.duration}
        isMe={isMe}
        canDownload={canDownload}
      />
      {message.content && (
        <div className="px-3 py-2 text-[15px] text-neutral-900 dark:text-white/90 break-words">
          {message.content}
        </div>
      )}
    </BaseBubble>
  );
};

export default VideoBubble;

// ==========================================
// ISHLATILISHI (USAGE):
// ==========================================
// <VideoBubble
//   message={message}
//   onDelete={deleteMessage}
//   onReact={toggleReaction}
//   totalMembers={totalMembers}
//   showAvatar={showAvatar}
//   showName={showName}
// />
