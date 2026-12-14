import { useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Play, Pause, Music } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { formatDuration, formatFileSize } from '../../../utils/formatters';
import { 
  setTrack, 
  togglePlayPause, 
  updateProgress, 
  setDuration,
  selectAudio 
} from '../../../redux/audioSlice';

const AudioPlayer = ({ url, fileName, fileSize, isMe, messageId, senderName,groupId }) => {
  const dispatch = useDispatch();
  const audioState = useSelector(selectAudio);
  const audioRef = useRef(null);

  // Ushbu xabar hozirgi o'ynalayotgan trek ekanligini tekshiramiz
  const isCurrent = audioState.currentTrack?.id === messageId || audioState.currentTrack?.messageId === messageId;
  const isPlaying = isCurrent && audioState.isPlaying;
  const currentTime = isCurrent ? audioState.currentTime : 0;
  const duration = isCurrent ? audioState.duration : 0;

  // Redux state o'zgarganda HTML audio elementini boshqarish
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isCurrent) {
      if (audio.paused && audioState.isPlaying) {
        audio.play().catch((err) => console.log("Audio ijro etishda xatolik:", err));
      } else if (!audio.paused && !audioState.isPlaying) {
        audio.pause();
      }
    } else {
      audio.pause();
      audio.currentTime = 0;
    }
  }, [isCurrent, audioState.isPlaying]);

  // Audio metadata yuklanganda davomiyligini Redux-ga yuborish
  const handleLoadedMetadata = () => {
    if (audioRef.current && isCurrent) {
      dispatch(setDuration(audioRef.current.duration || 0));
    }
  };

  // Vaqt yangilanganda
  const handleTimeUpdate = () => {
    if (audioRef.current && isCurrent) {
      dispatch(updateProgress(audioRef.current.currentTime));
    }
  };

  // Audio tugaganda
  const handleEnded = () => {
    if (isCurrent) {
      dispatch(updateProgress(0));
      dispatch(togglePlayPause());
    }
  };

  // Play / Pause tugmasi bosilganda
  const togglePlay = () => {
    if (isCurrent) {
      dispatch(togglePlayPause());
    } else {
      dispatch(setTrack({
        id: messageId,
        messageId,
        url,
        title: fileName || 'Audio xabar',
        senderName: senderName || 'Foydalanuvchi',
        groupId,
      }));
    }
  };

  // Progress bar bo'ylab bosilganda (Seek)
  const handleSeek = (e) => {
    const audio = audioRef.current;
    const currentDuration = audio?.duration || duration;
    if (!audio || !currentDuration) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const newTime = ratio * currentDuration;

    audio.currentTime = newTime;
    dispatch(updateProgress(newTime));
  };

  const audioDuration = audioRef.current?.duration || duration || 0;
  const progress = audioDuration > 0 ? (currentTime / audioDuration) * 100 : 0;

  return (
    <div className="px-3 pt-2.5 pb-0 flex flex-col gap-2 min-w-[220px]">

      <div className="flex items-center gap-3">
        <button
          onClick={togglePlay}
          className={[
            'w-9 h-9 rounded-full shrink-0 flex items-center justify-center',
            'transition-all duration-150 active:scale-90',
            isMe ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-[var(--accent)]/20 hover:bg-[var(--accent)]/30 text-[var(--accent)]',
          ].join(' ')}
        >
          {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
        </button>

        <div className="flex-1 flex flex-col gap-1.5 min-w-0">
          <div
            className="relative h-1.5 rounded-full overflow-hidden cursor-pointer"
            style={{ background: isMe ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)' }}
            onClick={handleSeek}
          >
            <div
              className={['absolute left-0 top-0 h-full rounded-full transition-all duration-100', isMe ? 'bg-white' : 'bg-[var(--accent-light)]'].join(' ')}
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className={`text-[11px] tabular-nums ${isMe ? 'text-white/60' : 'text-slate-500'}`}>
              {formatDuration(isCurrent && (isPlaying || currentTime > 0) ? currentTime : (audioRef.current?.duration || 0))}
            </span>
            {fileSize && <span className={`text-[11px] ${isMe ? 'text-white/40' : 'text-slate-600'}`}>{formatFileSize(fileSize)}</span>}
          </div>
        </div>

        <Music size={14} className={isMe ? 'text-white/40' : 'text-slate-600'} />
      </div>

      {fileName && <p className={`text-[11px] truncate ${isMe ? 'text-white/50' : 'text-slate-500'}`}>{fileName}</p>}
    </div>
  );
};

const AudioBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector((s) => s.auth.user);
  const isMe = message?.user_id === currentUser?.id;
  const groupId = message?.group_id;
  const senderName = message?.profiles?.first_name+" "+message?.profiles?.last_name || 'Foydalanuvchi';

  return (
    <BaseBubble {...props}>
      <AudioPlayer
        url={message.file_url}
        fileName={message.file_name}
        fileSize={message.file_size}
        duration={message.duration}
        isMe={isMe}
        messageId={message.id}
        senderName={senderName}
        groupId={groupId}
      />
    </BaseBubble>
  );
};

export default AudioBubble;