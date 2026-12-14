import React, { useState, useRef } from 'react';
import { m } from 'framer-motion';
import { Gift, PartyPopper, Volume2, VolumeX } from 'lucide-react';

/**
 * BirthdayVideoBubble — Bugun kimningdir tug'ilgan kuni ekanligini bildiruvchi,
 * kartani to'liq qoplaydigan video, porloq effekt va ovoz tugmasiga ega bubble.
 */
const BirthdayVideoBubble = ({ message, videoSrc }) => {
  const [isMuted, setIsMuted] = useState(false);
  const videoRef = useRef(null);

  // message.content dan ism-familiyani olamiz
  const personName = typeof message === 'string'
    ? message
    : message?.content || "Foydalanuvchi";

  // Video URL manbasini aniqlash
  const mediaUrl = videoSrc || message?.media_url || message?.file_url || message?.video_url || message?.url;

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  return (
    <m.div
      initial={{ opacity: 0, scale: 0.88, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      className="flex flex-col items-center justify-center py-2 my-2 w-full select-none clear-both"
    >
      <div className="relative group flex flex-col items-center max-w-[290px] sm:max-w-[330px] w-full">
        {/* Orqadagi bayramona porlash (Glow Effect) */}
        <div className="absolute -inset-1 rounded-[30px] bg-gradient-to-r from-amber-400 via-pink-500 to-purple-600 blur-lg opacity-80 animate-pulse pointer-events-none" />

        {/* Bubble Asosiy Konteyneri */}
        <div className="relative flex flex-col items-center bg-white/90 dark:bg-neutral-900/90 backdrop-blur-xl border border-amber-400/50 dark:border-amber-500/40 p-3 rounded-[26px] shadow-2xl overflow-hidden w-full text-center">
          
          {/* Yuqori qismdagi nishon (Badge) */}
          <div className="flex items-center gap-1.5 px-3 py-1 mb-2 rounded-full bg-amber-500/10 dark:bg-amber-400/15 border border-amber-400/40 text-amber-600 dark:text-amber-300 text-[11px] font-bold tracking-wide uppercase">
            <Gift size={12} />
            <span>Bugun tug'ilgan kun!</span>
            <PartyPopper size={12} />
          </div>

          {/* Sarlavha - Ism familiya */}
          <div className="mb-2.5 px-1">
            <h3 className="text-sm sm:text-base font-extrabold bg-gradient-to-r from-amber-500 via-pink-500 to-purple-500 bg-clip-text text-transparent leading-snug">
              🎉 Bugun {personName}ning tug'ilgan kuni! 🎂
            </h3>
          </div>

          {/* Kartani to'liq qoplab turadigan Video Konteyneri */}
          {mediaUrl && (
            <div className="relative w-full rounded-2xl overflow-hidden border border-amber-400/50 shadow-md bg-neutral-950 flex items-center justify-center">
              <video
                ref={videoRef}
                src={mediaUrl}
                autoPlay
                loop
                playsInline
                className="w-full h-auto max-h-[440px] object-cover rounded-2xl block"
              />

              {/* Ovozni yoqish/o'chirish tugmasi */}
              <button
                onClick={toggleMute}
                className="absolute bottom-3 right-3 p-2 rounded-full bg-black/60 backdrop-blur-md text-white hover:bg-black/80 transition-transform active:scale-95 shadow-lg border border-white/20 z-10"
                title={isMuted ? "Ovozni yoqish" : "Ovozni o'chirish"}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} className="text-amber-400" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </m.div>
  );
};

export default BirthdayVideoBubble;
