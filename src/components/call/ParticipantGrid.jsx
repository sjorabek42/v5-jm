import React, { useState, useMemo, memo, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { MicOff, Phone, Volume2, Maximize2, Minimize2, MonitorUp } from 'lucide-react';
import {
  useCallStateHooks,
  ParticipantView,
  hasVideo,
  hasAudio,
  hasScreenShare,
} from '@stream-io/video-react-sdk';
import Avatar from '../ui/Avatar';

const ParticipantCard = memo(({ participant, isLocal, trackType = 'videoTrack', isFocused, onClick }) => {
  const isScreen = trackType === 'screenShareTrack';
  const isVideoOn = isScreen ? true : hasVideo(participant);
  const isAudioOn = hasAudio(participant);
  const isSpeaking = !isScreen && participant.isSpeaking;
  const name = participant.name || participant.userId || 'Foydalanuvchi';

  return (
    <m.div
      layout
      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
      onClick={onClick}
      className={`relative overflow-hidden rounded-[22px] cursor-pointer border select-none group transition-all duration-200 transform-gpu ${
        isScreen ? 'bg-black' : 'bg-neutral-900'
      } ${
        isFocused
          ? 'w-full h-[54vh] sm:h-[64vh] rounded-[28px] z-30 shadow-2xl shadow-black/50'
          : 'w-full aspect-[3/4] min-h-[150px] max-h-[260px] hover:scale-[1.015] shadow-md'
      } ${
        isSpeaking
          ? 'border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.3)] ring-2 ring-emerald-500/50'
          : isScreen
            ? 'border-sky-400/60 hover:border-sky-400'
            : 'border-white/15 hover:border-white/30'
      }`}
    >
      {isVideoOn ? (
        <ParticipantView
          participant={participant}
          trackType={trackType}
          ParticipantViewUI={null}
          className={`w-full h-full [&_video]:w-full [&_video]:h-full ${
            isScreen ? '[&_video]:object-contain bg-black' : '[&_video]:object-cover'
          } ${isLocal && !isScreen ? '[&_video]:scale-x-[-1]' : ''}`}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[#181a20] pointer-events-none">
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
        </div>
      )}

      {/* Kattalashtirish / Kichraytirish belgisi */}
      <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5">
        <div className="opacity-0 group-hover:opacity-100 transition-opacity w-7 h-7 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-white">
          {isFocused ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </div>
        {isScreen && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/85 text-white text-[10px] font-bold shadow-sm">
            <MonitorUp size={11} /> Ekran
          </span>
        )}
      </div>

      {/* Pastki ism va mikrofon holati */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between bg-black/45 backdrop-blur-md px-3 py-1.5 rounded-xl z-20 border border-white/12 shadow-sm">
        <div className="flex items-center gap-1.5 min-w-0">
          {isSpeaking && <Volume2 size={13} className="text-emerald-400 shrink-0 animate-pulse" />}
          <span className={`font-semibold text-white truncate ${isFocused ? 'text-sm' : 'text-xs'}`}>
            {isLocal ? `${name} (Siz)` : name}
            {isScreen ? ' · Ekran' : ''}
          </span>
        </div>

        {!isScreen && !isAudioOn && (
          <div className="bg-red-500/25 p-1 rounded-md border border-red-500/35 shrink-0">
            <MicOff size={12} className="text-red-400" />
          </div>
        )}
      </div>

      {isSpeaking && (
        <div className="absolute top-2.5 right-2.5 flex items-end gap-[2px] z-20 h-4 bg-black/45 backdrop-blur-md px-2 py-1 rounded-full border border-white/12">
          <span className="w-[2px] bg-emerald-400 rounded-full animate-pulse h-1.5" />
          <span className="w-[2px] bg-emerald-400 rounded-full animate-pulse h-3 delay-75" />
          <span className="w-[2px] bg-emerald-400 rounded-full animate-pulse h-2 delay-150" />
        </div>
      )}
    </m.div>
  );
});
ParticipantCard.displayName = 'ParticipantCard';

const ParticipantGrid = memo(() => {
  const { useLocalParticipant, useRemoteParticipants } = useCallStateHooks();
  const localParticipant = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();
  const [focusedKey, setFocusedKey] = useState(null);

  const gridItems = useMemo(() => {
    const seenSessions = new Set();
    const items = [];

    const addParticipant = (p, isLocal) => {
      if (!p?.sessionId || seenSessions.has(p.sessionId)) return;
      seenSessions.add(p.sessionId);
      items.push({ key: `${p.sessionId}-video`, p, isLocal, trackType: 'videoTrack' });
      if (hasScreenShare(p)) {
        items.push({ key: `${p.sessionId}-screen`, p, isLocal, trackType: 'screenShareTrack' });
      }
    };

    if (localParticipant) addParticipant(localParticipant, true);
    for (const rp of remoteParticipants || []) {
      addParticipant(rp, false);
    }
    return items;
  }, [localParticipant, remoteParticipants]);

  const handleFocusClick = useCallback((itemKey) => {
    setFocusedKey((prev) => (prev === itemKey ? null : itemKey));
  }, []);

  if (gridItems.length === 0) {
    return (
      <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center text-white/70 gap-3 select-none">
        <m.div
          animate={{ scale: [1, 1.06, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center border border-white/15"
        >
          <Phone size={24} className="text-white/60" />
        </m.div>
        <p className="font-medium text-xs tracking-wide">Ishtirokchilar kutilmoqda...</p>
      </div>
    );
  }

  const focusedEntry = gridItems.find((item) => item.key === focusedKey);
  const regularEntries = gridItems.filter((item) => item.key !== focusedKey);

  const gridColsClass =
    gridItems.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl'
      : gridItems.length <= 4
        ? 'grid-cols-2 max-w-3xl'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 max-w-5xl';

  return (
    <m.div
      layout
      className="w-full h-full pt-20 pb-40 px-3 sm:px-6 flex flex-col justify-center items-center overflow-y-auto custom-scrollbar gap-4"
    >
      <AnimatePresence mode="popLayout">
        {focusedKey && focusedEntry ? (
          <div className="w-full max-w-4xl h-full flex flex-col gap-3 justify-center">
            <div className="flex-1 flex justify-center items-center min-h-0">
              <ParticipantCard
                participant={focusedEntry.p}
                isLocal={focusedEntry.isLocal}
                trackType={focusedEntry.trackType}
                isFocused
                onClick={() => handleFocusClick(focusedEntry.key)}
              />
            </div>
            {regularEntries.length > 0 && (
              <m.div
                layout
                className="flex items-center gap-2.5 overflow-x-auto py-1.5 px-1 max-w-full custom-scrollbar justify-start sm:justify-center shrink-0"
              >
                {regularEntries.map(({ key, p, isLocal, trackType }) => (
                  <div key={key} className="w-[116px] sm:w-[140px] shrink-0">
                    <ParticipantCard
                      participant={p}
                      isLocal={isLocal}
                      trackType={trackType}
                      isFocused={false}
                      onClick={() => handleFocusClick(key)}
                    />
                  </div>
                ))}
              </m.div>
            )}
          </div>
        ) : (
          <m.div
            layout
            className={`w-full mx-auto grid ${gridColsClass} gap-3 sm:gap-4 place-items-center`}
          >
            {gridItems.map(({ key, p, isLocal, trackType }) => (
              <ParticipantCard
                key={key}
                participant={p}
                isLocal={isLocal}
                trackType={trackType}
                isFocused={false}
                onClick={() => handleFocusClick(key)}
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
