// ==========================================
// VideoNoteBubble.jsx — Yumaloq videoxabar
// ==========================================
// - Doira shaklidagi video (Telegram uslubi)
// - Play/Pause overlay
// - Davomiylik progress ring
// - Hover da kontrol chiqadi
// ==========================================

import { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { formatDuration } from '../../../utils/formatters';
import { useSelector } from 'react-redux';
import { registerPlaying, registerStopped, subscribeToPlayer } from '../../../utils/mediaPlayerRegistry';

// ==========================================
// SVG DOIRA PROGRESS
// ==========================================
const CircleProgress = ({ progress = 0, size = 180, stroke = 4, color = '#3b82f6' }) => {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - progress);

  return (
    <svg
      width={size}
      height={size}
      className="absolute inset-0 pointer-events-none"
      style={{ transform: 'rotate(-90deg)' }}
    >
      {/* Orqa (kulrang) halqa */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.15)"
        strokeWidth={stroke}
      />
      {/* Faol progress */}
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
        style={{ transition: 'stroke-dashoffset 0.1s linear' }}
      />
    </svg>
  );
};

// ==========================================
// VIDEO PLAYER
// ==========================================
const SPEED_STEPS = [1, 1.5, 2];

const VideoNotePlayer = ({ url, duration: msgDuration, isMe, messageId }) => {
  const videoRef = useRef(null);
  const [isPlaying, setIsPlaying]     = useState(false);
  const [isMuted, setIsMuted]         = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration]       = useState(msgDuration || 0);
  const [speedIdx, setSpeedIdx]       = useState(0);

  const SIZE = 200;
  const playbackRate = SPEED_STEPS[speedIdx];

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onMeta  = () => setDuration(video.duration || msgDuration || 0);
    const onTime  = () => setCurrentTime(video.currentTime);
    const onEnded = () => { setIsPlaying(false); setCurrentTime(0); registerStopped(messageId); };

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
    const unsub = subscribeToPlayer((playing) => {
      if (!playing || playing.id !== messageId) {
        if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
        setIsPlaying(false);
      }
    });
    return unsub;
  }, [messageId]);

  const togglePlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
      registerStopped(messageId);
    } else {
      video.playbackRate = playbackRate;
      registerPlaying({ id: messageId, element: video, type: 'video_note', meta: { url } });
      await video.play();
      setIsPlaying(true);
    }
  }, [isPlaying, messageId, url, playbackRate]);

  const toggleMute = useCallback((e) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    video.muted = !isMuted;
    setIsMuted(!isMuted);
  }, [isMuted]);

  const cycleSpeed = useCallback((e) => {
    e.stopPropagation();
    setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length);
  }, []);

  const progress = duration > 0 ? currentTime / duration : 0;
  const displayTime = isPlaying || currentTime > 0 ? currentTime : duration;
  const progressColor = isMe ? 'rgba(255,255,255,0.95)' : 'var(--accent, #0a84ff)';

  return (
    <div className="px-2 pt-2 pb-0 flex flex-col items-center gap-1.5">
      {/* Doira video konteyner */}
      <div
        className="relative cursor-pointer select-none rounded-full shadow-lg overflow-hidden active:scale-[0.98] transition-transform"
        style={{ width: SIZE, height: SIZE }}
        onClick={togglePlay}
      >
        <video
          ref={videoRef}
          src={url}
          playsInline
          preload="metadata"
          loop={false}
          className="w-full h-full object-cover rounded-full"
        />

        <CircleProgress
          progress={progress}
          size={SIZE}
          stroke={3.5}
          color={progressColor}
        />

        {/* Play overlay when paused */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/25 backdrop-blur-[1px] transition-opacity">
            <div className="w-12 h-12 rounded-full glass-liquid-pill flex items-center justify-center shadow-lg">
              <Play size={20} fill="white" className="text-white ml-0.5" />
            </div>
          </div>
        )}

        {/* Bottom floating pill for Mute & Speed */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1 rounded-full glass-liquid-pill"
        >
          <button
            type="button"
            onClick={toggleMute}
            className="w-6 h-6 rounded-full flex items-center justify-center text-white active:scale-90 transition-transform"
          >
            {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <div className="w-px h-3 bg-white/25" />
          <button
            type="button"
            onClick={cycleSpeed}
            className="px-1 text-[10.5px] font-bold text-white tabular-nums active:scale-90 transition-transform"
          >
            {playbackRate}x
          </button>
        </div>
      </div>

      {/* Vaqt */}
      <span className={`text-[11px] tabular-nums font-medium mb-0.5 ${isMe ? 'text-white/70' : 'text-neutral-500 dark:text-white/55'}`}>
        {formatDuration(displayTime)}
      </span>
    </div>
  );
};

// ==========================================
// WRAPPER
// ==========================================
const VideoNoteBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector((s) => s.auth.user);
  const isMe = message?.user_id === currentUser?.id;

  return (
    <BaseBubble
      {...props}
    >
      <VideoNotePlayer
        url={message.file_url}
        duration={message.duration}
        isMe={isMe}
        messageId={message.id}
      />
    </BaseBubble>
  );
};

export default VideoNoteBubble;