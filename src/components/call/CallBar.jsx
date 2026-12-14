import React, { memo, useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { PhoneCall, Maximize2, Mic, MicOff, Video, VideoOff, PhoneOff, X } from 'lucide-react';
import { useCall, useCallStateHooks } from '@stream-io/video-react-sdk';
import { triggerHaptic } from '../../utils/notificationManager';

// Taymer: Asosiy komponent re-render bo'lmasligi uchun alohida kichik komponent
const CallTimerText = memo(({ callStartedAt }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!callStartedAt) return undefined;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - callStartedAt.getTime()) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [callStartedAt]);

  const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
  const s = Math.floor(elapsed % 60).toString().padStart(2, '0');
  return <span className="font-mono text-xs font-semibold">{m}:{s}</span>;
});

CallTimerText.displayName = 'CallTimerText';

const CallBar = memo(({ onExpand }) => {
  const call = useCall();
  const { useParticipantCount, useCallStartedAt, useMicrophoneState, useCameraState } = useCallStateHooks();
  const participantCount = useParticipantCount();
  const callStartedAt = useCallStartedAt();
  const { microphone, isMute: isMicMuted } = useMicrophoneState();
  const { camera, isMute: isCameraMuted } = useCameraState();

  const [isOpen, setIsOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState('bottom'); // 'bottom' | 'top' | 'left' | 'right'
  
  const containerRef = useRef(null);
  const buttonRef = useRef(null);

  // Ekran chegaralaridan chiqib ketmasligi uchun cheklov o'lchamlari
  const [dragBounds, setDragBounds] = useState({ top: 0, left: 0, right: 0, bottom: 0 });

  useEffect(() => {
    const updateBounds = () => {
      const margin = 16;
      const btnSize = 56; // Tugma diametri
      setDragBounds({
        left: margin,
        top: margin + 40,
        right: window.innerWidth - btnSize - margin,
        bottom: window.innerHeight - btnSize - margin,
      });
    };

    updateBounds();
    window.addEventListener('resize', updateBounds);
    return () => window.removeEventListener('resize', updateBounds);
  }, []);

  // Menyu qayerda ochilishini aqlli hisoblash
  const handleToggleMenu = useCallback((e) => {
    e.stopPropagation();
    triggerHaptic?.('light');

    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const vh = window.innerHeight;
      const vw = window.innerWidth;

      const MENU_HEIGHT = 160; 
      const MENU_WIDTH = 220;  

      const spaceBottom = vh - rect.bottom;
      const spaceTop = rect.top;
      const spaceRight = vw - rect.right;
      const spaceLeft = rect.left;

      // 1. Pastda joy yetarlimi?
      if (spaceBottom >= MENU_HEIGHT + 12) {
        setMenuPosition('bottom');
      } 
      // 2. Tepada joy yetarlimi?
      else if (spaceTop >= MENU_HEIGHT + 12) {
        setMenuPosition('top');
      } 
      // 3. Yon taraflarda joy bormi?
      else if (spaceRight >= MENU_WIDTH + 12) {
        setMenuPosition('right');
      } else if (spaceLeft >= MENU_WIDTH + 12) {
        setMenuPosition('left');
      } else {
        setMenuPosition('bottom');
      }
    }

    setIsOpen((prev) => !prev);
  }, [isOpen]);

  const handleToggleMute = useCallback((e) => {
    e.stopPropagation();
    triggerHaptic?.('light');
    microphone.toggle().catch(() => {});
  }, [microphone]);

  const handleToggleVideo = useCallback((e) => {
    e.stopPropagation();
    triggerHaptic?.('light');
    camera.toggle().catch(() => {});
  }, [camera]);

  const handleLeaveCall = useCallback((e) => {
    e.stopPropagation();
    triggerHaptic?.('medium');
    call?.leave().catch(() => {});
  }, [call]);

  // Menyu joylashuvi va animatsiya yo'nalishlari
  const menuPositionStyles = useMemo(() => {
    switch (menuPosition) {
      case 'top':
        return 'bottom-full mb-3 left-1/2 -translate-x-1/2Origin-bottom';
      case 'bottom':
        return 'top-full mt-3 left-1/2 -translate-x-1/2 origin-top';
      case 'left':
        return 'right-full mr-3 top-1/2 -translate-y-1/2 origin-right';
      case 'right':
        return 'left-full ml-3 top-1/2 -translate-y-1/2 origin-left';
      default:
        return 'top-full mt-3 left-1/2 -translate-x-1/2 origin-top';
    }
  }, [menuPosition]);

  if (!call) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-[9997] overflow-hidden">
      {/* Ekranda erkin suzib yuruvchi konteyner */}
      <m.div
        ref={containerRef}
        drag
        dragConstraints={{
          left: dragBounds.left,
          top: dragBounds.top,
          right: dragBounds.right,
          bottom: dragBounds.bottom,
        }}
        dragElastic={0.05}
        dragMomentum={false}
        initial={{ x: window.innerWidth - 72, y: 100 }}
        className="absolute pointer-events-auto touch-none select-none"
      >
        <div className="relative flex items-center justify-center">
          {/* Ixcham Dumaloq Tugma (FAB) */}
          <m.button
            ref={buttonRef}
            whileTap={{ scale: 0.92 }}
            onClick={handleToggleMenu}
            className="w-14 h-14 rounded-full bg-neutral-900/90 dark:bg-neutral-900/95 border border-emerald-500/40 shadow-2xl flex items-center justify-center relative text-white backdrop-blur-md active:opacity-90"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            {/* Ovoz toqimasi impuls animatsiyasi */}
            <span className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping opacity-75" />
            
            <div className="relative z-10 flex flex-col items-center justify-center">
              {isOpen ? (
                <X size={20} className="text-neutral-300" />
              ) : (
                <>
                  <PhoneCall size={18} className="text-emerald-400 mb-0.5" />
                  <CallTimerText callStartedAt={callStartedAt} />
                </>
              )}
            </div>
          </m.button>

          {/* Smart Popover Menyu */}
          <AnimatePresence>
            {isOpen && (
              <m.div
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className={`absolute z-50 p-2.5 rounded-2xl bg-neutral-900/95 border border-neutral-800 shadow-2xl backdrop-blur-xl flex items-center gap-2 text-white ${menuPositionStyles}`}
              >
                {/* Mikrofon */}
                <button
                  onClick={handleToggleMute}
                  className={`p-3 rounded-xl transition-all active:scale-90 ${
                    isMicMuted
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                  }`}
                >
                  {isMicMuted ? <MicOff size={18} /> : <Mic size={18} />}
                </button>

                {/* Kamera */}
                <button
                  onClick={handleToggleVideo}
                  className={`p-3 rounded-xl transition-all active:scale-90 ${
                    isCameraMuted
                      ? 'bg-neutral-800 text-neutral-400'
                      : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {isCameraMuted ? <VideoOff size={18} /> : <Video size={18} />}
                </button>

                {/* Kengaytirish (Maximize) */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                    onExpand?.();
                  }}
                  className="p-3 bg-neutral-800 text-neutral-200 hover:bg-neutral-700 rounded-xl transition-all active:scale-90"
                >
                  <Maximize2 size={18} />
                </button>

                {/* Qo'ng'iroqni yakunlash */}
                <button
                  onClick={handleLeaveCall}
                  className="p-3 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-all active:scale-90 shadow-lg shadow-red-600/30"
                >
                  <PhoneOff size={18} />
                </button>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </m.div>
    </div>
  );
});

CallBar.displayName = 'CallBar';

export default CallBar;
