import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { 
  Camera, Send, Check, Calendar, Loader2, AtSign, MapPin, Mail, X, ShieldCheck, Save
} from 'lucide-react';
import { m, AnimatePresence } from 'framer-motion';
import { selectUser } from '../../redux/authSlice';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../config/supabaseClient';
import { showToast } from '../../utils/notificationManager';
import Avatar from '../ui/Avatar';
import SettingsSubHeader from './SettingsSubHeader';

const MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
  'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
];

const PENDING_EMAIL_KEY = 'pending_email_change_state';

// iOS Style Wheel Column Component
const WheelColumn = ({ items, value, onChange }) => {
  const containerRef = useRef(null);
  const ITEM_HEIGHT = 44;

  useEffect(() => {
    const index = items.indexOf(value);
    if (index !== -1 && containerRef.current) {
      containerRef.current.scrollTop = index * ITEM_HEIGHT;
    }
  }, [value, items]);

  const handleScroll = (e) => {
    const scrollTop = e.target.scrollTop;
    const index = Math.round(scrollTop / ITEM_HEIGHT);
    if (items[index] !== undefined && items[index] !== value) {
      onChange(items[index]);
    }
  };

  return (
    <div className="relative h-[220px] flex-1 overflow-hidden select-none">
      <div className="absolute inset-x-1 top-1/2 -translate-y-1/2 h-[44px] bg-neutral-200/60 dark:bg-white/10 rounded-xl pointer-events-none border-y border-neutral-300/40 dark:border-white/10" />
      <div className="absolute inset-x-0 top-0 h-[88px] bg-gradient-to-b from-white dark:from-[#1c1c1e] to-transparent pointer-events-none z-10" />
      <div className="absolute inset-x-0 bottom-0 h-[88px] bg-gradient-to-t from-white dark:from-[#1c1c1e] to-transparent pointer-events-none z-10" />

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto custom-scrollbar-none py-[88px] snap-y snap-mandatory"
      >
        {items.map((item) => {
          const isSelected = item === value;
          return (
            <div
              key={item}
              className={`h-[44px] flex items-center justify-center snap-center text-center transition-all duration-200 ${
                isSelected
                  ? 'text-neutral-900 dark:text-white font-bold text-lg scale-105'
                  : 'text-neutral-400 dark:text-neutral-500 font-medium text-base opacity-40'
              }`}
            >
              {item}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// iOS Style Segmented Control (Gender)
const GenderSegmentedControl = ({ value, onChange }) => {
  const options = [
    { id: 'erkak', label: 'Erkak' },
    { id: 'ayol', label: 'Ayol' },
    { id: 'boshqa', label: 'Boshqa' },
  ];

  return (
    <div>
      <label className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider pl-1 mb-1.5 block">
        Jins
      </label>
      <div className="relative p-1 bg-neutral-100 dark:bg-[#1c1c1e] rounded-2xl flex items-center border border-neutral-200/60 dark:border-white/5">
        {options.map((opt) => {
          const isSelected = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`relative flex-1 py-2.5 text-[13.5px] font-semibold transition-colors duration-200 z-10 text-center select-none ${
                isSelected ? 'text-neutral-900 dark:text-white' : 'text-neutral-400 dark:text-white/40'
              }`}
            >
              {isSelected && (
                <m.div
                  layoutId="genderSegment"
                  className="absolute inset-0 bg-white dark:bg-[#2c2c2e] rounded-xl shadow-md border border-black/5 dark:border-white/10 -z-10"
                  transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                />
              )}
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const FormInput = ({ label, icon: Icon, endIcon: EndIcon, ...props }) => (
  <div className="relative">
    {label && (
      <label className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider pl-1 mb-1.5 block">
        {label}
      </label>
    )}
    <div className="relative flex items-center">
      {Icon && (
        <div className="absolute left-3.5 text-neutral-400 dark:text-neutral-500 pointer-events-none">
          <Icon size={17} />
        </div>
      )}
      <input
        {...props}
        className={`w-full h-12 bg-neutral-100 dark:bg-[#1c1c1e] text-neutral-900 dark:text-white text-[15px] font-medium rounded-2xl outline-none border border-neutral-200/60 dark:border-white/5 focus:border-[var(--accent)] focus:bg-white dark:focus:bg-[#252528] transition-all duration-200 placeholder:text-neutral-400 dark:placeholder:text-white/30 ${
          Icon ? 'pl-10' : 'px-4'
        } ${EndIcon ? 'pr-10' : 'pr-4'}`}
      />
      {EndIcon && <div className="absolute right-3.5 flex items-center">{EndIcon}</div>}
    </div>
  </div>
);

const ProfileSettingsPage = () => {
  const currentUser = useSelector(selectUser);
  const { updateProfile, uploadAvatar } = useAuth();

  const fileInputRef = useRef(null);
  const checkTimer = useRef(null);

  const [form, setForm] = useState({
    username: currentUser?.username ?? '',
    first_name: currentUser?.first_name ?? '',
    last_name: currentUser?.last_name ?? '',
    bio: currentUser?.bio ?? '',
    dob: currentUser?.dob ?? '',
    gender: currentUser?.gender ?? 'erkak',
    share_location: currentUser?.share_location ?? false,
    social_links: {
      instagram: currentUser?.social_links?.instagram ?? '',
      telegram: currentUser?.social_links?.telegram ?? '',
    },
  });

  const [usernameStatus, setUsernameStatus] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle');

  // Email Change Modal States
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailStep, setEmailStep] = useState('input');
  const [newEmail, setNewEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);

  // iOS Date Picker Modal State
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const initialDate = form.dob ? new Date(form.dob) : new Date(2000, 0, 1);
  const [tempYear, setTempYear] = useState(initialDate.getFullYear() || 2000);
  const [tempMonthIdx, setTempMonthIdx] = useState(initialDate.getMonth() || 0);
  const [tempDay, setTempDay] = useState(initialDate.getDate() || 1);

  // Ilova qayta yuklanganda kutilayotgan Email OTP holatini tiklash
  useEffect(() => {
    const savedState = localStorage.getItem(PENDING_EMAIL_KEY);
    if (savedState) {
      try {
        const { email, timestamp } = JSON.parse(savedState);
        // OTP kodi 1 soat davomida yaroqli bo'ladi
        if (Date.now() - timestamp < 3600000) {
          setNewEmail(email);
          setEmailStep('otp');
          setIsEmailModalOpen(true);
        } else {
          localStorage.removeItem(PENDING_EMAIL_KEY);
        }
      } catch (e) {
        localStorage.removeItem(PENDING_EMAIL_KEY);
      }
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      setForm({
        username: currentUser.username ?? '',
        first_name: currentUser.first_name ?? '',
        last_name: currentUser.last_name ?? '',
        bio: currentUser.bio ?? '',
        dob: currentUser.dob ?? '',
        gender: currentUser.gender ?? 'erkak',
        share_location: currentUser.share_location ?? false,
        social_links: {
          instagram: currentUser.social_links?.instagram ?? '',
          telegram: currentUser.social_links?.telegram ?? '',
        },
      });
    }
  }, [currentUser]);

  // Username tekshiruvi
  useEffect(() => {
    clearTimeout(checkTimer.current);
    if (!form.username || form.username === currentUser?.username) {
      setUsernameStatus(null);
      return;
    }
    if (!/^[a-z0-9_]{5,32}$/.test(form.username)) {
      setUsernameStatus('invalid');
      return;
    }

    setUsernameStatus('checking');
    checkTimer.current = setTimeout(async () => {
      try {
        const [profileRes, groupRes] = await Promise.all([
          supabase.from('profiles').select('id').eq('username', form.username).neq('id', currentUser?.id || '').maybeSingle(),
          supabase.from('groups').select('id').ilike('username', form.username).maybeSingle()
        ]);

        if (profileRes.data || groupRes.data) {
          setUsernameStatus('taken');
        } else {
          setUsernameStatus('free');
        }
      } catch (err) {
        console.error('Username check error:', err);
        setUsernameStatus(null);
      }
    }, 400);
  }, [form.username, currentUser?.username, currentUser?.id]);

  const handleChange = useCallback((field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleSocialChange = useCallback((platform, value) => {
    const cleaned = value.replace(/^@/, '').trim();
    setForm((prev) => ({ 
      ...prev, 
      social_links: { ...prev.social_links, [platform]: cleaned } 
    }));
  }, []);

  // Profil ma'lumotlarini qo'lda saqlash (Save button)
  const handleSave = async () => {
    if (usernameStatus === 'taken' || usernameStatus === 'invalid' || usernameStatus === 'checking') {
      showToast("Iltimos, to'g'ri va bo'sh username tanlang", "error");
      return;
    }

    setSaveStatus('saving');
    try {
      const res = await updateProfile({
        username: form.username.toLowerCase().trim(),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        bio: form.bio.trim(),
        dob: form.dob || null,
        gender: form.gender || null,
        share_location: form.share_location,
        social_links: form.social_links,
      });

      if (res?.success !== false) {
        setSaveStatus('saved');
        showToast("Ma'lumotlar saqlandi", "success");
        setTimeout(() => setSaveStatus('idle'), 2000);
      } else {
        setSaveStatus('idle');
        showToast("Saqlashda xatolik yuz berdi", "error");
      }
    } catch (err) {
      setSaveStatus('idle');
      showToast(err.message || "Xatolik yuz berdi", "error");
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    
    const reader = new FileReader();
    reader.onloadend = () => setAvatarPreview(reader.result);
    reader.readAsDataURL(file);

    setAvatarUploading(true);
    try {
      const res = await uploadAvatar(file);
      if (res?.success !== false) {
        showToast("Rasm yangilandi", "success");
      } else {
        showToast("Rasm yuklashda xatolik", "error");
      }
    } catch (err) {
      showToast(err.message || "Xatolik yuz berdi", "error");
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleShareLocationToggle = async (value) => {
    handleChange('share_location', value);
    if (value && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          await updateProfile({
            share_location: true,
            last_location: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            location_updated_at: new Date().toISOString(),
          });
          showToast('Joylashuvingiz ulashildi', 'success');
        },
        () => showToast('Joylashuvga ruxsat berilmadi', 'error')
      );
    } else if (!value) {
      await updateProfile({ share_location: false, last_location: null });
    }
  };

  const handleConfirmDate = () => {
    const formattedMonth = String(tempMonthIdx + 1).padStart(2, '0');
    const formattedDay = String(tempDay).padStart(2, '0');
    handleChange('dob', `${tempYear}-${formattedMonth}-${formattedDay}`);
    setIsDatePickerOpen(false);
  };

  // Email modalini yopish va holatni tozalash
  const closeEmailModal = () => {
    setIsEmailModalOpen(false);
    setEmailStep('input');
    setNewEmail('');
    setOtpCode('');
    localStorage.removeItem(PENDING_EMAIL_KEY);
  };

  // Email almashtirish uchun OTP yuborish
  const handleSendEmailOtp = async () => {
    const emailToUpdate = newEmail.trim().toLowerCase();
    if (!emailToUpdate || !/\S+@\S+\.\S+/.test(emailToUpdate)) {
      showToast("To'g'ri email manzilini kiriting", "error");
      return;
    }
    if (emailToUpdate === currentUser?.email?.toLowerCase()) {
      showToast("Yangi email hozirgisidan farq qilishi kerak", "error");
      return;
    }

    setEmailLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: emailToUpdate });
      if (error) throw error;

      // Email o'zgartirish jarayonini localStorage'da saqlab qo'yish
      localStorage.setItem(PENDING_EMAIL_KEY, JSON.stringify({
        email: emailToUpdate,
        timestamp: Date.now()
      }));

      showToast("Tasdiqlash kodi yangi emailga yuborildi", "success");
      setEmailStep('otp');
    } catch (err) {
      showToast(err.message || "Email yuborishda xatolik yuz berdi", "error");
    } finally {
      setEmailLoading(false);
    }
  };

  // OTP kodni tasdiqlash
  const handleVerifyEmailOtp = async () => {
    const cleanOtp = otpCode.trim();
    const cleanEmail = newEmail.trim().toLowerCase();

    if (!cleanOtp || cleanOtp.length < 6) {
      showToast("Tasdiqlash kodini to'liq kiriting", "error");
      return;
    }

    setEmailLoading(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanOtp,
        type: 'email_change'
      });

      if (error) throw error;

      showToast("Email muvaffaqiyatli o'zgartirildi", "success");
      closeEmailModal();
    } catch (err) {
      showToast(err.message || "Tasdiqlash kodi noto'g'ri yoki muddati o'tgan", "error");
    } finally {
      setEmailLoading(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const daysInMonth = new Date(tempYear, tempMonthIdx + 1, 0).getDate();
  const yearOptions = Array.from({ length: 85 }, (_, i) => currentYear - i);
  const dayOptions = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-black transition-colors duration-300 relative">
      
      {/* SubHeader va Indikator */}
      <div className="relative">
        <SettingsSubHeader title="Profilni tahrirlash" />
        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-xs font-semibold">
          {saveStatus === 'saving' && (
            <span className="text-amber-500 flex items-center gap-1 animate-pulse">
              <Loader2 size={13} className="animate-spin" /> Saqlanmoqda...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-emerald-500 flex items-center gap-1">
              <Check size={14} strokeWidth={2.5} /> Saqlandi
            </span>
          )}
        </div>
      </div>

      {/* Kontent konteyneri */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 py-6 pb-28 space-y-6 max-w-xl mx-auto w-full">
        
        {/* Avatar Section */}
        <div className="flex flex-col items-center justify-center py-2">
          <m.div 
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            className="relative group cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="p-1 rounded-full bg-gradient-to-tr from-[var(--accent)] to-purple-500 shadow-lg shadow-[var(--accent)]/15">
              <Avatar 
                src={avatarPreview ?? currentUser?.avatar_url} 
                firstName={form.first_name} 
                lastName={form.last_name} 
                userId={currentUser?.id} 
                size="3xl" 
                isRound 
              />
            </div>
            
            <div className="absolute bottom-0 right-0 p-2.5 rounded-full bg-[var(--accent)] text-white shadow-md border-2 border-white dark:border-black transform translate-x-1 translate-y-1">
              {avatarUploading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Camera size={16} strokeWidth={2.5} />
              )}
            </div>
          </m.div>
          
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          <p className="text-[12px] font-medium text-neutral-400 dark:text-white/40 mt-3">Rasm o'zgartirish uchun bosing</p>
        </div>

        {/* Form Inputs */}
        <div className="space-y-4">
          
          {/* Ism va Familiya */}
          <div className="grid grid-cols-2 gap-3">
            <FormInput label="Ism" value={form.first_name} onChange={(e) => handleChange('first_name', e.target.value)} placeholder="Ismingiz" />
            <FormInput label="Familiya" value={form.last_name} onChange={(e) => handleChange('last_name', e.target.value)} placeholder="Familiyangiz" />
          </div>

          {/* Username */}
          <div>
            <FormInput
              label="Username"
              icon={AtSign}
              endIcon={
                usernameStatus === 'checking' ? <Loader2 size={16} className="animate-spin text-neutral-400" /> :
                usernameStatus === 'free' ? <Check size={16} className="text-emerald-500" strokeWidth={3} /> :
                (usernameStatus === 'taken' || usernameStatus === 'invalid') ? <span className="text-xs font-semibold text-red-500">Band</span> : null
              }
              value={form.username}
              onChange={(e) => handleChange('username', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
              placeholder="username"
            />
          </div>

          {/* Email Section */}
          <div>
            <label className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider pl-1 mb-1.5 block">
              Email Pochta
            </label>
            <div className="flex items-center justify-between p-3.5 bg-neutral-100 dark:bg-[#1c1c1e] rounded-2xl border border-neutral-200/60 dark:border-white/5">
              <div className="flex items-center gap-3 overflow-hidden pr-2">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
                  <Mail size={18} strokeWidth={2.2} />
                </div>
                <div className="truncate">
                  <p className="text-[14px] font-semibold text-neutral-900 dark:text-white truncate">
                    {currentUser?.email || 'Email kiritilmagan'}
                  </p>
                  <p className="text-[11px] font-medium text-neutral-400 dark:text-white/40">Hisob qaydnomasi pochtasi</p>
                </div>
              </div>

              <m.button
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={() => {
                  setEmailStep('input');
                  setNewEmail('');
                  setOtpCode('');
                  setIsEmailModalOpen(true);
                }}
                className="px-3 py-1.5 bg-neutral-200 dark:bg-white/10 hover:bg-neutral-300 dark:hover:bg-white/20 text-neutral-900 dark:text-white rounded-xl text-xs font-bold transition-colors shrink-0"
              >
                O'zgartirish
              </m.button>
            </div>
          </div>

          {/* Joylashuv Toggle */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-neutral-100 dark:bg-[#1c1c1e] border border-neutral-200/60 dark:border-white/5 my-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <MapPin size={18} strokeWidth={2.2} />
              </div>
              <div>
                <p className="text-[14px] font-bold text-neutral-900 dark:text-white leading-tight">Joylashuvni ulashish</p>
                <p className="text-[11px] font-medium text-neutral-400 dark:text-white/40 mt-0.5">Boshqalar profilingizda ko'radi</p>
              </div>
            </div>
            
            <button
              type="button"
              onClick={() => handleShareLocationToggle(!form.share_location)}
              className={`w-12 h-7 rounded-full transition-colors duration-300 relative shrink-0 p-1 ${
                form.share_location ? 'bg-[var(--accent)]' : 'bg-neutral-300 dark:bg-white/20'
              }`}
            >
              <m.div 
                animate={{ x: form.share_location ? 20 : 0 }} 
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                className="w-5 h-5 bg-white rounded-full shadow-md" 
              />
            </button>
          </div>

          {/* Bio */}
          <div>
            <label className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider pl-1 mb-1.5 block">Bio</label>
            <textarea 
              value={form.bio} 
              onChange={(e) => handleChange('bio', e.target.value)} 
              maxLength={160} 
              rows={3} 
              placeholder="O'zingiz haqingizda qisqacha..."
              className="w-full bg-neutral-100 dark:bg-[#1c1c1e] text-neutral-900 dark:text-white p-3.5 rounded-2xl border border-neutral-200/60 dark:border-white/5 outline-none focus:border-[var(--accent)] focus:bg-white dark:focus:bg-[#252528] transition-all duration-200 resize-none text-[14px] font-medium placeholder:text-neutral-400 dark:placeholder:text-white/30" 
            />
          </div>

          {/* Tug'ilgan sana & Jins */}
          <div className="space-y-4 pt-1">
            <div>
              <label className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider pl-1 mb-1.5 block">
                Tug'ilgan sana
              </label>
              <m.button
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => setIsDatePickerOpen(true)}
                className="w-full h-12 bg-neutral-100 dark:bg-[#1c1c1e] text-neutral-900 dark:text-white rounded-2xl border border-neutral-200/60 dark:border-white/5 px-4 outline-none flex items-center justify-between text-[14px] font-semibold transition-all duration-200"
              >
                <span className={form.dob ? 'text-neutral-900 dark:text-white' : 'text-neutral-400 dark:text-white/30'}>
                  {form.dob ? (
                    (() => {
                      const [y, m, d] = form.dob.split('-');
                      return `${parseInt(d)} ${MONTHS[parseInt(m) - 1]}, ${y}-yil`;
                    })()
                  ) : (
                    'Sana tanlanmagan'
                  )}
                </span>
                <Calendar size={18} className="text-neutral-400 dark:text-neutral-500" />
              </m.button>
            </div>

            <GenderSegmentedControl value={form.gender} onChange={(v) => handleChange('gender', v)} />
          </div>

          {/* Social Links */}
          <div className="space-y-3 pt-3">
            <label className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider pl-1 block">Ijtimoiy tarmoqlar</label>
            <FormInput 
              label="Instagram" 
              icon={Camera} 
              value={form.social_links.instagram} 
              onChange={(e) => handleSocialChange('instagram', e.target.value)} 
              placeholder="username" 
            />
            <FormInput 
              label="Telegram" 
              icon={Send} 
              value={form.social_links.telegram} 
              onChange={(e) => handleSocialChange('telegram', e.target.value)} 
              placeholder="username" 
            />
          </div>

        </div>

      </div>

      {/* Saqlash Tugmasi (Sticky Bottom Bar) */}
      <div className="sticky bottom-0 left-0 right-0 p-4 bg-white/80 dark:bg-black/80 backdrop-blur-md border-t border-neutral-200/60 dark:border-white/10 z-20 flex items-center justify-end max-w-xl mx-auto w-full">
        <m.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={handleSave}
          disabled={saveStatus === 'saving' || usernameStatus === 'taken' || usernameStatus === 'checking'}
          className="w-full sm:w-auto px-8 h-12 bg-[var(--accent)] hover:opacity-90 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-[var(--accent)]/20 disabled:opacity-50 transition-all"
        >
          {saveStatus === 'saving' ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>Saqlanmoqda...</span>
            </>
          ) : (
            <>
              <Save size={18} strokeWidth={2.2} />
              <span>Saqlash</span>
            </>
          )}
        </m.button>
      </div>

      {/* Email Change Modal & OTP Verification */}
      <AnimatePresence>
        {isEmailModalOpen && (
          <div className="fixed inset-0 z-[1300] flex items-center justify-center p-4">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeEmailModal}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />

            <m.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="relative w-full max-w-md bg-white dark:bg-[#1c1c1e] text-neutral-900 dark:text-white rounded-[28px] p-6 shadow-2xl z-10 border border-neutral-200 dark:border-white/10"
            >
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-neutral-200/60 dark:border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
                    <ShieldCheck size={18} />
                  </div>
                  <h3 className="font-bold text-[16px]">
                    {emailStep === 'input' ? "Emailni o'zgartirish" : "OTP Kodni tasdiqlash"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeEmailModal}
                  className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-white/10 text-neutral-400 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {emailStep === 'input' ? (
                <div className="space-y-4">
                  <p className="text-[13px] text-neutral-500 dark:text-white/60">
                    Yangi email manzilingizni kiriting. Ushbu manzilga tasdiqlash kodi yuboriladi.
                  </p>
                  
                  <FormInput
                    label="Yangi Email"
                    icon={Mail}
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="yangi.email@gmail.com"
                  />

                  <m.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={handleSendEmailOtp}
                    disabled={emailLoading || !newEmail}
                    className="w-full h-12 bg-[var(--accent)] text-white rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-lg shadow-[var(--accent)]/20 mt-2"
                  >
                    {emailLoading ? <Loader2 size={18} className="animate-spin" /> : "Kodni yuborish"}
                  </m.button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-[13px] text-neutral-500 dark:text-white/60">
                    <span className="font-semibold text-neutral-900 dark:text-white">{newEmail}</span> manziliga yuborilgan tasdiqlash kodini kiriting:
                  </p>

                  <input
                    type="text"
                    maxLength={8}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="123456"
                    className="w-full h-14 tracking-[8px] text-center text-2xl font-bold bg-neutral-100 dark:bg-[#2c2c2e] text-neutral-900 dark:text-white rounded-2xl outline-none border border-neutral-200/60 dark:border-white/10 focus:border-[var(--accent)] transition-all"
                  />

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setEmailStep('input')}
                      className="flex-1 h-12 bg-neutral-100 dark:bg-white/10 font-semibold rounded-2xl text-[14px] text-neutral-600 dark:text-white/70 hover:bg-neutral-200 dark:hover:bg-white/20 transition-colors"
                    >
                      Orqaga
                    </button>

                    <m.button
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={handleVerifyEmailOtp}
                      disabled={emailLoading || otpCode.length < 6}
                      className="flex-1 h-12 bg-[var(--accent)] text-white rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-lg shadow-[var(--accent)]/20"
                    >
                      {emailLoading ? <Loader2 size={18} className="animate-spin" /> : "Tasdiqlash"}
                    </m.button>
                  </div>
                </div>
              )}
            </m.div>
          </div>
        )}
      </AnimatePresence>

      {/* iOS Wheel Date Picker Bottom Sheet Modal */}
      <AnimatePresence>
        {isDatePickerOpen && (
          <div className="fixed inset-0 z-[1200] flex items-end justify-center">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDatePickerOpen(false)}
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            />

            <m.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative w-full max-w-lg bg-white dark:bg-[#1c1c1e] text-neutral-900 dark:text-white rounded-t-[32px] p-5 pb-8 shadow-2xl z-10 border-t border-neutral-200 dark:border-white/10 select-none"
            >
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200/60 dark:border-white/10 mb-2">
                <button 
                  type="button"
                  onClick={() => setIsDatePickerOpen(false)} 
                  className="text-neutral-500 hover:text-neutral-800 dark:text-white/50 dark:hover:text-white text-[15px] font-medium transition-colors px-2 py-1"
                >
                  Bekor qilish
                </button>
                <span className="font-bold text-[16px]">Tug'ilgan sana</span>
                <button 
                  type="button"
                  onClick={handleConfirmDate} 
                  className="text-[var(--accent)] font-bold text-[15px] hover:opacity-80 transition-opacity px-2 py-1"
                >
                  Tayyor
                </button>
              </div>

              <div className="flex items-center justify-center gap-1 py-2">
                <WheelColumn 
                  items={dayOptions} 
                  value={tempDay} 
                  onChange={setTempDay} 
                />
                <WheelColumn 
                  items={MONTHS} 
                  value={MONTHS[tempMonthIdx]} 
                  onChange={(m) => setTempMonthIdx(MONTHS.indexOf(m))} 
                />
                <WheelColumn 
                  items={yearOptions} 
                  value={tempYear} 
                  onChange={setTempYear} 
                />
              </div>

              <div className="text-center text-xs font-medium text-neutral-400 dark:text-white/40 pt-2">
                Tanlandi: <span className="text-neutral-900 dark:text-white font-bold">{tempDay} {MONTHS[tempMonthIdx]} {tempYear}</span>
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default ProfileSettingsPage;