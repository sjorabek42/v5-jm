import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSelector } from 'react-redux';
import {
  StreamVideo,
  StreamCall,
  ParticipantsAudio,
  useCallStateHooks,
  useCalls,
  useStreamVideoClient as useSdkClient,
  CallingState,
} from '@stream-io/video-react-sdk';
import { selectUser } from '../../redux/authSlice';
import { useStreamVideoClient } from '../../hooks/useStreamVideoClient';
import { ensureStreamUser, sendCallNotification } from '../../lib/getStream';
import { supabase } from '../../config/supabaseClient';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { CallContext } from '../../contexts/CallContext';
import { useTranslation } from '../../i18n';
import { m } from 'framer-motion';
import { PhoneOff } from 'lucide-react';
import RingingCallOverlay from './RingingCallOverlay';
import ActiveCallRoom from './ActiveCallRoom';
import CallBar from './CallBar';

// GetStream CSS
import '@stream-io/video-react-sdk/dist/css/styles.css';

const BUSY_STATES = [
  CallingState.RINGING,
  CallingState.JOINING,
  CallingState.JOINED,
  CallingState.RECONNECTING,
];

/**
 * Brauzer Web Audio API orqali MP3 faylsiz haqiqiy Telefon Gudoki va Ringtone yaratuvchi klass
 */
class SyntheticRingtone {
  constructor() {
    this.audioCtx = null;
    this.timer = null;
    this.isPlaying = false;
    this._listenUserInteraction();
  }

  // Autoplay cheklovlarini aylanib o'tish uchun foydalanuvchi teginishini tinglash
  _listenUserInteraction() {
    const unlock = () => {
      this.initContext();
      window.removeEventListener('click', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('click', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
  }

  initContext() {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  start(type = 'incoming') {
    if (this.isPlaying) return;
    this.initContext();
    this.isPlaying = true;

    const playPulse = () => {
      if (!this.isPlaying) return;

      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      const now = this.audioCtx ? this.audioCtx.currentTime : 0;

      if (type === 'incoming') {
        // Smartfonlar uchun ergo-simmetrik dual ringtone (440Hz + 480Hz)
        this._playDualTone(440, 480, now, 0.45);
        this._playDualTone(440, 480, now + 0.55, 0.45);
        this.timer = setTimeout(playPulse, 2600);
      } else {
        // Chiquvchi standart chaqiruv gudoki (425Hz)
        this._playSingleTone(425, now, 1.2);
        this.timer = setTimeout(playPulse, 4000);
      }
    };

    playPulse();
  }

  _playDualTone(freq1, freq2, startTime, duration) {
    if (!this.audioCtx) return;
    try {
      const osc1 = this.audioCtx.createOscillator();
      const osc2 = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq1, startTime);
      osc2.frequency.setValueAtTime(freq2, startTime);

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.18, startTime + 0.05);
      gain.gain.setValueAtTime(0.18, startTime + duration - 0.05);
      gain.gain.linearRampToValueAtTime(0, startTime + duration);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration);
      osc2.stop(startTime + duration);
    } catch (e) {
      console.error("Audio synth error:", e);
    }
  }

  _playSingleTone(freq, startTime, duration) {
    if (!this.audioCtx) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.12, startTime + 0.08);
      gain.gain.setValueAtTime(0.12, startTime + duration - 0.08);
      gain.gain.linearRampToValueAtTime(0, startTime + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration);
    } catch (e) {
      console.error("Audio synth error:", e);
    }
  }

  stop() {
    this.isPlaying = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.audioCtx && this.audioCtx.state === 'running') {
      this.audioCtx.suspend().catch(() => {});
    }
  }
}

const ringtoneEngine = new SyntheticRingtone();

/**
 * App.jsx ichida BUTUN ilova kontentini (children) o'rab turuvchi asosiy komponent
 */
const GlobalCallLayer = ({ children }) => {
  const currentUser = useSelector(selectUser);
  const { client } = useStreamVideoClient(currentUser);

  if (!client) return <>{children}</>;

  return (
    <StreamVideo client={client}>
      <CallContextBridge>{children}</CallContextBridge>
    </StreamVideo>
  );
};

/** Helper to log a call message in the private chat */
export async function logCallHistoryMessage(currentUserId, targetUserId, contentText) {
  try {
    if (!currentUserId || !targetUserId || !contentText) return;
    const { data: myGroups } = await supabase
      .from('group_members')
      .select('group_id, groups!inner(type)')
      .eq('user_id', currentUserId)
      .eq('groups.type', 'private');

    if (!myGroups?.length) return;
    const myGroupIds = myGroups.map((g) => g.group_id);

    const { data: common } = await supabase
      .from('group_members')
      .select('group_id')
      .eq('user_id', targetUserId)
      .in('group_id', myGroupIds)
      .maybeSingle();

    if (!common?.group_id) return;

    await supabase.from('messages').insert({
      group_id: common.group_id,
      user_id: currentUserId,
      sender_id: currentUserId,
      content: contentText,
      type: 'text',
      message_type: 'text',
    });
  } catch {
    /* non-blocking */
  }
}

/** GetStream SDK hook'larini haqiqiy CallContext qiymatiga aylantiradi */
const CallContextBridge = ({ children }) => {
  const client = useSdkClient();
  const calls = useCalls();
  const currentUser = useSelector(selectUser);
  const { t } = useTranslation();
  const [pendingCall, setPendingCall] = useState(null);
  const cancelledCallIdRef = useRef(null);

  const hasActiveCall = useMemo(
    () => Boolean(pendingCall) || calls.some((c) => BUSY_STATES.includes(c.state.callingState)),
    [calls, pendingCall]
  );

  const startCall = useCallback(
    async (targetUserIdArg, options = {}) => {
      // Support both startCall(userId, { video }) and startCall({ targetUserId, isVideo, targetName, targetAvatar })
      const isObj = typeof targetUserIdArg === 'object' && targetUserIdArg !== null;
      const targetUserIdStr = String(isObj ? targetUserIdArg.targetUserId : targetUserIdArg || '');
      const video = isObj ? targetUserIdArg.isVideo !== false : options.video !== false;
      const targetName = isObj ? targetUserIdArg.targetName : options.targetName;
      const targetAvatar = isObj ? targetUserIdArg.targetAvatar : options.targetAvatar;

      const currentUserIdStr = currentUser?.id ? String(currentUser.id) : null;

      if (!client || !currentUserIdStr || !targetUserIdStr) {
        showToast(t('call.connecting'), 'info');
        return;
      }

      if (targetUserIdStr === currentUserIdStr) return;

      const callId = crypto.randomUUID();
      cancelledCallIdRef.current = null;

      // DARHOL oynani ochamiz ("Ulanilmoqda..." / offline bo'lsa "Kutilmoqda...")
      setPendingCall({
        callId,
        targetUserId: targetUserIdStr,
        targetName: targetName || 'User',
        targetAvatar: targetAvatar || null,
        isVideo: video,
        isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
      });

      try {
        if (!client.user) {
          const { fetchStreamToken } = await import('../../lib/getStream');
          const tokenData = await fetchStreamToken();

          if (!tokenData?.token) {
            throw new Error('Token error');
          }

          const fullName = [currentUser.first_name, currentUser.last_name]
            .filter(Boolean)
            .join(' ')
            .trim();

          await client.connectUser(
            {
              id: currentUserIdStr,
              name: fullName || currentUser.username || 'User',
              image: currentUser.avatar_url || undefined,
            },
            tokenData.token
          );
        }

        if (cancelledCallIdRef.current === callId) return;

        const callerDisplayName =
          [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ').trim() ||
          currentUser.username ||
          'User';

        // Parallel network prep
        await Promise.allSettled([
          ensureStreamUser(targetUserIdStr),
          sendCallNotification({
            targetUserId: targetUserIdStr,
            callId,
            isVideo: video,
            callerName: callerDisplayName,
            callerAvatar: currentUser.avatar_url || null,
          }),
        ]);

        if (cancelledCallIdRef.current === callId) return;

        const call = client.call('default', callId);
        await call.getOrCreate({
          ring: true,
          video,
          data: {
            custom: { isVideo: video },
            members: [{ user_id: currentUserIdStr }, { user_id: targetUserIdStr }],
          },
        });
      } catch (err) {
        console.error("Qo'ng'iroqni boshlashda xatolik:", err);
        showToast(err?.message || t('common.error'), 'error');
      } finally {
        setPendingCall((prev) => (prev?.callId === callId ? null : prev));
      }
    },
    [client, currentUser, t]
  );

  const handleCancelPending = useCallback(() => {
    if (pendingCall?.callId) {
      cancelledCallIdRef.current = pendingCall.callId;
    }
    triggerHaptic('heavy');
    setPendingCall(null);
  }, [pendingCall]);

  const startGroupCall = useCallback(
    async ({ groupId, groupName, groupAvatar, video = false, streamCallId: existingStreamCallId } = {}) => {
      const currentUserIdStr = currentUser?.id ? String(currentUser.id) : null;
      if (!client || !currentUserIdStr || !groupId) {
        showToast(t('call.connecting'), 'info');
        return;
      }

      const fullName =
        [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ').trim() ||
        currentUser.username ||
        'Foydalanuvchi';

      // DARHOL "Ulanilmoqda..." modalini ochamiz
      setPendingCall({
        callId: existingStreamCallId || groupId,
        targetUserId: groupId,
        targetName: groupName || 'Guruh',
        targetAvatar: groupAvatar || null,
        isVideo: video,
        isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
      });

      try {
        if (!client.user) {
          const { fetchStreamToken } = await import('../../lib/getStream');
          const tokenData = await fetchStreamToken();
          if (!tokenData?.token) throw new Error('Token error');
          await client.connectUser(
            {
              id: currentUserIdStr,
              name: fullName,
              image: currentUser.avatar_url || undefined,
            },
            tokenData.token
          );
        }

        let targetStreamCallId = existingStreamCallId;
        let isNewCall = false;
        let resolvedVideo = video;

        if (!targetStreamCallId) {
          const { data: activeRow } = await supabase
            .from('group_calls')
            .select('id, stream_call_id, is_video')
            .eq('group_id', groupId)
            .eq('status', 'active')
            .maybeSingle();

          if (activeRow?.stream_call_id) {
            targetStreamCallId = activeRow.stream_call_id;
            resolvedVideo = activeRow.is_video;
          } else {
            targetStreamCallId = `group_${groupId}_${Date.now()}`;
            const { error: insertErr } = await supabase.from('group_calls').insert({
              group_id: groupId,
              stream_call_id: targetStreamCallId,
              started_by: currentUser.id,
              is_video: video,
              status: 'active',
            });
            if (insertErr) throw insertErr;
            isNewCall = true;
          }
        }

        const call = client.call('default', targetStreamCallId);
        await call.join({
          create: true,
          data: {
            custom: {
              isVideo: resolvedVideo,
              isGroupCall: true,
              groupId,
              groupName: groupName || 'Guruh',
              groupAvatar: groupAvatar || null,
            },
          },
        });

        await call.microphone.enable().catch(() => {});
        if (resolvedVideo) {
          await call.camera.enable().catch(() => {});
        }

        if (isNewCall) {
          await supabase.from('messages').insert({
            group_id: groupId,
            user_id: currentUser.id,
            sender_id: currentUser.id,
            content: `${fullName} ${resolvedVideo ? 'video chat' : 'ovozli chat'} boshladi`,
            type: 'system',
            message_type: 'system',
          });
        }
      } catch (err) {
        console.error('Guruh chatini boshlashda xatolik:', err);
        showToast(err?.message || t('common.error'), 'error');
      } finally {
        setPendingCall((prev) => (prev?.targetUserId === groupId ? null : prev));
      }
    },
    [client, currentUser, t]
  );

  const endGroupCall = useCallback(
    async ({ groupId, isVideo = false, call } = {}) => {
      if (!groupId || !currentUser?.id) return;
      const fullName =
        [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ').trim() ||
        currentUser.username ||
        'Foydalanuvchi';

      // DARHOL "Ulanilmoqda..." modalini ochamiz
      setPendingCall({
        callId: existingStreamCallId || groupId,
        targetUserId: groupId,
        targetName: groupName || 'Guruh',
        targetAvatar: groupAvatar || null,
        isVideo: video,
        isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
      });

      try {
        await supabase
          .from('group_calls')
          .update({ status: 'ended', ended_at: new Date().toISOString() })
          .eq('group_id', groupId)
          .eq('status', 'active');

        await supabase.from('messages').insert({
          group_id: groupId,
          user_id: currentUser.id,
          sender_id: currentUser.id,
          content: `${fullName} ${isVideo ? 'video chatni' : 'ovozli chatni'} tugatdi`,
          type: 'system',
          message_type: 'system',
        });

        if (call) {
          await call.endCall().catch(() => call.leave().catch(() => {}));
        }
      } catch (err) {
        console.error('Guruh chatini tugatishda xatolik:', err);
      }
    },
    [currentUser]
  );

  const value = useMemo(
    () => ({ startCall, startGroupCall, endGroupCall, hasActiveCall, isReady: !!client }),
    [startCall, startGroupCall, endGroupCall, hasActiveCall, client]
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      <CallOrchestrator pendingCall={pendingCall} onCancelPending={handleCancelPending} />
    </CallContext.Provider>
  );
};

const CallAudioRenderer = () => {
  const { useRemoteParticipants } = useCallStateHooks();
  const remoteParticipants = useRemoteParticipants();
  if (!Array.isArray(remoteParticipants) || remoteParticipants.length === 0) return null;
  return <ParticipantsAudio participants={remoteParticipants} />;
};

const CallOrchestrator = ({ pendingCall, onCancelPending }) => {
  const { t } = useTranslation();
  const calls = useCalls();
  const currentUser = useSelector(selectUser);
  const [isMinimized, setIsMinimized] = useState(false);

  const currentUserIdStr = currentUser?.id ? String(currentUser.id) : null;

  const ringingCall = useMemo(
    () => calls.find((c) => c.state.callingState === CallingState.RINGING),
    [calls]
  );

  const activeCall = useMemo(
    () =>
      calls.find((c) =>
        [CallingState.JOINED, CallingState.JOINING, CallingState.RECONNECTING].includes(
          c.state.callingState
        )
      ),
    [calls]
  );

  // SW Event listener'lar to'g'ri obyektga murojaat qilishi uchun Ref
  const ringingCallRef = useRef(ringingCall);
  useEffect(() => {
    ringingCallRef.current = ringingCall;
  }, [ringingCall]);

  // Gudok ovozi va chaqiruv holatini boshqarish
  useEffect(() => {
    if (ringingCall) {
      const isIncoming = String(ringingCall.state.createdBy?.id) !== currentUserIdStr;
      ringtoneEngine.start(isIncoming ? 'incoming' : 'outgoing');
    } else {
      ringtoneEngine.stop();
    }

    return () => {
      ringtoneEngine.stop();
    };
  }, [ringingCall, currentUserIdStr]);

  // Service Worker'dan keluvchi barcha xabarlar va Push harakatlarini tinglash
  useEffect(() => {
    const handleServiceWorkerMessage = async (event) => {
      const { type } = event.data || {};
      const currentRingingCall = ringingCallRef.current;

      if (type === 'INCOMING_CALL_RING') {
        ringtoneEngine.start('incoming');
      } else if (type === 'STOP_CALL_RING') {
        ringtoneEngine.stop();
      } else if (type === 'DECLINE_CALL' && currentRingingCall) {
        ringtoneEngine.stop();
        try {
          await currentRingingCall.leave({ reject: true });
        } catch (e) {
          console.error("Qo'ng'iroqni rad etishda xatolik:", e);
        }
      } else if (type === 'ANSWER_CALL' && currentRingingCall) {
        ringtoneEngine.stop();
        try {
          await currentRingingCall.join();
        } catch (e) {
          console.error("Qo'ng'iroqqa ulanishda xatolik:", e);
        }
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }

    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
    };
  }, []);

  // Push notification bosilganda URL'dagi autoAnswer parametri orqali javob berish
  useEffect(() => {
    if (!ringingCall) return;

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('autoAnswer') === 'true') {
      ringtoneEngine.stop();
      ringingCall.join().catch((err) => {
        console.error("Avto javob berishda xatolik:", err);
      });

      // URL parametrlarini tozalash
      urlParams.delete('autoAnswer');
      const newSearch = urlParams.toString();
      const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : '');
      window.history.replaceState({}, document.title, newUrl);
    }
  }, [ringingCall]);

  useEffect(() => {
    if (activeCall) setIsMinimized(false);
  }, [activeCall?.cid]);

  if (ringingCall) {
    return (
      <StreamCall call={ringingCall}>
        <RingingCallOverlay />
      </StreamCall>
    );
  }

  if (activeCall) {
    return (
      <StreamCall call={activeCall}>
        <CallAudioRenderer />
        {isMinimized ? (
          <CallBar onExpand={() => setIsMinimized(false)} />
        ) : (
          <ActiveCallRoom onMinimize={() => setIsMinimized(true)} />
        )}
      </StreamCall>
    );
  }

  if (pendingCall) {
    return (
      <m.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="fixed inset-0 z-[10000] bg-neutral-950/95 backdrop-blur-3xl flex flex-col justify-between items-center p-8 sm:p-12 text-white safe-area-inset"
      >
        <div className="flex flex-col items-center gap-4 mt-16 text-center">
          <div className="w-28 h-28 rounded-full bg-neutral-800 border-2 border-white/20 flex items-center justify-center overflow-hidden shadow-2xl">
            {pendingCall.targetAvatar ? (
              <img src={pendingCall.targetAvatar} alt={pendingCall.targetName} className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl font-bold text-white/75">
                {(pendingCall.targetName || 'U').charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <h2 className="text-2xl font-bold tracking-tight">{pendingCall.targetName}</h2>
          <p className="text-sm font-medium text-emerald-400 animate-pulse">
            {pendingCall.isOffline ? t('call.waiting') : t('call.connecting')}
          </p>
        </div>

        <div className="mb-10 flex flex-col items-center gap-2">
          <m.button
            whileTap={{ scale: 0.88 }}
            onClick={onCancelPending}
            className="w-[72px] h-[72px] rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-lg shadow-red-600/40"
          >
            <PhoneOff size={30} />
          </m.button>
          <span className="text-xs text-white/65 font-medium">{t('common.cancel')}</span>
        </div>
      </m.div>
    );
  }

  return null;
};

export default GlobalCallLayer;
