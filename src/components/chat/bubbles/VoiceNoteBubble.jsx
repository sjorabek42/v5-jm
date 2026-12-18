// ==========================================
// VoiceNoteBubble.jsx — Ovozli xabar (Voice Note)
// ==========================================
// - Yagona responsive o'lcham (BaseBubble / AudioBubble bilan mos)
// - Liquid Glass Play / Pause tugmasi va tezlik kapsulasi
// - Light/Dark rejimda aniq ko'rinadigan deterministik Waveform
// ==========================================

import { useState, useRef, useEffect, useMemo, useCallback, memo } from 'react';
import { useSelector } from 'react-redux';
import { Play, Pause, Mic } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { formatDuration } from '../../../utils/formatters';
import { triggerHaptic } from '../../../utils/notificationManager';
import {
  registerPlaying,
  registerStopped,
  subscribeToPlayer,
} from '../../../utils/mediaPlayerRegistry';

const BAR_COUNT = 30;
const SPEED_STEPS = [1, 1.5, 2];

const Waveform = memo(({ progress = 0, isMe, messageId }) => {
  const bars = useMemo(() => {
    const heights = [];
    let seed = messageId
      ? String(messageId)
          .split('')
          .reduce((a, c) => a + c.charCodeAt(0), 0)
      : 42;

    for (let i = 0; i < BAR_COUNT; i++) {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;
      const h = 22 + (Math.abs(seed) % 68);
      heights.push(h);
    }
    return heights;
  }, [messageId]);

  return (
    <div className="flex items-center justify-between gap-[2px] h-8 w-full min-w-0">
      {bars.map((h, i) => {
        const isPlayed = i / BAR_COUNT < progress;
        return (
          <span
            key={i}
            className={`flex-1 max-w-[3px] min-w-[2px] rounded-full transition-colors duration-100 ${
              isPlayed
                ? isMe
                  ? 'bg-white'
                  : 'bg-[var(--accent)] dark:bg-[var(--accent-light)]'
                : isMe
                  ? 'bg-white/30'
                  : 'bg-black/15 dark:bg-white/22'
            }`}
            style={{ height: `${h}%`, minHeight: 4 }}
          />
        );
      })}
    </div>
  );
});

Waveform.displayName = 'Waveform';

const VoicePlayer = memo(({ url, duration: msgDuration, isMe, messageId, senderName }) => {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(msgDuration || 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const playbackRate = SPEED_STEPS[speedIdx];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    const onMeta = () => setDuration(audio.duration || msgDuration || 0);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      registerStopped(messageId);
    };

    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }, [url, msgDuration, messageId]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    return subscribeToPlayer((playing) => {
      if (!playing || playing.id !== messageId) {
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        setIsPlaying(false);
      }
    });
  }, [messageId]);

  const togglePlay = useCallback(
    async (e) => {
      e.stopPropagation();
      const audio = audioRef.current;
      if (!audio) return;

      triggerHaptic('light');
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
        registerStopped(messageId);
      } else {
        try {
          audio.playbackRate = playbackRate;
          registerPlaying({
            id: messageId,
            element: audio,
            type: 'voice_note',
            meta: { url, senderName },
          });
          await audio.play();
          setIsPlaying(true);
        } catch (err) {
          console.log('Voice ijro etishda xatolik:', err);
          setIsPlaying(false);
        }
      }
    },
    [isPlaying, messageId, playbackRate, url]
  );

  const cycleSpeed = useCallback((e) => {
    e.stopPropagation();
    triggerHaptic('light');
    setSpeedIdx((i) => (i + 1) % SPEED_STEPS.length);
  }, []);

  const handleWaveformClick = useCallback(
    (e) => {
      e.stopPropagation();
      const audio = audioRef.current;
      const total = audio?.duration || duration;
      if (!audio || !total) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      audio.currentTime = ratio * total;
      setCurrentTime(audio.currentTime);
    },
    [duration]
  );

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const displayTime = isPlaying || currentTime > 0 ? currentTime : duration;

  return (
    <div className="w-[230px] sm:w-[270px] max-w-full min-w-0 flex items-center gap-2.5 py-0.5">
      <audio ref={audioRef} src={url} preload="metadata" />

      {/* Liquid Glass Play / Pause + Mic badge */}
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? "To'xtatish" : 'Ijro etish'}
          className={[
            'w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer',
            'transition-all duration-150 active:scale-90 backdrop-blur-md',
            isMe
              ? 'bg-white/22 hover:bg-white/32 border-white/35 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_4px_12px_-4px_rgba(0,0,0,0.28)]'
              : 'bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 border-[var(--accent)]/30 text-[var(--accent)] dark:text-[var(--accent-light)] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_4px_12px_-6px_rgba(15,23,42,0.18)]',
          ].join(' ')}
        >
          {isPlaying ? (
            <Pause size={17} fill="currentColor" />
          ) : (
            <Play size={17} fill="currentColor" className="ml-0.5" />
          )}
        </button>

        <span
          className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center shadow-sm border ${
            isMe
              ? 'bg-sky-600 border-white/40 text-white'
              : 'bg-neutral-800 dark:bg-neutral-900 border-white/25 text-white'
          }`}
          aria-hidden="true"
        >
          <Mic size={9} />
        </span>
      </div>

      {/* Waveform + vaqt + tezlik kapsulasi */}
      <div className="flex-1 flex flex-col gap-1 min-w-0">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Ovozli xabar vaqti"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={handleWaveformClick}
          className="cursor-pointer py-1 -my-0.5 w-full min-w-0 flex flex-col gap-1"
        >
          <Waveform progress={progress} isMe={isMe} messageId={messageId} />
          <div className={`relative w-full h-[3px] rounded-full overflow-hidden ${isMe ? 'bg-white/25' : 'bg-black/12 dark:bg-white/15'}`}>
            <div
              className={`h-full rounded-full transition-[width] duration-100 ${isMe ? 'bg-white' : 'bg-[var(--accent)] dark:bg-[var(--accent-light)]'}`}
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 min-w-0">
          <span
            className={`text-[11px] tabular-nums font-medium whitespace-nowrap ${
              isMe ? 'text-white/85' : 'text-neutral-600 dark:text-white/70'
            }`}
          >
            {isPlaying || currentTime > 0
              ? `${formatDuration(currentTime)} / ${formatDuration(duration)}`
              : formatDuration(duration)}
          </span>

          <button
            type="button"
            onClick={cycleSpeed}
            aria-label="Ijro tezligi"
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums border cursor-pointer transition-transform active:scale-90 ${
              isMe
                ? 'bg-white/20 hover:bg-white/30 border-white/25 text-white'
                : 'bg-black/6 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/16 border-black/8 dark:border-white/12 text-neutral-700 dark:text-white/85'
            }`}
          >
            {playbackRate}x
          </button>
        </div>
      </div>
    </div>
  );
});

VoicePlayer.displayName = 'VoicePlayer';

const VoiceNoteBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector((s) => s.auth.user);
  const isMe = message?.user_id === currentUser?.id;
  const senderName =
    [message?.profiles?.first_name, message?.profiles?.last_name].filter(Boolean).join(' ').trim() ||
    message?.profiles?.username ||
    'Ovozli xabar';

  return (
    <BaseBubble {...props}>
      <VoicePlayer
        url={message.file_url}
        duration={message.duration}
        isMe={isMe}
        messageId={message.id}
        senderName={senderName}
      />
    </BaseBubble>
  );
};

export default memo(VoiceNoteBubble);