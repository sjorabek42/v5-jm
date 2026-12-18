import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence, useDragControls } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  X, MessageCircle, BellOff, Bell, Phone, Video, MoreVertical,
  UserMinus, UserPlus, Ban, ShieldCheck, Mail, Clock, Edit3, Check,
  Calendar, Link2, Send, Camera, MapPin, Copy, ExternalLink, Lock,
  Globe, ChevronDown, ChevronUp, Cake, FileText
} from 'lucide-react';
import Loader from '../ui/Loader';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { useSelector } from 'react-redux';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { useCallActions } from '../../contexts/CallContext';
import { showToast } from '../../utils/notificationManager';
import { formatMessageTime } from '../../utils/formatters';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import { useTranslation } from '../../i18n';

// Haqiqiy SVG refraksiya konfiguratsiyalari (blur: 0 — oddiy blur emas)
const PROFILE_MODAL_CONFIG = {
  glassThickness: 96,
  bezelWidth: 34,
  ior: 1.56,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.42,
  chromatic: true,
  dispersion: 0.15,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

const PROFILE_CTRL_CONFIG = {
  glassThickness: 56,
  bezelWidth: 18,
  ior: 1.6,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.94,
  balancedSpecular: true,
};

const PROFILE_MENU_CONFIG = {
  glassThickness: 88,
  bezelWidth: 30,
  ior: 1.56,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.4,
  chromatic: true,
  dispersion: 0.15,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

const springTransition = {
  type: 'spring',
  stiffness: 400,
  damping: 33,
  mass: 0.8,
};

// Qayta ishlatiluvchi SVG refraksiyali Liquid Glass qatlami
const LiquidSurface = ({
  as: Component = m.div,
  config = PROFILE_MODAL_CONFIG,
  radius = 34,
  baseClass = 'lg-chat-menu',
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

  const handlePointerEnter = useCallback((e) => {
    onPointerEnter?.(e);
    if (e.pointerType !== 'mouse') return;
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
      scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
    };
  }, [onPointerEnter]);

  const handlePointerMove = useCallback((e) => {
    onPointerMove?.(e);
    if (e.pointerType !== 'mouse') return;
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
  }, [onPointerMove]);

  const handlePointerLeave = useCallback((e) => {
    onPointerLeave?.(e);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ptRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, [onPointerLeave]);

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`${baseClass} pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

const calcAge = (dob) => {
  if (!dob) return null;
  const birthDate = new Date(dob);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) age--;
  return age > 0 ? age : null;
};

const isBirthdayToday = (dob) => {
  if (!dob) return false;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return false;
  const today = new Date();
  return d.getDate() === today.getDate() && d.getMonth() === today.getMonth();
};

const parseSocials = (socials) => {
  try {
    if (!socials) return {};
    if (typeof socials === 'string') return JSON.parse(socials);
    return socials;
  } catch {
    return {};
  }
};

const SOCIAL_LINKS_CONFIG = [
  { key: 'telegram', label: 'Telegram', icon: Send, color: 'text-sky-600 dark:text-sky-300', rgb: '14, 165, 233', url: (v) => `https://t.me/${v.replace('@', '')}` },
  { key: 'instagram', label: 'Instagram', icon: Camera, color: 'text-pink-600 dark:text-pink-300', rgb: '236, 72, 153', url: (v) => `https://instagram.com/${v.replace('@', '')}` },
  { key: 'youtube', label: 'YouTube', icon: Link2, color: 'text-red-600 dark:text-red-300', rgb: '239, 68, 68', url: (v) => (v.startsWith('http') ? v : `https://youtube.com/${v}`) },
  { key: 'github', label: 'GitHub', icon: Link2, color: 'text-purple-600 dark:text-purple-300', rgb: '168, 85, 247', url: (v) => (v.startsWith('http') ? v : `https://github.com/${v}`) },
  { key: 'twitter', label: 'Twitter / X', icon: Link2, color: 'text-sky-600 dark:text-sky-300', rgb: '56, 189, 248', url: (v) => (v.startsWith('http') ? v : `https://twitter.com/${v.replace('@', '')}`) },
  { key: 'linkedin', label: 'LinkedIn', icon: Link2, color: 'text-blue-600 dark:text-blue-300', rgb: '59, 130, 246', url: (v) => (v.startsWith('http') ? v : `https://linkedin.com/in/${v}`) },
];

const ContactProfileModal = ({
  isOpen: externalIsOpen,
  contact,
  userId,
  onClose,
  onRefresh,
  readOnly = false,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUser = useSelector(selectUser);
  const dragControls = useDragControls();
  const { startCall, hasActiveCall: hasActiveCallElsewhere } = useCallActions();

  const targetId = contact?.contact_user_id || contact?.id || userId;
  const isOpen = externalIsOpen !== undefined ? (externalIsOpen && !!targetId) : !!targetId;

  const [isMobile, setIsMobile] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth < 640 : true)
  );
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isContact, setIsContact] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [privateChatId, setPrivateChatId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);
  const [starting, setStarting] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isBioExpanded, setIsBioExpanded] = useState(false);

  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [isBlockedByOther, setIsBlockedByOther] = useState(false);

  const menuWrapRef = useRef(null);

  useHistoryBackClose(isOpen, onClose);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 639px)');
    const handleChange = (e) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  // Modal yopilganda yoki target almashganda ichki holatlarni tozalash
  useEffect(() => {
    if (isOpen) {
      setSavedName(contact?.saved_name || '');
      setIsEditingName(false);
      setIsBioExpanded(false);
      setMenuOpen(false);
      setIsPreviewOpen(false);
    }
  }, [isOpen, targetId, contact?.saved_name]);

  // Portal menyu pozitsiyasini hisoblash
  const computeMenuPosition = useCallback(() => {
    const anchor = menuWrapRef.current;
    if (!anchor) return null;

    const rect = anchor.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(232, Math.max(196, vw - margin * 2));
    const right = Math.max(margin, Math.min(vw - rect.right, vw - width - margin));
    const spaceBelow = vh - rect.bottom - gap - margin;

    return {
      width,
      right,
      top: Math.max(margin, rect.bottom + gap),
      maxHeight: Math.max(140, Math.min(300, spaceBelow)),
    };
  }, []);

  const handleToggleMenu = useCallback(() => {
    setMenuOpen((prev) => {
      if (!prev) {
        const nextPos = computeMenuPosition();
        if (nextPos) setMenuPos(nextPos);
        return true;
      }
      return false;
    });
  }, [computeMenuPosition]);

  // Escape va resize boshqaruvi
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (menuOpen) setMenuOpen(false);
      else if (isPreviewOpen) setIsPreviewOpen(false);
      else if (isEditingName) setIsEditingName(false);
      else onClose?.();
    };

    const handleResize = () => {
      if (menuOpen) {
        const nextPos = computeMenuPosition();
        if (nextPos) setMenuPos(nextPos);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, menuOpen, isPreviewOpen, isEditingName, onClose, computeMenuPosition]);

  // Paralellashtirilgan so'rovlar
  const load = useCallback(async () => {
    if (!targetId) return;
    if (readOnly || !currentUser?.id) {
      setLoading(true);
      try {
        const { data } = await supabase.rpc('get_visible_profile', { p_target_user_id: targetId });
        const prof = Array.isArray(data) ? data[0] : data;
        setProfile(prof || contact || null);
      } catch {
        setProfile(contact || null);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const [blockedRes, profileRes, contactRes, groupMembersRes] = await Promise.all([
        supabase
          .from('blocked_users')
          .select('user_id, blocked_user_id')
          .or(`and(user_id.eq.${currentUser.id},blocked_user_id.eq.${targetId}),and(user_id.eq.${targetId},blocked_user_id.eq.${currentUser.id})`),
        supabase.rpc('get_visible_profile', { p_target_user_id: targetId }),
        supabase
          .from('contacts')
          .select('saved_name')
          .eq('user_id', currentUser.id)
          .eq('contact_user_id', targetId)
          .maybeSingle(),
        supabase
          .from('group_members')
          .select('group_id, is_muted, groups!inner(type)')
          .eq('user_id', currentUser.id)
          .eq('groups.type', 'private'),
      ]);

      const blockedList = blockedRes.data || [];
      setIsBlockedByMe(blockedList.some((b) => b.user_id === currentUser.id && b.blocked_user_id === targetId));
      setIsBlockedByOther(blockedList.some((b) => b.user_id === targetId && b.blocked_user_id === currentUser.id));

      const profData = Array.isArray(profileRes.data) ? profileRes.data[0] : profileRes.data;
      setProfile(profData || null);

      setIsContact(!!contactRes.data);
      if (contactRes.data?.saved_name) {
        setSavedName(contactRes.data.saved_name);
      }

      if (groupMembersRes.data && groupMembersRes.data.length > 0) {
        const myGroupIds = groupMembersRes.data.map((member) => member.group_id);
        const { data: partnerMember } = await supabase
          .from('group_members')
          .select('group_id')
          .in('group_id', myGroupIds)
          .eq('user_id', targetId)
          .limit(1)
          .maybeSingle();

        if (partnerMember) {
          setPrivateChatId(partnerMember.group_id);
          const myMember = groupMembersRes.data.find((g) => g.group_id === partnerMember.group_id);
          setIsMuted(!!myMember?.is_muted);
        } else {
          setPrivateChatId(null);
          setIsMuted(false);
        }
      } else {
        setPrivateChatId(null);
        setIsMuted(false);
      }
    } catch (err) {
      console.error('Profil yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  }, [targetId, currentUser?.id, readOnly, contact]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  const avatarUrl = useMemo(() => {
    if (!profile?.avatar_url) return null;
    const v = profile.updated_at ? new Date(profile.updated_at).getTime() : '';
    return `${profile.avatar_url}${profile.avatar_url.includes('?') ? '&' : '?'}v=${v}`;
  }, [profile?.avatar_url, profile?.updated_at]);

  const sLinks = useMemo(() => parseSocials(profile?.social_links), [profile?.social_links]);
  const hasSocialLinks = useMemo(
    () => Boolean(sLinks.website || SOCIAL_LINKS_CONFIG.some((s) => sLinks[s.key])),
    [sLinks]
  );

  const isRestrictedOrBlocked = profile?.is_blocked || isBlockedByMe || isBlockedByOther;
  const displayName =
    savedName.trim() ||
    (profile ? `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() : '') ||
    profile?.username ||
    'Foydalanuvchi';
  const mapsUrl = profile?.last_location?.lat
    ? `https://maps.google.com/?q=${profile.last_location.lat},${profile.last_location.lng}`
    : null;

  const handleCopy = (text, label) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    showToast(`${label} nusxalandi`, 'success');
  };

  const handleMessage = async () => {
    if (isRestrictedOrBlocked) {
      showToast("Bloklangan foydalanuvchi bilan chat ochib bo'lmaydi", 'error');
      return;
    }
    setStarting(true);
    try {
      const targetPath = privateChatId ? `/chat/${privateChatId}` : `/chat/new?userId=${targetId}`;
      onClose?.();
      setTimeout(() => navigate(targetPath), 40);
    } catch (err) {
      showToast(err.message || 'Chat ochilmadi', 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleToggleMute = async () => {
    if (!currentUser?.id) return;
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    showToast(nextMute ? "Ovozsiz rejimga o'tkazildi" : 'Ovozli rejim yoqildi', 'info');

    try {
      let chatId = privateChatId;
      if (!chatId) {
        const { data, error } = await supabase.rpc('find_or_create_private_chat', { p_other_user_id: targetId });
        if (error) throw error;
        chatId = data;
        setPrivateChatId(chatId);
      }
      await supabase
        .from('group_members')
        .update({ is_muted: nextMute })
        .eq('group_id', chatId)
        .eq('user_id', currentUser.id);
    } catch {
      setIsMuted(!nextMute);
      showToast('Xatolik yuz berdi', 'error');
    }
  };

  const handleCall = async (isVideo) => {
    if (isRestrictedOrBlocked) {
      showToast("Qo'ng'iroq qilib bo'lmaydi", 'error');
      return;
    }
    if (hasActiveCallElsewhere) {
      showToast("Siz allaqachon boshqa qo'ng'iroqdasiz", 'error');
      return;
    }
    onClose?.();
    await startCall(targetId, { video: isVideo });
  };

  const handleAddContact = async () => {
    setIsContact(true);
    setMenuOpen(false);
    showToast("Kontaktga qo'shildi", 'success');
    try {
      await supabase
        .from('contacts')
        .upsert({ user_id: currentUser.id, contact_user_id: targetId, saved_name: savedName || null });
      onRefresh?.();
    } catch (err) {
      setIsContact(false);
      showToast(err.message || "Qo'shishda xatolik", 'error');
    }
  };

  const handleUpdateSavedName = async () => {
    try {
      await supabase
        .from('contacts')
        .update({ saved_name: savedName })
        .eq('user_id', currentUser.id)
        .eq('contact_user_id', targetId);
      setIsEditingName(false);
      showToast('Ism yangilandi', 'success');
      onRefresh?.();
    } catch {
      showToast("Ismni yangilab bo'lmadi", 'error');
    }
  };

  const handleRemoveContact = async () => {
    setIsContact(false);
    setSavedName('');
    setMenuOpen(false);
    showToast("Kontaktdan o'chirildi", 'success');
    try {
      await supabase
        .from('contacts')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('contact_user_id', targetId);
      onRefresh?.();
    } catch {
      showToast("O'chirishda xatolik", 'error');
    }
  };

  const handleBlockToggle = async () => {
    const prevBlocked = isBlockedByMe;
    setIsBlockedByMe(!prevBlocked);
    setMenuOpen(false);
    showToast(!prevBlocked ? 'Foydalanuvchi bloklandi' : 'Blokdan chiqarildi', 'success');

    try {
      if (prevBlocked) {
        await supabase
          .from('blocked_users')
          .delete()
          .eq('user_id', currentUser.id)
          .eq('blocked_user_id', targetId);
      } else {
        await supabase
          .from('blocked_users')
          .insert({ user_id: currentUser.id, blocked_user_id: targetId });
      }
      load();
    } catch {
      setIsBlockedByMe(prevBlocked);
      showToast('Amalni bajarishda xatolik', 'error');
    }
  };

  if (typeof document === 'undefined') return null;

  const menuItemClass =
    'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] text-[13.5px] font-semibold text-left transition-colors bg-transparent border-0 cursor-pointer active:scale-[0.98]';

  const actionButtons = [
    {
      label: t('profile.send_message'),
      icon: MessageCircle,
      rgb: '59, 130, 246',
      color: 'text-[var(--accent)]',
      action: handleMessage,
      disabled: starting,
    },
    {
      label: isMuted ? t('call.mic_muted') : t('settings.notifications'),
      icon: isMuted ? BellOff : Bell,
      rgb: isMuted ? '115, 115, 115' : '99, 102, 241',
      color: isMuted ? 'text-neutral-500 dark:text-neutral-400' : 'text-indigo-600 dark:text-indigo-300',
      action: handleToggleMute,
    },
    {
      label: t('profile.audio_call'),
      icon: Phone,
      rgb: '16, 185, 129',
      color: 'text-emerald-600 dark:text-emerald-300',
      action: () => handleCall(false),
    },
    {
      label: t('profile.video_call'),
      icon: Video,
      rgb: '16, 185, 129',
      color: 'text-emerald-600 dark:text-emerald-300',
      action: () => handleCall(true),
    },
  ];

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[1050] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none"
          role="dialog"
          aria-modal="true"
          aria-label={displayName}
        >
          {/* Orqa fon: oddiy og'ir blur qo'yilmaydi, shunda modal cheti haqiqiy chatni sindirib ko'rsatadi */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/32 dark:bg-black/52"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Asosiy SVG refraksiyali Liquid Glass modal */}
          <LiquidSurface
            as={m.div}
            config={PROFILE_MODAL_CONFIG}
            radius={34}
            baseClass="lg-chat-menu lg-profile-sheet"
            initial={isMobile ? { y: '100%' } : { y: 18, opacity: 0, scale: 0.95 }}
            animate={isMobile ? { y: 0 } : { y: 0, opacity: 1, scale: 1 }}
            exit={isMobile ? { y: '100%' } : { y: 14, opacity: 0, scale: 0.96 }}
            transition={springTransition}
            drag={isMobile ? 'y' : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 480) {
                onClose?.();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full sm:max-w-[420px] rounded-t-[34px] sm:rounded-[34px] max-h-[90dvh] sm:max-h-[88dvh] overflow-hidden flex flex-col"
          >
            {/* Header Avatar Section */}
            <div className="relative z-10 h-[230px] sm:h-[250px] w-full shrink-0 bg-neutral-900 overflow-hidden group">
              {loading ? (
                <div className="w-full h-full bg-neutral-800/80 flex items-center justify-center">
                  <Loader />
                </div>
              ) : avatarUrl && !isRestrictedOrBlocked ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  onClick={() => setIsPreviewOpen(true)}
                  className="w-full h-full object-cover cursor-pointer transition-transform duration-500 sm:group-hover:scale-105"
                  loading="eager"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center">
                  <span className="text-6xl font-extrabold text-white uppercase tracking-wider drop-shadow-lg">
                    {displayName.charAt(0)}
                  </span>
                </div>
              )}

              {/* Mobil uchun alohida swipe-down handle hududi */}
              <div
                className="sm:hidden absolute top-0 left-1/2 -translate-x-1/2 w-32 h-9 flex items-start justify-center pt-2.5 z-20 touch-none"
                onPointerDown={(e) => dragControls.start(e)}
                aria-hidden="true"
              >
                <div className="w-11 h-1.5 rounded-full bg-white/75 shadow-[0_1px_6px_rgba(0,0,0,0.35)]" />
              </div>

              {/* Tepa Liquid boshqaruv tugmalari (X va ⋮) */}
              <div className="absolute top-3.5 sm:top-4 left-3.5 sm:left-4 right-3.5 sm:right-4 flex items-center justify-between z-20 pointer-events-none">
                <LiquidSurface
                  as={m.button}
                  type="button"
                  config={PROFILE_CTRL_CONFIG}
                  radius={999}
                  baseClass="lg-chat-capsule lg-profile-ctrl"
                  whileTap={{ scale: 0.9 }}
                  onClick={onClose}
                  aria-label="Yopish"
                  className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <X size={19} strokeWidth={2.5} className="relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]" />
                </LiquidSurface>

                {!readOnly && (
                  <div ref={menuWrapRef} className="shrink-0">
                    <LiquidSurface
                      as={m.button}
                      type="button"
                      config={PROFILE_CTRL_CONFIG}
                      radius={999}
                      baseClass="lg-chat-capsule lg-profile-ctrl"
                      whileTap={{ scale: 0.9 }}
                      onClick={handleToggleMenu}
                      aria-label="Menyu"
                      aria-expanded={menuOpen}
                      aria-haspopup="menu"
                      className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer"
                      style={{ WebkitTapHighlightColor: 'transparent' }}
                    >
                      <MoreVertical size={19} strokeWidth={2.4} className="relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]" />
                    </LiquidSurface>
                  </div>
                )}
              </div>

              {/* User Title Overlay */}
              <div className="absolute bottom-0 left-0 right-0 px-4 pt-12 pb-3.5 bg-gradient-to-t from-black/88 via-black/48 to-transparent pointer-events-none">
                {isEditingName ? (
                  <div className="flex items-center gap-2 pointer-events-auto">
                    <input
                      type="text"
                      value={savedName}
                      onChange={(e) => setSavedName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleUpdateSavedName();
                        if (e.key === 'Escape') setIsEditingName(false);
                      }}
                      placeholder="Ism kiriting..."
                      className="flex-1 min-w-0 bg-black/40 px-3 py-1.5 rounded-xl text-[16px] font-bold text-white placeholder:text-white/60 outline-none border border-white/45 focus:border-white transition-colors"
                      autoFocus
                    />
                    <m.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      onClick={handleUpdateSavedName}
                      aria-label="Saqlash"
                      className="w-9 h-9 rounded-xl bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-md flex items-center justify-center shrink-0 cursor-pointer border-0"
                    >
                      <Check size={18} strokeWidth={2.6} />
                    </m.button>
                  </div>
                ) : (
                  <h2 className="text-[21px] font-extrabold text-white tracking-tight truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]">
                    {displayName}
                  </h2>
                )}

                {profile?.username && !isRestrictedOrBlocked && (
                  <button
                    type="button"
                    onClick={() => handleCopy(`@${profile.username}`, 'Username')}
                    className="text-[13.5px] text-white/90 font-semibold cursor-pointer hover:underline inline-block pointer-events-auto mt-0.5 bg-transparent border-0 p-0"
                  >
                    @{profile.username}
                  </button>
                )}

                {!isRestrictedOrBlocked && profile?.last_seen && (
                  <p className="text-[12px] text-white/80 mt-0.5 flex items-center gap-1.5 font-medium">
                    <Clock size={12} className="shrink-0" />
                    <span className="truncate">
                      Oxirgi marta {formatMessageTime(profile.last_seen)} da onlayn edi
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 pb-[max(env(safe-area-inset-bottom,0px),18px)] space-y-3 custom-scrollbar">
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-[74px] rounded-[20px] bg-black/8 dark:bg-white/10" />
                    ))}
                  </div>
                  <div className="h-20 rounded-[20px] bg-black/8 dark:bg-white/10" />
                  <div className="h-14 rounded-[20px] bg-black/8 dark:bg-white/10" />
                </div>
              ) : (
                <>
                  {isRestrictedOrBlocked && (
                    <div className="lg-profile-alert flex items-center gap-3 p-3.5 rounded-[20px] text-red-600 dark:text-red-300">
                      <div className="w-9 h-9 rounded-[14px] bg-red-500/18 flex items-center justify-center shrink-0">
                        <Lock size={18} strokeWidth={2.3} />
                      </div>
                      <div className="text-[12.5px] leading-snug min-w-0">
                        <p className="font-bold">Kirish cheklangan</p>
                        <p className="opacity-85">
                          {isBlockedByMe
                            ? 'Siz ushbu foydalanuvchini bloklagansiz.'
                            : isBlockedByOther
                              ? 'Siz ushbu foydalanuvchi tomonidan bloklangansiz.'
                              : "Ushbu profil ma'lumotlari yopiq yoki bloklangan."}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Asosiy 4 ta amal tugmasi */}
                  {!readOnly ? (
                    <div className="grid grid-cols-4 gap-2">
                      {actionButtons.map((btn, idx) => (
                        <m.button
                          key={idx}
                          type="button"
                          whileTap={{ scale: 0.93 }}
                          onClick={btn.action}
                          disabled={btn.disabled || isRestrictedOrBlocked}
                          style={{ '--tile-rgb': btn.rgb }}
                          className="lg-profile-card lg-profile-card-interactive min-w-0 rounded-[20px] flex flex-col items-center justify-center gap-1.5 px-1.5 py-2.5 sm:py-3 disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <span className={`lg-profile-icon w-9 h-9 rounded-[13px] flex items-center justify-center shrink-0 ${btn.color}`}>
                            <btn.icon size={18} strokeWidth={2.25} />
                          </span>
                          <span className="w-full text-[11px] font-bold text-neutral-900 dark:text-white truncate text-center leading-tight">
                            {btn.label}
                          </span>
                        </m.button>
                      ))}
                    </div>
                  ) : (
                    <m.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => navigate('/login')}
                      className="w-full py-3.5 rounded-[20px] bg-[var(--accent)] text-white text-[14.5px] font-bold shadow-lg shadow-[var(--accent)]/30 border-0 cursor-pointer"
                    >
                      {t('public.login_btn')}
                    </m.button>
                  )}

                  {/* Bio */}
                  {profile?.bio && !isRestrictedOrBlocked && (
                    <div className="lg-profile-card rounded-[20px] p-3.5">
                      <h4 className="text-[11px] font-extrabold text-[var(--accent)] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                        <FileText size={12} strokeWidth={2.4} /> {t('profile.bio')}
                      </h4>
                      <p className="text-[14px] font-medium text-neutral-900 dark:text-white/95 leading-relaxed whitespace-pre-wrap break-words">
                        {isBioExpanded || profile.bio.length <= 110
                          ? profile.bio
                          : `${profile.bio.slice(0, 110)}...`}
                      </p>
                      {profile.bio.length > 110 && (
                        <button
                          type="button"
                          onClick={() => setIsBioExpanded((v) => !v)}
                          className="mt-2 text-[12.5px] font-bold text-[var(--accent)] flex items-center gap-1 hover:underline bg-transparent border-0 p-0 cursor-pointer"
                        >
                          {isBioExpanded ? (
                            <>Qisqartirish <ChevronUp size={14} /></>
                          ) : (
                            <>Ko'proq ko'rsat <ChevronDown size={14} /></>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Aloqa ma'lumotlari */}
                  {!isRestrictedOrBlocked && (profile?.email || profile?.dob || mapsUrl) && (
                    <div className="space-y-2">
                      {profile?.email && (
                        <button
                          type="button"
                          onClick={() => handleCopy(profile.email, 'Email')}
                          style={{ '--tile-rgb': '59, 130, 246' }}
                          className="lg-profile-card lg-profile-card-interactive w-full rounded-[20px] p-3 flex items-center justify-between gap-3 text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="lg-profile-icon w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 text-[var(--accent)]">
                              <Mail size={18} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-bold text-neutral-500 dark:text-white/55 uppercase tracking-wide">
                                {t('auth.email')}
                              </p>
                              <p className="text-[13.5px] font-bold text-neutral-900 dark:text-white truncate">
                                {profile.email}
                              </p>
                            </div>
                          </div>
                          <Copy size={16} className="text-neutral-500 dark:text-white/50 shrink-0" />
                        </button>
                      )}

                      {profile?.dob && (
                        <div
                          style={{ '--tile-rgb': '168, 85, 247' }}
                          className="lg-profile-card rounded-[20px] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="lg-profile-icon w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 text-purple-600 dark:text-purple-300">
                              <Calendar size={18} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-bold text-neutral-500 dark:text-white/55 uppercase tracking-wide">
                                Yosh / Tug'ilgan kun
                              </p>
                              <p className="text-[13.5px] font-bold text-neutral-900 dark:text-white truncate">
                                {calcAge(profile.dob)} yosh ({profile.dob})
                              </p>
                            </div>
                          </div>
                          {isBirthdayToday(profile.dob) && (
                            <span className="flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-300 bg-amber-500/15 border border-amber-500/25 px-2.5 py-1 rounded-full shrink-0">
                              <Cake size={13} /> Bugun!
                            </span>
                          )}
                        </div>
                      )}

                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ '--tile-rgb': '16, 185, 129' }}
                          className="lg-profile-card lg-profile-card-interactive w-full rounded-[20px] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="lg-profile-icon w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-300">
                              <MapPin size={18} strokeWidth={2.2} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-bold text-neutral-500 dark:text-white/55 uppercase tracking-wide">
                                {t('attach.location')}
                              </p>
                              <p className="text-[13.5px] font-bold text-neutral-900 dark:text-white truncate">
                                Xaritada ko'rish
                              </p>
                            </div>
                          </div>
                          <ExternalLink size={16} className="text-neutral-500 dark:text-white/50 shrink-0" />
                        </a>
                      )}
                    </div>
                  )}

                  {/* Ijtimoiy tarmoqlar */}
                  {!isRestrictedOrBlocked && hasSocialLinks && (
                    <div className="space-y-2 pt-1">
                      <h4 className="text-[11px] font-extrabold text-[var(--accent)] uppercase tracking-wider px-1">
                        Ijtimoiy tarmoqlar
                      </h4>
                      <div className="grid grid-cols-2 gap-2">
                        {SOCIAL_LINKS_CONFIG.map(({ key, label, icon: Icon, color, rgb, url }) => {
                          if (!sLinks[key]) return null;
                          return (
                            <a
                              key={key}
                              href={url(sLinks[key])}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ '--tile-rgb': rgb }}
                              className="lg-profile-card lg-profile-card-interactive rounded-[18px] px-3 py-2.5 flex items-center gap-2.5 min-w-0"
                            >
                              <span className={`lg-profile-icon w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 ${color}`}>
                                <Icon size={15} strokeWidth={2.2} />
                              </span>
                              <span className="text-[13px] font-bold text-neutral-900 dark:text-white truncate">
                                {label}
                              </span>
                            </a>
                          );
                        })}

                        {sLinks.website && (
                          <a
                            href={sLinks.website.startsWith('http') ? sLinks.website : `https://${sLinks.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ '--tile-rgb': '16, 185, 129' }}
                            className="lg-profile-card lg-profile-card-interactive rounded-[18px] px-3 py-2.5 flex items-center gap-2.5 col-span-2 min-w-0"
                          >
                            <span className="lg-profile-icon w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-300">
                              <Globe size={15} strokeWidth={2.2} />
                            </span>
                            <span className="text-[13px] font-bold text-neutral-900 dark:text-white truncate">
                              {sLinks.website}
                            </span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {profile?.is_super_admin && !isRestrictedOrBlocked && (
                    <div
                      style={{ '--tile-rgb': '59, 130, 246' }}
                      className="lg-profile-icon inline-flex items-center gap-2 text-[12.5px] font-extrabold text-[var(--accent)] px-3.5 py-2 rounded-full w-fit"
                    >
                      <ShieldCheck size={16} strokeWidth={2.4} /> Administrator
                    </div>
                  )}
                </>
              )}
            </div>
          </LiquidSurface>

          {/* Portal kontekst menyu (⋮) — kesilmaydi va haqiqiy SVG refraksiya oladi */}
          <AnimatePresence>
            {menuOpen && menuPos && (
              <>
                <div
                  className="fixed inset-0 z-[1190] bg-transparent"
                  onClick={() => setMenuOpen(false)}
                  aria-hidden="true"
                />
                <LiquidSurface
                  as={m.div}
                  config={PROFILE_MENU_CONFIG}
                  radius={22}
                  baseClass="lg-chat-menu lg-profile-menu"
                  role="menu"
                  initial={{ opacity: 0, scale: 0.9, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: -8 }}
                  transition={springTransition}
                  style={{
                    top: menuPos.top,
                    right: menuPos.right,
                    width: menuPos.width,
                    transformOrigin: 'top right',
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="fixed z-[1200] rounded-[22px] p-1.5"
                >
                  <div
                    className="relative z-10 flex flex-col gap-0.5 overflow-y-auto overscroll-contain"
                    style={{ maxHeight: menuPos.maxHeight }}
                  >
                    {isContact ? (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsEditingName(true);
                            setMenuOpen(false);
                          }}
                          className={`${menuItemClass} text-neutral-900 dark:text-white hover:bg-black/6 dark:hover:bg-white/10`}
                        >
                          <Edit3 size={16} className="text-[var(--accent)] shrink-0" />
                          <span className="truncate">Ismni tahrirlash</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleRemoveContact}
                          className={`${menuItemClass} text-red-600 dark:text-red-400 hover:bg-red-500/12`}
                        >
                          <UserMinus size={16} className="shrink-0" />
                          <span className="truncate">Kontaktdan o'chirish</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleAddContact}
                        className={`${menuItemClass} text-[var(--accent)] hover:bg-[var(--accent)]/12`}
                      >
                        <UserPlus size={16} className="shrink-0" />
                        <span className="truncate">Kontaktga qo'shish</span>
                      </button>
                    )}

                    <div className="h-px bg-black/10 dark:bg-white/10 my-1 mx-2 shrink-0" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleBlockToggle}
                      className={`${menuItemClass} text-red-600 dark:text-red-400 hover:bg-red-500/12`}
                    >
                      <Ban size={16} className="shrink-0" />
                      <span className="truncate">
                        {isBlockedByMe ? 'Blokdan chiqarish' : 'Bloklash'}
                      </span>
                    </button>
                  </div>
                </LiquidSurface>
              </>
            )}
          </AnimatePresence>

          {/* Avatar Preview */}
          <AnimatePresence>
            {isPreviewOpen && avatarUrl && !isRestrictedOrBlocked && (
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[1300] bg-black/95 flex flex-col justify-between items-center p-4 select-none"
                onClick={() => setIsPreviewOpen(false)}
              >
                <div className="w-full flex items-center justify-between gap-3 z-10 pt-safe px-1 max-w-2xl">
                  <span className="text-white font-bold text-[15px] truncate">
                    {displayName}
                  </span>
                  <LiquidSurface
                    as={m.button}
                    type="button"
                    config={PROFILE_CTRL_CONFIG}
                    radius={999}
                    baseClass="lg-chat-capsule lg-profile-ctrl"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setIsPreviewOpen(false)}
                    aria-label="Yopish"
                    className="relative w-10 h-10 rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer shrink-0"
                  >
                    <X size={19} strokeWidth={2.5} className="relative z-10" />
                  </LiquidSurface>
                </div>

                <div className="relative flex-1 w-full flex items-center justify-center p-2">
                  <m.img
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    transition={springTransition}
                    src={avatarUrl}
                    alt={displayName}
                    className="max-h-[80dvh] max-w-full object-contain rounded-2xl shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ContactProfileModal;