import React, {
  useState,
  useCallback,
  useEffect,
  useRef,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { useSelector, useDispatch } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Paperclip,
  Volume2,
  Film,
  Mic,
  Video,
  Smile,
  Sparkles,
  HelpCircle,
  Pin,
  Download,
  Forward,
  ShieldCheck,
  AlertTriangle,
  Info,
  Trash2,
  Loader2,
  X,
} from 'lucide-react';
import { upsertGroup } from '../../redux/groupSlice';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { usePermissions } from '../../hooks/usePermissions';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { applyLiquidGlass } from '../../utils/liquidGlass';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI (barcha tablar bilan bir xil)
// ===========================================================================

const LIQUID_PILL_CONFIG = {
  glassThickness: 78,
  bezelWidth: 22,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const LIQUID_CIRCLE_CONFIG = {
  glassThickness: 54,
  bezelWidth: 18,
  ior: 1.6,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.95,
  balancedSpecular: true,
};

const LIQUID_CARD_CONFIG = {
  glassThickness: 66,
  bezelWidth: 20,
  ior: 1.56,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

const SETTINGS_SECTIONS = [
  {
    section: 'Xabar turlari',
    items: [
      {
        key: 'allow_messages',
        Icon: MessageSquare,
        iconColor: 'text-[var(--accent)]',
        iconBg: 'bg-[var(--accent)]/12 border-[var(--accent)]/20',
        label: 'Matnli xabarlar',
        description: 'Oddiy matn yozish',
      },
      {
        key: 'allow_files',
        Icon: Paperclip,
        iconColor: 'text-purple-600 dark:text-purple-400',
        iconBg: 'bg-purple-500/12 border-purple-500/20',
        label: 'Fayl va rasmlar',
        description: 'Hujjat va media yuklash',
      },
      {
        key: 'allow_audio',
        Icon: Volume2,
        iconColor: 'text-emerald-600 dark:text-emerald-400',
        iconBg: 'bg-emerald-500/12 border-emerald-500/20',
        label: 'Audio fayllar',
        description: 'MP3 va musiqalar',
      },
      {
        key: 'allow_video',
        Icon: Film,
        iconColor: 'text-rose-600 dark:text-rose-400',
        iconBg: 'bg-rose-500/12 border-rose-500/20',
        label: 'Video fayllar',
        description: 'Galereyadan video yuklash',
      },
    ],
  },
  {
    section: 'Jonli yozish',
    items: [
      {
        key: 'allow_voice_notes',
        Icon: Mic,
        iconColor: 'text-orange-600 dark:text-orange-400',
        iconBg: 'bg-orange-500/12 border-orange-500/20',
        label: 'Ovozli xabarlar',
        description: 'Mikrofon orqali yozish',
      },
      {
        key: 'allow_video_notes',
        Icon: Video,
        iconColor: 'text-cyan-600 dark:text-cyan-400',
        iconBg: 'bg-cyan-500/12 border-cyan-500/20',
        label: 'Video xabarlar',
        description: 'Kameradan yumaloq video',
      },
    ],
  },
  {
    section: 'Interaktiv elementlar',
    items: [
      {
        key: 'allow_reactions',
        Icon: Smile,
        iconColor: 'text-amber-600 dark:text-amber-400',
        iconBg: 'bg-amber-500/12 border-amber-500/20',
        label: 'Reaksiyalar',
        description: "Xabarlarga emoji qo'yish",
      },
      {
        key: 'allow_stickers',
        Icon: Sparkles,
        iconColor: 'text-pink-600 dark:text-pink-400',
        iconBg: 'bg-pink-500/12 border-pink-500/20',
        label: 'Stikerlar',
        description: "Sticker jo'natish",
      },
      {
        key: 'allow_polls',
        Icon: HelpCircle,
        iconColor: 'text-indigo-600 dark:text-indigo-400',
        iconBg: 'bg-indigo-500/12 border-indigo-500/20',
        label: "So'rovnomalar",
        description: 'Poll yaratish',
      },
    ],
  },
  {
    section: 'Boshqaruv va xavfsizlik',
    items: [
      {
        key: 'allow_pinning',
        Icon: Pin,
        iconColor: 'text-rose-600 dark:text-rose-400',
        iconBg: 'bg-rose-500/12 border-rose-500/20',
        label: 'Xabarlarni qadash',
        description: 'Adminlar xabar pin qilishi',
      },
      {
        key: 'allow_download_media',
        Icon: Download,
        iconColor: 'text-slate-600 dark:text-slate-300',
        iconBg: 'bg-slate-500/12 border-slate-500/22',
        label: 'Media yuklab olish',
        description: "A'zolar rasm/video saqlashi",
      },
      {
        key: 'allow_forwarding',
        Icon: Forward,
        iconColor: 'text-sky-600 dark:text-sky-400',
        iconBg: 'bg-sky-500/12 border-sky-500/20',
        label: 'Xabarlarni uzatish',
        description: 'Xabarlarni boshqa chatga uzatish',
      },
    ],
  },
];

const getInitialSettings = (group) => ({
  allow_messages: group?.allow_messages ?? true,
  allow_files: group?.allow_files ?? true,
  allow_audio: group?.allow_audio ?? true,
  allow_video: group?.allow_video ?? true,
  allow_voice_notes: group?.allow_voice_notes ?? true,
  allow_video_notes: group?.allow_video_notes ?? true,
  allow_reactions: group?.allow_reactions ?? true,
  allow_polls: group?.allow_polls ?? true,
  allow_pinning: group?.allow_pinning ?? true,
  allow_location: group?.allow_location ?? true,
  allow_stickers: group?.allow_stickers ?? true,
  allow_download_media: group?.allow_download_media ?? true,
  allow_forwarding: group?.allow_forwarding ?? true,
});

// ===========================================================================
// LIQUID CAPSULE WRAPPER
// ===========================================================================

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_PILL_CONFIG,
  radius = 999,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    const inst = applyLiquidGlass(hostRef.current, config);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      inst?.destroy();
    };
  }, [config]);

  const handlePointerEnter = useCallback(
    (e) => {
      onPointerEnter?.(e);
      const el = hostRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      rectRef.current = {
        left: rect.left,
        top: rect.top,
        scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
        scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
      };
    },
    [onPointerEnter]
  );

  const handlePointerMove = useCallback(
    (e) => {
      onPointerMove?.(e);
      ptRef.current = { x: e.clientX, y: e.clientY };
      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          const pt = ptRef.current;
          const glow = glowRef.current;
          if (!pt || !glow) return;
          const { left, top, scaleX, scaleY } = rectRef.current;
          const lx = (pt.x - left) * scaleX;
          const ly = (pt.y - top) * scaleY;
          glow.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
          glow.style.opacity = '1';
        });
      }
    },
    [onPointerMove]
  );

  const handlePointerLeave = useCallback(
    (e) => {
      onPointerLeave?.(e);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ptRef.current = null;
      if (glowRef.current) glowRef.current.style.opacity = '0';
    },
    [onPointerLeave]
  );

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

// ===========================================================================
// YORDAMCHI KOMPONENTLAR
// ===========================================================================

const ToggleSwitch = memo(({ checked, onChange, disabled, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => {
      if (disabled) return;
      triggerHaptic?.('light');
      onChange(!checked);
    }}
    className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 outline-none ${
      checked
        ? 'bg-[var(--accent)] border-[var(--accent)]/80'
        : 'bg-black/[0.12] dark:bg-white/[0.14] border-black/[0.06] dark:border-white/[0.12]'
    } ${disabled ? 'opacity-50 cursor-wait' : 'cursor-pointer active:scale-95'}`}
    style={{ WebkitTapHighlightColor: 'transparent' }}
  >
    <m.span
      layout
      transition={{ type: 'spring', stiffness: 520, damping: 32 }}
      className={`pointer-events-none block h-[20px] w-[20px] rounded-full bg-white shadow-sm ${
        checked ? 'ml-auto' : 'mr-auto'
      }`}
    />
  </button>
));

ToggleSwitch.displayName = 'ToggleSwitch';

const SettingRow = memo(({ Icon, iconColor, iconBg, label, description, value, onChange, disabled }) => (
  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-colors">
    <div className="flex items-center gap-3 min-w-0 flex-1">
      <div
        className={`shrink-0 w-9 h-9 rounded-[12px] border flex items-center justify-center ${iconBg}`}
      >
        <Icon size={17} className={iconColor} strokeWidth={2.2} />
      </div>
      <div className="flex flex-col min-w-0">
        <span className="text-[14px] text-neutral-900 dark:text-white font-semibold leading-tight truncate">
          {label}
        </span>
        {description && (
          <span className="text-[11.5px] text-neutral-600 dark:text-white/55 leading-snug truncate mt-0.5">
            {description}
          </span>
        )}
      </div>
    </div>

    <ToggleSwitch
      checked={value}
      onChange={onChange}
      disabled={disabled}
      label={label}
    />
  </div>
));

SettingRow.displayName = 'SettingRow';

// ===========================================================================
// GURUHNI O'CHIRISH TASDIQLASH MODALI (PORTAL -> document.body, Liquid Glass)
// ===========================================================================

const DeleteGroupModal = ({ groupName, isDeleting, onClose, onConfirm }) => {
  const [confirmName, setConfirmName] = useState('');
  const expectedName = (groupName || '').trim();
  const isMatched = Boolean(expectedName) && confirmName.trim() === expectedName;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isDeleting) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDeleting, onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isMatched || isDeleting) return;
    onConfirm?.();
  };

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center p-4">
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        onClick={() => {
          if (!isDeleting) onClose?.();
        }}
        className="absolute inset-0 bg-black/42 dark:bg-black/62"
      />

      <m.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={springTransition}
        className="relative z-10 w-full max-w-[380px]"
      >
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={26}
          className="relative w-full rounded-[26px] overflow-hidden"
        >
          <form onSubmit={handleSubmit} className="relative z-10 p-5">
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="w-11 h-11 rounded-[14px] bg-rose-500/14 border border-rose-500/24 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} strokeWidth={2.2} />
              </div>

              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_CIRCLE_CONFIG}
                radius={999}
                whileTap={{ scale: 0.9 }}
                disabled={isDeleting}
                onClick={onClose}
                aria-label="Yopish"
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-neutral-800 dark:text-white border-0 outline-none cursor-pointer disabled:opacity-50 shrink-0"
              >
                <X size={17} strokeWidth={2.4} className="relative z-10" />
              </LiquidCapsule>
            </div>

            <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white leading-snug mb-1.5">
              Guruhni o&apos;chirishni tasdiqlaysizmi?
            </h3>
            <p className="text-[13px] text-neutral-600 dark:text-white/65 leading-relaxed mb-4">
              Tasdiqlash uchun guruh nomini (
              <span className="font-bold text-neutral-900 dark:text-white">
                {groupName}
              </span>
              ) pastga yozing:
            </p>

            <input
              type="text"
              value={confirmName}
              disabled={isDeleting}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={groupName}
              className="w-full h-11 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.08] dark:border-white/[0.14] px-4 text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-500/75 dark:placeholder:text-white/40 outline-none focus:border-rose-500 transition-colors mb-4"
            />

            <div className="flex items-center gap-2.5">
              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_PILL_CONFIG}
                radius={999}
                whileTap={{ scale: 0.96 }}
                disabled={isDeleting}
                onClick={onClose}
                className="flex-1 h-11 rounded-full flex items-center justify-center text-[14px] font-semibold text-neutral-900 dark:text-white border-0 outline-none cursor-pointer disabled:opacity-50"
              >
                <span className="relative z-10">Bekor qilish</span>
              </LiquidCapsule>

              <button
                type="submit"
                disabled={!isMatched || isDeleting}
                className="flex-1 h-11 rounded-full bg-rose-600 hover:bg-rose-700 active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-[14px] border-0 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {isDeleting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  "O'chirish"
                )}
              </button>
            </div>
          </form>
        </LiquidCapsule>
      </m.div>
    </div>
  );
};

// ===========================================================================
// ASOSIY KOMPONENT
// ===========================================================================

const GroupSettings = ({ members, group, onDeleteSuccess }) => {
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);
  const { canManageSettings } = usePermissions();

  const currentUserMember = members?.find(
    (member) =>
      member.user_id === currentUser?.id ||
      member.id === currentUser?.id ||
      member.user_id === currentUser?.sub
  );
  const isGroupOwner =
    currentUserMember?.role === 'owner' || currentUserMember?.is_owner === true;

  const canEdit = isGroupOwner || canManageSettings;

  const [settings, setSettings] = useState(() => getInitialSettings(group));
  const settingsRef = useRef(settings);
  const [savingKeys, setSavingKeys] = useState({});
  const [error, setError] = useState('');

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    if (group) {
      const next = getInitialSettings(group);
      setSettings(next);
      settingsRef.current = next;
    }
  }, [group]);

  useEffect(() => {
    setError('');
    setIsDeleteModalOpen(false);
  }, [group?.id]);

  const handleToggle = useCallback(
    async (key, newValue) => {
      if (!canEdit || !group?.id) return;

      const prevValue = settingsRef.current[key];
      setSettings((prev) => ({ ...prev, [key]: newValue }));
      setSavingKeys((prev) => ({ ...prev, [key]: true }));
      setError('');

      try {
        const { error: dbError } = await supabase
          .from('groups')
          .update({ [key]: newValue })
          .eq('id', group.id);

        if (dbError) throw dbError;
        dispatch(upsertGroup({ id: group.id, [key]: newValue }));
      } catch (err) {
        console.error('GroupSettings update error:', err);
        setSettings((prev) => ({ ...prev, [key]: prevValue }));
        const msg = "Saqlashda xatolik yuz berdi. Qayta urinib ko'ring.";
        setError(msg);
        showToast(msg, 'error');
      } finally {
        setSavingKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    [canEdit, group?.id, dispatch]
  );

  const handleDeleteGroup = useCallback(async () => {
    if (!isGroupOwner || !group?.id) return;

    setIsDeleting(true);
    try {
      // 1. Guruh xabarlarini o'chirish (eski jadval nomi saqlangan)
      await supabase.from('group_messages').delete().eq('group_id', group.id);

      // 2. Guruh a'zolarini o'chirish
      const { error: membersErr } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', group.id);

      if (membersErr) throw membersErr;

      // 3. Guruhning o'zini o'chirish
      const { error: groupErr } = await supabase
        .from('groups')
        .delete()
        .eq('id', group.id);

      if (groupErr) throw groupErr;

      triggerHaptic?.('success');
      showToast("Guruh va undagi barcha ma'lumotlar o'chirildi", 'success');
      setIsDeleteModalOpen(false);
      onDeleteSuccess?.();
    } catch (err) {
      console.error('Delete group error:', err);
      showToast("Guruhni o'chirishda xatolik yuz berdi", 'error');
    } finally {
      setIsDeleting(false);
    }
  }, [isGroupOwner, group?.id, onDeleteSuccess]);

  const canPortal = typeof document !== 'undefined';

  if (!canEdit) {
    return (
      <div className="px-3 pt-1 pb-2">
        <LiquidCapsule
          config={LIQUID_CARD_CONFIG}
          radius={22}
          className="relative w-full rounded-[22px] py-14 px-6 flex flex-col items-center justify-center text-center"
        >
          <span className="relative z-10 w-14 h-14 rounded-full bg-black/[0.05] dark:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.12] flex items-center justify-center mb-3.5 text-neutral-500 dark:text-white/55">
            <ShieldCheck size={28} strokeWidth={2} />
          </span>
          <h3 className="relative z-10 text-[16.5px] font-bold text-neutral-900 dark:text-white mb-1.5">
            Ruxsat yo&apos;q
          </h3>
          <p className="relative z-10 text-[13px] text-neutral-600 dark:text-white/60 leading-relaxed max-w-[280px]">
            Ushbu sozlamalarni faqat guruh asoschisi va maxsus ruxsatga ega
            adminlar boshqara oladi.
          </p>
        </LiquidCapsule>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 px-3 pt-1 pb-4">
      {/* Ma'lumot banneri */}
      <LiquidCapsule
        config={LIQUID_CARD_CONFIG}
        radius={20}
        className="relative w-full rounded-[20px] overflow-hidden"
      >
        <div className="relative z-10 flex items-start gap-2.5 px-3.5 py-3">
          <Info
            size={17}
            strokeWidth={2.2}
            className="text-[var(--accent)] shrink-0 mt-0.5"
          />
          <p className="text-[12.5px] text-neutral-700 dark:text-white/75 leading-relaxed font-medium">
            Global ruxsatlar guruhdagi barcha oddiy a&apos;zolarga ta&apos;sir
            qiladi. Adminlar bu cheklovlardan mustasno.
          </p>
        </div>
      </LiquidCapsule>

      {/* Xatolik banneri */}
      <AnimatePresence>
        {error && (
          <m.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[18px] bg-rose-500/12 border border-rose-500/24">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle
                  size={17}
                  strokeWidth={2.2}
                  className="text-rose-600 dark:text-rose-400 shrink-0"
                />
                <p className="text-[12.5px] font-semibold text-rose-700 dark:text-rose-300 leading-snug">
                  {error}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setError('')}
                aria-label="Xatolikni yopish"
                className="shrink-0 p-1 rounded-full text-rose-600/80 dark:text-rose-300/80 hover:bg-rose-500/15 bg-transparent border-0 cursor-pointer"
              >
                <X size={14} strokeWidth={2.4} />
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Guruhlangan Liquid Glass sozlamalar kartalari */}
      {SETTINGS_SECTIONS.map(({ section, items }) => (
        <div key={section} className="flex flex-col gap-1.5">
          <span className="text-[11px] font-bold text-neutral-500 dark:text-white/45 uppercase tracking-wider px-3">
            {section}
          </span>

          <LiquidCapsule
            config={LIQUID_CARD_CONFIG}
            radius={22}
            className="relative w-full rounded-[22px] overflow-hidden"
          >
            <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
              {items.map(({ key, Icon, iconColor, iconBg, label, description }) => (
                <SettingRow
                  key={key}
                  Icon={Icon}
                  iconColor={iconColor}
                  iconBg={iconBg}
                  label={label}
                  description={description}
                  value={settings[key]}
                  onChange={(val) => handleToggle(key, val)}
                  disabled={Boolean(savingKeys[key])}
                />
              ))}
            </div>
          </LiquidCapsule>
        </div>
      ))}

      {/* Xavfli hudud — faqat guruh asoschisi uchun */}
      {isGroupOwner && (
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider px-3">
            Xavfli hudud
          </span>

          <LiquidCapsule
            config={LIQUID_CARD_CONFIG}
            radius={22}
            className="relative w-full rounded-[22px] overflow-hidden"
          >
            <div className="relative z-10 p-4 flex flex-col gap-3 bg-rose-500/[0.05]">
              <div className="flex items-start gap-3">
                <span className="shrink-0 w-9 h-9 rounded-[12px] bg-rose-500/14 border border-rose-500/24 flex items-center justify-center text-rose-600 dark:text-rose-400">
                  <Trash2 size={17} strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <h4 className="text-[14.5px] font-bold text-rose-600 dark:text-rose-400 leading-tight">
                    Guruhni to&apos;liq o&apos;chirish
                  </h4>
                  <p className="text-[12px] text-rose-700/80 dark:text-rose-300/75 mt-1 leading-snug">
                    Guruh va undagi barcha a&apos;zolar, xabarlar hamda fayllar
                    butunlay o&apos;chib ketadi. Buni ortga qaytarib bo&apos;lmaydi.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic?.('light');
                  setIsDeleteModalOpen(true);
                }}
                className="w-full h-11 rounded-full bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white font-bold text-[14px] border-0 transition-all cursor-pointer"
              >
                Guruhni o&apos;chirish
              </button>
            </div>
          </LiquidCapsule>
        </div>
      )}

      {/* O'chirishni tasdiqlash modali -> Portal bilan document.body ga chiqariladi */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {isDeleteModalOpen && (
              <DeleteGroupModal
                groupName={group?.name}
                isDeleting={isDeleting}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDeleteGroup}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

export default memo(GroupSettings);