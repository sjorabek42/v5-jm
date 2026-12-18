import { memo, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { MapPin, Navigation, ExternalLink } from 'lucide-react';
import BaseBubble from './BaseBubble';
import { selectUser } from '../../../redux/authSlice';
import { triggerHaptic } from '../../../utils/notificationManager';

const LocationBubble = (props) => {
  const { message } = props;
  const currentUser = useSelector(selectUser);
  const isMe = message?.user_id === currentUser?.id;

  const loc = message?.location || {};
  const hasCoords =
    typeof loc.lat === 'number' &&
    typeof loc.lng === 'number' &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng);

  const mapsUrl = hasCoords
    ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}`
    : loc.lat && loc.lng
      ? `https://www.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`
      : null;

  const handleOpenMap = useCallback(
    (e) => {
      e.stopPropagation();
      if (!mapsUrl) return;
      triggerHaptic('light');
      window.open(mapsUrl, '_blank', 'noopener,noreferrer');
    },
    [mapsUrl]
  );

  const coordsLabel = hasCoords
    ? `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`
    : null;

  return (
    <BaseBubble {...props} isMe={isMe}>
      <button
        type="button"
        onClick={handleOpenMap}
        disabled={!mapsUrl}
        aria-label={loc.label ? `${loc.label} — Xaritada ochish` : 'Joylashuvni xaritada ochish'}
        className="group flex flex-col w-full max-w-[260px] sm:max-w-[320px] min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer disabled:cursor-default select-none"
      >
        {/* Liquid Glass xarita preview */}
        <div className="relative w-full h-[136px] sm:h-[154px] rounded-[14px] overflow-hidden border border-white/25 dark:border-white/15 bg-gradient-to-br from-emerald-400/35 via-teal-500/25 to-sky-500/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
          {/* Xarita katak/nuqta to'ri */}
          <div
            className="absolute inset-0 opacity-30 dark:opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(255,255,255,0.9) 1px, transparent 1px)',
              backgroundSize: '14px 14px',
            }}
            aria-hidden="true"
          />

          {/* Shartli yo'l chiziqlari */}
          <svg
            className="absolute inset-0 w-full h-full opacity-35"
            viewBox="0 0 320 154"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M-10 112 C 70 92, 130 128, 210 66 S 290 38, 335 22"
              stroke="rgba(255,255,255,0.75)"
              strokeWidth="2.5"
              strokeDasharray="6 6"
            />
            <path
              d="M45 -10 L 165 165"
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1.5"
            />
          </svg>

          {/* Markaziy Liquid Glass Pin */}
          <div className="relative z-10 w-full h-full flex items-center justify-center">
            <div className="w-14 h-14 rounded-full bg-white/20 backdrop-blur-md border border-white/40 flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.22)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
              <div className="w-9 h-9 rounded-full bg-rose-500 flex items-center justify-center shadow-md ring-2 ring-white/80">
                <MapPin size={18} className="text-white" fill="white" />
              </div>
            </div>
          </div>

          {/* Yuqori o'ng burchak: koordinata kapsulasi */}
          {coordsLabel && (
            <span className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums text-white bg-black/35 backdrop-blur-md border border-white/25">
              {coordsLabel}
            </span>
          )}
        </div>

        {/* Manzil va Xaritada ochish */}
        <div className="flex items-center justify-between gap-2.5 pt-2.5 pb-0.5 px-0.5 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center border backdrop-blur-md ${
                isMe
                  ? 'bg-white/20 border-white/30 text-white'
                  : 'bg-[var(--accent)]/14 border-[var(--accent)]/25 text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              <Navigation size={14} />
            </span>

            <div className="min-w-0 flex flex-col">
              <span
                className={`text-[length:var(--msg-font-size)] font-semibold leading-snug truncate ${
                  isMe ? 'text-white' : 'text-neutral-900 dark:text-white'
                }`}
              >
                {loc.label || 'Joylashuv'}
              </span>
              <span
                className={`text-[11px] font-medium truncate ${
                  isMe ? 'text-white/75' : 'text-neutral-500 dark:text-white/60'
                }`}
              >
                {mapsUrl ? 'Xaritada ochish uchun bosing' : 'Koordinata mavjud emas'}
              </span>
            </div>
          </div>

          {mapsUrl && (
            <ExternalLink
              size={14}
              className={`shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                isMe ? 'text-white/80' : 'text-neutral-400 dark:text-white/50'
              }`}
            />
          )}
        </div>
      </button>
    </BaseBubble>
  );
};

export default memo(LocationBubble);