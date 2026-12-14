import React, { useRef, useEffect, useState, memo, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { MicOff, VideoOff, Phone, Volume2 } from 'lucide-react';
import { useCallStateHooks } from '@stream-io/video-react-sdk';
import Avatar from '../ui/Avatar';

// GetStream'ning ichki TrackType enum'i (@stream-io/video-client) paketning
// ochiq (public) export ro'yxatida YO'Q — faqat ichki namespace orqali
// ishlatiladi. Qiymatlari protobuf-generatsiya qilingan, barqaror va
// hujjatlashtirilgan: AUDIO=1, VIDEO=2 (SCREEN_SHARE=3, ushbu komponentda
// ishlatilmaydi). Shuning uchun mavjud bo'lmagan importga bog'lanish
// o'rniga shu barqaror qiymatlar to'g'ridan-to'g'ri ishlatiladi.
const TRACK_TYPE_AUDIO = 1;
const TRACK_TYPE_VIDEO = 2;

// 🎥 NATIVE VIDEO PLAYER — GetStream allaqachon MediaStream tayyorlab beradi,
// bizga faqat <video>'ga bog'lash qoladi (avvalgidek).
const VideoPlayer = memo(({ stream, isVideoOn }) => {
  const videoRef = useRef(null);

  useEffect(() => {
    const videoNode = videoRef.current;
    if (!videoNode) return;
    if (stream && videoNode.srcObject !== stream) {
      videoNode.srcObject = stream;
      videoNode.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-neutral-900 select-none">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`w-full h-full object-cover transition-opacity duration-500 transform-gpu ${
          isVideoOn ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
        }`}
      />
      <AnimatePresence>
        {!isVideoOn && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 flex items-center justify-center bg-neutral-100 dark:bg-[#151518] border border-neutral-200/50 dark:border-white/5 transform-gpu"
          >
            <VideoOff size={32} className="text-neutral-400 dark:text-neutral-600" />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});
VideoPlayer.displayName = 'VideoPlayer';

// 👤 ISHTIROKCHI KARTASI — GetStream StreamVideoParticipant obyektidan
// to'g'ridan-to'g'ri o'qiydi. isSpeaking server tomonida hisoblanadi
// (SFU) — mijoz tomonida Web Audio orqali qo'lda tahlil qilish shart emas,
// bu ham tozaroq, ham arzonroq (kamroq CPU).
const ParticipantCard = memo(({ participant, isFocused, onClick }) => {
  const isVideoOn = participant.publishedTracks?.includes(TRACK_TYPE_VIDEO);
  const isAudioOn = participant.publishedTracks?.includes(TRACK_TYPE_AUDIO);
  const isSpeaking = participant.isSpeaking;
  const name = participant.name || participant.userId || 'Foydalanuvchi';

  return (
    <m.div
      layout
      transition={{ duration: 0.3, ease: [0.25, 1, 0.5, 1] }}
      onClick={onClick}
      className={`relative overflow-hidden rounded-[24px] cursor-pointer border select-none group transition-all duration-300 transform-gpu ${
        isFocused
          ? 'w-full h-[55vh] sm:h-[65vh] rounded-[32px] z-30 shadow-2xl shadow-black/40'
          : 'w-[140px] h-[190px] sm:w-[200px] sm:h-[260px] aspect-[3/4] hover:scale-[1.02] shadow-md'
      } ${
        isSpeaking
          ? 'border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.3)] ring-2 ring-emerald-500/50'
          : 'border-neutral-200/80 dark:border-white/10 hover:border-neutral-300 dark:hover:border-white/20'
      }`}
    >
      <VideoPlayer stream={participant.videoStream} isVideoOn={isVideoOn} />

      <AnimatePresence>
        {!isVideoOn && (
          <m.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
          >
            <div className="relative flex items-center justify-center">
              {isSpeaking && (
                <m.span
                  animate={{ scale: [1, 1.3, 1], opacity: [0.6, 0, 0.6] }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute inset-0 rounded-full bg-emerald-500/40 blur-md transform-gpu"
                />
              )}
              <Avatar
                src={participant.image}
                firstName={name}
                size={isFocused ? 'xl' : 'lg'}
                isRound
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-xl z-20 border border-white/10 shadow-sm transition-colors group-hover:bg-black/60">
        <div className="flex items-center gap-1.5 min-w-0">
          {isSpeaking && <Volume2 size={13} className="text-emerald-400 shrink-0 animate-pulse" />}
          <span className={`font-medium text-white truncate transition-all ${isFocused ? 'text-sm' : 'text-xs'}`}>
            {name}
          </span>
        </div>

        <AnimatePresence>
          {!isAudioOn && (
            <m.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              className="bg-red-500/20 p-1 rounded-md border border-red-500/30 shrink-0"
            >
              <MicOff size={12} className="text-red-400" />
            </m.div>
          )}
        </AnimatePresence>
      </div>

      {isSpeaking && (
        <div className="absolute top-2.5 right-2.5 flex items-end gap-[2px] z-20 h-3.5 bg-black/40 backdrop-blur-md px-2 py-1 rounded-full border border-white/10">
          <span className="w-[2px] bg-emerald-400 rounded-full animate-pulse h-1.5" />
          <span className="w-[2px] bg-emerald-400 rounded-full animate-pulse h-3 delay-75" />
          <span className="w-[2px] bg-emerald-400 rounded-full animate-pulse h-2 delay-150" />
        </div>
      )}
    </m.div>
  );
});
ParticipantCard.displayName = 'ParticipantCard';

// 📱 ISHTIROKCHILAR GRID KOMPONENTI (faqat SUHBATDOSHLAR — o'zim PIP'da alohida ko'rinaman)
const ParticipantGrid = memo(() => {
  const { useRemoteParticipants } = useCallStateHooks();
  const otherParticipants = useRemoteParticipants();
  const [focusedId, setFocusedId] = useState(null);

  const handleFocusClick = useCallback((sessionId) => {
    setFocusedId((prev) => (prev === sessionId ? null : sessionId));
  }, []);

  if (!otherParticipants || otherParticipants.length === 0) {
    return (
      <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center text-neutral-500 dark:text-neutral-400 gap-3 select-none">
        <m.div
          animate={{ scale: [1, 1.06, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          className="w-16 h-16 rounded-full bg-neutral-200/60 dark:bg-white/5 flex items-center justify-center border border-neutral-300/50 dark:border-white/10 shadow-inner"
        >
          <Phone size={24} className="text-neutral-400 dark:text-neutral-500" />
        </m.div>
        <p className="font-medium text-xs tracking-wide">Suhbatdosh kutilmoqda...</p>
      </div>
    );
  }

  const focusedParticipant = otherParticipants.find((p) => p.sessionId === focusedId);
  const regularParticipants = otherParticipants.filter((p) => p.sessionId !== focusedId);

  return (
    <m.div layout className="w-full h-full p-3 sm:p-6 flex flex-col justify-between overflow-y-auto custom-scrollbar gap-4">
      <AnimatePresence mode="popLayout">
        {focusedId && focusedParticipant ? (
          <div className="w-full h-full flex flex-col gap-4">
            <div className="flex-1 flex justify-center items-center min-h-0">
              <ParticipantCard
                participant={focusedParticipant}
                isFocused
                onClick={() => handleFocusClick(focusedParticipant.sessionId)}
              />
            </div>
            {regularParticipants.length > 0 && (
              <m.div layout className="flex items-center gap-3 overflow-x-auto py-2 px-1 max-w-full custom-scrollbar justify-start sm:justify-center transform-gpu shrink-0">
                {regularParticipants.map((p) => (
                  <ParticipantCard
                    key={p.sessionId}
                    participant={p}
                    isFocused={false}
                    onClick={() => handleFocusClick(p.sessionId)}
                  />
                ))}
              </m.div>
            )}
          </div>
        ) : (
          <m.div layout className="w-full h-full flex flex-wrap justify-center content-center items-center gap-3 sm:gap-4 transform-gpu">
            {otherParticipants.map((p) => (
              <ParticipantCard
                key={p.sessionId}
                participant={p}
                isFocused={false}
                onClick={() => handleFocusClick(p.sessionId)}
              />
            ))}
          </m.div>
        )}
      </AnimatePresence>
    </m.div>
  );
});
ParticipantGrid.displayName = 'ParticipantGrid';

export default ParticipantGrid;
