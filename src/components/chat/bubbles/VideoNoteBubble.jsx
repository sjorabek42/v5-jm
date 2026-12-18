// ==========================================
// VideoNoteBubble.jsx — Yumaloq videoxabar (Liquid Glass)
// ==========================================

import { useState, useRef, useEffect, useCallback, memo } from 'react';
import { Play, Pause, Volume2, VolumeX } from 'lucide-react';
import { useSelector } from 'react-redux';
import BaseBubble from './BaseBubble';
import { formatDuration } from '../../../utils/formatters';
import { selectUser } from '../../../redux/authSlice';
import { triggerHaptic } from '../../../utils/notificationManager';
import {
  registerPlaying,
  registerStopped,
  subscribeToPlayer,
} from '../../../utils/mediaPlayerRegistry';

const SPEED_STEPS = [1, 1.5, 2];

const CircleProgress = memo(({ progress = 0, stroke = 4, color = '#3b82f6' }) => {
  const size = 100;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  const offset = circumference * (1 - clamped);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-full h-full pointer-events-none block"
      style={{ transform: 'rotate(-90deg)' }}
      aria-hidden="true"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.12s linear' }}
      />
    </svg>
  );
});

CircleProgress.displayName = 'CircleProgress';

const VideoNotePlayer = memo(({ url, duration: msgDuration, isMe, messageId, senderName }) => {
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(msgDuration || 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const playbackRate = SPEED_STEPS[speedIdx];

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const onMeta = () => {
      if (video.duration && Number.isFinite(video.duration)) {
        setDuration(video.duration);
      } else if (msgDuration) {
        setDuration(msgDuration);
      }
    };
    const onTime = () => setCurrentTime(video.currentTime);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      registerStopped(messageId);
    };

    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('ended', onEnded);

    return () => {
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('ended', onEnded);
    };
  }, [url, msgDuration, messageId]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    return subscribeToPlayer((playing) => {
      if (!playing || playing.id !== messageId) {
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
        setIsPlaying(false);
      }
    });
  }, [messageId]);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;

    triggerHaptic('light');
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
      registerStopped(messageId);
    } else {
      try {
        video.playbackRate = playbackRate;
        registerPlaying({
          id: messageId,
          element: video,
          type: 'video_note',
          meta: { url, senderName },
        });
        await video.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  }, [isPlaying, messageId, url, playbackRate]);

  const toggleMute = useCallback(
    (e) => {
      e.stopPropagation();
      const video = videoRef.current;
      if (!video) return;
      const nextMuted = !isMuted;
      video.muted = nextMuted;
      setIsMuted(nextMuted);
      triggerHaptic('light');
    },
    [isMuted]
  );

  const cycleSpeed = useCallback((e) => {
    e.stopPropagation();
    triggerHaptic('light');
    setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length);
  }, []);

  const progress = duration > 0 ? currentTime / duration : 0;
  const displayTime = isPlaying || currentTime > 0 ? currentTime : duration;
  const progressColor = isMe ? 'rgba(255,255,255,0.95)' : 'var(--accent-light, #60a5fa)';

  return (
    <div className="flex flex-col items-center gap-1.5 py-0.5 select-none">
      <div
        role="button"
        tabIndex={0}
        aria-label={isPlaying ? "Videoxabarni to'xtatish" : 'Videoxabarni ijro etish'}
        onClick={togglePlay}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            togglePlay();
          }
        }}
        className="group relative w-[210px] h-[210px] sm:w-[236px] sm:h-[236px] lg:w-[248px] lg:h-[248px] aspect-square shrink-0 rounded-full cursor-pointer overflow-hidden shadow-[0_14px_34px_-12px_rgba(0,0,0,0.45)] border border-white/25 transition-transform duration-150 active:scale-[0.97]"
      >
        <video
          ref={videoRef}
          src={url}
          playsInline
          preload="metadata"
          loop={false}
          className="w-full h-full object-cover rounded-full block"
        />

        {/* Liquid Glass ichki prizma halqasi */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/25"
        />

        {/* SVG progress halqasi */}
        <div className="pointer-events-none absolute inset-0 p-[2px]">
          <CircleProgress progress={progress} stroke={4.5} color={progressColor} />
        </div>

        {/* Play / Pause overlay */}
        <div
          className={[
            'absolute inset-0 flex items-center justify-center rounded-full transition-opacity duration-200',
            isPlaying ? 'opacity-0 group-hover:opacity-100 bg-black/15' : 'opacity-100 bg-black/28 backdrop-blur-[1.5px]',
          ].join(' ')}
        >
          <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-black/40 backdrop-blur-md border border-white/35 flex items-center justify-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_8px_20px_rgba(0,0,0,0.3)] transition-transform duration-150 group-hover:scale-105">
            {isPlaying ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" className="ml-0.5" />
            )}
          </div>
        </div>

        {/* Pastki Liquid Glass Mute & Speed kapsulasi */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
        >
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
            className="w-6 h-6 rounded-full flex items-center justify-center text-white cursor-pointer transition-transform active:scale-90"
          >
            {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <span className="w-px h-3 bg-white/25" aria-hidden="true" />
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label="Ijro tezligi"
            className="px-1.5 text-[10.5px] font-bold text-white tabular-nums cursor-pointer transition-transform active:scale-90"
          >
            {playbackRate}x
          </button>
        </div>
      </div>

      <span
        className="text-[11px] tabular-nums font-semibold px-2 py-0.5 rounded-full bg-black/35 dark:bg-white/12 text-white/95 backdrop-blur-md border border-white/15"
      >
        {formatDuration(displayTime)}
      </span>
    </div>
  );
});

VideoNotePlayer.displayName = 'VideoNotePlayer';

const VideoNoteBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector(selectUser);
  const isMe = message?.user_id === currentUser?.id;
  const senderName =
    [message?.profiles?.first_name, message?.profiles?.last_name].filter(Boolean).join(' ').trim() ||
    message?.profiles?.username ||
    'Video xabar';

  return (
    <BaseBubble {...props} isMe={isMe} noBubble>
      <VideoNotePlayer
        url={message.file_url}
        duration={message.duration}
        isMe={isMe}
        messageId={message.id}
        senderName={senderName}
      />
    </BaseBubble>
  );
};

export default memo(VideoNoteBubble);