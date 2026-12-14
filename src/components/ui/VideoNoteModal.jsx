import React, { useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { m } from 'framer-motion';
import { SwitchCamera, X, Check } from 'lucide-react';
import { formatDuration } from '../../utils/formatters';

/**
 * TUZATILDI:
 * - z-index "1" edi (haqiqatan ham judayam past — header z-50, input z-99
 *   ostida "yashirinib" qolardi). Endi z-[9999] va document.body ga portal.
 * - Kamera almashtirish (Flip) tugmasi import qilingan edi-yu, hech qachon
 *   ko'rsatilmagan edi — endi ko'rinadi va ishlaydi.
 * - Endi aniq X (bekor qilish) va ✓ (to'xtatib jo'natish) tugmalari bor —
 *   avval faqat barmoqni tugmadan olib, o'ziga xos gesture bilan
 *   to'xtatiladigan edi, hech qanday ko'rinadigan tugma yo'q edi.
 */
const VideoNoteModal = ({ stream, isRecording, duration, onFlip, onStop, onCancel }) => {
  const videoRef = useRef(null);

  const isSelfie = useMemo(() => {
    if (!stream) return true;
    const track = stream.getVideoTracks()[0];
    const settings = track?.getSettings();
    return settings?.facingMode === 'user' || !settings?.facingMode;
  }, [stream]);

  useEffect(() => {
    let isMounted = true;
    const setupVideo = async () => {
      if (stream && videoRef.current && isMounted) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch (err) {
          console.error(err);
        }
      }
    };
    setupVideo();
    return () => {
      isMounted = false;
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [stream]);

  if (!isRecording) return null;

  return createPortal(
    <m.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-black/70 backdrop-blur-md pointer-events-auto"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="relative">
        <div className="relative w-[280px] h-[280px] sm:w-[320px] sm:h-[320px] rounded-full overflow-hidden border-[5px] border-[var(--accent)] shadow-[0_0_50px_rgba(10,132,255,0.4)] bg-[#1c1c1e]">
          {!stream && (
            <div className="absolute inset-0 flex items-center justify-center text-white/50 text-xs animate-pulse">
              Yuklanmoqda...
            </div>
          )}

          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            webkit-playsinline="true"
            className={`w-full h-full object-cover transition-transform duration-500 ${isSelfie ? 'scale-x-[-1]' : 'scale-x-1'}`}
          />

          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/50 backdrop-blur-xl px-3 py-1.5 rounded-full text-white font-bold text-[13px] tracking-wide shadow-lg flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
            {formatDuration(duration)}
          </div>

          {onFlip && (
            <button
              type="button"
              onClick={onFlip}
              className="absolute bottom-4 right-4 p-2.5 bg-black/50 backdrop-blur-xl rounded-full text-white active:scale-90 transition-transform"
            >
              <SwitchCamera size={18} />
            </button>
          )}
        </div>

        <p className="text-center text-white/70 text-[12.5px] mt-4 font-medium">
          To'xtatish uchun pastdagi tugmani bosing
        </p>

        <div className="flex items-center justify-center gap-6 mt-5">
          <button
            type="button"
            onClick={onCancel}
            className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-xl border border-white/20 flex items-center justify-center text-white active:scale-90 transition-transform"
          >
            <X size={24} />
          </button>
          <button
            type="button"
            onClick={onStop}
            className="w-14 h-14 rounded-full bg-[var(--accent)] flex items-center justify-center text-white shadow-[0_0_30px_rgba(10,132,255,0.5)] active:scale-90 transition-transform"
          >
            <Check size={26} strokeWidth={3} />
          </button>
        </div>
      </div>
    </m.div>,
    document.body
  );
};

export default VideoNoteModal;
