import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { useSelector } from 'react-redux';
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
  Smile,
  UserPlus,
  Power,
  X,
  Search,
  Check,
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
import { useCallActions } from '../../contexts/CallContext';
import { selectUser } from '../../redux/authSlice';
import { supabase } from '../../config/supabaseClient';
import { sendCallNotification } from '../../lib/getStream';
import Avatar from '../ui/Avatar';
import ParticipantGrid from './ParticipantGrid';
import { logCallHistoryMessage } from './GlobalCallLayer';

const CALL_STICKERS = ['❤️', '🔥', '👏', '😂', '🎉', '👍', '🤯', '💯'];
const MAX_INVITE_MEMBERS = 5;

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
  const currentUser = useSelector(selectUser);
  const { endGroupCall } = useCallActions();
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
  const isGroupCallMeta = Boolean(call?.state?.custom?.isGroupCall);
  const groupIdMeta = call?.state?.custom?.groupId;
  const groupNameMeta = call?.state?.custom?.groupName;
  const isGroupCall = isGroupCallMeta || remoteParticipants.length > 1;

  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [floatingStickers, setFloatingStickers] = useState([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [groupMembers, setGroupMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [inviteSearch, setInviteSearch] = useState('');
  const [selectedInviteIds, setSelectedInviteIds] = useState([]);
  const [inviting, setInviting] = useState(false);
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

    // Qo'ng'iroq natijasini chatga yozish (faqat 1-ga-1 qo'ng'iroqlar uchun)
    if (!isGroupCallMeta && localParticipant?.userId && primaryRemoteParticipant?.userId) {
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
  }, [call, onMinimize, isGroupCallMeta, localParticipant?.userId, primaryRemoteParticipant?.userId, callStartedAt, t]);

  useEffect(() => {
    if (participantCount >= 2) {
      everHadOtherParticipantRef.current = true;
    }
  }, [participantCount]);

  useEffect(() => {
    if (
      !isGroupCallMeta &&
      callingState === CallingState.JOINED &&
      participantCount < 2 &&
      everHadOtherParticipantRef.current
    ) {
      handleLeave();
    }
  }, [isGroupCallMeta, participantCount, callingState, handleLeave]);

  // Real-time call stickers listener
  useEffect(() => {
    if (!call) return undefined;
    const unsubscribe = call.on('custom', (event) => {
      const payload = event?.custom || event?.data || {};
      if (payload.type === 'call_sticker' && payload.emoji) {
        const item = {
          id: payload.id || `${Date.now()}-${Math.random()}`,
          emoji: payload.emoji,
          senderName: payload.senderName || '',
          x: 15 + Math.random() * 70,
        };
        setFloatingStickers((prev) => [...prev.slice(-14), item]);
        setTimeout(() => {
          setFloatingStickers((prev) => prev.filter((s) => s.id !== item.id));
        }, 2600);
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [call]);

  const handleSendSticker = useCallback(
    async (emoji) => {
      if (!call) return;
      triggerHaptic('light');
      const senderName =
        [currentUser?.first_name, currentUser?.last_name].filter(Boolean).join(' ').trim() ||
        currentUser?.username ||
        '';
      const id = `${Date.now()}-${Math.random()}`;
      setFloatingStickers((prev) => [
        ...prev.slice(-14),
        { id, emoji, senderName, x: 15 + Math.random() * 70 },
      ]);
      setTimeout(() => {
        setFloatingStickers((prev) => prev.filter((s) => s.id !== id));
      }, 2600);
      setShowStickers(false);

      try {
        await call.sendCustomEvent({
          type: 'call_sticker',
          emoji,
          senderName,
          id,
        });
      } catch {
        /* ignore */
      }
    },
    [call, currentUser]
  );

  const handleOpenInviteModal = useCallback(async () => {
    if (!groupIdMeta || !currentUser?.id) return;
    triggerHaptic('light');
    setInviteOpen(true);
    setSelectedInviteIds([]);
    setInviteSearch('');
    setMembersLoading(true);
    try {
      const { data } = await supabase
        .from('group_members')
        .select('user_id, profiles:user_id(id, first_name, last_name, username, avatar_url)')
        .eq('group_id', groupIdMeta);

      const list = (data || [])
        .map((row) => row.profiles)
        .filter((p) => p && p.id !== currentUser.id);
      setGroupMembers(list);
    } catch {
      showToast(t('common.error'), 'error');
    } finally {
      setMembersLoading(false);
    }
  }, [groupIdMeta, currentUser?.id, t]);

  const toggleInviteMember = useCallback((memberId) => {
    triggerHaptic('light');
    setSelectedInviteIds((prev) => {
      if (prev.includes(memberId)) {
        return prev.filter((id) => id !== memberId);
      }
      if (prev.length >= MAX_INVITE_MEMBERS) {
        showToast(`Maksimal ${MAX_INVITE_MEMBERS} ta a'zo tanlash mumkin`, 'info');
        return prev;
      }
      return [...prev, memberId];
    });
  }, []);

  const handleSendGroupInvites = useCallback(async () => {
    if (!groupIdMeta || !currentUser?.id || selectedInviteIds.length === 0 || inviting) return;
    setInviting(true);
    triggerHaptic('medium');

    const myName =
      [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ').trim() ||
      currentUser.username ||
      'Foydalanuvchi';
    const isVid = call?.state?.custom?.isVideo !== false;

    const selectedProfiles = groupMembers.filter((m) => selectedInviteIds.includes(m.id));
    const namesText = selectedProfiles
      .map(
        (m) =>
          [m.first_name, m.last_name].filter(Boolean).join(' ').trim() ||
          m.username ||
          'Foydalanuvchi'
      )
      .join(', ');

    const suffix = selectedProfiles.length > 1 ? 'larni' : 'ni';
    const content = `📞 ${myName} ${namesText}${suffix} ${
      isVid ? 'video chatga' : 'ovozli chatga'
    } taklif qildi`;

    try {
      await supabase.from('messages').insert({
        group_id: groupIdMeta,
        user_id: currentUser.id,
        sender_id: currentUser.id,
        content,
        type: 'system',
        message_type: 'system',
      });

      const streamCallId = call?.id || call?.cid?.split(':')?.[1] || groupIdMeta;
      await Promise.allSettled(
        selectedInviteIds.map((targetUserId) =>
          sendCallNotification({
            targetUserId,
            callId: streamCallId,
            isVideo: isVid,
          })
        )
      );

      triggerHaptic('success');
      showToast('Taklif va push bildirishnoma yuborildi', 'success');
      setInviteOpen(false);
      setSelectedInviteIds([]);
    } catch {
      showToast(t('common.error'), 'error');
    } finally {
      setInviting(false);
    }
  }, [groupIdMeta, currentUser, selectedInviteIds, inviting, call, groupMembers, t]);

  const handleEndGroupCall = useCallback(async () => {
    if (!groupIdMeta) return;
    triggerHaptic('heavy');
    const isVid = call?.state?.custom?.isVideo !== false;
    await endGroupCall({ groupId: groupIdMeta, isVideo: isVid, call });
    onMinimize?.();
  }, [groupIdMeta, call, endGroupCall, onMinimize]);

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
        {isGroupCall || screenSharingParticipant ? (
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

        <div className="px-4 py-1.5 rounded-full glass-liquid-pill text-white/95 font-medium text-xs sm:text-sm flex items-center gap-2 max-w-[60vw] truncate">
          {groupNameMeta && <span className="font-bold truncate">{groupNameMeta} ·</span>}
          {callStartedAt ? <CallTimer callStartedAt={callStartedAt} /> : t('call.connecting')}
        </div>

        {isGroupCallMeta ? (
          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={handleOpenInviteModal}
            aria-label="Taklif qilish"
            title="Guruh a'zolarini taklif qilish"
            className="w-10 h-10 rounded-full glass-liquid-pill flex items-center justify-center text-white pointer-events-auto"
          >
            <UserPlus size={18} />
          </m.button>
        ) : (
          <div className="w-10" />
        )}
      </div>

      {/* Floating Call Stickers */}
      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        <AnimatePresence>
          {floatingStickers.map((st) => (
            <m.div
              key={st.id}
              initial={{ opacity: 0, y: '75vh', scale: 0.6 }}
              animate={{ opacity: [0, 1, 1, 0], y: '18vh', scale: [0.6, 1.35, 1.15, 0.95] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2.4, ease: 'easeOut' }}
              style={{ left: `${st.x}%` }}
              className="absolute flex flex-col items-center gap-1"
            >
              <span className="text-5xl drop-shadow-[0_6px_16px_rgba(0,0,0,0.45)]">
                {st.emoji}
              </span>
              {st.senderName && (
                <span className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-[10px] font-semibold text-white whitespace-nowrap">
                  {st.senderName}
                </span>
              )}
            </m.div>
          ))}
        </AnimatePresence>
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
      <div className="absolute bottom-0 inset-x-0 pb-[max(env(safe-area-inset-bottom),24px)] pt-12 px-4 bg-gradient-to-t from-black/85 to-transparent z-20 flex flex-col items-center gap-3 pointer-events-none">
        <AnimatePresence>
          {showStickers && (
            <m.div
              initial={{ opacity: 0, y: 12, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.92 }}
              className="pointer-events-auto flex items-center gap-1.5 px-3 py-2 rounded-full glass-liquid-pill"
            >
              {CALL_STICKERS.map((emoji) => (
                <m.button
                  key={emoji}
                  whileTap={{ scale: 0.8 }}
                  onClick={() => handleSendSticker(emoji)}
                  className="w-9 h-9 rounded-full hover:bg-white/20 flex items-center justify-center text-xl cursor-pointer bg-transparent border-0"
                >
                  {emoji}
                </m.button>
              ))}
            </m.div>
          )}
        </AnimatePresence>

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

          <m.button
            whileTap={{ scale: 0.9 }}
            onClick={() => {
              triggerHaptic('light');
              setShowStickers((s) => !s);
            }}
            aria-label="Stikerlar"
            className={`w-12 h-12 rounded-full flex justify-center items-center transition-colors ${
              showStickers
                ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/40'
                : 'glass-liquid-pill text-white'
            }`}
          >
            <Smile size={21} />
          </m.button>

          {isGroupCallMeta && (
            <m.button
              whileTap={{ scale: 0.9 }}
              onClick={handleEndGroupCall}
              aria-label="Chatni tugatish"
              title="Hamma uchun chatni tugatish"
              className="px-3.5 h-12 rounded-full bg-red-600/90 hover:bg-red-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-red-600/35"
            >
              <Power size={16} />
              <span className="hidden sm:inline">Tugatish</span>
            </m.button>
          )}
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

      {/* Guruh a'zolarini chatga taklif qilish modali (max 5 ta) */}
      <AnimatePresence>
        {inviteOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInviteOpen(false)}
            className="fixed inset-0 z-[10050] bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <m.div
              initial={{ y: 40, opacity: 0, scale: 0.96 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 40, opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[82vh] rounded-t-[28px] sm:rounded-[28px] bg-[#161820]/95 border border-white/15 text-white flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
                <div>
                  <h3 className="text-base font-bold">A'zolarni taklif qilish</h3>
                  <p className="text-xs text-white/60">
                    Tanlandi: {selectedInviteIds.length} / {MAX_INVITE_MEMBERS}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center border-0 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="px-4 py-3 border-b border-white/10">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/8 border border-white/10">
                  <Search size={15} className="text-white/50 shrink-0" />
                  <input
                    type="text"
                    value={inviteSearch}
                    onChange={(e) => setInviteSearch(e.target.value)}
                    placeholder="Ism yoki username..."
                    className="w-full bg-transparent text-sm text-white placeholder-white/40 outline-none border-0"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                {membersLoading ? (
                  <div className="py-10 text-center text-sm text-white/60">Yuklanmoqda...</div>
                ) : (
                  groupMembers
                    .filter((m) => {
                      const q = inviteSearch.trim().toLowerCase();
                      if (!q) return true;
                      const full = `${m.first_name || ''} ${m.last_name || ''} ${m.username || ''}`.toLowerCase();
                      return full.includes(q);
                    })
                    .map((member) => {
                      const isSelected = selectedInviteIds.includes(member.id);
                      const fullName =
                        [member.first_name, member.last_name].filter(Boolean).join(' ').trim() ||
                        member.username ||
                        'Foydalanuvchi';
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => toggleInviteMember(member.id)}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl border-0 cursor-pointer transition-colors text-left ${
                            isSelected ? 'bg-[var(--accent)]/25' : 'bg-transparent hover:bg-white/8'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={member.avatar_url}
                              firstName={member.first_name || fullName}
                              lastName={member.last_name}
                              size="md"
                              isRound
                            />
                            <div className="flex flex-col min-w-0">
                              <span className="text-sm font-semibold text-white truncate">
                                {fullName}
                              </span>
                              {member.username && (
                                <span className="text-xs text-white/55 truncate">
                                  @{member.username}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                                : 'border-white/30 bg-transparent'
                            }`}
                          >
                            {isSelected && <Check size={14} strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })
                )}
              </div>

              <div className="p-4 border-t border-white/10">
                <button
                  type="button"
                  disabled={selectedInviteIds.length === 0 || inviting}
                  onClick={handleSendGroupInvites}
                  className="w-full py-3 rounded-2xl bg-[var(--accent)] hover:opacity-95 text-white font-bold text-sm border-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-opacity"
                >
                  {inviting
                    ? 'Yuborilmoqda...'
                    : `Taklif qilish (${selectedInviteIds.length})`}
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </m.div>
  );
};

export default ActiveCallRoom;
