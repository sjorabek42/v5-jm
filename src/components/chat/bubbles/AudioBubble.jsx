import { useRef, useEffect, useState, useCallback, memo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Play, Pause, Music } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { formatDuration, formatFileSize } from '../../../utils/formatters';
import { triggerHaptic } from '../../../utils/notificationManager';
import {
  setTrack,
  togglePlayPause,
  updateProgress,
  setDuration,
  selectAudio,
} from '../../../redux/audioSlice';

const AudioPlayer = memo(({
  url,
  fileName,
  fileSize,
  initialDuration,
  isMe,
  messageId,
  senderName,
  groupId,
}) => {
  const dispatch = useDispatch();
  const audioState = useSelector(selectAudio);
  const audioRef = useRef(null);
  const [localDuration, setLocalDuration] = useState(initialDuration || 0);

  const isCurrent =
    audioState.currentTrack?.id === messageId ||
    audioState.currentTrack?.messageId === messageId;
  const isPlaying = isCurrent && audioState.isPlaying;
  const currentTime = isCurrent ? audioState.currentTime : 0;
  const duration = isCurrent && audioState.duration > 0 ? audioState.duration : localDuration;

  // Redux state o'zgarganda HTML audio elementini boshqarish
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isCurrent) {
      if (audio.paused && audioState.isPlaying) {
        audio.play().catch((err) => console.log('Audio ijro etishda xatolik:', err));
      } else if (!audio.paused && !audioState.isPlaying) {
        audio.pause();
      }
    } else if (!audio.paused || audio.currentTime !== 0) {
      audio.pause();
      audio.currentTime = 0;
    }
  }, [isCurrent, audioState.isPlaying]);

  const handleLoadedMetadata = useCallback(() => {
    const dur = audioRef.current?.duration || 0;
    if (dur > 0) {
      setLocalDuration(dur);
      if (isCurrent) dispatch(setDuration(dur));
    }
  }, [dispatch, isCurrent]);

  const handleTimeUpdate = useCallback(() => {
    if (audioRef.current && isCurrent) {
      dispatch(updateProgress(audioRef.current.currentTime));
    }
  }, [dispatch, isCurrent]);

  const handleEnded = useCallback(() => {
    if (isCurrent) {
      dispatch(updateProgress(0));
      dispatch(togglePlayPause());
    }
  }, [dispatch, isCurrent]);

  const togglePlay = useCallback(
    (e) => {
      e.stopPropagation();
      triggerHaptic('light');
      if (isCurrent) {
        dispatch(togglePlayPause());
      } else {
        dispatch(
          setTrack({
            id: messageId,
            messageId,
            url,
            title: fileName || 'Audio xabar',
            senderName: senderName || 'Foydalanuvchi',
            groupId,
          })
        );
      }
    },
    [dispatch, isCurrent, messageId, url, fileName, senderName, groupId]
  );

  const handleSeek = useCallback(
    (e) => {
      e.stopPropagation();
      const audio = audioRef.current;
      const currentDuration = audio?.duration || duration;
      if (!audio || !currentDuration) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const newTime = ratio * currentDuration;

      audio.currentTime = newTime;
      dispatch(updateProgress(newTime));
    },
    [dispatch, duration]
  );

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="w-[230px] sm:w-[270px] max-w-full min-w-0 flex flex-col gap-1.5 py-0.5">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
      />

      <div className="flex items-center gap-2.5 min-w-0">
        {/* Liquid Glass Play / Pause tugmasi */}
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? "To'xtatish" : 'Ijro etish'}
          className={[
            'w-10 h-10 rounded-full shrink-0 flex items-center justify-center border cursor-pointer',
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

        <div className="flex-1 flex flex-col gap-1 min-w-0">
          {/* Keng hit-area ga ega silliq progress bar */}
          <div
            role="slider"
            tabIndex={0}
            aria-label="Audio vaqti"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={handleSeek}
            className="relative py-2 -my-1.5 cursor-pointer flex items-center"
          >
            <div
              className={`relative w-full h-1.5 rounded-full overflow-hidden ${
                isMe ? 'bg-white/25' : 'bg-black/10 dark:bg-white/15'
              }`}
            >
              <div
                className={`absolute left-0 top-0 h-full rounded-full transition-[width] duration-100 ${
                  isMe ? 'bg-white' : 'bg-[var(--accent)] dark:bg-[var(--accent-light)]'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 min-w-0">
            <span
              className={`text-[11px] font-medium tabular-nums whitespace-nowrap ${
                isMe ? 'text-white/80' : 'text-neutral-500 dark:text-white/60'
              }`}
            >
              {formatDuration(isCurrent && (isPlaying || currentTime > 0) ? currentTime : duration)}
            </span>
            {fileSize && (
              <span
                className={`text-[11px] tabular-nums whitespace-nowrap truncate ${
                  isMe ? 'text-white/60' : 'text-neutral-400 dark:text-white/45'
                }`}
              >
                {formatFileSize(fileSize)}
              </span>
            )}
          </div>
        </div>

        <Music
          size={15}
          className={`shrink-0 ${isPlaying ? 'animate-pulse' : ''} ${
            isMe ? 'text-white/55' : 'text-neutral-400 dark:text-white/40'
          }`}
        />
      </div>

      {fileName && (
        <p
          className={`text-[11.5px] font-medium truncate leading-snug ${
            isMe ? 'text-white/75' : 'text-neutral-600 dark:text-white/65'
          }`}
        >
          {fileName}
        </p>
      )}
    </div>
  );
});

AudioPlayer.displayName = 'AudioPlayer';

const AudioBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector((s) => s.auth.user);
  const isMe = message?.user_id === currentUser?.id;
  const groupId = message?.group_id;
  const senderName =
    [message?.profiles?.first_name, message?.profiles?.last_name]
      .filter(Boolean)
      .join(' ')
      .trim() || 'Foydalanuvchi';

  return (
    <BaseBubble {...props}>
      <AudioPlayer
        url={message.file_url}
        fileName={message.file_name}
        fileSize={message.file_size}
        initialDuration={message.duration}
        isMe={isMe}
        messageId={message.id}
        senderName={senderName}
        groupId={groupId}
      />
    </BaseBubble>
  );
};

export default memo(AudioBubble);