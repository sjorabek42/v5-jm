import React, {
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
  memo,
} from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Search,
  X,
  Crown,
  ShieldCheck,
  ShieldOff,
  UserX,
  UserCheck,
  MoreVertical,
  SlidersHorizontal,
  Settings2,
  Image,
  Mic,
  Smile,
  Download,
  LogOut,
  UserPlus,
  Loader2,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import Avatar from '../ui/Avatar';
import { selectUser, selectIsOwner, selectIsAdmin } from '../../redux/authSlice';
import { usePermissions } from '../../hooks/usePermissions';
import { usePresence } from '../../hooks/usePresence';
import ContactProfileModal from '../contacts/ContactProfileModal';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import { useTranslation } from '../../i18n';

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI
// 1) CLEAR (default): inline elementlar — maksimal shaffoflik va sinish
// 2) REGULAR (modal): modallar va action sheet — iOS kabi yumshoq sinish + o'qiluvchan veil
// 3) ELEVATED (modal-elevated): action sheet'dagi asosiy "Bekor qilish" pill'i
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

// Modallar uchun iOS "Regular Liquid Glass" — liquid effekti qoladi, lekin yozuv aralashmaydi
const LIQUID_MODAL_SURFACE_CONFIG = {
  glassThickness: 48,
  bezelWidth: 16,
  ior: 1.46,
  scaleRatio: 1.09,
  blur: 8,
  saturate: 1.26,
  chromatic: true,
  dispersion: 0.08,
  specularOpacity: 0.86,
  balancedSpecular: false,
};

const LIQUID_MODAL_PILL_CONFIG = {
  glassThickness: 42,
  bezelWidth: 15,
  ior: 1.45,
  scaleRatio: 1.08,
  blur: 10,
  saturate: 1.24,
  chromatic: true,
  dispersion: 0.07,
  specularOpacity: 0.88,
  balancedSpecular: true,
};

const LIQUID_MODAL_CLOSE_CONFIG = {
  glassThickness: 38,
  bezelWidth: 14,
  ior: 1.48,
  scaleRatio: 1.1,
  blur: 6,
  saturate: 1.3,
  chromatic: true,
  dispersion: 0.09,
  specularOpacity: 0.9,
  balancedSpecular: true,
};

// Variant bo'yicha o'qiluvchanlik qatlami (applyLiquidGlass backdrop-filter'ini buzmaydi)
const LIQUID_VARIANT_VEIL = {
  default: '',
  modal:
    'bg-gradient-to-b from-white/[0.72] via-white/[0.58] to-white/[0.66] dark:from-[#232736]/[0.72] dark:via-[#151822]/[0.64] dark:to-[#11141c]/[0.72]',
  'modal-elevated':
    'bg-gradient-to-b from-white/[0.82] via-white/[0.70] to-white/[0.76] dark:from-[#2b3042]/[0.80] dark:via-[#1b1f2b]/[0.72] dark:to-[#171a24]/[0.78]',
  'modal-control':
    'bg-white/[0.52] dark:bg-white/[0.12]',
  'modal-solid':
    'bg-white/[0.92] dark:bg-[#171a24]/[0.92]',
};

const LIQUID_VARIANT_FRAME = {
  default: '',
  modal:
    'ring-1 ring-inset ring-white/60 dark:ring-white/16 shadow-[0_20px_54px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)]',
  'modal-elevated':
    'ring-1 ring-inset ring-white/70 dark:ring-white/20 shadow-[0_14px_34px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.25)]',
  'modal-control':
    'ring-1 ring-inset ring-black/[0.08] dark:ring-white/18',
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

// iOS Accessibility: "Reduce Transparency" yoqilgan bo'lsa avtomatik aniqroq ko'rsatadi
const useReducedTransparency = () => {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();

    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener?.(sync);
    return () => mq.removeListener?.(sync);
  }, []);

  return reduced;
};

const LiquidCapsule = ({
  as: Component = 'div',
  config = LIQUID_PILL_CONFIG,
  variant = 'default',
  radius = 999,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const reducedTransparency = useReducedTransparency();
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

  const veilKey =
    reducedTransparency && variant.startsWith('modal') ? 'modal-solid' : variant;
  const veilCls = LIQUID_VARIANT_VEIL[veilKey] || '';
  const frameCls = LIQUID_VARIANT_FRAME[variant] || '';

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto ${frameCls} ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {veilCls && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[inherit] transition-colors duration-200 ${veilCls}`}
        />
      )}
      {children}
    </Component>
  );
};

// Yagona modal foni: orqa kontentni yengil yumshatadi (LiquidCapsule effektini buzmaydi)
const ModalBackdrop = ({ onClick }) => (
  <m.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.18 }}
    onClick={onClick}
    className="absolute inset-0 bg-black/38 dark:bg-black/58 backdrop-blur-[3px]"
  />
);

// ===========================================================================
// YORDAMCHI KOMPONENTLAR
// ===========================================================================

const useEscapeKey = (onClose) => {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
};

const getMemberRoleLabel = (role, isBlocked) => {
  if (isBlocked) return 'Guruhda bloklangan';
  if (role === 'owner') return 'Guruh asoschisi';
  if (role === 'admin') return 'Guruh admini';
  return "Guruh a'zosi";
};

const getMemberActions = ({
  member,
  canPromote,
  canDemote,
  canBlock,
  canManagePerms,
  canKick,
}) => {
  const isBlocked = member.is_blocked ?? false;
  const isAdmin = member.role === 'admin';
  const isOwnerRole = member.role === 'owner';

  return [
    canManagePerms &&
      !isAdmin &&
      !isOwnerRole && {
        key: 'perms',
        icon: SlidersHorizontal,
        label: 'Ruxsatlarni sozlash',
        color: 'text-[var(--accent)]',
        badgeBg: 'bg-[var(--accent)]/14',
        isDestructive: false,
      },
    canPromote &&
      !isAdmin &&
      member.role === 'user' && {
        key: 'promote',
        icon: ShieldCheck,
        label: 'Admin qilish',
        color: 'text-emerald-700 dark:text-emerald-300',
        badgeBg: 'bg-emerald-500/14',
        isDestructive: false,
      },
    canDemote &&
      isAdmin && {
        key: 'demote',
        icon: ShieldOff,
        label: 'Adminlikdan olish',
        color: 'text-amber-700 dark:text-amber-300',
        badgeBg: 'bg-amber-500/14',
        isDestructive: false,
      },
    canBlock &&
      isBlocked && {
        key: 'unblock',
        icon: UserCheck,
        label: 'Blokdan chiqarish',
        color: 'text-emerald-700 dark:text-emerald-300',
        badgeBg: 'bg-emerald-500/14',
        isDestructive: false,
      },
    canBlock &&
      !isBlocked &&
      !isOwnerRole && {
        key: 'block',
        icon: UserX,
        label: 'Guruhda bloklash',
        color: 'text-rose-600 dark:text-rose-400',
        badgeBg: 'bg-rose-500/14',
        isDestructive: true,
      },
    canKick &&
      !isOwnerRole && {
        key: 'kick',
        icon: LogOut,
        label: 'Guruhdan chiqarib yuborish',
        color: 'text-rose-600 dark:text-rose-400',
        badgeBg: 'bg-rose-500/14',
        isDestructive: true,
      },
  ].filter(Boolean);
};

const ToggleSwitch = ({ checked, onChange, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => !disabled && onChange(!checked)}
    className={`relative inline-flex h-[26px] w-[46px] shrink-0 items-center rounded-full border p-[2px] transition-colors duration-200 outline-none ${
      checked
        ? 'bg-emerald-500 border-emerald-500/80'
        : 'bg-black/[0.16] dark:bg-white/[0.2] border-black/[0.08] dark:border-white/[0.14]'
    } ${disabled ? 'opacity-50 cursor-wait' : 'cursor-pointer active:scale-95'}`}
  >
    <m.span
      layout
      transition={{ type: 'spring', stiffness: 520, damping: 32 }}
      className={`pointer-events-none block h-[20px] w-[20px] rounded-full bg-white shadow-sm ${
        checked ? 'ml-auto' : 'mr-auto'
      }`}
    />
  </button>
);

const RoleBadge = ({ role }) => {
  const config = {
    owner: {
      label: 'Asoschi',
      icon: Crown,
      cls: 'text-amber-700 dark:text-amber-300 bg-amber-500/14 border-amber-500/28',
    },
    admin: {
      label: 'Admin',
      icon: ShieldCheck,
      cls: 'text-[var(--accent)] bg-[var(--accent)]/12 border-[var(--accent)]/25',
    },
  };

  const c = config[role];
  if (!c) return null;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1.5 py-[2px] rounded-full border uppercase tracking-wider shrink-0 ${c.cls}`}
    >
      <c.icon size={9.5} strokeWidth={2.5} />
      {c.label}
    </span>
  );
};

// ===========================================================================
// A'ZO QO'SHISH MODALI (PORTAL -> document.body, iOS Regular Liquid Glass)
// ===========================================================================

const AddMemberModal = ({
  groupId,
  groupName,
  existingMemberUserIds,
  currentUser,
  onClose,
  onMemberAdded,
}) => {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState(null);
  const [search, setSearch] = useState('');

  useEscapeKey(onClose);

  useEffect(() => {
    let isCancelled = false;

    const fetchCandidates = async () => {
      setLoading(true);
      try {
        const { data: contactsData } = await supabase
          .from('contacts')
          .select('contact_user_id, saved_name, profiles:contact_user_id(*)')
          .eq('user_id', currentUser.id);

        const { data: myGroupMembers } = await supabase
          .from('group_members')
          .select('group_id')
          .eq('user_id', currentUser.id);

        let chatParticipantsData = [];
        if (myGroupMembers && myGroupMembers.length > 0) {
          const groupIds = myGroupMembers.map((gm) => gm.group_id);

          const { data: privateGroups } = await supabase
            .from('groups')
            .select('id')
            .in('id', groupIds)
            .eq('type', 'private');

          if (privateGroups && privateGroups.length > 0) {
            const privateGroupIds = privateGroups.map((g) => g.id);

            const { data: participants } = await supabase
              .from('group_members')
              .select('user_id, group_id, profiles:user_id(*)')
              .in('group_id', privateGroupIds)
              .neq('user_id', currentUser.id);

            chatParticipantsData = participants || [];
          }
        }

        if (isCancelled) return;

        const candidateMap = new Map();

        if (contactsData) {
          contactsData.forEach((c) => {
            if (!c.contact_user_id || existingMemberUserIds.has(c.contact_user_id)) return;
            candidateMap.set(c.contact_user_id, {
              user_id: c.contact_user_id,
              displayName:
                c.saved_name ||
                `${c.profiles?.first_name || ''} ${c.profiles?.last_name || ''}`.trim() ||
                'Foydalanuvchi',
              profile: c.profiles,
              isContact: true,
            });
          });
        }

        if (chatParticipantsData) {
          chatParticipantsData.forEach((ch) => {
            if (
              !ch.user_id ||
              existingMemberUserIds.has(ch.user_id) ||
              ch.user_id === currentUser.id
            )
              return;
            if (!candidateMap.has(ch.user_id)) {
              candidateMap.set(ch.user_id, {
                user_id: ch.user_id,
                displayName:
                  `${ch.profiles?.first_name || ''} ${ch.profiles?.last_name || ''}`.trim() ||
                  'Foydalanuvchi',
                profile: ch.profiles,
                isContact: false,
              });
            }
          });
        }

        setCandidates(Array.from(candidateMap.values()));
      } catch (err) {
        console.error('Nomzodlarni yuklashda xatolik:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchCandidates();
    return () => {
      isCancelled = true;
    };
  }, [currentUser.id, existingMemberUserIds]);

  const handleAddUser = async (candidate) => {
    const targetUserId = candidate.user_id;
    setAddingId(targetUserId);

    try {
      const { data: blockCheck } = await supabase
        .from('blocked_users')
        .select('id')
        .or(
          `and(user_id.eq.${currentUser.id},blocked_user_id.eq.${targetUserId}),and(user_id.eq.${targetUserId},blocked_user_id.eq.${currentUser.id})`
        );

      if (blockCheck && blockCheck.length > 0) {
        showToast("Foydalanuvchini guruhga qo'shib bo'lmaydi (Bloklangan).", 'error');
        return;
      }

      const { data: targetProfile } = await supabase
        .from('profiles')
        .select('privacy_settings')
        .eq('id', targetUserId)
        .maybeSingle();

      const privacySetting = targetProfile?.privacy_settings?.invite_to_groups || 'everybody';

      if (privacySetting === 'nobody') {
        showToast(
          `${candidate.displayName} uni guruhlarga qo'shishni taqiqlab qo'ygan.`,
          'error'
        );
        return;
      }

      if (privacySetting === 'contacts') {
        const { data: inHisContacts } = await supabase
          .from('contacts')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('contact_user_id', currentUser.id)
          .maybeSingle();

        if (!inHisContacts) {
          showToast(
            `${candidate.displayName} faqat o'z kontaktlariga guruhga qo'shishga ruxsat bergan.`,
            'error'
          );
          return;
        }
      }

      const { error: insertError } = await supabase.from('group_members').insert([
        {
          group_id: groupId,
          user_id: targetUserId,
          role: 'user',
          can_send_messages: true,
        },
      ]);

      if (insertError) throw insertError;

      triggerHaptic?.('success');
      showToast(`${candidate.displayName} guruhga qo'shildi!`, 'success');
      onMemberAdded?.();
      onClose();
    } catch (err) {
      console.error(err);
      showToast(err.message || "A'zoni qo'shishda xatolik bo'ldi", 'error');
    } finally {
      setAddingId(null);
    }
  };

  const filteredCandidates = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.profile?.username?.toLowerCase().includes(q)
    );
  }, [candidates, search]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A'zo qo'shish"
      className="fixed inset-0 z-[1250] flex items-center justify-center p-4"
    >
      <ModalBackdrop onClick={onClose} />

      <m.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={springTransition}
        className="relative z-10 w-full max-w-[400px]"
      >
        <LiquidCapsule
          config={LIQUID_MODAL_SURFACE_CONFIG}
          variant="modal"
          radius={26}
          className="relative w-full max-h-[80vh] rounded-[26px] flex flex-col overflow-hidden"
        >
          <div className="relative z-10 flex flex-col max-h-[80vh] min-h-0 w-full">
            {/* Header */}
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-black/[0.08] dark:border-white/[0.12] shrink-0">
              <div className="min-w-0">
                <h3 className="text-[16.5px] font-bold text-neutral-900 dark:text-white leading-tight">
                  A&apos;zo qo&apos;shish
                </h3>
                {groupName && (
                  <p className="text-[12px] font-medium text-neutral-700/80 dark:text-white/65 truncate mt-0.5">
                    {groupName}
                  </p>
                )}
              </div>

              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_MODAL_CLOSE_CONFIG}
                variant="modal-control"
                radius={999}
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                aria-label="Yopish"
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-neutral-800 dark:text-white border-0 outline-none cursor-pointer shrink-0 overflow-hidden"
              >
                <X size={17} strokeWidth={2.4} className="relative z-10" />
              </LiquidCapsule>
            </div>

            {/* Qidiruv */}
            <div className="px-3.5 py-2.5 shrink-0">
              <div className="flex items-center h-10 rounded-full bg-black/[0.065] dark:bg-white/[0.1] border border-black/[0.08] dark:border-white/[0.14] px-3 gap-2">
                <Search
                  size={15}
                  className="text-neutral-600 dark:text-white/60 shrink-0"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Kontakt va chatlardan izlash..."
                  className="flex-1 min-w-0 bg-transparent text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-600/80 dark:placeholder:text-white/50 outline-none border-0"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Tozalash"
                    className="p-0.5 rounded-full text-neutral-600 dark:text-white/60 hover:text-neutral-900 dark:hover:text-white bg-transparent border-0 cursor-pointer"
                  >
                    <X size={14} strokeWidth={2.4} />
                  </button>
                )}
              </div>
            </div>

            {/* Ro'yxat */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pb-3"
              style={{ scrollbarWidth: 'thin' }}
            >
              {loading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2.5 text-neutral-700/80 dark:text-white/65">
                  <Loader2 size={22} className="animate-spin text-[var(--accent)]" />
                  <span className="text-[12.5px] font-medium">
                    Kontaktlar va chatlar ko&apos;rilmoqda...
                  </span>
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="text-center py-12 text-neutral-700/80 dark:text-white/65 text-[13.5px] font-medium">
                  Qo&apos;shish uchun mos a&apos;zolar topilmadi
                </div>
              ) : (
                <div className="divide-y divide-black/[0.08] dark:divide-white/[0.11]">
                  {filteredCandidates.map((cand) => {
                    const isAdding = addingId === cand.user_id;
                    return (
                      <button
                        key={cand.user_id}
                        type="button"
                        disabled={Boolean(addingId)}
                        onClick={() => handleAddUser(cand)}
                        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2.5 rounded-2xl text-left bg-transparent border-0 cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:bg-black/[0.08] dark:active:bg-white/[0.12] active:scale-[0.985] transition-all disabled:cursor-wait"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <Avatar
                            src={cand.profile?.avatar_url}
                            firstName={cand.displayName.split(' ')[0]}
                            lastName={cand.displayName.split(' ')[1]}
                            userId={cand.user_id}
                            size="md"
                          />
                          <div className="min-w-0">
                            <p className="text-[14.5px] font-semibold text-neutral-900 dark:text-white truncate leading-tight">
                              {cand.displayName}
                            </p>
                            <p className="text-[12px] font-medium text-neutral-700/80 dark:text-white/60 truncate mt-0.5">
                              {cand.isContact ? 'Kontaktlaringizdan' : 'Aktiv chatlaringizdan'}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 w-9 h-9 rounded-full bg-[var(--accent)]/16 text-[var(--accent)] flex items-center justify-center">
                          {isAdding ? (
                            <Loader2 size={16} className="animate-spin" />
                          ) : (
                            <UserPlus size={17} strokeWidth={2.2} />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </LiquidCapsule>
      </m.div>
    </div>
  );
};

// ===========================================================================
// RUXSATLAR MODALI (PORTAL -> document.body, iOS Regular Liquid Glass)
// ===========================================================================

const PERMISSION_ITEMS = [
  { key: 'can_send_messages', label: 'Xabar yozish', Icon: Settings2, iconCls: 'text-[var(--accent)]' },
  { key: 'can_send_media', label: 'Media yuborish', Icon: Image, iconCls: 'text-purple-600 dark:text-purple-300' },
  { key: 'can_send_voice_video_notes', label: 'Ovozli/Video xabar', Icon: Mic, iconCls: 'text-orange-600 dark:text-orange-300' },
  { key: 'can_react', label: 'Reaksiya bosish', Icon: Smile, iconCls: 'text-amber-600 dark:text-amber-300' },
  { key: 'can_download_media', label: 'Media yuklab olish', Icon: Download, iconCls: 'text-slate-700 dark:text-slate-200' },
];

const PermissionsModal = ({ member, fullName, groupId, onClose, onPermChange }) => {
  const [savingKey, setSavingKey] = useState(null);
  const [perms, setPerms] = useState({
    can_send_messages: member.can_send_messages ?? true,
    can_send_media: member.can_send_media ?? true,
    can_send_voice_video_notes: member.can_send_voice_video_notes ?? true,
    can_react: member.can_react ?? true,
    can_download_media: member.can_download_media ?? true,
  });

  useEscapeKey(onClose);

  const handleToggle = async (key, value) => {
    const prevValue = perms[key];
    setPerms((p) => ({ ...p, [key]: value }));
    setSavingKey(key);
    triggerHaptic?.('light');

    try {
      const { error } = await supabase
        .from('group_members')
        .update({ [key]: value })
        .eq('user_id', member.user_id)
        .eq('group_id', groupId);

      if (error) throw error;
      onPermChange?.(member.user_id, { [key]: value });
    } catch (err) {
      console.error(err);
      setPerms((p) => ({ ...p, [key]: prevValue }));
      showToast(err.message || 'Ruxsatni saqlashda xatolik', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ruxsatlar"
      className="fixed inset-0 z-[1250] flex items-center justify-center p-4"
    >
      <ModalBackdrop onClick={onClose} />

      <m.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 18 }}
        transition={springTransition}
        className="relative z-10 w-full max-w-[356px]"
      >
        <LiquidCapsule
          config={LIQUID_MODAL_SURFACE_CONFIG}
          variant="modal"
          radius={26}
          className="relative w-full rounded-[26px] overflow-hidden"
        >
          <div className="relative z-10 w-full">
            <div className="px-4 pt-4 pb-3 border-b border-black/[0.08] dark:border-white/[0.12] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[16.5px] font-bold text-neutral-900 dark:text-white leading-tight">
                  Ruxsatlar
                </h3>
                <p className="text-[12.5px] font-medium text-neutral-700/80 dark:text-white/65 truncate mt-0.5">
                  {fullName}
                </p>
              </div>

              <LiquidCapsule
                as={m.button}
                type="button"
                config={LIQUID_MODAL_CLOSE_CONFIG}
                variant="modal-control"
                radius={999}
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                aria-label="Yopish"
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-neutral-800 dark:text-white border-0 outline-none cursor-pointer shrink-0 overflow-hidden"
              >
                <X size={17} strokeWidth={2.4} className="relative z-10" />
              </LiquidCapsule>
            </div>

            <div className="px-4 py-1.5 divide-y divide-black/[0.08] dark:divide-white/[0.11]">
              {PERMISSION_ITEMS.map(({ key, label, Icon, iconCls }) => (
                <div key={key} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon size={18} strokeWidth={2.2} className={`shrink-0 ${iconCls}`} />
                    <span className="text-[14.5px] font-semibold text-neutral-900 dark:text-white truncate">
                      {label}
                    </span>
                  </div>
                  <ToggleSwitch
                    disabled={savingKey === key}
                    checked={perms[key]}
                    onChange={(v) => handleToggle(key, v)}
                  />
                </div>
              ))}
            </div>
          </div>
        </LiquidCapsule>
      </m.div>
    </div>
  );
};

// ===========================================================================
// FOYDALANUVCHI AMALLARI MENUSI (iOS Regular Liquid Glass Action Sheet)
// ===========================================================================

const MemberMenu = ({
  actions,
  fullName,
  avatarUrl,
  memberUserId,
  memberRole,
  isBlocked,
  onClose,
  onSelectAction,
}) => {
  useEscapeKey(onClose);

  if (!actions || actions.length === 0) return null;

  const standardActions = actions.filter((a) => !a.isDestructive);
  const destructiveActions = actions.filter((a) => a.isDestructive);

  const renderActionRow = ({ key, icon: Icon, label, color, badgeBg }) => (
    <button
      key={key}
      type="button"
      onClick={() => {
        triggerHaptic?.('light');
        onClose();
        onSelectAction(key);
      }}
      className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold bg-transparent border-0 cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08] active:bg-black/[0.09] dark:active:bg-white/[0.12] transition-colors outline-none ${color}`}
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <span className="truncate">{label}</span>
      <span
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${badgeBg}`}
      >
        <Icon size={17} strokeWidth={2.2} />
      </span>
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${fullName} amallari`}
      className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center p-3 sm:p-4"
      style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
    >
      <ModalBackdrop onClick={onClose} />

      <m.div
        initial={{ y: 28, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0, scale: 0.96 }}
        transition={springTransition}
        className="relative z-10 w-full max-w-[364px] flex flex-col gap-2.5"
      >
        {/* Asosiy amallar kapsulasi — iOS Regular Liquid Glass */}
        <LiquidCapsule
          config={LIQUID_MODAL_SURFACE_CONFIG}
          variant="modal"
          radius={26}
          className="relative w-full rounded-[26px] overflow-hidden"
        >
          <div className="relative z-10 w-full">
            {/* Compact user summary header */}
            <div className="px-4 py-3 border-b border-black/[0.08] dark:border-white/[0.12] flex items-center gap-3">
              <Avatar
                src={avatarUrl}
                firstName={fullName.split(' ')[0]}
                lastName={fullName.split(' ')[1]}
                userId={memberUserId}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[14.5px] font-bold text-neutral-900 dark:text-white truncate leading-tight">
                  {fullName}
                </p>
                <p className="text-[11.5px] font-medium text-neutral-700/75 dark:text-white/60 truncate mt-0.5">
                  {getMemberRoleLabel(memberRole, isBlocked)}
                </p>
              </div>
            </div>

            {/* Oddiy / boshqaruv amallari */}
            {standardActions.length > 0 && (
              <div className="divide-y divide-black/[0.08] dark:divide-white/[0.11]">
                {standardActions.map(renderActionRow)}
              </div>
            )}

            {/* Xavfli amallar — iOS'dagi kabi alohida bo'luvchi chiziq bilan */}
            {destructiveActions.length > 0 && (
              <div
                className={`divide-y divide-black/[0.08] dark:divide-white/[0.11] ${
                  standardActions.length > 0
                    ? 'border-t border-black/[0.12] dark:border-white/[0.16]'
                    : ''
                }`}
              >
                {destructiveActions.map(renderActionRow)}
              </div>
            )}
          </div>
        </LiquidCapsule>

        {/* Bekor qilish pill — bir pog'ona yorqinroq (iOS Action Sheet iyerarxiyasi) */}
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_MODAL_PILL_CONFIG}
          variant="modal-elevated"
          radius={999}
          whileTap={{ scale: 0.97 }}
          onClick={onClose}
          className="relative w-full h-[50px] rounded-full flex items-center justify-center text-[15.5px] font-bold text-neutral-900 dark:text-white border-0 outline-none cursor-pointer overflow-hidden"
        >
          <span className="relative z-10">Bekor qilish</span>
        </LiquidCapsule>
      </m.div>
    </div>
  );
};

// ===========================================================================
// A'ZO QATORI (ixcham, toza, bitta Liquid Glass karta ichida)
// ===========================================================================

const MemberRow = memo(
  ({
    member,
    isMe,
    isOnline,
    groupId,
    canPromote,
    canDemote,
    canBlock,
    canManagePerms,
    canKick,
    onPatchMember,
    onRemoveMember,
    onSelectUser,
    contactsMap,
  }) => {
    const currentUser = useSelector(selectUser);
    const [menuOpen, setMenuOpen] = useState(false);
    const [permsOpen, setPermsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [visibleProfile, setVisibleProfile] = useState(null);
    const [heBlockedMe, setHeBlockedMe] = useState(false);
    const permsTimerRef = useRef(null);

    useEffect(() => () => clearTimeout(permsTimerRef.current), []);

    useEffect(() => {
      let isCancelled = false;
      setVisibleProfile(null);
      setHeBlockedMe(false);

      const fetchMemberDetails = async () => {
        if (!currentUser?.id || !member?.user_id) return;

        try {
          if (!isMe) {
            const { data: blocks } = await supabase
              .from('blocked_users')
              .select('user_id, blocked_user_id')
              .or(
                `and(user_id.eq.${currentUser.id},blocked_user_id.eq.${member.user_id}),and(user_id.eq.${member.user_id},blocked_user_id.eq.${currentUser.id})`
              );

            if (!isCancelled) {
              const heBlocked =
                blocks?.some(
                  (b) => b.user_id === member.user_id && b.blocked_user_id === currentUser.id
                ) || false;
              setHeBlockedMe(heBlocked);
            }
          }

          const { data: profData, error: profErr } = await supabase.rpc('get_visible_profile', {
            p_target_user_id: member.user_id,
          });

          if (!isCancelled && !profErr && profData) {
            setVisibleProfile(profData);
          }
        } catch (err) {
          console.error('MemberRow profilini yuklashda xatolik:', err);
        }
      };

      fetchMemberDetails();
      return () => {
        isCancelled = true;
      };
    }, [currentUser?.id, member?.user_id, isMe]);

    const profile = visibleProfile || member.profiles;
    const savedName = contactsMap?.[member.user_id];
    const defaultFullName = profile
      ? `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim()
      : 'Foydalanuvchi';
    const fullName = savedName?.trim()
      ? savedName.trim()
      : defaultFullName || 'Foydalanuvchi';

    const isBlocked = member.is_blocked ?? false;
    const avatarUrl = heBlockedMe ? null : profile?.avatar_url;
    const showOnlineDot = isOnline && !heBlockedMe;

    const actions = useMemo(() => {
      if (isMe || member.role === 'owner') return [];
      return getMemberActions({
        member,
        canPromote,
        canDemote,
        canBlock,
        canManagePerms,
        canKick,
      });
    }, [isMe, member, canPromote, canDemote, canBlock, canManagePerms, canKick]);

    const getSubtext = () => {
      if (showOnlineDot) {
        return <span className="text-emerald-600 dark:text-emerald-400 font-semibold">onlayn</span>;
      }
      if (heBlockedMe) return 'yaqinda onlayn edi';
      if (profile?.username) return `@${profile.username}`;
      if (profile?.email) return profile.email;
      return '';
    };

    const handleAction = useCallback(
      async (actionKey) => {
        if (actionKey === 'perms') {
          clearTimeout(permsTimerRef.current);
          permsTimerRef.current = setTimeout(() => setPermsOpen(true), 170);
          return;
        }

        setLoading(true);
        try {
          if (actionKey === 'promote') {
            const patch = {
              role: 'admin',
              can_delete_others_messages: true,
              can_edit_group_info: true,
            };
            const { error } = await supabase
              .from('group_members')
              .update(patch)
              .eq('user_id', member.user_id)
              .eq('group_id', groupId);
            if (error) throw error;
            onPatchMember?.(member.user_id, patch);
            showToast(`${fullName} admin qilindi`, 'success');
          } else if (actionKey === 'demote') {
            const patch = {
              role: 'user',
              can_delete_others_messages: false,
              can_edit_group_info: false,
              can_manage_group_settings: false,
              can_block_users: false,
            };
            const { error } = await supabase
              .from('group_members')
              .update(patch)
              .eq('user_id', member.user_id)
              .eq('group_id', groupId);
            if (error) throw error;
            onPatchMember?.(member.user_id, patch);
            showToast(`${fullName} adminlikdan olindi`, 'success');
          } else if (actionKey === 'block') {
            const { error } = await supabase
              .from('group_members')
              .update({ is_blocked: true })
              .eq('user_id', member.user_id)
              .eq('group_id', groupId);
            if (error) throw error;
            onPatchMember?.(member.user_id, { is_blocked: true });
            showToast(`${fullName} bloklandi`, 'success');
          } else if (actionKey === 'unblock') {
            const { error } = await supabase
              .from('group_members')
              .update({ is_blocked: false })
              .eq('user_id', member.user_id)
              .eq('group_id', groupId);
            if (error) throw error;
            onPatchMember?.(member.user_id, { is_blocked: false });
            showToast(`${fullName} blokdan chiqarildi`, 'success');
          } else if (actionKey === 'kick') {
            const { error } = await supabase
              .from('group_members')
              .delete()
              .eq('group_id', groupId)
              .eq('user_id', member.user_id);
            if (error) throw error;
            onRemoveMember?.(member.user_id);
            showToast(`${fullName} guruhdan chiqarib yuborildi`, 'success');
          }
          triggerHaptic?.('success');
        } catch (err) {
          console.error(err);
          showToast(err.message || 'Xatolik yuz berdi', 'error');
        } finally {
          setLoading(false);
        }
      },
      [member.user_id, groupId, fullName, onPatchMember, onRemoveMember]
    );

    const canPortal = typeof document !== 'undefined';

    return (
      <>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelectUser(member.user_id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectUser(member.user_id);
            }
          }}
          className={`flex items-center justify-between gap-2.5 px-3 py-2.5 hover:bg-black/[0.035] dark:hover:bg-white/[0.055] active:bg-black/[0.06] dark:active:bg-white/[0.09] transition-colors cursor-pointer outline-none ${
            isBlocked ? 'opacity-60 grayscale-[45%]' : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="shrink-0 relative">
              <Avatar
                src={avatarUrl}
                firstName={fullName.split(' ')[0]}
                lastName={fullName.split(' ')[1]}
                userId={member.user_id}
                size="md"
              />
              {showOnlineDot && (
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-[#12141c] rounded-full" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`text-[14.5px] font-semibold leading-tight truncate ${
                    isMe ? 'text-[var(--accent)]' : 'text-neutral-900 dark:text-white'
                  }`}
                >
                  {isMe ? 'Siz' : fullName}
                </span>

                <RoleBadge role={member.role} />

                {isBlocked && (
                  <span className="text-[9.5px] text-rose-600 dark:text-rose-400 font-bold bg-rose-500/12 px-1.5 py-[2px] rounded-full border border-rose-500/25 uppercase tracking-wider shrink-0">
                    Bloklangan
                  </span>
                )}

                {member.can_send_messages === false && member.role === 'user' && (
                  <span className="text-[9.5px] text-neutral-600 dark:text-white/60 font-bold bg-black/[0.06] dark:bg-white/[0.09] px-1.5 py-[2px] rounded-full border border-black/[0.08] dark:border-white/[0.12] uppercase tracking-wider shrink-0">
                    Cheklangan
                  </span>
                )}
              </div>

              <p className="text-[12px] font-medium text-neutral-600 dark:text-white/55 mt-0.5 truncate">
                {getSubtext()}
              </p>
            </div>
          </div>

          {actions.length > 0 && (
            <button
              type="button"
              disabled={loading}
              aria-label={`${fullName} amallari`}
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic?.('light');
                setMenuOpen(true);
              }}
              className="shrink-0 w-9 h-9 rounded-full flex items-center justify-center text-neutral-500 dark:text-white/55 hover:text-neutral-900 dark:hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.1] active:scale-90 transition-all bg-transparent border-0 cursor-pointer disabled:opacity-50 disabled:cursor-wait"
            >
              {loading ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <MoreVertical size={18} strokeWidth={2.2} />
              )}
            </button>
          )}
        </div>

        {/* Uchta nuqta menyusi -> Portal bilan document.body ga chiqariladi */}
        {canPortal &&
          createPortal(
            <AnimatePresence>
              {menuOpen && (
                <MemberMenu
                  actions={actions}
                  fullName={fullName}
                  avatarUrl={avatarUrl}
                  memberUserId={member.user_id}
                  memberRole={member.role}
                  isBlocked={isBlocked}
                  onClose={() => setMenuOpen(false)}
                  onSelectAction={handleAction}
                />
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* Ruxsatlar modali -> Portal */}
        {canPortal &&
          createPortal(
            <AnimatePresence>
              {permsOpen && (
                <PermissionsModal
                  member={member}
                  fullName={fullName}
                  groupId={groupId}
                  onClose={() => setPermsOpen(false)}
                  onPermChange={onPatchMember}
                />
              )}
            </AnimatePresence>,
            document.body
          )}
      </>
    );
  }
);

MemberRow.displayName = 'MemberRow';

// ===========================================================================
// ASOSIY A'ZOLAR RO'YXATI
// ===========================================================================

const MembersList = ({ members: initialMembers = [], group, onCloseSidebar }) => {
  const { t } = useTranslation();
  const currentUser = useSelector(selectUser);
  const isOwner = useSelector(selectIsOwner);
  const isAdmin = useSelector(selectIsAdmin);
  const { canBlockUsers, isHigherThan } = usePermissions();
  const { isUserOnline } = usePresence(group?.id);
  const groupId = group?.id;
  const isChannel = group?.type === 'channel' || group?.is_channel === true;

  const [search, setSearch] = useState('');
  const [localMembers, setLocalMembers] = useState(initialMembers);
  const [visibleCount, setVisibleCount] = useState(10);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [contactsMap, setContactsMap] = useState({});
  const [addModalOpen, setAddModalOpen] = useState(false);

  const fetchContacts = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const { data, error } = await supabase
        .from('contacts')
        .select('contact_user_id, saved_name')
        .eq('user_id', currentUser.id);

      if (!error && data) {
        const map = {};
        data.forEach((c) => {
          map[c.contact_user_id] = c.saved_name;
        });
        setContactsMap(map);
      }
    } catch (err) {
      console.error('Kontaktlarni yuklashda xatolik:', err);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return undefined;
    fetchContacts();

    const channel = supabase
      .channel(`user_contacts_realtime_${currentUser.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'contacts',
          filter: `user_id=eq.${currentUser.id}`,
        },
        () => {
          fetchContacts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, fetchContacts]);

  useEffect(() => {
    setLocalMembers(initialMembers);
  }, [initialMembers]);

  useEffect(() => {
    if (!groupId) return undefined;

    const channel = supabase
      .channel(`members_list_realtime_${groupId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${groupId}`,
        },
        async (payload) => {
          const { data: prof } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', payload.new.user_id)
            .maybeSingle();
          setLocalMembers((prev) => {
            if (prev.some((m) => m.user_id === payload.new.user_id)) return prev;
            return [...prev, { ...payload.new, profiles: prof }];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          setLocalMembers((prev) =>
            prev.map((m) =>
              m.user_id === payload.new.user_id ? { ...m, ...payload.new } : m
            )
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${groupId}`,
        },
        (payload) => {
          setLocalMembers((prev) =>
            prev.filter((m) => m.user_id !== payload.old.user_id)
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId]);

  const existingMemberUserIds = useMemo(
    () => new Set(localMembers.map((m) => m.user_id)),
    [localMembers]
  );

  const isCurrentUserMember = Boolean(
    currentUser?.id && existingMemberUserIds.has(currentUser.id)
  );

  const handlePatchMember = useCallback((userId, patch) => {
    setLocalMembers((prev) =>
      prev.map((m) => (m.user_id === userId ? { ...m, ...patch } : m))
    );
  }, []);

  const handleRemoveMember = useCallback((kickedUserId) => {
    if (!kickedUserId) return;
    setLocalMembers((prev) => prev.filter((m) => m.user_id !== kickedUserId));
  }, []);

  const filteredMembers = useMemo(() => {
    const baseList = isChannel
      ? localMembers.filter((m) => m.role === 'owner' || m.role === 'admin')
      : localMembers;

    const q = search.toLowerCase().trim();
    if (!q) return baseList;
    return baseList.filter((m) => {
      const savedName = contactsMap[m.user_id];
      const fullName =
        savedName ||
        `${m.profiles?.first_name || ''} ${m.profiles?.last_name || ''}`;
      return (
        fullName.toLowerCase().includes(q) ||
        m.profiles?.username?.toLowerCase().includes(q)
      );
    });
  }, [localMembers, search, contactsMap, isChannel]);

  const displayedMembers = useMemo(
    () => filteredMembers.slice(0, visibleCount),
    [filteredMembers, visibleCount]
  );

  const handleCloseAll = useCallback(() => {
    setSelectedUserId(null);
    onCloseSidebar?.();
  }, [onCloseSidebar]);

  const canPortal = typeof document !== 'undefined';

  return (
    <div className="flex flex-col gap-2.5 px-3 pt-1 pb-2">
      {/* Qidiruv va A'zo qo'shish (Liquid Glass Clear pills) */}
      <div className="flex items-center gap-2">
        <LiquidCapsule
          config={LIQUID_PILL_CONFIG}
          radius={999}
          className="relative flex-1 min-w-0 h-11 rounded-full flex items-center"
        >
          <div className="relative z-10 flex items-center w-full h-full px-3.5 gap-2">
            <Search
              size={16}
              strokeWidth={2.2}
              className="text-neutral-500 dark:text-white/55 shrink-0"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="A'zolardan izlash..."
              className="flex-1 min-w-0 bg-transparent text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-500/80 dark:placeholder:text-white/45 outline-none border-0"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Qidiruvni tozalash"
                className="p-1 rounded-full text-neutral-500 dark:text-white/55 hover:text-neutral-900 dark:hover:text-white bg-transparent border-0 cursor-pointer shrink-0"
              >
                <X size={14} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </LiquidCapsule>

        {isCurrentUserMember && (
          <LiquidCapsule
            as={m.button}
            type="button"
            config={LIQUID_PILL_CONFIG}
            radius={999}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            transition={springTransition}
            onClick={() => {
              triggerHaptic?.('light');
              setAddModalOpen(true);
            }}
            className="lg-chat-accent relative h-11 px-3.5 sm:px-4 rounded-full flex items-center justify-center gap-1.5 text-[var(--accent)] font-bold text-[13.5px] whitespace-nowrap shrink-0 border-0 outline-none cursor-pointer"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <UserPlus size={17} strokeWidth={2.3} className="relative z-10" />
            <span className="relative z-10">{t('group.add_member')}</span>
          </LiquidCapsule>
        )}
      </div>

      {/* Bitta ixcham Liquid Glass ro'yxat kartasi */}
      <LiquidCapsule
        config={LIQUID_CARD_CONFIG}
        radius={22}
        className="relative w-full rounded-[22px] overflow-hidden"
      >
        <div className="relative z-10 divide-y divide-black/[0.06] dark:divide-white/[0.08]">
          {displayedMembers.length > 0 ? (
            displayedMembers.map((memberItem) => {
              const isMe = memberItem.user_id === currentUser?.id;
              const canPromote = isOwner;
              const canDemote = isOwner;
              const canBlock =
                isOwner ||
                (isAdmin &&
                  canBlockUsers &&
                  isHigherThan(currentUser?.role, memberItem.role));
              const canManagePerms = isOwner || isAdmin;
              const canKick = isOwner || (isAdmin && memberItem.role === 'user');

              return (
                <MemberRow
                  key={memberItem.user_id}
                  member={memberItem}
                  isMe={isMe}
                  isOnline={isUserOnline(memberItem.user_id)}
                  groupId={groupId}
                  canPromote={canPromote}
                  canDemote={canDemote}
                  canBlock={canBlock}
                  canManagePerms={canManagePerms}
                  canKick={canKick}
                  onPatchMember={handlePatchMember}
                  onRemoveMember={handleRemoveMember}
                  onSelectUser={setSelectedUserId}
                  contactsMap={contactsMap}
                />
              );
            })
          ) : (
            <div className="py-10 px-4 text-center text-[13.5px] font-medium text-neutral-600 dark:text-white/55">
              A&apos;zolar topilmadi
            </div>
          )}
        </div>
      </LiquidCapsule>

      {/* Ko'proq yuklash pill */}
      {filteredMembers.length > visibleCount && (
        <LiquidCapsule
          as={m.button}
          type="button"
          config={LIQUID_PILL_CONFIG}
          radius={999}
          whileTap={{ scale: 0.96 }}
          onClick={() => setVisibleCount((c) => c + 10)}
          className="self-center h-10 px-5 mt-0.5 rounded-full flex items-center justify-center text-[12.5px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer"
        >
          <span className="relative z-10">
            {t('group.load_more')} ({filteredMembers.length - visibleCount})
          </span>
        </LiquidCapsule>
      )}

      {/* A'zo qo'shish modali -> Portal */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {addModalOpen && (
              <AddMemberModal
                groupId={groupId}
                groupName={group?.name}
                existingMemberUserIds={existingMemberUserIds}
                currentUser={currentUser}
                onClose={() => setAddModalOpen(false)}
                onMemberAdded={() => {}}
              />
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Kontakt profili modali -> Portal + z-[1300] stacking context */}
      {canPortal &&
        createPortal(
          <div className="relative z-[1300]">
            <AnimatePresence>
              {selectedUserId && (
                <ContactProfileModal
                  userId={selectedUserId}
                  onClose={() => setSelectedUserId(null)}
                  onStartChat={handleCloseAll}
                  onCloseSidebar={onCloseSidebar}
                />
              )}
            </AnimatePresence>
          </div>,
          document.body
        )}
    </div>
  );
};

export default MembersList;