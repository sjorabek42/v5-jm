import { memo, useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { m } from 'framer-motion';
import { Check, CheckCheck } from 'lucide-react';
import { selectUser } from '../../../redux/authSlice';
import { formatMessageTime } from '../../../utils/formatters';
import { triggerHaptic } from '../../../utils/notificationManager';

const IMAGE_STICKER_RE = /^(https?:\/\/|\/|\.\/|\.\.\/).+\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i;

const StickerBubble = (props) => {
  const { message, isOwn: isOwnProp, onUserClick } = props;
  const currentUser = useSelector(selectUser);
  const [imgError, setImgError] = useState(false);

  const isOwn = isOwnProp ?? (message?.user_id && currentUser?.id === message.user_id);
  const rawSticker = message?.sticker_id || message?.content || '🙂';
  const isImageSticker = useMemo(
    () => typeof rawSticker === 'string' && IMAGE_STICKER_RE.test(rawSticker.trim()) && !imgError,
    [rawSticker, imgError]
  );

  const timeText = message?.created_at ? formatMessageTime(message.created_at) : '';
  const isRead = Boolean(message?.reads?.length > 0);

  return (
    <div
      className={`flex items-end gap-2 px-2 sm:px-3 py-1 w-full max-w-full min-w-0 ${
        isOwn ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      <div
        className={`group relative flex flex-col min-w-0 max-w-[min(62vw,220px)] sm:max-w-[200px] lg:max-w-[220px] ${
          isOwn ? 'items-end' : 'items-start'
        }`}
      >
        <m.div
          initial={{ scale: 0.45, opacity: 0, y: 8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          whileHover={{ scale: 1.05, y: -2 }}
          whileTap={{ scale: 0.92 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          onClick={() => {
            triggerHaptic('light');
            onUserClick?.();
          }}
          className="relative flex items-center justify-center p-2 sm:p-2.5 rounded-[26px] cursor-pointer select-none"
          style={{
            WebkitUserSelect: 'none',
            userSelect: 'none',
            WebkitTouchCallout: 'none',
          }}
        >
          {/* Liquid Glass orqa prizma halo */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 rounded-[24px] opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-white/35 dark:bg-white/10 backdrop-blur-md border border-white/40 dark:border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_12px_28px_-12px_rgba(15,23,42,0.28)]"
          />

          {isImageSticker ? (
            <img
              src={rawSticker.trim()}
              alt="Sticker"
              loading="lazy"
              draggable="false"
              onError={() => setImgError(true)}
              className="relative z-10 w-[clamp(96px,26vw,168px)] h-[clamp(96px,26vw,168px)] object-contain drop-shadow-[0_10px_18px_rgba(15,23,42,0.22)] dark:drop-shadow-[0_12px_22px_rgba(0,0,0,0.55)]"
            />
          ) : (
            <span
              className="relative z-10 block leading-none text-center drop-shadow-[0_10px_16px_rgba(15,23,42,0.2)] dark:drop-shadow-[0_12px_20px_rgba(0,0,0,0.55)]"
              style={{ fontSize: 'clamp(68px, 14vw, 114px)' }}
            >
              {rawSticker}
            </span>
          )}
        </m.div>

        {timeText && (
          <div
            className={`mt-0.5 px-2 py-0.5 rounded-full inline-flex items-center gap-1 text-[10.5px] font-medium tabular-nums select-none bg-black/5 dark:bg-white/10 backdrop-blur-md border border-black/5 dark:border-white/10 text-neutral-600 dark:text-white/65 ${
              isOwn ? 'self-end' : 'self-start'
            }`}
          >
            <span>{timeText}</span>
            {isOwn && (
              isRead ? (
                <CheckCheck size={13} className="text-[var(--accent)] dark:text-[var(--accent-light)] shrink-0" />
              ) : (
                <Check size={13} className="shrink-0 opacity-75" />
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default memo(StickerBubble);