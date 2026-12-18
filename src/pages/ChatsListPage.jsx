import React, { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { AnimatePresence, m } from 'framer-motion';
import {
  Search,
  SquarePen,
  Trash2,
  Ban,
  X,
  ChevronDown,
  Users,
  Pin,
  VolumeX,
} from 'lucide-react';
import { selectUser } from '../redux/authSlice';
import {
  selectChatsState,
  fetchInitialChatMetaData,
  setContactsMap,
  setSavedMeSet,
  setBlockedLists,
  setMemberStates,
  updateBuddyProfiles,
  setTypingStatus,
  togglePinLocal,
  toggleMuteLocal,
} from '../redux/chatSlice';
import { useConversations } from '../hooks/useConversations';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useExitConfirm } from '../hooks/useExitConfirm';
import { supabase } from '../config/supabaseClient';
import { showToast } from '../utils/notificationManager';
import { applyLiquidGlass } from '../utils/liquidGlass';
import ChatListItem from '../components/chat/ChatListItem';
import NewChatSheet from '../components/chat/NewChatSheet';
import Loader from '../components/ui/Loader';
import { useTranslation } from '../i18n';

// Haqiqiy Liquid Glass SVG refraksiya konfiguratsiyalari (blur: 0 — oddiy blur emas)
const HEADER_CAPSULE_CONFIG = {
  glassThickness: 78,
  bezelWidth: 22,
  ior: 1.6,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const HEADER_SEARCH_CONFIG = {
  glassThickness: 84,
  bezelWidth: 24,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const CATEGORY_PILL_CONFIG = {
  glassThickness: 58,
  bezelWidth: 16,
  ior: 1.58,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.42,
  chromatic: true,
  dispersion: 0.15,
  specularOpacity: 0.9,
  balancedSpecular: true,
};

const FAB_CIRCLE_CONFIG = {
  glassThickness: 62,
  bezelWidth: 20,
  ior: 1.62,
  scaleRatio: 1.28,
  blur: 0,
  saturate: 1.5,
  chromatic: true,
  dispersion: 0.19,
  specularOpacity: 0.96,
  balancedSpecular: true,
};

const ACTION_BAR_CONFIG = {
  glassThickness: 90,
  bezelWidth: 28,
  ior: 1.56,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.42,
  chromatic: true,
  dispersion: 0.15,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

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

const CATEGORIES = [
  { id: 'all', labelKey: 'chats.all' },
  { id: 'private', labelKey: 'chats.private' },
  { id: 'group', labelKey: 'chats.groups' },
  { id: 'channel', labelKey: 'chats.channels' },
  { id: 'unread', labelKey: 'chats.unread' },
];

const BATCH_SIZE = 15;

const ChatsListPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const currentUser = useSelector(selectUser);
  const chatsState = useSelector(selectChatsState);

  const {
    isInitialized,
    contactsMap,
    savedMeSet,
    iBlockedSet,
    blockedMeSet,
    pinnedSet,
    mutedSet,
    buddyProfilesMap,
    privacyMap,
    typingUsers,
    joraAiProfile,
  } = chatsState;

  const { conversations, refetch } = useConversations(currentUser);
  const isDesktop = useIsDesktop();

  const activeChatId = useMemo(() => {
    const match = location.pathname.match(/^\/chat\/([^/]+)/);
    return match ? match[1] : null;
  }, [location.pathname]);

  useExitConfirm(!isDesktop);

  // Input va ko'rinish holatlari
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [editMode, setEditMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Suzuvchi Liquid header balandligi va scroll paytida FAB yashirish
  const [headerHeight, setHeaderHeight] = useState(184);
  const [isScrolling, setIsScrolling] = useState(false);

  // Pagination va Global Qidiruv
  const [localLimit, setLocalLimit] = useState(BATCH_SIZE);
  const [globalLimit, setGlobalLimit] = useState(BATCH_SIZE);
  const [globalResults, setGlobalResults] = useState([]);
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);

  const headerRef = useRef(null);
  const listRef = useRef(null);
  const searchInputRef = useRef(null);
  const profileCacheRef = useRef(new Map());
  const isScrollingRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const scrollTimerRef = useRef(null);

  // Suzuvchi header balandligini aniq o'lchash (chatlar uning ostidan o'tishi uchun)
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return undefined;

    const measure = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) setHeaderHeight(h);
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure, { passive: true });
      return () => window.removeEventListener('resize', measure);
    }

    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [Boolean(search), editMode]);

  // Scroll paytida yangi xabar (ruchka) tugmasini yashirish va to'xtaganda chiqarish
  const handleListScroll = useCallback((e) => {
    const currentTop = e.currentTarget.scrollTop;
    const delta = Math.abs(currentTop - lastScrollTopRef.current);
    lastScrollTopRef.current = currentTop;

    if (delta < 1.5) return;

    if (!isScrollingRef.current) {
      isScrollingRef.current = true;
      setIsScrolling(true);
    }

    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      isScrollingRef.current = false;
      setIsScrolling(false);
      scrollTimerRef.current = null;
    }, 450);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };
  }, []);

  // 1. Redux Dastlabki Metadatalarini Background'da Yuklash
  useEffect(() => {
    if (currentUser?.id && !isInitialized) {
      dispatch(fetchInitialChatMetaData(currentUser.id));
    }
  }, [currentUser?.id, isInitialized, dispatch]);

  // Qidiruv yoki Kategoriya o'zgarganda limitni tiklash va tepaga qaytish
  useEffect(() => {
    setLocalLimit(BATCH_SIZE);
    if (listRef.current && listRef.current.scrollTop > 0) {
      listRef.current.scrollTo({ top: 0 });
    }
  }, [search, activeCategory]);

  useEffect(() => {
    setGlobalLimit(BATCH_SIZE);
  }, [search]);

  // 2. Refresh Yordamchi Funksiyalari
  const refreshMemberStates = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const { data } = await supabase
        .from('group_members')
        .select('group_id, is_pinned, is_muted')
        .eq('user_id', currentUser.id);

      if (data) {
        const pinned = data.filter((member) => member.is_pinned).map((member) => member.group_id);
        const muted = data.filter((member) => member.is_muted).map((member) => member.group_id);
        dispatch(setMemberStates({ pinned, muted }));
      }
    } catch (err) {
      console.error('Chat sozlamalarini yuklashda xatolik:', err);
    }
  }, [currentUser?.id, dispatch]);

  const refreshContacts = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const [myContactsRes, whoSavedMeRes] = await Promise.all([
        supabase.from('contacts').select('contact_user_id, saved_name').eq('user_id', currentUser.id),
        supabase.from('contacts').select('user_id').eq('contact_user_id', currentUser.id),
      ]);

      if (myContactsRes.data) {
        const map = {};
        myContactsRes.data.forEach((c) => {
          if (c.contact_user_id && c.saved_name) map[c.contact_user_id] = c.saved_name;
        });
        dispatch(setContactsMap(map));
      }

      if (whoSavedMeRes.data) {
        dispatch(setSavedMeSet(whoSavedMeRes.data.map((c) => c.user_id)));
      }
    } catch (err) {
      console.error('Kontaktlarni yuklashda xatolik:', err);
    }
  }, [currentUser?.id, dispatch]);

  const refreshBlockedUsers = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const { data } = await supabase
        .from('blocked_users')
        .select('user_id, blocked_user_id')
        .or(`user_id.eq.${currentUser.id},blocked_user_id.eq.${currentUser.id}`);

      if (data) {
        const iBlocked = [];
        const blockedMe = [];
        data.forEach((b) => {
          if (b.user_id === currentUser.id) iBlocked.push(b.blocked_user_id);
          if (b.blocked_user_id === currentUser.id) blockedMe.push(b.user_id);
        });
        dispatch(setBlockedLists({ iBlocked, blockedMe }));
      }
    } catch (err) {
      console.error('Bloklanganlarni yuklashda xatolik:', err);
    }
  }, [currentUser?.id, dispatch]);

  // 3. Chatdosh Profillarini Kesh bilan Yuklash
  const fetchBuddyProfiles = useCallback(async () => {
    if (!conversations.length || !currentUser?.id) return;

    const buddyIds = conversations
      .map((c) => c.private_buddy?.id || c.private_buddy?.user_id)
      .filter(Boolean);

    const uniqueBuddyIds = [...new Set(buddyIds)];
    const missingBuddyIds = uniqueBuddyIds.filter((id) => !profileCacheRef.current.has(id));

    if (missingBuddyIds.length === 0) return;

    try {
      const profMap = {};
      await Promise.all(
        missingBuddyIds.map(async (buddyId) => {
          const { data, error } = await supabase.rpc('get_visible_profile', {
            p_target_user_id: buddyId,
          });
          if (!error && data) {
            profMap[buddyId] = data;
            profileCacheRef.current.set(buddyId, data);
          }
        })
      );

      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, privacy_settings')
        .in('id', missingBuddyIds);

      const privMap = {};
      if (profilesData) {
        profilesData.forEach((p) => {
          const settings = p.privacy_settings || {};
          privMap[p.id] = {
            avatar: settings.avatar || 'everyone',
            last_seen: settings.last_seen || 'everyone',
          };
        });
      }

      dispatch(updateBuddyProfiles({ profiles: profMap, privacy: privMap }));
    } catch (err) {
      console.error('Profillarni yuklashda xatolik:', err);
    }
  }, [conversations, currentUser?.id, dispatch]);

  useEffect(() => {
    fetchBuddyProfiles();
  }, [fetchBuddyProfiles]);

  // 4. Instant Realtime Obuna
  useEffect(() => {
    if (!currentUser?.id) return;

    const channelName = `chats_list_rt_${currentUser.id}`;
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts' }, refreshContacts)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_users' }, refreshBlockedUsers)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, fetchBuddyProfiles)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members', filter: `user_id=eq.${currentUser.id}` },
        () => {
          refreshMemberStates();
          refetch();
        }
      )
      .subscribe();

    const typingChannel = supabase
      .channel('app_typing_presence')
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload && payload.chat_id && payload.user_id !== currentUser.id) {
          dispatch(
            setTypingStatus({
              chatId: payload.chat_id,
              text: payload.is_typing
                ? payload.user_name
                  ? `${payload.user_name} yozmoqda...`
                  : 'yozmoqda...'
                : null,
            })
          );
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(typingChannel);
    };
  }, [currentUser?.id, refreshContacts, refreshBlockedUsers, fetchBuddyProfiles, refreshMemberStates, refetch, dispatch]);

  // 5. Debounced Global Qidiruv
  useEffect(() => {
    const query = search.trim();
    if (!query) {
      setGlobalResults([]);
      setGlobalSearchLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setGlobalSearchLoading(true);
      try {
        const cleanQ = query.startsWith('@') ? query.slice(1) : query;

        const [usersRes, groupsRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, username, first_name, last_name, avatar_url, last_seen, is_online, privacy_settings')
            .neq('id', currentUser.id)
            .not('username', 'is', null)
            .neq('username', '')
            .or(`username.ilike.%${cleanQ}%,first_name.ilike.%${cleanQ}%,last_name.ilike.%${cleanQ}%`)
            .limit(20),
          supabase
            .from('groups')
            .select('id, name, username, type, avatar_url, description')
            .not('username', 'is', null)
            .neq('username', '')
            .or(`name.ilike.%${cleanQ}%,username.ilike.%${cleanQ}%`)
            .limit(20),
        ]);

        const iBlocked = new Set(iBlockedSet);
        const blockedMe = new Set(blockedMeSet);
        const savedMe = new Set(savedMeSet);

        const formattedUsers = (usersRes.data || [])
          .filter((u) => u.username && u.username.trim() !== '')
          .map((u) => {
            const isBlocked = iBlocked.has(u.id) || blockedMe.has(u.id);
            const savedContactName = contactsMap[u.id];
            const isContact = Boolean(savedContactName) || savedMe.has(u.id);
            const avatarSetting = u.privacy_settings?.avatar || 'everyone';

            let canSeeAvatar = !isBlocked;
            if (avatarSetting === 'nobody' || (avatarSetting === 'contacts' && !isContact)) {
              canSeeAvatar = false;
            }

            const displayName = savedContactName
              ? savedContactName
              : `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.username;

            return {
              ...u,
              avatar_url: canSeeAvatar ? u.avatar_url : null,
              resultType: 'user',
              title: displayName,
              subtitle: `@${u.username}`,
            };
          });

        const formattedGroups = (groupsRes.data || [])
          .filter((g) => g.username && g.username.trim() !== '')
          .map((g) => ({
            ...g,
            resultType: g.type || 'group',
            title: g.name || 'Guruh',
            subtitle: `@${g.username}`,
          }));

        setGlobalResults([...formattedUsers, ...formattedGroups]);
      } catch (err) {
        console.error('Global qidiruvda xatolik:', err);
      } finally {
        setGlobalSearchLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [search, currentUser?.id, iBlockedSet, blockedMeSet, contactsMap, savedMeSet]);

  // 6. Mahalliy Chatlarni Filtrlash & Saralash
  const filtered = useMemo(() => {
    const pinned = new Set(pinnedSet);
    const muted = new Set(mutedSet);
    const iBlocked = new Set(iBlockedSet);
    const blockedMe = new Set(blockedMeSet);
    const savedMe = new Set(savedMeSet);

    const list = conversations.map((c) => {
      const isPinned = pinned.has(c.id);
      const isMuted = muted.has(c.id);
      const typingStatus = typingUsers[c.id] || null;

      if (c.type === 'private' || c.private_buddy) {
        const buddyId = c.private_buddy?.id || c.private_buddy?.user_id;
        const isJoraAi = c.private_buddy?.username === 'joraai' || buddyId === joraAiProfile?.id;

        const savedName = buddyId ? contactsMap[buddyId] : null;
        const isIBlocked = buddyId ? iBlocked.has(buddyId) : false;
        const heBlocked = buddyId ? blockedMe.has(buddyId) : false;
        const isBlocked = isIBlocked || heBlocked;

        const rpcProfile = buddyId ? buddyProfilesMap[buddyId] : null;
        const isMyContact = Boolean(savedName);
        const isBuddyContact = buddyId ? savedMe.has(buddyId) : false;
        const isMutualContact = isMyContact || isBuddyContact;

        const privacy = privacyMap[buddyId] || { avatar: 'everyone', last_seen: 'everyone' };

        let finalAvatarUrl = rpcProfile ? rpcProfile.avatar_url : c.private_buddy?.avatar_url;
        let finalLastSeen = rpcProfile ? rpcProfile.last_seen : c.private_buddy?.last_seen;
        let finalIsOnline = rpcProfile ? rpcProfile.is_online : c.private_buddy?.is_online;

        if (privacy.avatar === 'nobody' || (privacy.avatar === 'contacts' && !isMutualContact) || isBlocked) {
          finalAvatarUrl = null;
        }
        if (privacy.last_seen === 'nobody' || (privacy.last_seen === 'contacts' && !isMutualContact) || isBlocked) {
          finalLastSeen = null;
          finalIsOnline = false;
        }

        const defaultFirstName = rpcProfile?.first_name ?? c.private_buddy?.first_name ?? '';
        const defaultLastName = rpcProfile?.last_name ?? c.private_buddy?.last_name ?? '';
        const defaultFullName = `${defaultFirstName} ${defaultLastName}`.trim() || 'Foydalanuvchi';
        const finalTitle = savedName?.trim() ? savedName.trim() : defaultFullName;

        return {
          ...c,
          name: finalTitle,
          displayName: finalTitle,
          isPinned,
          isMuted,
          typingStatus,
          isBlocked: isIBlocked,
          heBlockedMe: heBlocked,
          isJoraAi,
          private_buddy: {
            ...c.private_buddy,
            ...rpcProfile,
            saved_name: savedName,
            first_name: savedName?.trim() ? savedName.trim() : defaultFirstName,
            last_name: savedName?.trim() ? '' : defaultLastName,
            avatar_url: finalAvatarUrl,
            last_seen: finalLastSeen,
            is_online: finalIsOnline,
          },
        };
      }

      return {
        ...c,
        isPinned,
        isMuted,
        typingStatus,
      };
    });

    const q = search.trim().toLowerCase();
    const filteredList = list.filter((c) => {
      if (
        !c.isSyntheticJoraAi &&
        (c.type === 'private' || c.type === 'direct') &&
        !c.last_message &&
        !c.last_message_at &&
        !c.last_message_content
      ) {
        return false;
      }
      if (activeCategory === 'private' && !(c.type === 'private' || c.private_buddy)) return false;
      if (activeCategory === 'group' && c.type !== 'group') return false;
      if (activeCategory === 'channel' && c.type !== 'channel') return false;
      if (activeCategory === 'unread' && !(c.unread_count > 0)) return false;

      if (!q) return true;

      const titleMatch = c.name?.toLowerCase().includes(q) || c.displayName?.toLowerCase().includes(q);
      const usernameMatch = c.private_buddy?.username?.toLowerCase().includes(q);
      const firstNameMatch = c.private_buddy?.first_name?.toLowerCase().includes(q);
      const lastNameMatch = c.private_buddy?.last_name?.toLowerCase().includes(q);

      return titleMatch || usernameMatch || firstNameMatch || lastNameMatch;
    });

    return filteredList.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      const timeA = new Date(a.last_message?.created_at || a.updated_at || 0).getTime();
      const timeB = new Date(b.last_message?.created_at || b.updated_at || 0).getTime();
      return timeB - timeA;
    });
  }, [
    conversations,
    search,
    activeCategory,
    contactsMap,
    savedMeSet,
    iBlockedSet,
    blockedMeSet,
    buddyProfilesMap,
    privacyMap,
    pinnedSet,
    mutedSet,
    typingUsers,
    joraAiProfile,
  ]);

  const hasJoraAiSelected = useMemo(() => {
    return Array.from(selected).some((id) => {
      const item = filtered.find((c) => c.id === id);
      return item?.isJoraAi || item?.private_buddy?.username === 'joraai';
    });
  }, [selected, filtered]);

  const displayedLocalChats = useMemo(() => filtered.slice(0, localLimit), [filtered, localLimit]);
  const displayedGlobalResults = useMemo(() => globalResults.slice(0, globalLimit), [globalResults, globalLimit]);

  // Action Handlers
  const handleOpenChat = async (convo) => {
    if (convo.isSyntheticJoraAi) {
      if (busy) return;
      setBusy(true);
      try {
        const { data: myPrivateGroups } = await supabase
          .from('group_members')
          .select('group_id, groups!inner(type)')
          .eq('user_id', currentUser.id)
          .eq('groups.type', 'private');

        if (myPrivateGroups && myPrivateGroups.length > 0) {
          const myGroupIds = myPrivateGroups.map((g) => g.group_id);
          const { data: commonMember } = await supabase
            .from('group_members')
            .select('group_id')
            .eq('user_id', convo.private_buddy.id)
            .in('group_id', myGroupIds)
            .maybeSingle();

          if (commonMember?.group_id) {
            navigate(`/chat/${commonMember.group_id}`);
            return;
          }
        }

        navigate(`/chat/new?userId=${convo.private_buddy.id}`);
      } catch (err) {
        console.error('Jora AI chatini yaratishda xatolik:', err);
        showToast(err.message || "Chatni ochib bo'lmadi", 'error');
      } finally {
        setBusy(false);
      }
    } else {
      navigate(`/chat/${convo.id}`);
    }
  };

  const handleOpenGlobalItem = async (item) => {
    if (busy) return;
    setBusy(true);
    try {
      if (item.resultType === 'user') {
        const existingConvo = conversations.find(
          (c) =>
            (c.type === 'private' || c.private_buddy) &&
            (c.private_buddy?.id === item.id || c.private_buddy?.user_id === item.id)
        );

        if (existingConvo) {
          navigate(`/chat/${existingConvo.id}`);
          return;
        }

        const { data: myPrivateGroups } = await supabase
          .from('group_members')
          .select('group_id, groups!inner(type)')
          .eq('user_id', currentUser.id)
          .eq('groups.type', 'private');

        if (myPrivateGroups && myPrivateGroups.length > 0) {
          const myGroupIds = myPrivateGroups.map((g) => g.group_id);
          const { data: commonMember } = await supabase
            .from('group_members')
            .select('group_id')
            .eq('user_id', item.id)
            .in('group_id', myGroupIds)
            .maybeSingle();

          if (commonMember?.group_id) {
            await refetch();
            navigate(`/chat/${commonMember.group_id}`);
            return;
          }
        }

        navigate(`/profile/${item.id}`);
      } else {
        navigate(`/chat/${item.id}`);
      }
    } catch (err) {
      console.error('Natijani ochishda xatolik:', err);
      showToast(err.message || "Ochib bo'lmadi", 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleSelect = useCallback((id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((c) => c.id)));
    }
  };

  const exitEditMode = () => {
    setEditMode(false);
    setSelected(new Set());
  };

  const selectedConvos = useMemo(() => filtered.filter((c) => selected.has(c.id)), [filtered, selected]);
  const allSelectedArePrivate = selectedConvos.length > 0 && selectedConvos.every((c) => c.type === 'private');

  const handlePin = async () => {
    if (!selected.size) return;
    const selectedArray = Array.from(selected);
    dispatch(togglePinLocal(selectedArray));
    exitEditMode();

    try {
      const upsertData = selectedArray.map((convoId) => ({
        group_id: convoId,
        user_id: currentUser.id,
        is_pinned: !pinnedSet.includes(convoId),
      }));

      await supabase.from('group_members').upsert(upsertData, {
        onConflict: 'group_id,user_id',
      });
      showToast('Chatlar holati yangilandi', 'success');
    } catch (err) {
      dispatch(togglePinLocal(selectedArray));
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    }
  };

  const handleMute = async () => {
    if (!selected.size) return;
    const selectedArray = Array.from(selected);
    dispatch(toggleMuteLocal(selectedArray));
    exitEditMode();

    try {
      const upsertData = selectedArray.map((convoId) => ({
        group_id: convoId,
        user_id: currentUser.id,
        is_muted: !mutedSet.includes(convoId),
      }));

      await supabase.from('group_members').upsert(upsertData, {
        onConflict: 'group_id,user_id',
      });
      showToast('Bildirishnoma sozlamasi yangilandi', 'success');
    } catch (err) {
      dispatch(toggleMuteLocal(selectedArray));
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    }
  };

  const handleDelete = async () => {
    if (!selected.size || hasJoraAiSelected) return;
    setBusy(true);
    try {
      for (const convo of selectedConvos) {
        if (convo.isJoraAi) continue;

        if (convo.type === 'private') {
          await supabase.from('groups').delete().eq('id', convo.id);
        } else {
          await supabase
            .from('group_members')
            .update({ status: 'left', left_at: new Date().toISOString() })
            .eq('group_id', convo.id)
            .eq('user_id', currentUser.id);
        }
      }
      showToast("Tanlangan chatlar o'chirildi", 'success');
      exitEditMode();
      refetch();
    } catch (err) {
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBlock = async () => {
    if (!selected.size) return;
    setBusy(true);
    try {
      for (const convo of selectedConvos) {
        const buddyId = convo.private_buddy?.id || convo.private_buddy?.user_id;
        if (buddyId) {
          if (iBlockedSet.includes(buddyId)) {
            await supabase
              .from('blocked_users')
              .delete()
              .eq('user_id', currentUser.id)
              .eq('blocked_user_id', buddyId);
          } else {
            await supabase
              .from('blocked_users')
              .insert({ user_id: currentUser.id, blocked_user_id: buddyId });
          }
        }
      }
      showToast('Bajarildi', 'success');
      exitEditMode();
      refreshBlockedUsers();
      refetch();
    } catch (err) {
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-x-clip bg-[#eff2f7] dark:bg-[#050507] transition-colors duration-300">
      {/* =================================================================
          SUZUVCHI LIQUID GLASS HEADER + SEARCH + KATEGORIYALAR
          MUHIM: transform / will-change / backdrop-filter qo'yilmaydi —
          shunda chatlar pastdan o'tganda kapsulalarda haqiqiy sinib ko'rinadi
          ================================================================= */}
      <header
        ref={headerRef}
        className="absolute top-0 left-0 right-0 z-30 flex flex-col gap-2.5 px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-2 pointer-events-none select-none"
      >
        {/* 1. Tepa boshqaruv qatori */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-[44px] pointer-events-none">
          <div className="flex justify-start">
            <LiquidCapsule
              as={m.button}
              type="button"
              config={HEADER_CAPSULE_CONFIG}
              radius={999}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.93 }}
              transition={springTransition}
              onClick={() => (editMode ? exitEditMode() : setEditMode(true))}
              className="lg-chats-pill relative h-10 sm:h-11 px-4 rounded-full flex items-center justify-center text-[13px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <span className="relative z-10 whitespace-nowrap drop-shadow-[0_1px_1px_rgba(255,255,255,0.4)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                {editMode ? t('common.cancel') : t('common.confirm')}
              </span>
            </LiquidCapsule>
          </div>

          <LiquidCapsule
            config={HEADER_CAPSULE_CONFIG}
            radius={999}
            className="lg-chats-title relative h-10 sm:h-11 px-5 rounded-full flex items-center justify-center"
          >
            <h1 className="relative z-10 text-[16.5px] sm:text-[17.5px] font-bold text-neutral-900 dark:text-white tracking-tight whitespace-nowrap drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
              {t('nav.chats')}
            </h1>
          </LiquidCapsule>

          <div className="flex justify-end">
            <AnimatePresence>
              {editMode && (
                <LiquidCapsule
                  as={m.button}
                  type="button"
                  config={HEADER_CAPSULE_CONFIG}
                  radius={999}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.93 }}
                  transition={springTransition}
                  onClick={handleSelectAll}
                  className="lg-chats-pill relative h-10 sm:h-11 px-4 rounded-full flex items-center justify-center text-[13px] font-semibold text-[var(--accent)] border-0 outline-none cursor-pointer"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <span className="relative z-10 whitespace-nowrap drop-shadow-[0_1px_1px_rgba(255,255,255,0.4)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                    {t('chats.all')}
                  </span>
                </LiquidCapsule>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* 2. Search Kapsulasi (ChatHeader qidiruv kapsulasi bilan bir xil Liquid) */}
        <LiquidCapsule
          config={HEADER_SEARCH_CONFIG}
          radius={999}
          className="lg-chat-search lg-chats-search-bar relative w-full shrink-0 h-12 sm:h-[52px] rounded-full flex items-center px-3.5 sm:px-4"
        >
          <div className="relative z-10 flex items-center gap-2.5 w-full h-full min-w-0">
            <Search size={19} strokeWidth={2.2} className="text-[var(--accent)] shrink-0 opacity-90" />
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && search) setSearch('');
              }}
              placeholder={t('chat.search_placeholder')}
              className="flex-1 min-w-0 h-full bg-transparent text-[16px] sm:text-[15.5px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-600/80 dark:placeholder:text-white/55 outline-none border-0"
            />
            <AnimatePresence>
              {search && (
                <m.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  whileTap={{ scale: 0.88 }}
                  onClick={() => {
                    setSearch('');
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

        {/* 3. Liquid Glass Kategoriyalar */}
        {!search && (
          <div className="pointer-events-auto -mx-3 px-3 py-1 -my-1 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden touch-pan-x whitespace-nowrap">
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <LiquidCapsule
                  key={cat.id}
                  as={m.button}
                  type="button"
                  config={CATEGORY_PILL_CONFIG}
                  radius={999}
                  whileTap={{ scale: 0.93 }}
                  transition={springTransition}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`relative h-9 px-4 rounded-full flex items-center justify-center shrink-0 border-0 outline-none cursor-pointer text-[13px] transition-colors ${
                    isActive
                      ? 'lg-chat-accent text-[var(--accent)] font-bold'
                      : 'lg-chats-pill text-neutral-900 dark:text-white/90 font-semibold'
                  }`}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <span
                    className={`relative z-10 whitespace-nowrap ${
                      isActive
                        ? 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]'
                        : 'drop-shadow-[0_1px_1px_rgba(255,255,255,0.45)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                    }`}
                  >
                    {t(cat.labelKey)}
                  </span>
                </LiquidCapsule>
              );
            })}
          </div>
        )}
      </header>

      {/* =================================================================
          CHATLAR RO'YXATI (Scroll qilganda suzuvchi shisha tagidan o'tadi)
          ================================================================= */}
      <div
        ref={listRef}
        onScroll={handleListScroll}
        style={{ paddingTop: `${headerHeight + 6}px` }}
        className="flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar px-3 pb-40"
      >
        {!isInitialized && !conversations.length ? (
          <div className="pt-8">
            <Loader text={t('common.loading')} />
          </div>
        ) : (
          <>
            {filtered.length > 0 && (
              <div className="space-y-1.5">
                {search && (
                  <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-white/45">
                    Mening chatlarim
                  </div>
                )}

                {displayedLocalChats.map((convo) => {
                  const isSelected = selected.has(convo.id);
                  const isActive = isDesktop && activeChatId === convo.id;

                  return (
                    <div
                      key={convo.id}
                      className={`lg-list-item rounded-[20px] ${
                        convo.isPinned ? 'lg-list-item-pinned' : ''
                      } ${isActive ? 'lg-list-item-active' : ''} ${
                        isSelected ? 'lg-list-item-selected' : ''
                      }`}
                    >
                      <ChatListItem
                        conversation={convo}
                        isEditMode={editMode}
                        isSelected={isSelected}
                        isActiveChat={isActive}
                        onToggleSelect={toggleSelect}
                        onOpen={() => handleOpenChat(convo)}
                      />

                      {convo.isPinned && !editMode && (
                        <span className="lg-chats-pin" aria-label="Mahkamlangan">
                          <Pin size={10} strokeWidth={2.5} className="rotate-45 fill-current" />
                        </span>
                      )}
                    </div>
                  );
                })}

                {filtered.length > localLimit && (
                  <LiquidCapsule
                    as={m.button}
                    type="button"
                    config={HEADER_CAPSULE_CONFIG}
                    radius={20}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setLocalLimit((prev) => prev + BATCH_SIZE)}
                    className="lg-chats-pill relative w-full py-3 my-2 rounded-[20px] text-[13.5px] font-semibold text-[var(--accent)] flex items-center justify-center gap-2 border-0 outline-none cursor-pointer"
                  >
                    <span className="relative z-10 flex items-center gap-2">
                      <span>Yana {Math.min(BATCH_SIZE, filtered.length - localLimit)} ta chatni ko'rsatish</span>
                      <ChevronDown size={15} />
                    </span>
                  </LiquidCapsule>
                )}
              </div>
            )}

            {search.trim() !== '' && (
              <div className="mt-4 space-y-1.5">
                <div className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:text-white/45 flex items-center justify-between">
                  <span>Global qidiruv</span>
                  {globalSearchLoading && (
                    <span className="text-[10.5px] text-[var(--accent)] font-semibold animate-pulse normal-case">
                      Qidirilmoqda...
                    </span>
                  )}
                </div>

                {displayedGlobalResults.length > 0 ? (
                  displayedGlobalResults.map((item) => (
                    <div
                      key={`${item.resultType}_${item.id}`}
                      onClick={() => handleOpenGlobalItem(item)}
                      className="lg-list-item flex items-center gap-3 p-3 rounded-[20px] cursor-pointer active:scale-[0.985]"
                    >
                      <div className="relative w-12 h-12 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 ring-1 ring-black/5 dark:ring-white/10 shrink-0 flex items-center justify-center">
                        {item.avatar_url ? (
                          <img src={item.avatar_url} alt={item.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[var(--accent)]/14 text-[var(--accent)] font-bold text-lg">
                            {item.title?.[0]?.toUpperCase() || '?'}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[15px] font-semibold text-neutral-900 dark:text-white truncate">
                            {item.title}
                          </h4>
                          <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-black/6 dark:bg-white/10 text-neutral-600 dark:text-white/65 capitalize shrink-0">
                            {item.resultType === 'user' ? 'Foydalanuvchi' : item.resultType}
                          </span>
                        </div>
                        <p className="text-[13px] text-neutral-600 dark:text-white/60 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  !globalSearchLoading && (
                    <div className="lg-list-item rounded-[20px] p-6 text-center text-neutral-500 dark:text-white/50 text-sm font-medium">
                      Global qidiruv bo'yicha hech narsa topilmadi
                    </div>
                  )
                )}

                {globalResults.length > globalLimit && (
                  <LiquidCapsule
                    as={m.button}
                    type="button"
                    config={HEADER_CAPSULE_CONFIG}
                    radius={18}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setGlobalLimit((prev) => prev + BATCH_SIZE)}
                    className="lg-chats-pill relative w-full py-2.5 my-2 rounded-[18px] text-[12.5px] font-semibold text-neutral-800 dark:text-white/85 flex items-center justify-center gap-1.5 border-0 outline-none cursor-pointer"
                  >
                    <span className="relative z-10 flex items-center gap-1.5">
                      <span>Yana ko'rsatish</span>
                      <ChevronDown size={14} />
                    </span>
                  </LiquidCapsule>
                )}
              </div>
            )}

            {filtered.length === 0 && !search && (
              <div className="flex flex-col items-center justify-center py-20 text-center text-neutral-500 dark:text-white/45">
                <Users size={42} className="mb-3 opacity-45" />
                <p className="text-sm font-medium">Bu kategoriyada chatlar mavjud emas</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* =================================================================
          YANGI CHAT (RUCHKA) LIQUID TUGMASI
          Scroll paytida silliq yo'qoladi, to'xtaganda qaytib paydo bo'ladi
          ================================================================= */}
      {!editMode && (
        <LiquidCapsule
          as={m.button}
          type="button"
          config={FAB_CIRCLE_CONFIG}
          radius={999}
          initial={false}
          animate={
            isScrolling
              ? { opacity: 0, scale: 0.65, y: 22 }
              : { opacity: 1, scale: 1, y: 0 }
          }
          whileHover={!isScrolling ? { scale: 1.07 } : undefined}
          whileTap={!isScrolling ? { scale: 0.91 } : undefined}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
          onClick={() => setSheetOpen(true)}
          aria-label="Yangi chat"
          aria-hidden={isScrolling}
          tabIndex={isScrolling ? -1 : 0}
          style={{
            pointerEvents: isScrolling ? 'none' : 'auto',
            WebkitTapHighlightColor: 'transparent',
          }}
          className="lg-chats-fab absolute bottom-[calc(env(safe-area-inset-bottom,0px)+180px)] sm:bottom-[120px] right-5 sm:right-7 z-30 w-14 h-14 rounded-full text-white flex items-center justify-center border-0 outline-none cursor-pointer"
        >
          <SquarePen size={23} strokeWidth={2.2} className="relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]" />
        </LiquidCapsule>
      )}

      {/* =================================================================
          EDIT MODE ACTION BAR (Real SVG refraksiya)
          ================================================================= */}
      <AnimatePresence>
        {editMode && selected.size > 0 && (
          <LiquidCapsule
            as={m.div}
            menu={true}
            config={ACTION_BAR_CONFIG}
            radius={28}
            initial={{ y: 72, opacity: 0, scale: 0.94 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 72, opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            className="lg-chats-bar absolute bottom-[calc(env(safe-area-inset-bottom,0px)+90px)] sm:bottom-24 left-3 right-3 max-w-md mx-auto z-40 rounded-[28px] px-2.5 py-2.5"
          >
            <div className="relative z-10 flex items-center justify-around gap-1">
              <m.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={handleMute}
                disabled={!selected.size || busy}
                className="min-w-[60px] py-1.5 px-2 rounded-[18px] flex flex-col items-center gap-1 text-neutral-800 dark:text-white/90 disabled:opacity-40 hover:bg-black/6 dark:hover:bg-white/10 hover:text-[var(--accent)] transition-colors bg-transparent border-0 cursor-pointer"
              >
                <VolumeX size={20} strokeWidth={2.2} />
                <span className="text-[10.5px] font-semibold truncate">{t('call.mic_muted')}</span>
              </m.button>

              <m.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={handlePin}
                disabled={!selected.size || busy}
                className="min-w-[60px] py-1.5 px-2 rounded-[18px] flex flex-col items-center gap-1 text-neutral-800 dark:text-white/90 disabled:opacity-40 hover:bg-black/6 dark:hover:bg-white/10 hover:text-[var(--accent)] transition-colors bg-transparent border-0 cursor-pointer"
              >
                <Pin size={20} strokeWidth={2.2} />
                <span className="text-[10.5px] font-semibold">Pin</span>
              </m.button>

              {allSelectedArePrivate && (
                <m.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={handleBlock}
                  disabled={!selected.size || busy}
                  className="min-w-[60px] py-1.5 px-2 rounded-[18px] flex flex-col items-center gap-1 text-amber-600 dark:text-amber-400 disabled:opacity-40 hover:bg-amber-500/12 transition-colors bg-transparent border-0 cursor-pointer"
                >
                  <Ban size={20} strokeWidth={2.2} />
                  <span className="text-[10.5px] font-semibold truncate">{t('profile.block')}</span>
                </m.button>
              )}

              {!hasJoraAiSelected && (
                <m.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={handleDelete}
                  disabled={!selected.size || busy}
                  className="min-w-[60px] py-1.5 px-2 rounded-[18px] flex flex-col items-center gap-1 text-red-600 dark:text-red-400 disabled:opacity-40 hover:bg-red-500/12 transition-colors bg-transparent border-0 cursor-pointer"
                >
                  <Trash2 size={20} strokeWidth={2.2} />
                  <span className="text-[10.5px] font-semibold whitespace-nowrap">
                    {t('common.delete')} {selected.size > 0 ? `(${selected.size})` : ''}
                  </span>
                </m.button>
              )}
            </div>
          </LiquidCapsule>
        )}
      </AnimatePresence>

      <NewChatSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  );
};

export default React.memo(ChatsListPage);