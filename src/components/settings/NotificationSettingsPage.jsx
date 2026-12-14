import React, { useState } from 'react';
import { m } from 'framer-motion';
import {
  ShieldCheck,
  Users,
  Radio,
  User,
  MessageCircle,
  Volume2,
  Smartphone,
  Bell,
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { selectUser } from '../../redux/authSlice';
import { useAuth } from '../../hooks/useAuth';
import { useNotificationPermission } from '../../hooks/useNotificationPermission';
import { subscribeToWebPush } from '../../lib/getStream';
import { triggerHaptic, playReceiveSound, showToast } from '../../utils/notificationManager';
import { useTranslation } from '../../i18n';
import SettingsSubHeader from './SettingsSubHeader';

const TYPES = [
  { key: 'private', labelKey: 'chat.private_chat', Icon: User },
  { key: 'group', labelKey: 'chat.group', Icon: Users },
  { key: 'channel', labelKey: 'chat.channel', Icon: Radio },
];

const TogglePill = ({ checked, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-12 h-7 rounded-full relative transition-colors duration-200 ${
      checked ? 'bg-[var(--accent)]' : 'bg-neutral-300 dark:bg-white/20'
    }`}
  >
    <m.div
      animate={{ x: checked ? 22 : 2 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className="absolute top-1 w-5 h-5 bg-white rounded-full shadow-md"
    />
  </button>
);

const NotificationSettingsPage = () => {
  const { t } = useTranslation();
  const currentUser = useSelector(selectUser);
  const { updateProfile } = useAuth();
  const { permission, requestPermission } = useNotificationPermission();

  const [prefs, setPrefs] = useState(
    () =>
      currentUser?.notification_prefs || {
        group: true,
        channel: true,
        private: true,
      }
  );
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return localStorage.getItem('app_notif_sound') !== 'false';
    } catch {
      return true;
    }
  });
  const [vibrateOn, setVibrateOn] = useState(() => {
    try {
      return localStorage.getItem('app_notif_vibrate') !== 'false';
    } catch {
      return true;
    }
  });

  const handleToggleType = async (key) => {
    triggerHaptic('light');
    const updated = { ...prefs, [key]: !prefs[key] };
    setPrefs(updated);
    try {
      localStorage.setItem('app_notif_prefs', JSON.stringify(updated));
    } catch {
      /* ignore */
    }
    await updateProfile({ notification_prefs: updated });
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    try {
      localStorage.setItem('app_notif_sound', String(next));
    } catch {
      /* ignore */
    }
    if (next) playReceiveSound();
    triggerHaptic('light');
  };

  const handleToggleVibrate = () => {
    const next = !vibrateOn;
    setVibrateOn(next);
    try {
      localStorage.setItem('app_notif_vibrate', String(next));
    } catch {
      /* ignore */
    }
    if (next) triggerHaptic('medium');
  };

  const handleEnablePush = async () => {
    const granted = await requestPermission();
    if (granted) {
      try {
        await subscribeToWebPush();
        showToast(t('notif.enabled'), 'success');
      } catch {
        /* fallback */
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-black transition-colors duration-300">
      <SettingsSubHeader title={t('settings.notifications')} />
      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-5 py-5 space-y-5 pb-safe">
        {/* Push Permission Card */}
        <div className="flex items-center gap-3.5 p-4 rounded-[22px] glass-liquid-card border border-black/5 dark:border-white/10">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              permission === 'granted'
                ? 'bg-emerald-500/15 text-emerald-500'
                : 'bg-[var(--accent)]/15 text-[var(--accent)]'
            }`}
          >
            {permission === 'granted' ? <ShieldCheck size={20} /> : <Bell size={20} />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14.5px] font-semibold text-neutral-900 dark:text-white truncate">
              {permission === 'granted'
                ? t('notif.enabled')
                : permission === 'denied'
                  ? t('notif.denied')
                  : t('settings.notifications')}
            </p>
            <p className="text-[12px] text-neutral-500 dark:text-white/50 mt-0.5">
              {permission === 'denied'
                ? 'Brauzer sozlamalaridan ruxsat bering'
                : 'Push bildirishnomalar'}
            </p>
          </div>
          {permission !== 'granted' && permission !== 'denied' && (
            <m.button
              whileTap={{ scale: 0.94 }}
              onClick={handleEnablePush}
              className="px-3.5 py-2 bg-[var(--accent)] text-white rounded-xl text-[12.5px] font-semibold shrink-0 shadow-md shadow-[var(--accent)]/25"
            >
              {t('common.confirm')}
            </m.button>
          )}
        </div>

        {/* Sound & Vibration */}
        <div className="rounded-[22px] glass-liquid-card border border-black/5 dark:border-white/10 divide-y divide-black/5 dark:divide-white/10 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5">
            <span className="flex items-center gap-3 text-[14.5px] font-medium text-neutral-900 dark:text-white">
              <Volume2 size={18} className="text-[var(--accent)]" />
              Ovoz (Sound)
            </span>
            <TogglePill checked={soundOn} onClick={handleToggleSound} />
          </div>

          <div className="flex items-center justify-between px-4 py-3.5">
            <span className="flex items-center gap-3 text-[14.5px] font-medium text-neutral-900 dark:text-white">
              <Smartphone size={18} className="text-[var(--accent)]" />
              Vibratsiya
            </span>
            <TogglePill checked={vibrateOn} onClick={handleToggleVibrate} />
          </div>
        </div>

        {/* Per-chat type */}
        <div className="rounded-[22px] glass-liquid-card border border-black/5 dark:border-white/10 divide-y divide-black/5 dark:divide-white/10 overflow-hidden">
          {TYPES.map(({ key, labelKey, Icon }) => (
            <div key={key} className="flex items-center justify-between px-4 py-3.5">
              <span className="flex items-center gap-3 text-[14.5px] font-medium text-neutral-900 dark:text-white">
                <Icon size={18} className="text-neutral-400" />
                {t(labelKey)}
              </span>
              <TogglePill checked={Boolean(prefs[key])} onClick={() => handleToggleType(key)} />
            </div>
          ))}
        </div>

        <p className="text-[11.5px] text-neutral-400 dark:text-white/40 px-2 flex items-start gap-1.5">
          <MessageCircle size={13} className="shrink-0 mt-0.5" />
          <span>O'chirilgan suhbat turlari uchun bildirishnoma kelmaydi.</span>
        </p>
      </div>
    </div>
  );
};

export default NotificationSettingsPage;
