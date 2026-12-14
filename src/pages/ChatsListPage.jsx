import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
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
import ChatListItem from '../components/chat/ChatListItem';
import NewChatSheet from '../components/chat/NewChatSheet';
import Loader from '../components/ui/Loader';

const CATEGORIES = [
  { id: 'all', label: 'Barchasi' },
  { id: 'private', label: 'Shaxsiy' },
  { id: 'group', label: 'Guruhlar' },
  { id: 'channel', label: 'Kanallar' },
  { id: 'unread', label: "O'qilmagan" },
];

const BATCH_SIZE = 15;

const ChatsListPage = () => {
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

  // Pagination va Global Qidiruv
  const [localLimit, setLocalLimit] = useState(BATCH_SIZE);
  const [globalLimit, setGlobalLimit] = useState(BATCH_SIZE);
  const [globalResults, setGlobalResults] = useState([]);
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);

  const profileCacheRef = useRef(new Map());

  // 1. Redux Dastlabki Metadatalarini Background'da Yuklash
  useEffect(() => {
    if (currentUser?.id && !isInitialized) {
      dispatch(fetchInitialChatMetaData(currentUser.id));
    }
  }, [currentUser?.id, isInitialized, dispatch]);

  // Qidiruv yoki Kategoriya o'zgarganda limitni qayta tiklash
  useEffect(() => {
    setLocalLimit(BATCH_SIZE);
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
        const pinned = data.filter((m) => m.is_pinned).map((m) => m.group_id);
        const muted = data.filter((m) => m.is_muted).map((m) => m.group_id);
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members', filter: `user_id=eq.${currentUser.id}` }, () => {
        refreshMemberStates();
        refetch();
      })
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
    let hasJoraAiConvo = false;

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
        if (isJoraAi) hasJoraAiConvo = true;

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

    if (!hasJoraAiConvo && joraAiProfile) {
      const syntheticJoraAiId = `joraai_${joraAiProfile.id}`;
      const isPinned = pinned.has(syntheticJoraAiId);
      const isMuted = muted.has(syntheticJoraAiId);

      list.push({
        id: syntheticJoraAiId,
        isSyntheticJoraAi: true,
        isJoraAi: true,
        type: 'private',
        name: `${joraAiProfile.first_name || 'Jora'} ${joraAiProfile.last_name || 'AI'}`.trim(),
        displayName: `${joraAiProfile.first_name || 'Jora'} ${joraAiProfile.last_name || 'AI'}`.trim(),
        unread_count: 0,
        isPinned,
        isMuted,
        last_message: {
          content: 'AI Yordamchi har doim xizmatingizda',
          created_at: new Date().toISOString(),
        },
        private_buddy: {
          id: joraAiProfile.id,
          user_id: joraAiProfile.id,
          username: 'joraai',
          first_name: joraAiProfile.first_name || 'Jora',
          last_name: joraAiProfile.last_name || 'AI',
          avatar_url: joraAiProfile.avatar_url,
          is_online: true,
        },
      });
    }

    const q = search.trim().toLowerCase();
    const filteredList = list.filter((c) => {
      // Bo'sh shaxsiy chatlarni (hali xabar yozilmagan) ro'yxatda ko'rsatmaymiz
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

        // Xabar yozilmaguncha bazada yangi chat ochilmaydi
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
    <div className="flex-1 flex flex-col min-h-0 bg-neutral-50 dark:bg-black transition-colors duration-300 relative px-3 pt-[calc(env(safe-area-inset-top)+8px)]">
      
      {/* LIQUID CONTROLS HEADER (ALOHIDA LIQUID TUGMALAR VA CHAT SHARLARI) */}
      <div className="flex items-center justify-between h-12 mb-3 px-1 shrink-0">
        {/* Tahrirlash Tugmasi (Liquid Capsule Style) */}
        <button
          onClick={() => (editMode ? exitEditMode() : setEditMode(true))}
          className="px-4 py-1.5 rounded-full text-[13px] font-medium text-[var(--accent)] bg-white/70 dark:bg-neutral-900/70 backdrop-blur-xl border border-neutral-200/60 dark:border-white/10 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/80 transition-all shadow-sm active:scale-95 select-none"
        >
          {editMode ? 'Bekor qilish' : 'Tahrirlash'}
        </button>

        {/* Chatlar Yozuvi (Card ichida emas, ozod va toza) */}
        <h1 className="text-[18px] font-bold text-neutral-900 dark:text-white tracking-wide">
          Chatlar
        </h1>

        {/* Barchasi / Hamma Tugmasi (Liquid Capsule Style) */}
        <div className="min-w-[80px] flex justify-end">
          {editMode && (
            <button
              onClick={handleSelectAll}
              className="px-3.5 py-1.5 rounded-full text-[13px] font-medium text-[var(--accent)] bg-white/70 dark:bg-neutral-900/70 backdrop-blur-xl border border-neutral-200/60 dark:border-white/10 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/80 transition-all shadow-sm active:scale-95 select-none"
            >
              {selected.size === filtered.length ? 'Hamma' : 'Barchasi'}
            </button>
          )}
        </div>
      </div>

      {/* SEARCH INPUT (Sleek Modern Input) */}
      <div className="flex items-center gap-3 bg-neutral-200/50 dark:bg-neutral-900/60 backdrop-blur-xl border border-neutral-300/40 dark:border-white/10 rounded-2xl px-4 h-11 mb-3 shrink-0 focus-within:border-[var(--accent)]/60 focus-within:ring-2 focus-within:ring-[var(--accent)]/20 transition-all">
        <Search size={18} className="text-neutral-400 shrink-0" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Chatlarni qidirish..."
          className="flex-1 bg-transparent outline-none text-[14px] text-neutral-900 dark:text-white placeholder:text-neutral-400"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            className="p-1 rounded-full bg-neutral-300/60 dark:bg-neutral-800 text-neutral-500 hover:text-neutral-800 dark:hover:text-white transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* CATEGORIES (Liquid Pill Badges) */}
      {!search && (
        <div className="w-full mb-3 shrink-0 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden touch-pan-x whitespace-nowrap">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-all shrink-0 select-none backdrop-blur-xl border ${
                  isActive
                    ? 'bg-[var(--accent)] text-white border-[var(--accent)] font-semibold shadow-sm'
                    : 'bg-white/60 dark:bg-neutral-900/60 text-neutral-600 dark:text-neutral-300 border-neutral-200/50 dark:border-white/10 hover:bg-neutral-200/50 dark:hover:bg-neutral-800/60'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      )}

      {/* CHATS LIST (Oddiy barqaror background va silliq ishlash) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar pb-36 px-0.5">
        {!isInitialized && !conversations.length ? (
          <Loader text="Yuklanmoqda..." />
        ) : (
          <>
            {filtered.length > 0 && (
              <div className="space-y-1">
                {search && (
                  <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Mening chatlarim
                  </div>
                )}
                {displayedLocalChats.map((convo) => (
                  <div
                    key={convo.id}
                    className="relative rounded-2xl transition-colors hover:bg-neutral-200/40 dark:hover:bg-neutral-900/40"
                  >
                    <ChatListItem
                      conversation={convo}
                      isEditMode={editMode}
                      isSelected={selected.has(convo.id)}
                      isActiveChat={isDesktop && activeChatId === convo.id}
                      onToggleSelect={toggleSelect}
                      onOpen={() => handleOpenChat(convo)}
                    />
                    {convo.isPinned && !editMode && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--accent)]">
                        <Pin size={14} className="rotate-45 fill-current" />
                      </div>
                    )}
                  </div>
                ))}

                {filtered.length > localLimit && (
                  <button
                    onClick={() => setLocalLimit((prev) => prev + BATCH_SIZE)}
                    className="w-full py-3 my-2 bg-white/60 dark:bg-neutral-900/50 backdrop-blur-xl border border-neutral-200/60 dark:border-white/10 rounded-2xl text-[13px] font-semibold text-[var(--accent)] hover:bg-white/80 dark:hover:bg-neutral-800/70 shadow-sm transition-all flex items-center justify-center gap-2"
                  >
                    <span>Yana {Math.min(BATCH_SIZE, filtered.length - localLimit)} ta chatni ko'rsatish</span>
                    <ChevronDown size={15} />
                  </button>
                )}
              </div>
            )}

            {search.trim() !== '' && (
              <div className="mt-4 space-y-1">
                <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-neutral-400 flex items-center justify-between">
                  <span>Global qidiruv</span>
                  {globalSearchLoading && (
                    <span className="text-[10px] text-[var(--accent)] font-normal animate-pulse">
                      Qidirilmoqda...
                    </span>
                  )}
                </div>

                {displayedGlobalResults.length > 0 ? (
                  displayedGlobalResults.map((item) => (
                    <div
                      key={`${item.resultType}_${item.id}`}
                      onClick={() => handleOpenGlobalItem(item)}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-white/40 dark:bg-neutral-900/40 hover:bg-white/80 dark:hover:bg-neutral-800/60 border border-neutral-200/40 dark:border-white/5 cursor-pointer transition-all active:scale-[0.99]"
                    >
                      <div className="relative w-12 h-12 rounded-full overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0 flex items-center justify-center">
                        {item.avatar_url ? (
                          <img src={item.avatar_url} alt={item.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[var(--accent)]/10 text-[var(--accent)] font-bold text-lg">
                            {item.title?.[0]?.toUpperCase() || '?'}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[15px] font-semibold text-neutral-900 dark:text-white truncate">
                            {item.title}
                          </h4>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-200/60 dark:bg-neutral-800 text-neutral-500 capitalize">
                            {item.resultType === 'user' ? 'Foydalanuvchi' : item.resultType}
                          </span>
                        </div>
                        <p className="text-[13px] text-neutral-500 dark:text-neutral-400 truncate">
                          {item.subtitle}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  !globalSearchLoading && (
                    <div className="p-6 text-center text-neutral-400 text-sm">
                      Global qidiruv bo'yicha hech narsa topilmadi
                    </div>
                  )
                )}

                {globalResults.length > globalLimit && (
                  <button
                    onClick={() => setGlobalLimit((prev) => prev + BATCH_SIZE)}
                    className="w-full py-2.5 my-2 bg-neutral-200/50 dark:bg-neutral-800/50 rounded-xl text-[12px] font-semibold text-neutral-600 dark:text-neutral-300 flex items-center justify-center gap-1"
                  >
                    <span>Yana ko'rsatish</span>
                    <ChevronDown size={14} />
                  </button>
                )}
              </div>
            )}

            {filtered.length === 0 && !search && (
              <div className="flex flex-col items-center justify-center py-20 text-center text-neutral-400">
                <Users size={40} className="mb-3 opacity-40" />
                <p className="text-sm font-medium">Bu kategoriyada chatlar mavjud emas</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* FAB TUGMASI */}
      {!editMode && (
        <button
          onClick={() => setSheetOpen(true)}
          className="absolute bottom-[calc(env(safe-area-inset-bottom)+180px)] sm:bottom-30 right-7 z-30 w-14 h-14 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-lg shadow-[var(--accent)]/30 active:scale-90 transition-transform"
        >
          <SquarePen size={24} />
        </button>
      )}

      {/* ACTION BAR (EDIT MODE) */}
      <AnimatePresence>
        {editMode && selected.size > 0 && (
          <m.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 350, damping: 25 }}
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+90px)] sm:bottom-30 left-4 right-4 z-40 bg-white/90 dark:bg-neutral-900/90 backdrop-blur-2xl border border-neutral-200/80 dark:border-white/10 rounded-2xl p-3 shadow-xl flex items-center justify-around"
          >
            <button
              onClick={handleMute}
              disabled={!selected.size || busy}
              className="flex flex-col items-center gap-1 text-neutral-600 dark:text-neutral-300 disabled:opacity-40 hover:text-[var(--accent)] transition-colors"
            >
              <VolumeX size={20} />
              <span className="text-[10px] font-medium">Ovozsiz</span>
            </button>

            <button
              onClick={handlePin}
              disabled={!selected.size || busy}
              className="flex flex-col items-center gap-1 text-neutral-600 dark:text-neutral-300 disabled:opacity-40 hover:text-[var(--accent)] transition-colors"
            >
              <Pin size={20} />
              <span className="text-[10px] font-medium">Mahkamlash</span>
            </button>

            {allSelectedArePrivate && (
              <button
                onClick={handleBlock}
                disabled={!selected.size || busy}
                className="flex flex-col items-center gap-1 text-amber-500 disabled:opacity-40 hover:opacity-80 transition-opacity"
              >
                <Ban size={20} />
                <span className="text-[10px] font-medium">Bloklash</span>
              </button>
            )}

            {!hasJoraAiSelected && (
              <button
                onClick={handleDelete}
                disabled={!selected.size || busy}
                className="flex flex-col items-center gap-1 text-red-500 disabled:opacity-40 hover:opacity-80 transition-opacity"
              >
                <Trash2 size={20} />
                <span className="text-[10px] font-medium">
                  O'chirish {selected.size > 0 ? `(${selected.size})` : ''}
                </span>
              </button>
            )}
          </m.div>
        )}
      </AnimatePresence>

      <NewChatSheet isOpen={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  );
};

export default React.memo(ChatsListPage);
