import { useState, memo } from 'react';
import { useSelector } from 'react-redux';
import { Maximize2, ImageOff } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { FormattedRichText } from './TextBubble';
import MediaViewerModal from '../../ui/MediaViewerModal';
import { selectUser } from '../../../redux/authSlice';

const ImageBubble = (props) => {
  const { message, groupSettings, onMentionClick, onHashtagClick } = props;
  const currentUser = useSelector(selectUser);
  const isMe = message?.user_id === currentUser?.id;
  const [showViewer, setShowViewer] = useState(false);
  const [imgError, setImgError] = useState(false);

  const canDownload = groupSettings?.allow_download_media !== false;

  return (
    <>
      <BaseBubble {...props}>
        <div
          className="relative flex flex-col w-[min(80vw,350px)] sm:w-[370px] lg:w-[410px] max-w-full min-w-0 cursor-pointer group select-none"
          onClick={() => !imgError && setShowViewer(true)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Rasm konteyneri */}
          <div className="relative flex items-center justify-center w-full min-h-[160px] max-h-[420px] sm:max-h-[480px] rounded-[15px] overflow-hidden bg-black/5 dark:bg-white/5 border border-black/8 dark:border-white/10">
            {imgError ? (
              <div className="w-full h-[180px] flex flex-col items-center justify-center gap-1.5 text-neutral-500 dark:text-white/45">
                <ImageOff size={22} className="opacity-70" />
                <span className="text-[12px] font-medium">Rasm yuklanmadi</span>
              </div>
            ) : (
              <>
                <img
                  src={message.file_url}
                  alt={message.content || 'Chat image'}
                  className="w-full h-auto max-h-[420px] sm:max-h-[480px] object-cover block pointer-events-none transition-transform duration-300 group-hover:scale-[1.02]"
                  loading="lazy"
                  draggable="false"
                  onError={() => setImgError(true)}
                />
                {/* Hover paytida Liquid Glass ko'rish kapsulasi */}
                <div className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-lg">
                    <Maximize2 size={20} strokeWidth={2.2} />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Caption (izoh) — Telegram uslubida chiroyli va to'liq rich text */}
          {message.content && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`lg-msg-text pt-2.5 px-1 text-[length:var(--msg-font-size)] leading-[1.5] font-normal min-w-0 max-w-full cursor-text select-text ${
                isMe ? 'text-white/95' : 'text-neutral-900 dark:text-white/95'
              }`}
            >
              <FormattedRichText
                text={message.content}
                onMentionClick={onMentionClick}
                onHashtagClick={onHashtagClick}
                isOwn={isMe}
              />
            </div>
          )}
        </div>
      </BaseBubble>

      <MediaViewerModal
        isOpen={showViewer}
        onClose={() => setShowViewer(false)}
        type="image"
        url={message.file_url}
        fileName={message.file_name || 'image.jpg'}
        mimeType={message.mime_type}
        canDownload={canDownload}
        caption={message.content}
      />
    </>
  );
};

export default memo(ImageBubble);