// ==========================================
// VideoBubble.jsx — Kattaroq, toza autoplay + MediaViewerModal
// ==========================================

import { useState, useRef, useEffect, useCallback, memo } from 'react';
import { Volume2, VolumeX, Maximize2 } from 'lucide-react';
import { useSelector } from 'react-redux';
import BaseBubble from './BaseBubble';
import { FormattedRichText } from './TextBubble';
import MediaViewerModal from '../../ui/MediaViewerModal';
import { formatDuration } from '../../../utils/formatters';
import { triggerHaptic } from '../../../utils/notificationManager';
import { selectUser } from '../../../redux/authSlice';

const VideoPreviewCard = memo(({ url, fileName, duration: msgDuration, canDownload, caption, isMe, onMentionClick, onHashtagClick }) => {
  const videoRef = useRef(null);
  const [isMuted, setIsMuted] = useState(true);
  const [duration, setDuration] = useState(msgDuration || 0);
  const [showViewer, setShowViewer] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const onMeta = () => {
      if (video.duration && Number.isFinite(video.duration)) {
        setDuration(video.duration);
      }
    };

    video.addEventListener('loadedmetadata', onMeta);
    video.play().catch(() => {});

    return () => {
      video.removeEventListener('loadedmetadata', onMeta);
    };
  }, [url]);

  const openViewer = useCallback(() => {
    triggerHaptic('light');
    videoRef.current?.pause();
    setShowViewer(true);
  }, []);

  const handleCloseViewer = useCallback(() => {
    setShowViewer(false);
    videoRef.current?.play().catch(() => {});
  }, []);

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

  return (
    <div className="flex flex-col w-[min(82vw,360px)] sm:w-[390px] lg:w-[430px] max-w-full min-w-0 select-none">
      <div
        role="button"
        tabIndex={0}
        aria-label="Videoni playerda ochish"
        onClick={openViewer}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openViewer();
          }
        }}
        className="group relative w-full overflow-hidden rounded-[16px] bg-black/95 cursor-pointer border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_12px_30px_-12px_rgba(0,0,0,0.45)]"
      >
        <video
          ref={videoRef}
          src={url}
          autoPlay
          muted={isMuted}
          loop
          playsInline
          preload="metadata"
          className="w-full h-auto max-h-[440px] sm:max-h-[500px] object-cover block transition-transform duration-300 group-hover:scale-[1.015]"
        />

        {/* Yengil Liquid Glass yorug'lik qirrasi */}
        <div
          className="pointer-events-none absolute inset-0 rounded-[16px] ring-1 ring-inset ring-white/15"
          aria-hidden="true"
        />

        {/* Pastki burchak: davomiylik + ovoz kapsulasi (faqat o'zimizning playerda to'liq boshqaruv) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 bg-gradient-to-t from-black/65 via-black/15 to-transparent">
          {duration > 0 ? (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold text-white/95 tabular-nums bg-black/45 backdrop-blur-md border border-white/20">
              {formatDuration(duration)}
            </span>
          ) : (
            <span />
          )}

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Ovozni yoqish' : "Ovozni o'chirish"}
              className="w-8 h-8 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/25 flex items-center justify-center text-white cursor-pointer transition-all active:scale-90 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]"
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>

            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-white/20 group-hover:bg-white/30 backdrop-blur-md border border-white/30 flex items-center justify-center text-white transition-all group-hover:scale-105 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]"
            >
              <Maximize2 size={14} />
            </span>
          </div>
        </div>
      </div>

      {caption && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`lg-msg-text pt-2.5 px-1 text-[length:var(--msg-font-size)] leading-[1.5] font-normal min-w-0 max-w-full cursor-text select-text ${
            isMe ? 'text-white/95' : 'text-neutral-900 dark:text-white/95'
          }`}
        >
          <FormattedRichText
            text={caption}
            onMentionClick={onMentionClick}
            onHashtagClick={onHashtagClick}
            isOwn={isMe}
          />
        </div>
      )}

      <MediaViewerModal
        isOpen={showViewer}
        onClose={handleCloseViewer}
        type="video"
        url={url}
        fileName={fileName || 'video.mp4'}
        canDownload={canDownload}
        caption={caption}
      />
    </div>
  );
});

VideoPreviewCard.displayName = 'VideoPreviewCard';

const VideoBubble = (props) => {
  const { message, groupSettings, onMentionClick, onHashtagClick } = props;
  const currentUser = useSelector(selectUser);
  const isMe = message?.user_id === currentUser?.id;
  const canDownload = groupSettings?.allow_download_media !== false;

  return (
    <BaseBubble {...props} isMe={isMe}>
      <VideoPreviewCard
        url={message.file_url}
        fileName={message.file_name}
        duration={message.duration}
        canDownload={canDownload}
        caption={message.content}
        isMe={isMe}
        onMentionClick={onMentionClick}
        onHashtagClick={onHashtagClick}
      />
    </BaseBubble>
  );
};

export default memo(VideoBubble);