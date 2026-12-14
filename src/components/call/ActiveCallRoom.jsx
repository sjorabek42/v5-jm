import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import { m } from 'framer-motion';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  ChevronDown,
  SwitchCamera,
  MonitorUp,
  MonitorOff,
  Volume2,
  Volume1,
} from 'lucide-react';
import {
  useCall,
  useCallStateHooks,
  CallingState,
  ParticipantView,
  hasScreenShare,
} from '@stream-io/video-react-sdk';
import { triggerHaptic, showToast } from '../../utils/notificationManager';
import { useTranslation } from '../../i18n';
import ParticipantGrid from './ParticipantGrid';
import { logCallHistoryMessage } from './GlobalCallLayer';

const CallTimer = memo(({ callStartedAt }) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!callStartedAt) return undefined;
    const startMs = callStartedAt instanceof Date ? callStartedAt.getTime() : new Date(callStartedAt).getTime();
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [callStartedAt]);

  const mins = Math.floor(elapsed / 60).toString().padStart(2, '0');
  const secs = Math.floor(elapsed % 60).toString().padStart(2, '0');
  return <span className="tabular-nums">{mins}:{secs}</span>;
});
CallTimer.displayName = 'CallTimer';

const ActiveCallRoom = ({ onMinimize }) => {
  const call = useCall();
  const { t } = useTranslation();
  const {
    useCallCallingState,
    useParticipantCount,
    useCallStartedAt,
    useMicrophoneState,
    useCameraState,
    useScreenShareState,
    useLocalParticipant,
    useRemoteParticipants,
  } = useCallStateHooks();

  const callingState = useCallCallingState();
  const participantCount = useParticipantCount();
  const callStartedAt = useCallStartedAt();

  const { microphone, isMute: isMicMuted } = useMicrophoneState();
  const { camera, isMute: isCameraMuted } = useCameraState();
  const { screenShare, isMute: isScreenMuted } = useScreenShareState();

  const localParticipant = useLocalParticipant();
  const remoteParticipants = useRemoteParticipants();
  const primaryRemoteParticipant = remoteParticipants[0];
  const screenSharingParticipant =
    remoteParticipants.find((p) => hasScreenShare(p)) ||
    (localParticipant && hasScreenShare(localParticipant) ? localParticipant : null);
  const isGroupCall = remoteParticipants.length > 1;

  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const leavingRef = useRef(false);
  const everHadOtherParticipantRef = useRef(false);
  const initializedDevicesRef = useRef(false);

  const applyAudioConstraints = useCallback(
    async (speakerOn) => {
      const constraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: !speakerOn,
      };
      try {
        if (localParticipant?.audioTrack?.applyConstraints) {
          await localParticipant.audioTrack.applyConstraints(constraints);
        }
        if (localParticipant?.audioStream) {
          for (const track of localParticipant.audioStream.getAudioTracks()) {
            if (track.applyConstraints) {
              await track.applyConstraints(constraints);
            }
          }
        }
      } catch {
        /* ignore unsupported browser constraints */
      }
    },
    [localParticipant]
  );

  // Initialize mic & camera once on JOINED (respecting audio-only calls)
  useEffect(() => {
    if (!call || callingState !== CallingState.JOINED || initializedDevicesRef.current) return;
    initializedDevicesRef.current = true;

    const isVideoCall = call.state?.custom?.isVideo !== false;
    call.microphone.enable().catch(() => {});
    if (isVideoCall) {
      call.camera.enable().catch(() => {});
    }
  }, [call, callingState]);

  const handleLeave = useCallback(async () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    triggerHaptic('heavy');

    // Qo'ng'iroq natijasini chatga yozish
    if (localParticipant?.userId && primaryRemoteParticipant?.userId) {
      const isVid = call?.state?.custom?.isVideo !== false;
      const startMs = callStartedAt
        ? (callStartedAt instanceof Date ? callStartedAt.getTime() : new Date(callStartedAt).getTime())
        : 0;
      const sec = startMs ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0;
      const mm = Math.floor(sec / 60).toString().padStart(2, '0');
      const ss = Math.floor(sec % 60).toString().padStart(2, '0');
      const label = everHadOtherParticipantRef.current
        ? `${isVid ? '📹' : '📞'} ${isVid ? t('call.video_label') : t('call.audio_label')} · ${mm}:${ss}`
        : `📞 ${t('call.missed')}`;
      logCallHistoryMessage(localParticipant.userId, primaryRemoteParticipant.userId, label);
    }

    onMinimize?.();
    try {
      await call?.leave();
    } catch {
      /* ignore */
    }
  }, [call, onMinimize, localParticipant?.userId, primaryRemoteParticipant?.userId, callStartedAt, t]);

  useEffect(() => {
    if (participantCount >= 2) {
      everHadOtherParticipantRef.current = true;
    }
  }, [participantCount]);

  useEffect(() => {
    if (
      callingState === CallingState.JOINED &&
      participantCount < 2 &&
      everHadOtherParticipantRef.current
    ) {
      handleLeave();
    }
  }, [participantCount, callingState, handleLeave]);

  const handleToggleMute = useCallback(async () => {
    if (!microphone || busyAction) return;
    triggerHaptic('light');
    try {
      await microphone.toggle();
    } catch (err) {
      showToast(err?.message || t('common.error'), 'error');
    }
  }, [microphone, busyAction, t]);

  const handleToggleVideo = useCallback(async () => {
    if (!camera || busyAction) return;
    triggerHaptic('light');
    try {
      await camera.toggle();
    } catch (err) {
      showToast(err?.message || t('common.error'), 'error');
    }
  }, [camera, busyAction, t]);

  const handleFlipCamera = useCallback(async () => {
    if (!camera || busyAction) return;
    triggerHaptic('medium');
    try {
      await camera.flip();
    } catch {
      showToast(t('call.flip_failed'), 'info');
    }
  }, [camera, busyAction, t]);

  const handleToggleScreenShare = useCallback(async () => {
    if (!screenShare || busyAction) return;
    triggerHaptic('medium');
    if (typeof navigator.mediaDevices?.getDisplayMedia !== 'function') {
      showToast(t('call.screen_not_supported'), 'info');
      return;
    }
    setBusyAction(true);
    try {
      await screenShare.toggle();
    } catch {
      showToast(t('call.screen_not_supported'), 'info');
    } finally {
      setBusyAction(false);
    }
  }, [screenShare, busyAction, t]);

  // Smooth speaker / earpiece toggle WITHOUT disabling/re-enabling microphone
  const handleToggleSpeaker = useCallback(async () => {
    triggerHaptic('light');
    const nextState = !isSpeakerOn;
    setIsSpeakerOn(nextState);
    showToast(nextState ? t('call.speaker_on') : t('call.speaker_off'), 'info');

    try {
      await applyAudioConstraints(nextState);

      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioOutputs = devices.filter((d) => d.kind === 'audiooutput');
        if (audioOutputs.length > 0) {
          const targetOutput = nextState
            ? audioOutputs.find((d) => d.label.toLowerCase().includes('speaker')) || audioOutputs[0]
            : audioOutputs.find(
                (d) =>
                  d.label.toLowerCase().includes('earpiece') ||
                  d.label.toLowerCase().includes('phone')
              ) || audioOutputs[audioOutputs.length > 1 ? 1 : 0];

          if (targetOutput) {
            document.querySelectorAll('video, audio').forEach((el) => {
              if (typeof el.setSinkId === 'function') {
                el.setSinkId(targetOutput.deviceId).catch(() => {});
              }
            });
          }
        }
      }
    } catch {
      /* fallback gracefully */
    }
  }, [isSpeakerOn, applyAudioConstraints, t]);

  if (!call) return null;

  return (
    <m.div
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 28, stiffness: 260 }}
      className="fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center overflow-hidden will-change-transform"
    >
      {/* Main Video / Screen Share / Group Grid */}
      <div className="absolute inset-0 w-full h-full bg-black z-0 flex items-center justify-center">
        {screenSharingParticipant ? (
          <ParticipantView
            participant={screenSharingParticipant}
            trackType="screenShareTrack"
            ParticipantViewUI={null}
            className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-contain bg-black"
          />
        ) : isGroupCall ? (
          <ParticipantGrid />
        ) : primaryRemoteParticipant ? (
          <ParticipantView
            participant={primaryRemoteParticipant}
            trackType="videoTrack"
            ParticipantViewUI={null}
            className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-contain bg-black"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-white/70 gap-3">
            <div className="w-20 h-20 rounded-full glass-liquid-pill flex items-center justify-center animate-pulse">
              <Video size={30} className="text-white/60" />
            </div>
            <span className="text-base font-medium tracking-wide">
              {t('call.waiting')}
            </span>
          </div>
        )}
      </div>

      {/* Top Glass Header */}
      <div className="absolute top-0 inset-x-0 pt-[max(env(safe-area-inset-top),16px)] px-4 pb-16 bg-gradient-to-b from-black/75 to-transparent z-20 flex justify-between items-center pointer-events-none">
        <m.button
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            triggerHaptic('light');
            onMinimize?.();
          }}
          className="w-10 h-10 rounded-full glass-liquid-pill flex items-center justify-center text-white pointer-events-auto"
        >
          <ChevronDown size={22} />
        </m.button>

        <div className="px-4 py-1.5 rounded-full glass-liquid-pill text-white/95 font-medium text-xs sm:text-sm">
          {callStartedAt ? <CallTimer callStartedAt={callStartedAt} /> : t('call.connecting')}
        </div>

        <div className="w-10" />
      </div>

      {/* Local Camera PiP */}
      {!isGroupCall && (
        <m.div
          drag
          dragConstraints={{ top: -260, bottom: 200, left: -180, right: 20 }}
          dragElastic={0.08}
          dragMomentum={false}
          className="absolute top-20 right-4 w-[104px] h-[148px] bg-[#1c1c1e] rounded-2xl overflow-hidden shadow-2xl border border-white/20 z-30 cursor-grab active:cursor-grabbing"
        >
          {localParticipant && !isCameraMuted ? (
            <ParticipantView
              participant={localParticipant}
              trackType="videoTrack"
              ParticipantViewUI={null}
              className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover transform scale-x-[-1]"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#2c2c2e]">
              <VideoOff size={22} className="text-white/40" />
            </div>
          )}
        </m.div>
      )}

      {/* Bottom iOS 27 Liquid Glass Controls */}
      <div className="absolute bottom-0 inset-x-0 pb-[max(env(safe-area-inset-bottom),24px)] pt-12 px-4 bg-gradient-to-t from-black/85 to-transparent z-20 flex flex-col items-center gap-4 pointer-events-none">
        <div className="flex items-center gap-3 pointer-events-auto">
          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleToggleSpeaker}
            className={`w-12 h-12 rounded-full flex justify-center items-center glass-liquid-pill transition-colors ${
              isSpeakerOn ? 'text-white' : 'text-white/50'
            }`}
          >
            {isSpeakerOn ? <Volume2 size={21} /> : <Volume1 size={21} />}
          </m.button>

          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleToggleScreenShare}
            className={`w-12 h-12 rounded-full flex justify-center items-center transition-colors ${
              !isScreenMuted
                ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/40'
                : 'glass-liquid-pill text-white'
            }`}
          >
            {!isScreenMuted ? <MonitorUp size={21} /> : <MonitorOff size={21} />}
          </m.button>
        </div>

        <div className="flex justify-center items-center gap-4 sm:gap-5 px-5 py-3 rounded-[36px] glass-liquid-pill pointer-events-auto">
          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleFlipCamera}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white/15 text-white hover:bg-white/25 flex justify-center items-center transition-colors"
          >
            <SwitchCamera size={22} />
          </m.button>

          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleToggleVideo}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex justify-center items-center transition-colors shadow-lg ${
              isCameraMuted ? 'bg-white/15 text-white' : 'bg-white text-black'
            }`}
          >
            {isCameraMuted ? <VideoOff size={25} /> : <Video size={25} />}
          </m.button>

          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleToggleMute}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex justify-center items-center transition-colors shadow-lg ${
              isMicMuted ? 'bg-white/15 text-white' : 'bg-white text-black'
            }`}
          >
            {isMicMuted ? <MicOff size={25} /> : <Mic size={25} />}
          </m.button>

          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleLeave}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#ff3b30] hover:bg-red-600 text-white flex justify-center items-center shadow-lg shadow-red-500/35 transition-colors"
          >
            <PhoneOff size={22} />
          </m.button>
        </div>
      </div>
    </m.div>
  );
};

export default ActiveCallRoom;
