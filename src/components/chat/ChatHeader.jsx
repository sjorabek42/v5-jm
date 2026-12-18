import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Search, X, Video, Phone, MoreVertical, Info, Gamepad2,
  ChevronLeft, Trash2, Eraser, Ban, LogOut, UserPlus,
  Pin
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import Avatar from '../ui/Avatar';
import Tooltip from '../ui/Tooltip';
import GamesModal from '../games/GamesModal';
import ContactProfileModal from '../contacts/ContactProfileModal';
import ConfirmModal from '../ui/ConfirmModal';
import { useTranslation } from '../../i18n';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { useCallActions } from '../../contexts/CallContext';
import { showToast } from '../../utils/notificationManager';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import {
  toggleSearch,
  setSearchQuery,
  selectIsSearchOpen,
  selectSearchQuery,
} from '../../redux/chatSlice';
import { selectUser } from '../../redux/authSlice';

// Tiniq Liquid Glass konfiguratsiyalari (blur: 0 — orqadagi xabarlar aniq sinib ko'rinadi)
const HEADER_CAPSULE_CONFIG = {
  glassThickness: 78,
  bezelWidth: 22,
  ior: 1.6,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.42,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const HEADER_CIRCLE_CONFIG = {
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

const HEADER_SEARCH_CONFIG = {
  glassThickness: 84,
  bezelWidth: 24,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const HEADER_MENU_CONFIG = {
  glassThickness: 92,
  bezelWidth: 34,
  ior: 1.56,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

// Qayta ishlatiluvchi, overflow'siz Liquid Glass wrapper
const LiquidCapsule = ({
  as: Component = 'div',
  config = HEADER_CAPSULE_CONFIG,
  radius = 999,
  menu = false,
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
      className={`${menu ? 'lg-chat-menu' : 'lg-chat-capsule'} pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

// Telegram uslubidagi oxirgi kirgan vaqtni formatlash funksiyasi
const formatLastSeen = (lastSeenDate) => {
  if (!lastSeenDate) return 'yaqinda onlayn edi';
  const date = new Date(lastSeenDate);
  if (isNaN(date.getTime())) return 'yaqinda onlayn edi';

  const now = new Date();
  const diffInMinutes = Math.floor((now.getTime() - date.getTime()) / 60000);

  if (diffInMinutes < 2) return 'onlayn';

  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const isToday = date.toDateString() === now.toDateString();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  if (isToday) return `bugun ${timeStr} da`;
  if (isYesterday) return `kecha ${timeStr} da`;

  const monthNames = [
    'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
    'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'
  ];
  const day = date.getDate();
  const month = monthNames[date.getMonth()];

  if (date.getFullYear() === now.getFullYear()) {
    return `${day}-${month} ${timeStr} da`;
  }

  return `${day}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}`;
};

// Framer Motion spring animatsiya konfiguratsiyasi
const springTransition = {
  type: 'spring',
  stiffness: 400,
  damping: 30,
};

const ChatHeader = ({
  group,
  onlineCount = 0,
  totalMembers = 0,
  typingText = '',
  pinnedMessage = null,
  onPinnedMessageClick,
  onUnpinMessage,
  onOpenSidebar,
  onBack,
  isDesktop = false,
}) => {
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);
  const isSearchOpen = useSelector(selectIsSearchOpen);
  const searchQuery = useSelector(selectSearchQuery);
  const { hasActiveCall: hasActiveCallElsewhere, startCall, startGroupCall } = useCallActions();
  const { t } = useTranslation();

  const isPrivate =
    group?.type === 'private' ||
    group?.type === 'direct' ||
    group?.type === 'joraai' ||
    group?.is_joraai === true;
  const isChannel = group?.type === 'channel';
  const buddy = group?.private_buddy;

  const [isStartingCall, setIsStartingCall] = useState(false);
  const [activeGroupCall, setActiveGroupCall] = useState(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState(null);

  const [savedName, setSavedName] = useState(null);
  const [buddyProfile, setBuddyProfile] = useState(null);
  const [iBlockedHim, setIBlockedHim] = useState(false);
  const [heBlockedMe, setHeBlockedMe] = useState(false);

  const [isMember, setIsMember] = useState(true);

  const [isGamesOpen, setIsGamesOpen] = useState(false);
  const [isContactProfileOpen, setIsContactProfileOpen] = useState(false);
  const [confirmState, setConfirmState] = useState({ open: false, type: null, loading: false });

  const searchInputRef = useRef(null);
  const menuButtonRef = useRef(null);
  const actionsWrapRef = useRef(null);

  useHistoryBackClose(isMenuOpen, () => setIsMenuOpen(false));

  // Portal menyu uchun responsive pozitsiya hisoblash (chetdan chiqib ketmaydi)
  const computeMenuPosition = useCallback(() => {
    const anchor = actionsWrapRef.current || menuButtonRef.current;
    if (!anchor) return null;

    const rect = anchor.getBoundingClientRect();
    const margin = 12;
    const gap = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const visibleBottom = window.visualViewport
      ? window.visualViewport.height + window.visualViewport.offsetTop
      : vh;

    const width = Math.min(260, Math.max(204, vw - margin * 2));
    const right = Math.max(margin, Math.min(vw - rect.right, vw - width - margin));

    const spaceBelow = visibleBottom - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    if (openUpward) {
      return {
        width,
        right,
        top: 'auto',
        bottom: Math.max(margin, vh - rect.top + gap),
        maxHeight: Math.max(150, Math.min(360, spaceAbove - 12)),
        origin: 'bottom right',
      };
    }

    return {
      width,
      right,
      top: Math.max(margin, rect.bottom + gap),
      bottom: 'auto',
      maxHeight: Math.max(150, Math.min(380, spaceBelow - 12)),
      origin: 'top right',
    };
  }, []);

  const handleToggleMenu = useCallback(() => {
    setIsMenuOpen((prev) => {
      if (!prev) {
        const nextPos = computeMenuPosition();
        if (nextPos) setMenuPos(nextPos);
        return true;
      }
      return false;
    });
  }, [computeMenuPosition]);

  const handleToggleSearch = useCallback(() => {
    setIsMenuOpen(false);
    dispatch(toggleSearch());
  }, [dispatch]);

  // Ekran o'lchami o'zgarganda yoki Escape bosilganda menyuni yangilash/yopish
  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const syncPos = () => {
      const nextPos = computeMenuPosition();
      if (nextPos) setMenuPos(nextPos);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };

    window.addEventListener('resize', syncPos, { passive: true });
    window.visualViewport?.addEventListener('resize', syncPos, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', syncPos);
      window.visualViewport?.removeEventListener('resize', syncPos);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen, computeMenuPosition]);

  const getFullName = useCallback((profileObj) => {
    if (!profileObj) return '';
    const name = `${profileObj.first_name ?? ''} ${profileObj.last_name ?? ''}`.trim();
    return name || profileObj.username || '';
  }, []);

  const defaultBuddyName = useMemo(() => {
    return getFullName(buddyProfile) || getFullName(buddy) || 'Foydalanuvchi';
  }, [buddyProfile, buddy, getFullName]);

  const groupName = useMemo(() => {
    return isPrivate
      ? (savedName?.trim() || defaultBuddyName)
      : (group?.name ?? 'Yuklanmoqda...');
  }, [isPrivate, savedName, defaultBuddyName, group?.name]);

  const isJoraAI = useMemo(() => {
    if (!isPrivate) return false;
    const name = groupName.toLowerCase();
    return (
      buddy?.is_bot ||
      buddyProfile?.is_bot ||
      buddy?.username?.toLowerCase() === 'jora_ai' ||
      name.includes('jora ai')
    );
  }, [isPrivate, buddy, buddyProfile, groupName]);

  const fetchHeaderData = useCallback(async () => {
    if (!currentUser?.id) return;

    if (isPrivate && buddy?.id) {
      try {
        const { data: myContact } = await supabase
          .from('contacts')
          .select('saved_name')
          .eq('user_id', currentUser.id)
          .eq('contact_user_id', buddy.id)
          .maybeSingle();

        setSavedName(myContact?.saved_name || null);

        const { data: blocks } = await supabase
          .from('blocked_users')
          .select('user_id, blocked_user_id')
          .or(`and(user_id.eq.${currentUser.id},blocked_user_id.eq.${buddy.id}),and(user_id.eq.${buddy.id},blocked_user_id.eq.${currentUser.id})`);

        const iBlocked = blocks?.some((b) => b.user_id === currentUser.id && b.blocked_user_id === buddy.id) || false;
        const heBlocked = blocks?.some((b) => b.user_id === buddy.id && b.blocked_user_id === currentUser.id) || false;

        setIBlockedHim(iBlocked);
        setHeBlockedMe(heBlocked);

        const { data: profData, error: profErr } = await supabase.rpc('get_visible_profile', {
          p_target_user_id: buddy.id,
        });

        if (!profErr && profData) {
          setBuddyProfile(profData);
        }
      } catch (err) {
        console.error('ChatHeader profilini yuklashda xatolik:', err);
      }
    }

    if (!isPrivate && group?.id) {
      try {
        const { data: memberData } = await supabase
          .from('group_members')
          .select('id')
          .eq('group_id', group.id)
          .eq('user_id', currentUser.id)
          .maybeSingle();

        setIsMember(!!memberData);
      } catch (err) {
        console.error("Guruh a'zoligini tekshirishda xatolik:", err);
      }
    }
  }, [currentUser?.id, buddy?.id, isPrivate, group?.id]);

  useEffect(() => {
    fetchHeaderData();

    if (!currentUser?.id) return;

    let channel;
    if (isPrivate && buddy?.id) {
      channel = supabase
        .channel(`chat_header_private_${currentUser.id}_${buddy.id}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${buddy.id}` }, fetchHeaderData)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_users', filter: `user_id=eq.${currentUser.id}` }, fetchHeaderData)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts', filter: `user_id=eq.${currentUser.id}` }, fetchHeaderData)
        .subscribe();
    } else if (!isPrivate && group?.id) {
      channel = supabase
        .channel(`chat_header_group_${group.id}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'group_members',
          filter: `group_id=eq.${group.id}`
        }, fetchHeaderData)
        .subscribe();
    }

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [fetchHeaderData, currentUser?.id, buddy?.id, isPrivate, group?.id]);

  // Guruhdagi aktiv ovozli / video chatni real-vaqtda kuzatish (faqat guruh a'zolari uchun)
  useEffect(() => {
    if (isPrivate || isChannel || !group?.id || !currentUser?.id) {
      setActiveGroupCall(null);
      return undefined;
    }

    let cancelled = false;
    const loadActiveGroupCall = async () => {
      const { data } = await supabase
        .from('group_calls')
        .select('*')
        .eq('group_id', group.id)
        .eq('status', 'active')
        .maybeSingle();
      if (!cancelled) {
        setActiveGroupCall(data || null);
      }
    };

    loadActiveGroupCall();

    const gcChannel = supabase
      .channel(`group_calls_live_${group.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_calls', filter: `group_id=eq.${group.id}` },
        () => loadActiveGroupCall()
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(gcChannel);
    };
  }, [isPrivate, isChannel, group?.id, currentUser?.id]);

  const handleStartGroupVoiceOrVideo = useCallback(
    async (withVideo) => {
      if (!group?.id || !isMember || hasActiveCallElsewhere || isStartingCall) return;
      setIsStartingCall(true);
      try {
        await startGroupCall({
          groupId: group.id,
          groupName: group.name,
          groupAvatar: group.avatar_url,
          video: withVideo,
          streamCallId: activeGroupCall?.stream_call_id,
        });
      } finally {
        setIsStartingCall(false);
      }
    },
    [group?.id, group?.name, group?.avatar_url, isMember, hasActiveCallElsewhere, isStartingCall, startGroupCall, activeGroupCall?.stream_call_id]
  );

  const handleInviteToGroupCall = useCallback(
    async (e) => {
      e?.stopPropagation?.();
      if (!group?.id || !currentUser?.id || !activeGroupCall) return;
      const myName =
        [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ').trim() ||
        currentUser.username ||
        'Foydalanuvchi';
      try {
        await supabase.from('messages').insert({
          group_id: group.id,
          user_id: currentUser.id,
          sender_id: currentUser.id,
          content: `📞 ${myName} ${activeGroupCall.is_video ? 'video chatga' : 'ovozli chatga'} taklif qildi!`,
          type: 'system',
          message_type: 'system',
        });
        showToast('Taklif guruhga yuborildi', 'success');
      } catch {
        showToast(t('common.error'), 'error');
      }
    },
    [group?.id, currentUser, activeGroupCall, t]
  );

  useEffect(() => {
    if (isSearchOpen) {
      setIsMenuOpen(false);
      const timer = setTimeout(() => {
        try {
          searchInputRef.current?.focus({ preventScroll: true });
        } catch {
          searchInputRef.current?.focus();
        }
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  const getBuddyStatusText = useCallback(() => {
    if (!isPrivate) return null;
    if (isJoraAI) return 'onlayn';
    if (heBlockedMe) return 'yaqinda onlayn edi';
    if (!buddyProfile?.last_seen) return 'yaqinda onlayn edi';

    return formatLastSeen(buddyProfile.last_seen);
  }, [isPrivate, isJoraAI, heBlockedMe, buddyProfile?.last_seen]);

  const getHeaderAvatarUrl = useCallback(() => {
    if (!isPrivate) return group?.avatar_url;
    if (heBlockedMe) return null;

    return buddyProfile?.avatar_url || null;
  }, [isPrivate, group?.avatar_url, heBlockedMe, buddyProfile?.avatar_url]);

  const executeClearChat = useCallback(async () => {
    if (!group?.id) return;
    setConfirmState((s) => ({ ...s, loading: true }));
    try {
      const { error } = await supabase
        .from('messages')
        .update({
          is_deleted_for_all: true,
          deleted_by: currentUser.id,
          deleted_at: new Date().toISOString(),
        })
        .eq('group_id', group.id);

      if (error) throw error;
      showToast(t('common.success'), 'success');
      setConfirmState({ open: false, type: null, loading: false });
    } catch (err) {
      showToast(err.message || t('common.error'), 'error');
      setConfirmState((s) => ({ ...s, loading: false }));
    }
  }, [group?.id, currentUser?.id, t]);

  const handleClearChat = useCallback(() => {
    setIsMenuOpen(false);
    if (!group?.id) return;
    setConfirmState({ open: true, type: 'clear', loading: false });
  }, [group?.id]);

  const executeDeleteChat = useCallback(async () => {
    if (!group?.id) return;
    setConfirmState((s) => ({ ...s, loading: true }));
    try {
      const { error } = await supabase
        .from('groups')
        .delete()
        .eq('id', group.id);

      if (error) throw error;
      showToast(t('common.success'), 'success');
      setConfirmState({ open: false, type: null, loading: false });
      onBack?.();
    } catch (err) {
      showToast(err.message || t('common.error'), 'error');
      setConfirmState((s) => ({ ...s, loading: false }));
    }
  }, [group?.id, onBack, t]);

  const handleDeleteChat = useCallback(() => {
    setIsMenuOpen(false);
    if (!group?.id) return;
    setConfirmState({ open: true, type: 'delete', loading: false });
  }, [group?.id]);

  const handleToggleBlockBuddy = useCallback(async () => {
    setIsMenuOpen(false);
    if (!buddy?.id || !currentUser?.id) return;

    try {
      if (iBlockedHim) {
        const { error } = await supabase
          .from('blocked_users')
          .delete()
          .eq('user_id', currentUser.id)
          .eq('blocked_user_id', buddy.id);

        if (error) throw error;
        showToast('Blokdan chiqarildi', 'success');
      } else {
        const { error } = await supabase
          .from('blocked_users')
          .insert({ user_id: currentUser.id, blocked_user_id: buddy.id });

        if (error) throw error;
        showToast('Bloklandi', 'success');
      }
      fetchHeaderData();
    } catch (err) {
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    }
  }, [buddy?.id, currentUser?.id, iBlockedHim, fetchHeaderData]);

  const handleJoinGroup = useCallback(async () => {
    setIsMenuOpen(false);
    if (!group?.id || !currentUser?.id) return;

    try {
      const { error } = await supabase
        .from('group_members')
        .insert({
          group_id: group.id,
          user_id: currentUser.id,
        });

      if (error) throw error;

      setIsMember(true);
      const isChannel = group?.type === 'channel';
      showToast(isChannel ? "Kanalga qo'shildingiz" : "Guruhga qo'shildingiz", 'success');
    } catch (err) {
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    }
  }, [group?.id, group?.type, currentUser?.id]);

  const executeLeaveGroup = useCallback(async () => {
    if (!group?.id || !currentUser?.id) return;
    setConfirmState((s) => ({ ...s, loading: true }));
    try {
      const { error } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', group.id)
        .eq('user_id', currentUser.id);

      if (error) throw error;

      setIsMember(false);
      setConfirmState({ open: false, type: null, loading: false });
      showToast(t('common.success'), 'success');
      onBack?.();
    } catch (err) {
      showToast(err.message || t('common.error'), 'error');
      setConfirmState((s) => ({ ...s, loading: false }));
    }
  }, [group?.id, currentUser?.id, onBack, t]);

  const handleLeaveGroup = useCallback(() => {
    setIsMenuOpen(false);
    if (!group?.id || !currentUser?.id) return;
    setConfirmState({ open: true, type: 'leave', loading: false });
  }, [group?.id, currentUser?.id]);

  const handleStartCall = useCallback(async () => {
    if (heBlockedMe) {
      showToast("Foydalanuvchiga qo'ng'iroq qilib bo'lmaydi", 'error');
      return;
    }
    if (iBlockedHim) {
      showToast('Avval foydalanuvchini blokdan chiqaring', 'error');
      return;
    }
    if (!isPrivate || !buddy?.id) return;
    if (hasActiveCallElsewhere || isStartingCall) return;

    setIsStartingCall(true);
    try {
      await startCall(buddy.id, { video: true });
    } finally {
      setIsStartingCall(false);
    }
  }, [startCall, isPrivate, buddy?.id, hasActiveCallElsewhere, isStartingCall, heBlockedMe, iBlockedHim]);

  const nameParts = useMemo(() => {
    const parts = groupName.trim().split(/\s+/);
    return {
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' ') || ''
    };
  }, [groupName]);

  const statusText = getBuddyStatusText();
  const avatarUrl = getHeaderAvatarUrl();

  const currentTypingText = useMemo(() => {
    if (!typingText) return '';
    return isJoraAI ? 'yozmoqda...' : typingText;
  }, [typingText, isJoraAI]);

  const handleAvatarClick = useCallback(() => {
    if (isPrivate) setIsContactProfileOpen(true);
    else onOpenSidebar?.();
  }, [isPrivate, onOpenSidebar]);

  const menuItemClass =
    'w-full flex items-center gap-3 px-3.5 py-2.5 sm:py-3 rounded-[16px] text-[14.5px] font-semibold text-left transition-all duration-150 bg-transparent border-0 cursor-pointer active:scale-[0.98]';

  return (
    <>
      <header className="absolute top-1.5 left-0 right-0 z-40 flex flex-col items-center px-2.5 sm:px-4 pt-2 pb-1 w-full bg-transparent gap-2 select-none pointer-events-none">
        <AnimatePresence mode="wait">
          {!isSearchOpen ? (
            <m.div
              key="header-contents"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={springTransition}
              className="relative z-30 flex items-center justify-between w-full shrink-0 gap-1.5 sm:gap-3 pointer-events-none"
            >
              {/* 1. Orqaga qaytish tugmasi */}
              {!isDesktop && (
                <LiquidCapsule
                  as={m.button}
                  type="button"
                  config={HEADER_CIRCLE_CONFIG}
                  radius={999}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  transition={springTransition}
                  onClick={onBack}
                  aria-label="Orqaga"
                  className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] flex items-center justify-center rounded-full text-[var(--accent)] shrink-0 cursor-pointer border-0 outline-none"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <ChevronLeft size={24} strokeWidth={2.5} className="relative z-10 -ml-0.5" />
                </LiquidCapsule>
              )}

              {/* 2. Profil va Status kapsulasi */}
              <LiquidCapsule
                as={m.div}
                config={HEADER_CAPSULE_CONFIG}
                radius={999}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                transition={springTransition}
                onClick={handleAvatarClick}
                className="relative flex items-center gap-2.5 sm:gap-3 px-2.5 sm:px-3 py-1.5 flex-1 min-w-0 h-12 sm:h-[52px] rounded-full cursor-pointer group"
              >
                <div className="relative z-10 shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden shadow-sm ring-1 ring-white/75 dark:ring-white/25 flex items-center justify-center bg-white/15 dark:bg-white/10">
                  <Avatar
                    src={avatarUrl}
                    firstName={nameParts.firstName}
                    lastName={nameParts.lastName}
                    size="md"
                    isRound={true}
                  />
                </div>

                <div className="relative z-10 flex flex-col min-w-0 justify-center flex-1">
                  <h1 className="text-[14.5px] sm:text-[16px] font-bold text-neutral-900 dark:text-white tracking-tight truncate leading-tight drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] group-hover:text-[var(--accent)] transition-colors duration-200">
                    {groupName}
                  </h1>

                  <AnimatePresence mode="wait">
                    {currentTypingText && !heBlockedMe ? (
                      <m.div
                        key="typing"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.15 }}
                        className="flex items-center gap-1.5"
                      >
                        <span className="text-[var(--accent)] text-[11px] sm:text-[12px] font-semibold truncate tracking-wide">
                          {currentTypingText}
                        </span>
                      </m.div>
                    ) : (
                      <m.div
                        key="status"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                        className="flex items-center gap-1.5"
                      >
                        {isPrivate ? (
                          <span className="text-[11px] sm:text-[12px] font-medium text-neutral-700 dark:text-white/80 truncate drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                            {statusText === 'onlayn' ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold drop-shadow-[0_0_8px_rgba(16,185,129,0.45)]">
                                {t('common.online').toLowerCase()}
                              </span>
                            ) : (
                              statusText
                            )}
                          </span>
                        ) : (
                          <>
                            {onlineCount > 0 && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                            )}
                            <span className="text-[11px] sm:text-[12px] font-medium text-neutral-700 dark:text-white/80 truncate drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                              {onlineCount > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  {onlineCount} {t('common.online').toLowerCase()}
                                </span>
                              )}
                              {onlineCount > 0 && totalMembers > 0 && <span className="mx-1 opacity-50">·</span>}
                              {totalMembers > 0 ? `${totalMembers} ${t('group.members').toLowerCase()}` : ''}
                            </span>
                          </>
                        )}
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </LiquidCapsule>

              {/* 3. Qidirish, Qo'ng'iroq va Menyu kapsulasi */}
              <div ref={actionsWrapRef} className="shrink-0">
                <LiquidCapsule
                  config={HEADER_CAPSULE_CONFIG}
                  radius={999}
                  className="relative flex items-center gap-0.5 sm:gap-1 p-1 sm:p-1.5 h-12 sm:h-[52px] rounded-full shrink-0"
                >
                  <div className="relative z-10 flex items-center gap-0.5 sm:gap-1">
                    <Tooltip content="Qidirish" placement="bottom">
                      <m.button
                        type="button"
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.9 }}
                        transition={springTransition}
                        onClick={handleToggleSearch}
                        aria-label="Qidirish"
                        className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/12 transition-colors duration-200 cursor-pointer border-0 bg-transparent"
                      >
                        <Search size={19} strokeWidth={2.3} />
                      </m.button>
                    </Tooltip>

                    {!isPrivate && !isChannel && !isJoraAI && isMember && !hasActiveCallElsewhere && (
                      <>
                        <Tooltip content="Ovozli chat" placement="bottom">
                          <m.button
                            type="button"
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springTransition}
                            onClick={() => handleStartGroupVoiceOrVideo(false)}
                            disabled={isStartingCall}
                            aria-label="Ovozli chat"
                            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/12 transition-colors duration-200 border-0 bg-transparent cursor-pointer disabled:opacity-40"
                          >
                            <Phone size={18} strokeWidth={2.2} />
                          </m.button>
                        </Tooltip>
                        <Tooltip content="Video chat" placement="bottom">
                          <m.button
                            type="button"
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ scale: 0.9 }}
                            transition={springTransition}
                            onClick={() => handleStartGroupVoiceOrVideo(true)}
                            disabled={isStartingCall}
                            aria-label="Video chat"
                            className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/12 transition-colors duration-200 border-0 bg-transparent cursor-pointer disabled:opacity-40"
                          >
                            <Video size={19} strokeWidth={2.2} />
                          </m.button>
                        </Tooltip>
                      </>
                    )}

                    {isPrivate && !hasActiveCallElsewhere && !isJoraAI && (
                      <Tooltip content="Video qo'ng'iroq" placement="bottom">
                        <m.button
                          type="button"
                          whileHover={{ scale: 1.08 }}
                          whileTap={{ scale: 0.9 }}
                          transition={springTransition}
                          onClick={handleStartCall}
                          disabled={isStartingCall || heBlockedMe}
                          aria-label="Video qo'ng'iroq"
                          className={`w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full transition-colors duration-200 border-0 bg-transparent ${
                            isStartingCall || heBlockedMe
                              ? 'opacity-40 cursor-not-allowed text-neutral-400'
                              : 'text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/12 cursor-pointer'
                          }`}
                        >
                          {isStartingCall ? (
                            <div className="w-4 h-4 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <Video size={20} strokeWidth={2.2} />
                          )}
                        </m.button>
                      </Tooltip>
                    )}

                    <Tooltip content="Menyu" placement="bottom">
                      <m.button
                        ref={menuButtonRef}
                        type="button"
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.9 }}
                        transition={springTransition}
                        onClick={handleToggleMenu}
                        aria-label="Menyu"
                        aria-expanded={isMenuOpen}
                        aria-haspopup="menu"
                        className={`w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full transition-colors duration-200 cursor-pointer border-0 ${
                          isMenuOpen
                            ? 'bg-[var(--accent)]/90 text-white shadow-md'
                            : 'bg-transparent text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/12'
                        }`}
                      >
                        <MoreVertical size={20} strokeWidth={2.3} />
                      </m.button>
                    </Tooltip>
                  </div>
                </LiquidCapsule>
              </div>
            </m.div>
          ) : (
            /* Qidiruv rejimi — to'liq balandlik (shrink-0), qulay va responsive */
            <m.div
              key="search-bar"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={springTransition}
              className="relative z-30 flex items-center w-full shrink-0 gap-2 sm:gap-2.5 pointer-events-none"
            >
              <LiquidCapsule
                as={m.button}
                type="button"
                config={HEADER_CIRCLE_CONFIG}
                radius={999}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.92 }}
                transition={springTransition}
                onClick={handleToggleSearch}
                aria-label="Qidiruvni yopish"
                className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] flex items-center justify-center rounded-full text-[var(--accent)] shrink-0 cursor-pointer border-0 outline-none"
                style={{ WebkitTapHighlightColor: 'transparent' }}
              >
                <ChevronLeft size={24} strokeWidth={2.5} className="relative z-10 -ml-0.5" />
              </LiquidCapsule>

              <LiquidCapsule
                config={HEADER_SEARCH_CONFIG}
                radius={999}
                className="lg-chat-search relative flex-1 min-w-0 h-12 sm:h-[52px] rounded-full flex items-center px-3.5 sm:px-4"
              >
                <div className="relative z-10 flex items-center gap-2.5 w-full h-full min-w-0">
                  <Search size={19} strokeWidth={2.2} className="text-[var(--accent)] shrink-0 opacity-85" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    enterKeyHint="search"
                    value={searchQuery}
                    onChange={(e) => dispatch(setSearchQuery(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') handleToggleSearch();
                    }}
                    placeholder="Xabarlardan izlash..."
                    className="flex-1 min-w-0 h-full bg-transparent text-[16px] sm:text-[15.5px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-600/75 dark:placeholder:text-white/50 outline-none border-0"
                  />
                  <AnimatePresence>
                    {searchQuery && (
                      <m.button
                        type="button"
                        initial={{ opacity: 0, scale: 0.7 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.7 }}
                        whileTap={{ scale: 0.88 }}
                        onClick={() => {
                          dispatch(setSearchQuery(''));
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Tozalash"
                        className="w-7 h-7 flex items-center justify-center rounded-full bg-black/10 dark:bg-white/20 hover:bg-black/15 dark:hover:bg-white/30 text-neutral-800 dark:text-white shrink-0 border-0 cursor-pointer"
                      >
                        <X size={14} strokeWidth={2.5} />
                      </m.button>
                    )}
                  </AnimatePresence>
                </div>
              </LiquidCapsule>
            </m.div>
          )}
        </AnimatePresence>

        {/* 4. PINNED MESSAGE LIQUID KAPSULASI */}
        <AnimatePresence>
          {pinnedMessage && (
            <LiquidCapsule
              as={m.div}
              config={HEADER_CAPSULE_CONFIG}
              radius={999}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={springTransition}
              onClick={() => onPinnedMessageClick?.(pinnedMessage)}
              className="relative z-10 shrink-0 w-full max-w-2xl flex items-center justify-between gap-3 px-3.5 py-2 rounded-full cursor-pointer group"
            >
              <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Pin size={15} strokeWidth={2.5} className="rotate-45" />
                </div>
                <div className="flex flex-col min-w-0 flex-1 justify-center">
                  <span className="text-[11px] font-semibold text-[var(--accent)] leading-none truncate">
                    Mahkamlangan xabar
                  </span>
                  <p className="text-[12.5px] sm:text-[13px] font-medium text-neutral-900 dark:text-white/90 truncate leading-tight mt-0.5 drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                    {pinnedMessage.content || pinnedMessage.text || 'Fayl / Media xabar'}
                  </p>
                </div>
              </div>

              {onUnpinMessage && (
                <m.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnpinMessage(pinnedMessage);
                  }}
                  aria-label="Mahkamlashni olib tashlash"
                  className="relative z-10 p-1.5 rounded-full text-neutral-600 dark:text-white/60 hover:text-red-500 hover:bg-white/25 dark:hover:bg-white/12 transition-colors shrink-0 bg-transparent border-0 cursor-pointer"
                >
                  <X size={16} strokeWidth={2.5} />
                </m.button>
              )}
            </LiquidCapsule>
          )}
        </AnimatePresence>
        {/* 5. JONLI GURUH VIDEO / OVOZLI CHAT KAPSULASI (faqat guruh a'zolari va hali qo'shilmaganlar uchun) */}
        <AnimatePresence>
          {!isPrivate && !isChannel && !isJoraAI && isMember && activeGroupCall && !hasActiveCallElsewhere && (
            <LiquidCapsule
              as={m.div}
              config={HEADER_CAPSULE_CONFIG}
              radius={999}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={springTransition}
              className="relative z-10 shrink-0 w-full max-w-2xl flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-full"
            >
              <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0 shadow-[0_0_10px_rgba(16,185,129,0.85)]" />
                <div className="flex flex-col min-w-0">
                  <span className="text-[12.5px] font-bold text-neutral-900 dark:text-white truncate">
                    {activeGroupCall.is_video ? 'Jonli video chat' : 'Jonli ovozli chat'}
                  </span>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 truncate">
                    Guruh a'zolari muloqotda
                  </span>
                </div>
              </div>

              <div className="relative z-10 flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartGroupVoiceOrVideo(activeGroupCall.is_video)}
                  disabled={isStartingCall}
                  className="px-3.5 py-1.5 rounded-full text-[12px] font-bold bg-emerald-500 hover:bg-emerald-600 text-white border-0 cursor-pointer shadow-sm transition-colors disabled:opacity-50"
                >
                  Qo'shilish
                </button>
              </div>
            </LiquidCapsule>
          )}
        </AnimatePresence>
      </header>

      {/* PORTAL KONTEKST MENYU — hech qachon kesilmaydi, joyidan siljimaydi va ekran chetiga moslashadi */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isMenuOpen && menuPos && (
              <>
                <div
                  className="fixed inset-0 z-[1190] bg-transparent"
                  onClick={() => setIsMenuOpen(false)}
                  onWheel={() => setIsMenuOpen(false)}
                  aria-hidden="true"
                />

                <LiquidCapsule
                  as={m.div}
                  menu={true}
                  config={HEADER_MENU_CONFIG}
                  radius={24}
                  role="menu"
                  initial={{
                    opacity: 0,
                    scale: 0.9,
                    y: menuPos.origin.startsWith('bottom') ? 8 : -8,
                  }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{
                    opacity: 0,
                    scale: 0.9,
                    y: menuPos.origin.startsWith('bottom') ? 8 : -8,
                  }}
                  transition={springTransition}
                  style={{
                    top: menuPos.top,
                    bottom: menuPos.bottom,
                    right: menuPos.right,
                    width: menuPos.width,
                    transformOrigin: menuPos.origin,
                  }}
                  className="fixed z-[1200] rounded-[24px] p-1.5"
                >
                  <div
                    className="relative z-10 flex flex-col gap-0.5 overflow-y-auto overscroll-contain"
                    style={{ maxHeight: menuPos.maxHeight }}
                  >
                    {isPrivate ? (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMenuOpen(false);
                            setIsContactProfileOpen(true);
                          }}
                          className={`${menuItemClass} text-neutral-900 dark:text-white hover:bg-white/30 dark:hover:bg-white/10`}
                        >
                          <Info size={18} className="text-[var(--accent)] shrink-0" strokeWidth={2.3} />
                          <span className="truncate">{t('profile.title')}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleClearChat}
                          className={`${menuItemClass} text-neutral-900 dark:text-white hover:bg-white/30 dark:hover:bg-white/10`}
                        >
                          <Eraser size={18} className="text-amber-500 shrink-0" strokeWidth={2.3} />
                          <span className="truncate">{t('chat.clear_title')}</span>
                        </button>

                        <div className="h-px bg-black/10 dark:bg-white/10 my-1 mx-2.5 shrink-0" />

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleToggleBlockBuddy}
                          className={`${menuItemClass} text-red-600 dark:text-red-400 hover:bg-red-500/12`}
                        >
                          <Ban size={18} className="shrink-0" strokeWidth={2.3} />
                          <span className="truncate">
                            {iBlockedHim ? t('profile.unblock') : t('profile.block')}
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleDeleteChat}
                          className={`${menuItemClass} text-red-600 dark:text-red-400 hover:bg-red-500/12`}
                        >
                          <Trash2 size={18} className="shrink-0" strokeWidth={2.3} />
                          <span className="truncate">{t('chat.delete_title')}</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMenuOpen(false);
                            onOpenSidebar?.();
                          }}
                          className={`${menuItemClass} text-neutral-900 dark:text-white hover:bg-white/30 dark:hover:bg-white/10`}
                        >
                          <Info size={18} className="text-[var(--accent)] shrink-0" strokeWidth={2.3} />
                          <span className="truncate">
                            {group?.type === 'channel' ? "Kanal ma'lumotlari" : "Guruh ma'lumotlari"}
                          </span>
                        </button>

                        {isMember && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsMenuOpen(false);
                              setIsGamesOpen(true);
                            }}
                            className={`${menuItemClass} text-neutral-900 dark:text-white hover:bg-white/30 dark:hover:bg-white/10`}
                          >
                            <Gamepad2 size={18} className="text-violet-500 shrink-0" strokeWidth={2.3} />
                            <span className="truncate">O'yinlar</span>
                          </button>
                        )}

                        <div className="h-px bg-black/10 dark:bg-white/10 my-1 mx-2.5 shrink-0" />

                        {isMember ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleLeaveGroup}
                            className={`${menuItemClass} text-red-600 dark:text-red-400 hover:bg-red-500/12`}
                          >
                            <LogOut size={18} className="shrink-0" strokeWidth={2.3} />
                            <span className="truncate">{t('group.leave')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleJoinGroup}
                            className={`${menuItemClass} text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/12`}
                          >
                            <UserPlus size={18} className="shrink-0" strokeWidth={2.3} />
                            <span className="truncate">{t('group.join')}</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </LiquidCapsule>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Modallar */}
      <GamesModal
        isOpen={isGamesOpen}
        onClose={() => setIsGamesOpen(false)}
        groupId={group?.id}
        isChannel={group?.type === 'channel'}
      />

      <ContactProfileModal
        isOpen={isContactProfileOpen}
        onClose={() => setIsContactProfileOpen(false)}
        userId={buddyProfile?.id || buddy?.id}
        user={buddyProfile || buddy}
        savedName={savedName}
        onUpdate={fetchHeaderData}
      />

      <ConfirmModal
        isOpen={confirmState.open}
        loading={confirmState.loading}
        destructive={true}
        onClose={() => setConfirmState({ open: false, type: null, loading: false })}
        onConfirm={
          confirmState.type === 'clear'
            ? executeClearChat
            : confirmState.type === 'delete'
              ? executeDeleteChat
              : executeLeaveGroup
        }
        title={
          confirmState.type === 'clear'
            ? t('chat.clear_title')
            : confirmState.type === 'delete'
              ? t('chat.delete_title')
              : group?.type === 'channel'
                ? t('chat.leave_channel_title')
                : t('chat.leave_group_title')
        }
        message={
          confirmState.type === 'clear'
            ? t('chat.clear_confirm')
            : confirmState.type === 'delete'
              ? t('chat.delete_confirm')
              : group?.type === 'channel'
                ? t('chat.leave_channel_confirm')
                : t('chat.leave_group_confirm')
        }
        confirmText={t('common.confirm')}
        cancelText={t('common.cancel')}
      />
    </>
  );
};

export default ChatHeader;