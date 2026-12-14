import React, { useCallback, useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import { Phone, PhoneOff } from 'lucide-react';
import { useCall, useCallStateHooks } from '@stream-io/video-react-sdk';
import { selectUser } from '../../redux/authSlice';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { useTranslation } from '../../i18n';
import { logCallHistoryMessage } from './GlobalCallLayer';

/**
 * RingingCallOverlay - Kiruvchi va chiquvchi qo'ng'iroqlar oynasi.
 * Telegram/WhatsApp uslubidagi avtomatik ovoz signali (Ringtone va Gudok) bilan.
 */
const RingingCallOverlay = () => {
  const { t } = useTranslation();
  const call = useCall();
  const { useCallMembers } = useCallStateHooks();
  const members = useCallMembers();
  const currentUser = useSelector(selectUser);
  const [isResponding, setIsResponding] = useState(false);

  const isIncoming = !call?.isCreatedByMe;

  const otherMember = members?.find((mem) => mem.user_id !== currentUser?.id);
  const otherName = otherMember?.user?.name || 'Foydalanuvchi';
  const otherImage = otherMember?.user?.image;

  // Telegram / WhatsApp uslubidagi ovoz signallari (Web Audio API)
  useEffect(() => {
    if (!call) return;

    let audioCtx = null;
    let intervalId = null;
    let isStopped = false;

    const startAudio = async () => {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioCtx = new AudioContextClass();

        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }

        if (isIncoming) {
          // KIRUVCHI QO'NG'IROQ: Telegram uslubidagi ohangdor melodiya
          const playIncomingMelody = () => {
            if (isStopped || !audioCtx) return;
            const now = audioCtx.currentTime;
            
            // Telegram chime akkordlari (E5, G#5, B5, E6)
            const notes = [
              { freq: 659.25, time: 0, duration: 0.15 },
              { freq: 830.61, time: 0.15, duration: 0.15 },
              { freq: 987.77, time: 0.30, duration: 0.15 },
              { freq: 1318.51, time: 0.45, duration: 0.30 },
              { freq: 987.77, time: 0.80, duration: 0.15 },
              { freq: 1318.51, time: 0.95, duration: 0.40 }
            ];

            notes.forEach((note) => {
              const osc = audioCtx.createOscillator();
              const gain = audioCtx.createGain();

              osc.type = 'sine';
              osc.frequency.setValueAtTime(note.freq, now + note.time);

              gain.gain.setValueAtTime(0.001, now + note.time);
              gain.gain.exponentialRampToValueAtTime(0.25, now + note.time + 0.03);
              gain.gain.exponentialRampToValueAtTime(0.001, now + note.time + note.duration);

              osc.connect(gain);
              gain.connect(audioCtx.destination);

              osc.start(now + note.time);
              osc.stop(now + note.time + note.duration);
            });
          };

          playIncomingMelody();
          intervalId = setInterval(playIncomingMelody, 2400);
        } else {
          // CHIQUVCHI QO'NG'IROQ: Mayin va zamonaviy dialtone (Gudok)
          const playOutgoingGudok = () => {
            if (isStopped || !audioCtx) return;
            const now = audioCtx.currentTime;

            const osc1 = audioCtx.createOscillator();
            const osc2 = audioCtx.createOscillator();
            const gain = audioCtx.createGain();

            osc1.type = 'sine';
            osc2.type = 'sine';
            osc1.frequency.setValueAtTime(425, now);
            osc2.frequency.setValueAtTime(450, now);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.12, now + 0.05);
            gain.gain.setValueAtTime(0.12, now + 1.2);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(audioCtx.destination);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 1.25);
            osc2.stop(now + 1.25);
          };

          playOutgoingGudok();
          intervalId = setInterval(playOutgoingGudok, 3600);
        }
      } catch (e) {
        console.warn("Ovozni ijro etishda xatolik:", e);
      }
    };

    startAudio();

    // Qo'ng'iroq qabul qilinganda, rad etilganda yoki komponent yopilganda ovozni o'chirish
    return () => {
      isStopped = true;
      if (intervalId) clearInterval(intervalId);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    };
  }, [call, isIncoming]);

  const handleAccept = useCallback(async () => {
    if (!call || isResponding) return;
    setIsResponding(true);
    triggerHaptic?.('medium');
    try {
      await call.join();
    } catch (err) {
      console.error("Qo'ng'iroqni qabul qilishda xatolik:", err);
      showToast("Qo'ng'iroqqa ulanib bo'lmadi", 'error');
    } finally {
      setIsResponding(false);
    }
  }, [call, isResponding]);

  const handleDecline = useCallback(async () => {
    if (!call || isResponding) return;
    setIsResponding(true);
    triggerHaptic?.('light');
    if (currentUser?.id && otherMember?.user_id) {
      const label = `📞 ${isIncoming ? t('call.declined') : t('call.missed')}`;
      logCallHistoryMessage(currentUser.id, otherMember.user_id, label);
    }
    try {
      await call.leave({ reject: true, reason: isIncoming ? 'decline' : 'cancel' });
    } catch (err) {
      console.warn("Qo'ng'iroqni yakunlashda ogohlantirish:", err);
    } finally {
      setIsResponding(false);
    }
  }, [call, isResponding, isIncoming, currentUser?.id, otherMember?.user_id, t]);

  if (!call) return null;

  return (
    <AnimatePresence>
      <m.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="fixed inset-0 z-[10000] bg-neutral-950/95 backdrop-blur-3xl flex flex-col justify-between items-center p-8 sm:p-12 text-white safe-area-inset"
      >
        {/* Yuqori qism: Profil ma'lumoti */}
        <div className="flex flex-col items-center gap-4 mt-12 text-center">
          <div className="relative">
            <m.div
              animate={{ scale: [1, 1.25, 1], opacity: [0.3, 0.05, 0.3] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="absolute -inset-4 rounded-full bg-emerald-500/20"
            />
            <div className="w-28 h-28 rounded-full bg-neutral-800 border-2 border-white/20 flex items-center justify-center overflow-hidden shadow-2xl relative z-10">
              {otherImage ? (
                <img src={otherImage} alt={otherName} className="w-full h-full object-cover" />
              ) : (
                <span className="text-4xl font-bold text-white/70">
                  {otherName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-bold tracking-tight">{otherName}</h2>
            <p className="text-sm font-medium text-emerald-400 tracking-wide animate-pulse">
              {isIncoming ? "Kiruvchi video qo'ng'iroq..." : "Chaqirilmoqda..."}
            </p>
          </div>
        </div>

        {/* Pastki qism: Telegram / WhatsApp uslubidagi tugmalar */}
        <div className="w-full max-w-sm flex items-center justify-around mb-8">
          {isIncoming ? (
            <>
              <div className="flex flex-col items-center gap-2">
                <m.button
                  whileTap={{ scale: 0.88 }}
                  disabled={isResponding}
                  onClick={handleDecline}
                  className="w-[72px] h-[72px] rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-lg shadow-red-600/40 border border-red-500/30 disabled:opacity-50"
                >
                  <PhoneOff size={32} />
                </m.button>
                <span className="text-xs text-white/60 font-medium">Rad etish</span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <m.button
                  whileTap={{ scale: 0.88 }}
                  animate={{ scale: [1, 1.08, 1] }}
                  transition={{ duration: 1.5, repeat: Infinity }}
                  disabled={isResponding}
                  onClick={handleAccept}
                  className="w-[72px] h-[72px] rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/40 border border-emerald-400/30 disabled:opacity-50"
                >
                  <Phone size={32} />
                </m.button>
                <span className="text-xs text-white/60 font-medium">Qabul qilish</span>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <m.button
                whileTap={{ scale: 0.88 }}
                disabled={isResponding}
                onClick={handleDecline}
                className="w-[72px] h-[72px] rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-lg shadow-red-600/40 border border-red-500/30 disabled:opacity-50"
              >
                <PhoneOff size={32} />
              </m.button>
              <span className="text-xs text-white/60 font-medium">Bekor qilish</span>
            </div>
          )}
        </div>
      </m.div>
    </AnimatePresence>
  );
};

export default RingingCallOverlay;
