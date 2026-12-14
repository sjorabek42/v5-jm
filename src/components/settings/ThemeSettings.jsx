import React, { useState, useEffect, useRef } from 'react';
import { m } from 'framer-motion';
import { 
  Check, 
  Moon, 
  Sun, 
  Loader2, 
  Pipette, 
  Palette, 
  Plus, 
  Monitor
} from 'lucide-react';
import { useSelector } from 'react-redux';
import { selectUser } from '../../redux/authSlice';
import { useAuth } from '../../hooks/useAuth';
import { triggerHaptic, showToast } from '../../utils/notificationManager';

// 1. Asosiy bir xil (Solid) preset ranglar
const SOLID_PRESETS = [
  { key: 'blue', label: 'Ko\'k', color: '#0a84ff' },
  { key: 'purple', label: 'Binafsha', color: '#8b5cf6' },
  { key: 'emerald', label: 'Zumrad', color: '#10b981' },
  { key: 'red', label: 'Qizil', color: '#ef4444' },
  { key: 'orange', label: 'Apelsin', color: '#f97316' },
  { key: 'pink', label: 'Pushti', color: '#ec4899' },
  { key: 'cyan', label: 'Firuza', color: '#06b6d4' },
  { key: 'graphite', label: 'Grafit', color: '#64748b' },
];

// 2. Gradient presetlar
const GRADIENT_PRESETS = [
  { key: 'sunset', label: 'Sunset', gradient: 'linear-gradient(135deg, #ff7e5f, #feb47b)', primary: '#ff7e5f' },
  { key: 'ocean', label: 'Ocean', gradient: 'linear-gradient(135deg, #2b5876, #4e4376)', primary: '#2b5876' },
  { key: 'aurora', label: 'Aurora', gradient: 'linear-gradient(135deg, #00c6ff, #0072ff)', primary: '#00c6ff' },
  { key: 'cyberpunk', label: 'Cyber', gradient: 'linear-gradient(135deg, #ff007f, #7928ca)', primary: '#ff007f' },
  { key: 'emerald-glow', label: 'Mint', gradient: 'linear-gradient(135deg, #11998e, #38ef7d)', primary: '#11998e' },
  { key: 'rose-gold', label: 'Rose', gradient: 'linear-gradient(135deg, #f43f5e, #fb7185)', primary: '#f43f5e' },
];

// 3. Wallpapelar va Patternlar
const WALLPAPERS = [
  { key: 'none', label: 'Standart', css: 'none' },
  { key: 'dots', label: 'Nuqtalar', css: 'radial-gradient(rgba(150, 150, 150, 0.18) 1px, transparent 0) 0 0 / 16px 16px' },
  { key: 'grid', label: 'To\'r', css: 'linear-gradient(rgba(150, 150, 150, 0.12) 1px, transparent 1px) 0 0 / 20px 20px, linear-gradient(90deg, rgba(150, 150, 150, 0.12) 1px, transparent 1px) 0 0 / 20px 20px' },
  { key: 'aura', label: 'Aura', css: 'radial-gradient(circle at 30% 30%, rgba(139, 92, 246, 0.12), transparent 50%), radial-gradient(circle at 70% 70%, rgba(16, 185, 129, 0.12), transparent 50%)' },
  { key: 'carbon', label: 'Karbon', css: 'repeating-linear-gradient(45deg, rgba(0,0,0,0.03) 0, rgba(0,0,0,0.03) 8px, transparent 0, transparent 16px)' },
  { key: 'waves', label: 'To\'lqin', css: 'radial-gradient(ellipse at bottom left, rgba(14, 165, 233, 0.15), transparent 60%)' },
  { key: 'doodle',label:'Doodles',css: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140' viewBox='0 0 140 140' fill='none' stroke='rgba(150, 150, 150, 0.28)' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3C!-- Samolyot --%3E%3Cpath d='M20 30l30-12-12 30-5-10-13-8z'/%3E%3C!-- Chat --%3E%3Cpath d='M95 25a10 10 0 0 1 10 10c0 6-5 10-10 10h-2l-5 5v-5a10 10 0 0 1-3-20z'/%3E%3C!-- Yurak --%3E%3Cpath d='M30 90c-4-4-10 0-10 5 0 6 10 11 10 11s10-5 10-11c0-5-6-9-10-5z'/%3E%3C!-- Yulduz --%3E%3Cpath d='M105 85l2 6 6 1-4 4 1 6-5-3-5 3 1-6-4-4 6-1z'/%3E%3C!-- Nota --%3E%3Cpath d='M65 55v18a5 5 0 1 1-4-4.8V55l12-4v15'/%3E%3C!-- Qongiroq --%3E%3Cpath d='M70 105a6 6 0 0 0 12 0h-12zM76 93c-5 0-8 3-8 7h16c0-4-3-7-8-7z'/%3E%3C!-- Sparkle --%3E%3Cpath d='M65 20v6m-3-3h6'/%3E%3Cpath d='M20 120v6m-3-3h6'/%3E%3C/svg%3E") repeat center / 130px 130px`},
  {key:'geo',label:'Geometriya',css:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80' fill='none' stroke='rgba(150, 150, 150, 0.22)' stroke-width='1.2'%3E%3Ccircle cx='40' cy='40' r='12'/%3E%3Cpath d='M0 40h80M40 0v80'/%3E%3Ccircle cx='0' cy='0' r='8'/%3E%3Ccircle cx='80' cy='0' r='8'/%3E%3Ccircle cx='0' cy='80' r='8'/%3E%3Ccircle cx='80' cy='80' r='8'/%3E%3C/svg%3E") repeat center / 70px 70px`},
  {key:'cats',label:'Mushukchalar',css:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='60' viewBox='0 0 60 60' fill='none' stroke='rgba(150, 150, 150, 0.25)' stroke-width='1.5'%3E%3Cpath d='M20 35c0 5 10 5 10 0M15 25l-5-8 8 3M35 25l5-8-8 3'/%3E%3Ccircle cx='25' cy='28' r='12'/%3E%3C/svg%3E") repeat center / 60px 60px`}
];

const ThemeSettings = () => {
  const currentUser = useSelector(selectUser);
  const { updateProfile } = useAuth();

  const [mode, setMode] = useState(() => localStorage.getItem('app_theme') || 'light');
  const [accentType, setAccentType] = useState(() => localStorage.getItem('app_accent_type') || 'solid');
  const [accentKey, setAccentKey] = useState(() => localStorage.getItem('app_accent_key') || 'blue');

  const [customSolid, setCustomSolid] = useState(() => localStorage.getItem('app_custom_solid') || '#0a84ff');
  const [customGrad1, setCustomGrad1] = useState(() => localStorage.getItem('app_custom_grad1') || '#ec4899');
  const [customGrad2, setCustomGrad2] = useState(() => localStorage.getItem('app_custom_grad2') || '#8b5cf6');

  const [wallpaper, setWallpaper] = useState(() => localStorage.getItem('app_wallpaper') || currentUser?.chat_wallpaper || 'none');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  // 1. Dark / Light rejimini qo'llash
  useEffect(() => {
    if (mode === 'system') {
      const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', isSystemDark);
    } else {
      document.documentElement.classList.toggle('dark', mode === 'dark');
    }
    localStorage.setItem('app_theme', mode);
  }, [mode]);

  // 2. Accent rang va CSS Variable larni yangilash
  useEffect(() => {
    let primary = '#0a84ff';
    let gradient = '#0a84ff';

    if (accentType === 'solid') {
      const found = SOLID_PRESETS.find((p) => p.key === accentKey);
      primary = found ? found.color : '#0a84ff';
      gradient = primary;
    } else if (accentType === 'gradient') {
      const found = GRADIENT_PRESETS.find((g) => g.key === accentKey);
      if (found) {
        primary = found.primary;
        gradient = found.gradient;
      }
    } else if (accentType === 'custom-solid') {
      primary = customSolid;
      gradient = customSolid;
    } else if (accentType === 'custom-gradient') {
      primary = customGrad1;
      gradient = `linear-gradient(135deg, ${customGrad1}, ${customGrad2})`;
    }

    document.documentElement.style.setProperty('--accent', primary);
    document.documentElement.style.setProperty('--accent-gradient', gradient);

    localStorage.setItem('app_accent_type', accentType);
    localStorage.setItem('app_accent_key', accentKey);
    localStorage.setItem('app_custom_solid', customSolid);
    localStorage.setItem('app_custom_grad1', customGrad1);
    localStorage.setItem('app_custom_grad2', customGrad2);
  }, [accentType, accentKey, customSolid, customGrad1, customGrad2]);

  // 3. Chat Wallpaper o'zgaruvchisini global CSS var va LocalStorage ga bog'lash
  useEffect(() => {
    let wallpaperStyle = 'none';
    if (wallpaper.startsWith('http') || wallpaper.startsWith('data:')) {
      wallpaperStyle = `url("${wallpaper}") center/cover no-repeat`;
    } else {
      const found = WALLPAPERS.find((w) => w.key === wallpaper);
      wallpaperStyle = found ? found.css : 'none';
    }

    document.documentElement.style.setProperty('--chat-wallpaper', wallpaperStyle);
    localStorage.setItem('app_wallpaper', wallpaper);
  }, [wallpaper]);

  const handleSelectWallpaper = async (key) => {
    setWallpaper(key);
    triggerHaptic('light');
    try {
      await updateProfile({ chat_wallpaper: key });
    } catch {
      // Offline fallback
    }
  };

  const handleCustomImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      const ext = file.name?.split('.').pop() || 'jpg';
      const path = `wallpapers/${currentUser?.id || 'guest'}_${Date.now()}.${ext}`;
      const { supabase } = await import('../../config/supabaseClient');
      
      const { error } = await supabase.storage.from('media').upload(path, file);
      if (error) throw error;

      const { data } = supabase.storage.from('media').getPublicUrl(path);
      handleSelectWallpaper(data.publicUrl);
      showToast('Chat foni yangilandi', 'success');
    } catch (err) {
      showToast(err.message || 'Rasm yuklashda xatolik', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-lg mx-auto pb-10 text-neutral-800 dark:text-neutral-100 select-none">
      
      {/* KORINISH REJIMI */}
      <div className="bg-neutral-100/70 dark:bg-white/[0.04] p-3.5 rounded-3xl border border-neutral-200/60 dark:border-white/5 backdrop-blur-md">
        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-3 px-1">
          Mavzu Rejimi
        </p>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'light', label: 'Yorug\'', icon: Sun },
            { id: 'dark', label: 'Qora', icon: Moon },
            { id: 'system', label: 'Tizim', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { setMode(id); triggerHaptic('light'); }}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-2xl text-[13px] font-semibold transition-all ${
                mode === id
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* RANGLAR VA ACCENT */}
      <div className="bg-neutral-100/70 dark:bg-white/[0.04] p-4 rounded-3xl border border-neutral-200/60 dark:border-white/5 space-y-4">
        <div className="flex items-center justify-between px-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
            Asosiy Accent Rang
          </p>
          <span className="text-[11px] font-medium text-neutral-400">Minimalist</span>
        </div>

        {/* Dynamic Solid Colors */}
        <div className="grid grid-cols-5 sm:grid-cols-9 gap-2">
          {SOLID_PRESETS.map((p) => (
            <button
              key={p.key}
              onClick={() => {
                setAccentType('solid');
                setAccentKey(p.key);
                triggerHaptic('light');
              }}
              className="flex items-center justify-center p-1 focus:outline-none"
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center shadow-sm transition-transform active:scale-90"
                style={{ backgroundColor: p.color }}
              >
                {accentType === 'solid' && accentKey === p.key && (
                  <Check size={15} className="text-white drop-shadow" strokeWidth={3} />
                )}
              </div>
            </button>
          ))}

          {/* Custom Solid Color Picker */}
          <label className="flex items-center justify-center p-1 cursor-pointer">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center border-2 border-dashed border-neutral-400 dark:border-neutral-500 relative transition-transform active:scale-90 ${
                accentType === 'custom-solid' ? 'ring-2 ring-[var(--accent)] ring-offset-2 dark:ring-offset-neutral-900' : ''
              }`}
              style={{ backgroundColor: customSolid }}
            >
              <Pipette size={13} className="text-white mix-blend-difference" />
              <input
                type="color"
                value={customSolid}
                onChange={(e) => {
                  setCustomSolid(e.target.value);
                  setAccentType('custom-solid');
                }}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
              />
            </div>
          </label>
        </div>

        {/* Gradient Presets */}
        <div className="pt-2 border-t border-neutral-200/50 dark:border-white/5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-2 px-1 flex items-center gap-1">
            <Palette size={12} className="text-[var(--accent)]" /> Gradientlar
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {GRADIENT_PRESETS.map((g) => (
              <button
                key={g.key}
                onClick={() => {
                  setAccentType('gradient');
                  setAccentKey(g.key);
                  triggerHaptic('light');
                }}
                className={`h-9 rounded-xl flex items-center justify-center transition-all text-white text-[11px] font-bold active:scale-95 relative overflow-hidden ${
                  accentType === 'gradient' && accentKey === g.key ? 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-neutral-900' : ''
                }`}
                style={{ background: g.gradient }}
              >
                <span>{g.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Gradient Builder */}
        <div className="pt-2">
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-white dark:bg-black/20 border border-neutral-200/60 dark:border-white/5">
            <div className="flex items-center gap-2">
              <Palette size={15} className="text-neutral-500" />
              <span className="text-[12px] font-semibold">Shaxsiy Gradient</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="color"
                value={customGrad1}
                onChange={(e) => {
                  setCustomGrad1(e.target.value);
                  setAccentType('custom-gradient');
                }}
                className="w-6 h-6 rounded-lg cursor-pointer border-0 p-0 bg-transparent"
              />
              <input
                type="color"
                value={customGrad2}
                onChange={(e) => {
                  setCustomGrad2(e.target.value);
                  setAccentType('custom-gradient');
                }}
                className="w-6 h-6 rounded-lg cursor-pointer border-0 p-0 bg-transparent"
              />
              <button
                onClick={() => { setAccentType('custom-gradient'); triggerHaptic('light'); }}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-xl transition-all ${
                  accentType === 'custom-gradient'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300'
                }`}
              >
                Tanlash
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* CHAT WALLPAPER */}
      <div className="bg-neutral-100/70 dark:bg-white/[0.04] p-4 rounded-3xl border border-neutral-200/60 dark:border-white/5">
        <div className="flex items-center justify-between mb-3 px-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
            Chat Fon Rasmi & Patternlar
          </p>
          <span className="text-[11px] font-medium text-neutral-400">Ekranga mos</span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5">
          {WALLPAPERS.map((w) => {
            const isSelected = wallpaper === w.key;
            return (
              <button
                key={w.key}
                onClick={() => handleSelectWallpaper(w.key)}
                className="flex flex-col items-center gap-1 focus:outline-none"
              >
                <div
                  className={`w-full aspect-square rounded-2xl border flex items-center justify-center transition-all relative overflow-hidden ${
                    isSelected
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30'
                      : 'border-neutral-200 dark:border-white/10'
                  }`}
                  style={{
                    background: w.css !== 'none' ? w.css : (mode === 'dark' ? '#1f1f23' : '#e5e7eb'),
                  }}
                >
                  {isSelected && (
                    <div className="w-5 h-5 rounded-full bg-[var(--accent)] flex items-center justify-center shadow-md">
                      <Check size={12} className="text-white" strokeWidth={3} />
                    </div>
                  )}
                </div>
                <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400 truncate w-full text-center">
                  {w.label}
                </span>
              </button>
            );
          })}

          {/* Rasm Yuklash Buttoni */}
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="flex flex-col items-center gap-1 focus:outline-none"
          >
            <div className="w-full aspect-square rounded-2xl border border-dashed border-neutral-300 dark:border-white/20 flex flex-col items-center justify-center text-neutral-400 hover:border-[var(--accent)] transition-all bg-white/50 dark:bg-black/20">
              {uploading ? (
                <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
              ) : (
                <Plus size={16} />
              )}
            </div>
            <span className="text-[10px] font-medium text-neutral-400 text-center">Yuklash</span>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleCustomImage}
          />
        </div>
      </div>
    </div>
  );
};

export default ThemeSettings;