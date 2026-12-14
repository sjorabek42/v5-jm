import React, { useState, useEffect } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { 
  Lock, 
  KeyRound, 
  Smartphone, 
  Eye, 
  EyeOff, 
  Loader2, 
  ChevronRight, 
  ChevronDown,
  Clock, 
  ShieldAlert,
  Check,
  UserPlus
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { selectUser } from '../../redux/authSlice';
import { supabase } from '../../config/supabaseClient';
import { getOrCreateDeviceId } from '../../utils/deviceSession';
import { showToast } from '../../utils/notificationManager';
import PrivacyExceptionsModal from './PrivacyExceptionsModal';
import { useAuth } from '../../hooks/useAuth';
import SettingsSubHeader from './SettingsSubHeader';
import DevicesTab from './DevicesTab';
import PasscodeScreen from '../ui/PasscodeScreen';

const springTransition = { type: 'spring', stiffness: 400, damping: 28 };

const PRIVACY_OPTIONS = [
  { id: 'everyone', label: 'Hamma' },
  { id: 'contacts', label: 'Kontaktlarim' },
  { id: 'nobody', label: 'Hech kim' },
];

// Liquid Glass Card Wrapper (allowOverflow prop qo'shildi)
const GlassSectionCard = ({ children, className = '', allowOverflow = false }) => (
  <m.div
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={springTransition}
    className={`bg-white/40 dark:bg-neutral-900/40 backdrop-blur-2xl border border-white/60 dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-[0_8px_32px_rgba(0,0,0,0.03)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] relative ${
      allowOverflow ? 'overflow-visible' : 'overflow-hidden'
    } ${className}`}
  >
    <div className="absolute inset-0 bg-gradient-to-tr from-white/20 via-transparent to-white/5 dark:from-white/5 dark:to-transparent pointer-events-none rounded-3xl" />
    <div className="relative z-10">{children}</div>
  </m.div>
);

// iOS Floating Popover Select Item Row
const IOSPrivacySelectRow = ({ label, value, onChange, category, userId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [exceptionsOpen, setExceptionsOpen] = useState(false);
  const selectedOption = PRIVACY_OPTIONS.find((o) => o.id === value) || PRIVACY_OPTIONS[0];

  return (
    <div className={`flex items-center justify-between py-3 px-1 border-b border-black/5 dark:border-white/5 last:border-b-0 relative ${
      isOpen ? 'z-[9999]' : 'z-10'
    }`}>
      <span className="text-[14.5px] font-semibold text-neutral-800 dark:text-white">
        {label}
      </span>
      
      <div className="relative">
        <m.button
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="h-9 px-3.5 bg-white/50 dark:bg-white/[0.08] backdrop-blur-xl text-neutral-800 dark:text-neutral-200 rounded-xl border border-white/70 dark:border-white/10 flex items-center gap-2 text-[13px] font-semibold transition-all shadow-sm active:bg-white/70 dark:active:bg-white/15"
        >
          <span className="text-[var(--accent)] font-bold">{selectedOption.label}</span>
          <ChevronDown
            size={14}
            className={`text-neutral-400 transition-transform duration-300 ${isOpen ? 'rotate-180 text-[var(--accent)]' : ''}`}
          />
        </m.button>

        <AnimatePresence>
          {isOpen && (
            <>
              {/* Overlay backdrop */}
              <div className="fixed inset-0 z-[9998]" onClick={() => setIsOpen(false)} />
              
              {/* Floating iOS Popover Menu */}
              <m.div
                initial={{ opacity: 0, scale: 0.88, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: -8 }}
                transition={springTransition}
                className="absolute right-0 top-full mt-2 w-48 z-[9999] p-1.5 bg-white/90 dark:bg-neutral-900/95 backdrop-blur-3xl rounded-2xl border border-white/80 dark:border-white/15 shadow-[0_16px_40px_rgba(0,0,0,0.2)] dark:shadow-[0_16px_40px_rgba(0,0,0,0.7)] overflow-hidden"
              >
                <div className="space-y-1">
                  {PRIVACY_OPTIONS.map((opt) => {
                    const isSelected = opt.id === value;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChange(opt.id);
                          setIsOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${
                          isSelected
                            ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                            : 'text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {isSelected && <Check size={14} className="text-[var(--accent)] stroke-[2.5]" />}
                      </button>
                    );
                  })}
                </div>

                {category && (
                  <div className="mt-1.5 pt-1.5 border-t border-black/5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        setExceptionsOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <UserPlus size={14} className="text-[var(--accent)]" />
                      <span>Istisnolar qo'shish</span>
                    </button>
                  </div>
                )}
              </m.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {category && (
        <PrivacyExceptionsModal
          isOpen={exceptionsOpen}
          onClose={() => setExceptionsOpen(false)}
          category={category}
          userId={userId}
        />
      )}
    </div>
  );
};

const SecurityPrivacyPage = () => {
  const currentUser = useSelector(selectUser);
  const { changePassword, updateProfile } = useAuth();
  
  const [tab, setTab] = useState('main'); // main | passcode | devices
  const [passcodeMode, setPasscodeMode] = useState(null);
  const [savingPasscode, setSavingPasscode] = useState(false);

  const [canDoSensitive, setCanDoSensitive] = useState(null);
  const [sessionAgeDays, setSessionAgeDays] = useState(null);

  const [newPassword, setNewPassword] = useState('');
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [privacy, setPrivacy] = useState(currentUser?.privacy_settings || {
    avatar: 'everyone', 
    last_seen: 'contacts', 
    bio: 'everyone', 
    email: 'nobody', 
    invite_to_groups: 'everyone',
  });

  const hasPasscode = Boolean(currentUser?.app_passcode);

  useEffect(() => {
    const check = async () => {
      const deviceId = getOrCreateDeviceId();
      const { data } = await supabase.rpc('can_perform_sensitive_action', { p_device_id: deviceId });
      setCanDoSensitive(!!data);

      const { data: session } = await supabase
        .from('user_sessions')
        .select('created_at')
        .eq('user_id', currentUser.id)
        .eq('device_id', deviceId)
        .maybeSingle();

      if (session) {
        const days = Math.floor((Date.now() - new Date(session.created_at).getTime()) / 86_400_000);
        setSessionAgeDays(days);
      }
    };
    if (currentUser?.id) check();
  }, [currentUser?.id]);

  const handlePasscodeSuccess = async (entered) => {
    setSavingPasscode(true);
    try {
      if (passcodeMode === 'remove') {
        await updateProfile({ app_passcode: null });
        showToast("Ilova paroli o'chirildi", 'success');
        setPasscodeMode(null);
      } else if (passcodeMode === 'setup') {
        await updateProfile({ app_passcode: entered });
        showToast("Ilova paroli o'rnatildi", 'success');
        setPasscodeMode(null);
      } else if (passcodeMode === 'change') {
        setPasscodeMode('setup');
      }
    } finally {
      setSavingPasscode(false);
    }
  };

  const handleChangePassword = async () => {
    if (!canDoSensitive) {
      showToast(`Bu qurilma hali ${7 - (sessionAgeDays ?? 0)} kun yosh — xavfsizlik uchun parolni faqat 7 kundan keyin o'zgartirish mumkin`, 'error', { duration: 5000 });
      return;
    }
    if (newPassword.length < 6) { 
      showToast('Parol kamida 6 belgi bo\'lishi kerak', 'error'); 
      return; 
    }
    setPasswordSaving(true);
    const res = await changePassword(newPassword);
    setPasswordSaving(false);
    if (res?.success) { 
      showToast('Parol muvaffaqiyatli yangilandi', 'success'); 
      setNewPassword(''); 
    } else {
      showToast(res?.error || 'Xatolik yuz berdi', 'error');
    }
  };

  const handlePrivacyChange = async (category, value) => {
    const updated = { ...privacy, [category]: value };
    setPrivacy(updated);
    await updateProfile({ privacy_settings: updated });
  };

  // Qurilmalar ro'yxati oynasi
  if (tab === 'devices') {
    return (
      <div className="flex-1 flex flex-col min-h-0 bg-neutral-100/70 dark:bg-black transition-colors duration-300">
        <SettingsSubHeader title="Qurilmalar va Seanslar" onBackOverride={() => setTab('main')} />
        
        {!canDoSensitive && sessionAgeDays !== null && (
          <m.div 
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-4 mt-4 flex items-start gap-3 p-4 rounded-3xl bg-amber-500/10 backdrop-blur-xl border border-amber-500/20 text-amber-600 dark:text-amber-400"
          >
            <ShieldAlert size={18} className="shrink-0 mt-0.5 text-amber-500" />
            <p className="text-[12.5px] leading-relaxed font-semibold">
              Bu qurilma {sessionAgeDays} kunlik. Xavfsizlik qoidalariga ko'ra, boshqa seanslarni tugatish uchun 7 kun to'lishi kerak.
            </p>
          </m.div>
        )}
        
        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-4">
          <DevicesTab userId={currentUser?.id} canRevoke={canDoSensitive} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-neutral-100/70 dark:bg-black transition-colors duration-300 select-none">
      <SettingsSubHeader title="Xavfsizlik va Maxfiylik" />

      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-6 space-y-5 max-w-xl mx-auto w-full pb-32">

        {/* 1-BO'LIM: ILOVA QULFI (PASSCODE) */}
        <div className="space-y-2">
          <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-400">
            Ilova Qulfi
          </span>
          <GlassSectionCard className="!p-0">
            <m.button
              whileTap={{ scale: 0.98 }}
              onClick={() => setPasscodeMode(hasPasscode ? 'remove' : 'setup')}
              className="w-full flex items-center gap-3.5 p-4 hover:bg-white/40 dark:hover:bg-white/5 transition-colors text-left border-b border-black/5 dark:border-white/5 last:border-b-0"
            >
              <div className="w-9 h-9 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center shrink-0 border border-red-500/20">
                <Lock size={18} strokeWidth={2.3} />
              </div>
              <span className="flex-1 text-[14.5px] font-bold text-neutral-900 dark:text-white">
                {hasPasscode ? "Ilova parolini o'chirish" : "Ilova parolini o'rnatish"}
              </span>
              <ChevronRight size={17} className="text-neutral-400" />
            </m.button>

            {hasPasscode && (
              <m.button
                whileTap={{ scale: 0.98 }}
                onClick={() => setPasscodeMode('change')}
                className="w-full flex items-center gap-3.5 p-4 hover:bg-white/40 dark:hover:bg-white/5 transition-colors text-left"
              >
                <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/20">
                  <KeyRound size={18} strokeWidth={2.3} />
                </div>
                <span className="flex-1 text-[14.5px] font-bold text-neutral-900 dark:text-white">
                  Ilova parolini o'zgartirish
                </span>
                <ChevronRight size={17} className="text-neutral-400" />
              </m.button>
            )}
          </GlassSectionCard>
        </div>

        {/* 2-BO'LIM: HISOB PAROLI (ACCOUNT PASSWORD) */}
        <div className="space-y-5">
          <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-400">
            Hisob Paroli
          </span>
          <GlassSectionCard className="space-y-5">
            {!canDoSensitive && sessionAgeDays !== null && (
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 backdrop-blur-md">
                <Clock size={16} className="shrink-0 mt-0.5 text-amber-500" />
                <p className="text-[12px] leading-snug font-semibold">
                  Yangi qurilma o'rnatilgan: Xavfsizlik uchun parolni <b>{7 - sessionAgeDays} kundan keyin</b> o'zgartira olasiz.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <div className="relative flex-1">
                <input
                  type={showPasswordText ? 'text' : 'password'}
                  placeholder="Yangi parol kiriting"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={!canDoSensitive}
                  className="w-full h-12 pl-4 pr-10 bg-white/40 dark:bg-white/[0.06] backdrop-blur-2xl border border-white/60 dark:border-white/10 focus:border-[var(--accent)]/70 focus:ring-2 focus:ring-[var(--accent)]/20 rounded-2xl text-[14.5px] font-semibold text-neutral-900 dark:text-white outline-none transition-all placeholder:text-neutral-400 dark:placeholder:text-neutral-500 disabled:opacity-50 shadow-[0_4px_20px_rgba(0,0,0,0.02)]"
                />
                <m.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() => setShowPasswordText(!showPasswordText)}
                  disabled={!canDoSensitive}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-white transition-colors disabled:opacity-50"
                >
                  {showPasswordText ? <EyeOff size={17} /> : <Eye size={17} />}
                </m.button>
              </div>

              <m.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={handleChangePassword}
                disabled={passwordSaving || !canDoSensitive || !newPassword}
                className="h-12 px-5 bg-gradient-to-r from-[var(--accent)] to-blue-600 text-white rounded-2xl font-bold text-[13.5px] transition-all disabled:opacity-40 shrink-0 flex items-center justify-center min-w-[100px] shadow-[0_8px_20px_rgba(0,122,255,0.3)] border border-white/20"
              >
                {passwordSaving ? <Loader2 size={17} className="animate-spin" /> : 'Yangilash'}
              </m.button>
            </div>
          </GlassSectionCard>
        </div>

        {/* 3-BO'LIM: QURILMALAR VA SEANSLAR */}
        <div className="space-y-2">
          <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-400">
            Faol seanslar
          </span>
          <GlassSectionCard className="!p-0">
            <m.button
              whileTap={{ scale: 0.98 }}
              onClick={() => setTab('devices')}
              className="w-full flex items-center gap-3.5 p-4 hover:bg-white/40 dark:hover:bg-white/5 transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0 border border-emerald-500/20">
                <Smartphone size={18} strokeWidth={2.3} />
              </div>
              <div className="flex-1">
                <p className="text-[14.5px] font-bold text-neutral-900 dark:text-white">
                  Qurilmalar / Seanslar
                </p>
                <p className="text-[11.5px] font-medium text-neutral-400 dark:text-neutral-400">
                  Barcha faol qurilmalarni boshqarish
                </p>
              </div>
              <ChevronRight size={17} className="text-neutral-400" />
            </m.button>
          </GlassSectionCard>
        </div>

        {/* 4-BO'LIM: MAXFIYLIK SOZLAMALARI */}
        <div className="space-y-2">
          <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-400">
            Maxfiylik sozlamalari
          </span>
          
          <GlassSectionCard allowOverflow className="space-y-0.5">
            <IOSPrivacySelectRow 
              label="Profil rasmi" 
              value={privacy.avatar} 
              onChange={(val) => handlePrivacyChange('avatar', val)} 
              category="avatar"
              userId={currentUser?.id}
            />
            <IOSPrivacySelectRow 
              label="Oxirgi onlayn vaqt" 
              value={privacy.last_seen} 
              onChange={(val) => handlePrivacyChange('last_seen', val)} 
              category="last_seen"
              userId={currentUser?.id}
            />
            <IOSPrivacySelectRow 
              label="Bio" 
              value={privacy.bio} 
              onChange={(val) => handlePrivacyChange('bio', val)} 
              category="bio"
              userId={currentUser?.id}
            />
            <IOSPrivacySelectRow 
              label="Email manzili" 
              value={privacy.email} 
              onChange={(val) => handlePrivacyChange('email', val)} 
              category="email"
              userId={currentUser?.id}
            />
            <IOSPrivacySelectRow 
              label="Guruh va kanallarga qo'shish" 
              value={privacy.invite_to_groups} 
              onChange={(val) => handlePrivacyChange('invite_to_groups', val)} 
              category="invite_to_groups"
              userId={currentUser?.id}
            />
          </GlassSectionCard>
        </div>

      </div>

      {/* MODAL: PASSCODE SCREEN */}
      <AnimatePresence>
        {passcodeMode && (
          <m.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={springTransition}
            className="fixed inset-0 z-[1100] bg-white dark:bg-black"
          >
            <PasscodeScreen
              mode={passcodeMode === 'change' ? 'remove' : passcodeMode}
              savedPasscode={currentUser?.app_passcode}
              onSuccess={handlePasscodeSuccess}
              onClose={() => setPasscodeMode(null)}
            />
            {savingPasscode && (
              <div className="absolute inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center z-20">
                <Loader2 className="animate-spin text-white" size={32} />
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SecurityPrivacyPage;