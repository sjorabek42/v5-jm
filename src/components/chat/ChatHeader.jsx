import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Search, X, Video, MoreVertical, Info, Gamepad2,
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
import {
  toggleSearch,
  setSearchQuery,
  selectIsSearchOpen,
  selectSearchQuery,
} from '../../redux/chatSlice';
import { selectUser } from '../../redux/authSlice';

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

// Framer Motion spring animatsiya konfiguratsiyasi (GPU uchun tayyor)
const springTransition = {
  type: 'spring',
  stiffness: 400,
  damping: 30,
};

// TINIQ SUYUQ SHISHA (GLASSMORPHISM) SINFI — GPU apparat tezlatgichlari bilan
const LIQUID_GLASS_CAPSULE_CLASS = 
  "pointer-events-auto backdrop-blur-xl bg-white/45 dark:bg-zinc-900/45 " +
  "border border-white/60 dark:border-white/10 " +
  "shadow-[0_4px_20px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.8)] " +
  "dark:shadow-[0_8px_25px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.1)] " +
  "transition-all duration-300 transform-gpu will-change-[transform,opacity]";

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
  const { hasActiveCall: hasActiveCallElsewhere } = useCallActions();

  const isPrivate =
    group?.type === 'private' ||
    group?.type === 'direct' ||
    group?.type === 'joraai' ||
    group?.is_joraai === true;
  const buddy = group?.private_buddy;

  const [isStartingCall, setIsStartingCall] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [savedName, setSavedName] = useState(null);
  const [buddyProfile, setBuddyProfile] = useState(null);
  const [iBlockedHim, setIBlockedHim] = useState(false);
  const [heBlockedMe, setHeBlockedMe] = useState(false);

  const [isMember, setIsMember] = useState(true);

  const [isGamesOpen, setIsGamesOpen] = useState(false);
  const [isContactProfileOpen, setIsContactProfileOpen] = useState(false);

  const searchInputRef = useRef(null);
  const menuRef = useRef(null);

  useHistoryBackClose(isMenuOpen, () => setIsMenuOpen(false));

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

  useEffect(() => {
    if (isSearchOpen) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 100);
      return () => clearTimeout(timer);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const { t } = useTranslation();
  const [confirmState, setConfirmState] = useState({ open: false, type: null, loading: false });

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

  const { startCall } = useCallActions();

  const handleStartCall = useCallback(async () => {
    if (heBlockedMe) {
      showToast('Foydalanuvchiga qo\'ng\'iroq qilib bo\'lmaydi', 'error');
      return;
    }
    if (iBlockedHim) {
      showToast('Avval foydalanuvchini blokdan chiqaring', 'error');
      return;
    }
    if (!isPrivate || !buddy?.id) return; // Guruh/kanalda qo'ng'iroq yo'q — faqat 1:1 chat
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

  return (
    <>
      <header className="absolute top-1.5 left-0 right-0 z-40 flex flex-col items-center px-3 sm:px-4 pt-2 pb-1 w-full bg-transparent gap-2 select-none pointer-events-none transform-gpu">
        <AnimatePresence mode="wait">
          {!isSearchOpen ? (
            <m.div
              key="header-contents"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={springTransition}
              className="flex items-center justify-between w-full gap-2 sm:gap-3 pointer-events-none transform-gpu"
            >
              {/* 1. Orqaga qaytish tugmasi */}
              {!isDesktop && (
                <m.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.92 }}
                  transition={springTransition}
                  onClick={onBack}
                  aria-label="Orqaga"
                  className={`w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full text-[var(--accent)] hover:bg-white/70 dark:hover:bg-white/20 shrink-0 ${LIQUID_GLASS_CAPSULE_CLASS}`}
                >
                  <ChevronLeft size={24} strokeWidth={2.5} />
                </m.button>
              )}

              {/* 2. Profil va Status kapsulasi */}
              <m.div
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                transition={springTransition}
                onClick={handleAvatarClick}
                className={`flex items-center gap-3 px-3 py-1.5 flex-1 min-w-0 h-11 sm:h-12 rounded-full cursor-pointer group ${LIQUID_GLASS_CAPSULE_CLASS}`}
              >
                <div className="shrink-0 relative w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden shadow-sm ring-2 ring-white/80 dark:ring-white/20 flex items-center justify-center bg-slate-100/50 dark:bg-zinc-800/50">
                  <Avatar
                    src={avatarUrl}
                    firstName={nameParts.firstName}
                    lastName={nameParts.lastName}
                    size="md"
                    isRound={true}
                  />
                </div>

                <div className="flex flex-col min-w-0 justify-center flex-1">
                  <h1 className="text-[15px] sm:text-[16px] font-bold text-neutral-900 dark:text-white tracking-tight truncate leading-tight group-hover:text-[var(--accent)] transition-colors duration-300">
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
                        className="flex items-center gap-1.5 transform-gpu"
                      >
                        <span className="text-[var(--accent)] text-[11px] sm:text-[12px] font-medium truncate tracking-wide">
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
                        className="flex items-center gap-1.5 transform-gpu"
                      >
                        {isPrivate ? (
                          <span className="text-[11px] sm:text-[12px] font-medium text-slate-600 dark:text-slate-300 truncate">
                            {statusText === 'onlayn' ? (
                              <span className="text-emerald-500 dark:text-emerald-400 font-semibold drop-shadow-[0_0_8px_rgba(16,185,129,0.4)]">{t('common.online').toLowerCase()}</span>
                            ) : (
                              statusText
                            )}
                          </span>
                        ) : (
                          <>
                            {onlineCount > 0 && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                            )}
                            <span className="text-[11px] sm:text-[12px] font-medium text-slate-600 dark:text-slate-300 truncate">
                              {onlineCount > 0 && (
                                <span className="text-emerald-500 dark:text-emerald-400 font-semibold">{onlineCount} {t('common.online').toLowerCase()}</span>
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
              </m.div>

              {/* 3. Qo'ng'iroq va Menyu kapsulasi */}
              <div className={`flex items-center gap-1 p-1 h-11 sm:h-12 rounded-full shrink-0 ${LIQUID_GLASS_CAPSULE_CLASS}`}>
                <Tooltip content="Qidirish" placement="bottom">
                  <m.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    transition={springTransition}
                    onClick={() => dispatch(toggleSearch())}
                    className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/15 transition-colors duration-200"
                  >
                    <Search size={19} strokeWidth={2.3} />
                  </m.button>
                </Tooltip>

                {/* MUHIM TUZATISH: bu tugma ilgari HAR QANDAY chat turida (guruh/kanal
                    ham) ko'rinardi — endi faqat shaxsiy (1:1) suhbatlarda, xuddi
                    talab qilinganidek ("guruh/kanalda chat bo'lishi kerak,
                    qo'ng'iroq emas"). */}
                {isPrivate && !hasActiveCallElsewhere && !isJoraAI && (
                  <Tooltip content="Video qo'ng'iroq" placement="bottom">
                    <m.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      transition={springTransition}
                      onClick={handleStartCall}
                      disabled={isStartingCall || heBlockedMe}
                      className={`w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full transition-colors duration-200 ${
                        isStartingCall || heBlockedMe
                          ? 'opacity-40 cursor-not-allowed text-neutral-400'
                          : 'text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/15'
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

                <div className="relative" ref={menuRef}>
                  <Tooltip content="Menyu" placement="bottom">
                    <m.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      transition={springTransition}
                      onClick={() => setIsMenuOpen((prev) => !prev)}
                      className={`w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full transition-colors duration-200 ${
                        isMenuOpen
                          ? 'bg-[var(--accent)] text-white shadow-md'
                          : 'text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/15'
                      }`}
                    >
                      <MoreVertical size={20} strokeWidth={2.3} />
                    </m.button>
                  </Tooltip>

                  {/* Kontekst Menyu */}
                  <AnimatePresence>
                    {isMenuOpen && (
                      <m.div
                        initial={{ opacity: 0, scale: 0.85, y: 10, transformOrigin: 'top right' }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.85, y: 10 }}
                        transition={springTransition}
                        className="absolute right-0 top-[calc(100%+12px)] w-[230px] rounded-[24px] overflow-hidden flex flex-col z-50 p-1.5 border border-white/80 dark:border-white/15 shadow-2xl backdrop-blur-3xl bg-white/75 dark:bg-[#1a1a1e]/80 transform-gpu"
                      >
                        {isPrivate ? (
                          <>
                            <button
                              onClick={() => { setIsMenuOpen(false); setIsContactProfileOpen(true); }}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-neutral-800 dark:text-white hover:bg-white/60 dark:hover:bg-white/10 active:scale-[0.98] transition-all duration-200"
                            >
                              <Info size={18} className="text-[var(--accent)]" strokeWidth={2.3} />
                              {t('profile.title')}
                            </button>

                            <button
                              onClick={handleClearChat}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-neutral-800 dark:text-white hover:bg-white/60 dark:hover:bg-white/10 active:scale-[0.98] transition-all duration-200"
                            >
                              <Eraser size={18} className="text-amber-500" strokeWidth={2.3} />
                              {t('chat.clear_title')}
                            </button>
                            <button
                              onClick={handleToggleBlockBuddy}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-red-500 hover:bg-red-500/10 active:scale-[0.98] transition-all duration-200"
                            >
                              <Ban size={18} strokeWidth={2.3} />
                              {iBlockedHim ? t('profile.unblock') : t('profile.block')}
                            </button>
                            <button
                              onClick={handleDeleteChat}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-red-500 hover:bg-red-500/10 active:scale-[0.98] transition-all duration-200"
                            >
                              <Trash2 size={18} strokeWidth={2.3} />
                              {t('chat.delete_title')}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => { setIsMenuOpen(false); onOpenSidebar?.(); }}
                              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-neutral-800 dark:text-white hover:bg-white/60 dark:hover:bg-white/10 active:scale-[0.98] transition-all duration-200"
                            >
                              <Info size={18} className="text-[var(--accent)]" strokeWidth={2.3} />
                              {group?.type === 'channel' ? "Kanal ma'lumotlari" : "Guruh ma'lumotlari"}
                            </button>

                            {isMember && (
                              <button
                                onClick={() => { setIsMenuOpen(false); setIsGamesOpen(true); }}
                                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-neutral-800 dark:text-white hover:bg-white/60 dark:hover:bg-white/10 active:scale-[0.98] transition-all duration-200"
                              >
                                <Gamepad2 size={18} className="text-violet-500" strokeWidth={2.3} />
                                O'yinlar
                              </button>
                            )}

                            {isMember ? (
                              <button
                                onClick={handleLeaveGroup}
                                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-red-500 hover:bg-red-500/10 active:scale-[0.98] transition-all duration-200"
                              >
                                <LogOut size={18} strokeWidth={2.3} />
                                {t('group.leave')}
                              </button>
                            ) : (
                              <button
                                onClick={handleJoinGroup}
                                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[16px] text-[14px] font-semibold text-emerald-500 hover:bg-emerald-500/10 active:scale-[0.98] transition-all duration-200"
                              >
                                <UserPlus size={18} strokeWidth={2.3} />
                                {t('group.join')}
                              </button>
                            )}
                          </>
                        )}
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </m.div>
          ) : (
            /* Qidiruv rejimi */
            <m.div
              key="search-bar"
              initial={{ opacity: 0, scale: 0.9, y: -5 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -5 }}
              transition={springTransition}
              className={`flex items-center flex-1 h-11 sm:h-12 rounded-full px-3.5 w-full ${LIQUID_GLASS_CAPSULE_CLASS}`}
            >
              <Search size={18} className="text-slate-400 shrink-0 mr-2.5" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => dispatch(setSearchQuery(e.target.value))}
                placeholder="Xabarlardan izlash..."
                className="flex-1 bg-transparent text-[15px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-slate-500 outline-none w-full"
              />
              {searchQuery && (
                <m.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => dispatch(setSearchQuery(''))}
                  className="p-1 rounded-full bg-neutral-200/80 dark:bg-white/20 hover:bg-neutral-300 dark:hover:bg-white/30 text-neutral-600 dark:text-white shrink-0 ml-1.5"
                >
                  <X size={13} strokeWidth={2.5} />
                </m.button>
              )}
              <m.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => dispatch(toggleSearch())}
                className="p-1.5 rounded-full text-[var(--accent)] hover:bg-white/60 dark:hover:bg-white/10 shrink-0 ml-1.5"
              >
                <X size={20} strokeWidth={2.3} />
              </m.button>
            </m.div>
          )}
        </AnimatePresence>

        {/* 4. INTEGRATSIYA QILINGAN PINNED MESSAGE LIQUID KAPSULASI */}
        <AnimatePresence>
          {pinnedMessage && (
            <m.div
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={springTransition}
              onClick={() => onPinnedMessageClick?.(pinnedMessage)}
              className={`w-full max-w-2xl flex items-center justify-between gap-3 px-3.5 py-1.5 rounded-full cursor-pointer group ${LIQUID_GLASS_CAPSULE_CLASS}`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Pin size={15} strokeWidth={2.5} className="rotate-45" />
                </div>
                <div className="flex flex-col min-w-0 flex-1 justify-center">
                  <span className="text-[11px] font-semibold text-[var(--accent)] leading-none truncate">
                    Mahkamlangan xabar
                  </span>
                  <p className="text-[12px] sm:text-[13px] font-medium text-neutral-800 dark:text-slate-200 truncate leading-tight mt-0.5">
                    {pinnedMessage.content || pinnedMessage.text || 'Fayl / Media xabar'}
                  </p>
                </div>
              </div>

              {onUnpinMessage && (
                <m.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUnpinMessage(pinnedMessage);
                  }}
                  className="p-1 rounded-full text-slate-400 hover:text-red-500 hover:bg-white/60 dark:hover:bg-white/10 transition-colors shrink-0"
                >
                  <X size={16} strokeWidth={2.5} />
                </m.button>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </header>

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