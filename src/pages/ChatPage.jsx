import React, { useEffect, useState, useCallback, useRef, useMemo, memo, lazy, Suspense } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';

import { supabase } from '../config/supabaseClient';
import { usePresence } from '../hooks/usePresence';
import { useMessages } from '../hooks/useMessages';
import { useMediaRecorder } from '../hooks/useMediaRecorder';
import { useMembership } from '../hooks/useMembership';
import { useIsDesktop } from '../hooks/useIsDesktop';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useLazyMount } from '../hooks/useLazyMount';

import { selectIsAuthenticated, selectIsInitialized, selectUser } from '../redux/authSlice';
import { setShouldScrollToBottom } from '../redux/chatSlice';
import { clearGroupUnread } from '../redux/groupSlice';
import { playReceiveSound, triggerHaptic, showToast } from '../utils/notificationManager';
import { scrollToMessageById } from '../utils/scrollToMessage';
import { applyLiquidGlass } from '../utils/liquidGlass';

import ChatHeader from '../components/chat/ChatHeader';
import MessageList from '../components/chat/MessageList';
import ChatInput from '../components/chat/ChatInput';
import PinnedMessageBar from '../components/chat/PinnedMessageBar';
import Loader from '../components/ui/Loader';

const GroupSidebar = lazy(() => import('../components/group/GroupSidebar'));
const VideoNoteModal = lazy(() => import('../components/ui/VideoNoteModal'));

// Tezkor kesh: chatlar orasida o'tganda qayta yuklashsiz darhol ochish uchun
const groupMemoryCache = new Map();

// Crystal-clear Liquid Glass konfiguratsiyalari (blur: 0 — xabarlar aniq sinib ko'rinadi)
const CHAT_INPUT_GLASS_CONFIG = {
  glassThickness: 84,
  bezelWidth: 26,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.4,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

const BIRTHDAY_GLASS_CONFIG = {
  glassThickness: 64,
  bezelWidth: 18,
  ior: 1.58,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.9,
  balancedSpecular: false,
};

const TYPING_GLASS_CONFIG = {
  glassThickness: 56,
  bezelWidth: 16,
  ior: 1.62,
  scaleRatio: 1.26,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.94,
  balancedSpecular: true,
};

// Qayta ishlatiluvchi overflow'siz Liquid Glass wrapper
const LiquidChatSurface = ({
  as: Component = 'div',
  config = CHAT_INPUT_GLASS_CONFIG,
  radius = 28,
  variant = 'default',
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

  const variantClass = variant === 'amber' ? 'lg-chat-surface--amber' : '';

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-surface ${variantClass} ${className}`}
    >
      <span className="lg-chat-surface-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-surface-glow" />
      </span>
      <span className="lg-chat-surface-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

const ChatPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { groupId: rawGroupId } = useParams();
  const [searchParams] = useSearchParams();
  const isNewChat = rawGroupId === 'new';
  const pendingUserId = isNewChat ? searchParams.get('userId') : null;
  const currentGroupId = isNewChat ? null : rawGroupId;

  const isAuth = useSelector(selectIsAuthenticated);
  const isInit = useSelector(selectIsInitialized);
  const currentUser = useSelector(selectUser);

  useMembership(currentGroupId, currentUser?.id);

  const { onlineCount, typingText, sendTyping, stopTyping } = usePresence(currentGroupId);

  const {
    messages = [],
    sendMessage,
    editMessage,
    fetchMoreMessages,
    deleteMessage,
    toggleReaction,
    togglePinMessage,
    markAsRead,
  } = useMessages(currentGroupId);

  const recorder = useMediaRecorder();

  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarEverOpened = useLazyMount(sidebarOpen);

  const [iBlockedHim, setIBlockedHim] = useState(false);
  const [heBlockedMe, setHeBlockedMe] = useState(false);
  const [birthdayDismissed, setBirthdayDismissed] = useState(false);

  const [viewportHeight, setViewportHeight] = useState('100dvh');

  const unreadCounterRef = useRef(0);

  // Viewport va iOS Safari klaviatura moslashuvi
  useEffect(() => {
    if (!isInit) return;

    document.body.style.position = 'fixed';
    document.body.style.top = '0';
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.bottom = '0';
    document.body.style.overflow = 'hidden';

    const preventZoom = (e) => {
      if (e.touches.length > 1) e.preventDefault();
    };

    let lastTouchEnd = 0;
    const preventDoubleTapZoom = (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300) e.preventDefault();
      lastTouchEnd = now;
    };

    document.addEventListener('touchstart', preventZoom, { passive: false });
    document.addEventListener('touchend', preventDoubleTapZoom, { passive: false });

    let lastHeight = window.innerHeight;
    let ticking = false;

    const handleResize = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          if (window.visualViewport) {
            const currentHeight = window.visualViewport.height;
            setViewportHeight(`${currentHeight}px`);
            if (currentHeight < lastHeight - 100) {
              dispatch(setShouldScrollToBottom(true));
              if ('clearAppBadge' in navigator) {
                navigator.clearAppBadge().catch(() => {});
                unreadCounterRef.current = 0;
              }
            }
            lastHeight = currentHeight;
            window.scrollTo(0, 0);
          } else {
            setViewportHeight(`${window.innerHeight}px`);
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    const targetViewport = window.visualViewport || window;
    targetViewport.addEventListener('resize', handleResize, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('scroll', handleResize, { passive: true });
    }

    handleResize();

    return () => {
      document.body.style.position = '';
      document.body.style.overflow = '';
      document.removeEventListener('touchstart', preventZoom);
      document.removeEventListener('touchend', preventDoubleTapZoom);
      targetViewport.removeEventListener('resize', handleResize);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('scroll', handleResize);
      }
    };
  }, [isInit, dispatch]);

  // Ekran aktiv bo'lganda Badge (o'qilmagan xabarlar belgisini) tozalash
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && 'clearAppBadge' in navigator) {
        navigator.clearAppBadge().catch(() => {});
        unreadCounterRef.current = 0;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    if (isInit && !isAuth) navigate('/login', { replace: true });
  }, [isAuth, isInit, navigate]);

  const buddy = useMemo(() => {
    const memberBuddy = members.find((member) => member.user_id !== currentUser?.id);
    if (memberBuddy) {
      const profileData = memberBuddy.profiles || {};
      return {
        id: memberBuddy.user_id || profileData.id,
        ...profileData,
      };
    }
    return group?.private_buddy || group?.buddy || null;
  }, [members, currentUser?.id, group]);

  const chatType = useMemo(() => {
    if (group?.type === 'joraai' || group?.chat_type === 'joraai' || group?.is_joraai || buddy?.username === 'joraai') return 'joraai';
    if (group?.type) return group.type;
    if (group?.chat_type) return group.chat_type;
    if (group?.is_channel) return 'channel';
    return 'group';
  }, [group, buddy]);

  const isJoraAI = useMemo(() => {
    return chatType === 'joraai' || group?.is_joraai || buddy?.username === 'joraai';
  }, [chatType, group?.is_joraai, buddy?.username]);

  const birthdayMembers = useMemo(() => {
    if (chatType !== 'group' || !members?.length) return [];
    const today = new Date();
    const tMonth = today.getMonth() + 1;
    const tDay = today.getDate();
    return members.filter((member) => {
      const dob = member.profiles?.dob || member.profiles?.date_of_birth;
      if (!dob) return false;
      const parts = String(dob).split('T')[0].split('-');
      if (parts.length === 3) {
        return Number(parts[1]) === tMonth && Number(parts[2]) === tDay;
      }
      const d = new Date(dob);
      return !isNaN(d.getTime()) && d.getMonth() + 1 === tMonth && d.getDate() === tDay;
    });
  }, [chatType, members]);

  const fetchGroupData = useCallback(async () => {
    if (!currentUser?.id) return;

    // Yangi chat (hali bazada ochilmagan — birinchi xabar yozilganda yaratiladi)
    if (isNewChat) {
      if (!pendingUserId) {
        navigate('/chats', { replace: true });
        return;
      }
      setIsLoading(true);
      try {
        const { data: targetProfile, error } = await supabase
          .from('profiles')
          .select('id, first_name, last_name, avatar_url, email, bio, username, is_online, last_seen')
          .eq('id', pendingUserId)
          .maybeSingle();

        if (error || !targetProfile) {
          navigate('/chats', { replace: true });
          return;
        }

        const isAi = targetProfile.username === 'joraai';
        setGroup({
          id: 'new',
          type: isAi ? 'joraai' : 'private',
          is_virtual: true,
          is_joraai: isAi,
          private_buddy: targetProfile,
        });
        setMembers([
          { user_id: currentUser.id, profiles: currentUser, role: 'member', status: 'active' },
          { user_id: targetProfile.id, profiles: targetProfile, role: 'member', status: 'active' },
        ]);
      } catch (err) {
        console.error('Yangi chat profilini yuklashda xato:', err);
        navigate('/chats', { replace: true });
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!currentGroupId) return;
    const cached = groupMemoryCache.get(currentGroupId);
    if (cached) {
      setGroup(cached.group);
      setMembers(cached.members);
      setIsLoading(false);
    } else {
      setIsLoading(true);
    }
    try {
      const [groupRes, membersRes] = await Promise.all([
        supabase.from('groups').select('*').eq('id', currentGroupId).maybeSingle(),
        supabase.from('group_members').select('*, profiles:user_id(id, first_name, last_name, avatar_url, email, bio, username, is_online, last_seen, dob)').eq('group_id', currentGroupId),
      ]);

      if (groupRes.error || !groupRes.data || membersRes.error) {
        navigate('/chats', { replace: true });
        return;
      }

      const groupData = groupRes.data;
      const membersData = membersRes.data || [];

      const isUserMember = membersData.some(
        (member) => member.user_id === currentUser.id && (member.status === 'active' || !member.status || member.status === 'owner' || member.status === 'admin')
      );

      const isPrivate =
        groupData.type === 'private' ||
        groupData.chat_type === 'private' ||
        groupData.is_private === true ||
        groupData.type === 'joraai' ||
        groupData.chat_type === 'joraai';

      const isPublic = groupData.is_public === true || groupData.type === 'public' || groupData.type === 'channel';

      if (!isUserMember && (isPrivate || !isPublic)) {
        showToast("Chat Topilmadi!", "error");
        navigate('/chats', { replace: true });
        return;
      }

      setGroup(groupData);
      setMembers(membersData);
      groupMemoryCache.set(currentGroupId, { group: groupData, members: membersData });

      const targetBuddyId = membersData.find((member) => member.user_id !== currentUser?.id)?.user_id || groupData?.private_buddy?.id;

      if (targetBuddyId) {
        const { data: blocks } = await supabase
          .from('blocked_users')
          .select('user_id, blocked_user_id')
          .or(`and(user_id.eq.${currentUser.id},blocked_user_id.eq.${targetBuddyId}),and(user_id.eq.${targetBuddyId},blocked_user_id.eq.${currentUser.id})`);

        setIBlockedHim(blocks?.some((b) => b.user_id === currentUser.id && b.blocked_user_id === targetBuddyId) || false);
        setHeBlockedMe(blocks?.some((b) => b.user_id === targetBuddyId && b.blocked_user_id === currentUser.id) || false);
      }
    } catch (err) {
      console.error('Fetch group data error:', err);
      navigate('/chats', { replace: true });
    } finally {
      setIsLoading(false);
    }
  }, [currentGroupId, currentUser?.id, navigate, isNewChat, pendingUserId]);

  // Realtime Broadcast Sync hamda barcha qurilmalar uchun hodisa tinglovchisi
  useEffect(() => {
    if (!isAuth) return undefined;

    fetchGroupData();
    if (isNewChat || !currentGroupId) return undefined;
    dispatch(clearGroupUnread(currentGroupId));

    const dataChannel = supabase
      .channel(`chatpage_data_sync_${currentGroupId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups', filter: `id=eq.${currentGroupId}` }, (payload) => {
        setGroup((prev) => (prev ? { ...prev, ...payload.new } : payload.new));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        setMembers((prev) => prev.map((member) => (member.user_id === payload.new.id ? { ...member, profiles: { ...member.profiles, ...payload.new } } : member)));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_users' }, fetchGroupData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${currentGroupId}` }, fetchGroupData)
      .subscribe();

    const notifyChannel = supabase
      .channel(`chatpage_notify_${currentGroupId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${currentGroupId}` }, (payload) => {
        const newMsg = payload.new;
        if (!currentUser?.id || newMsg.user_id === currentUser.id || newMsg.message_type === 'system') return;

        let notificationBody = newMsg.content;
        if (!notificationBody) {
          if (newMsg.message_type === 'image') notificationBody = '📷 Rasm';
          else if (newMsg.message_type === 'voice') notificationBody = '🎙 Ovozli xabar';
          else if (newMsg.message_type === 'video_note') notificationBody = '📹 Video xabar';
          else notificationBody = '📁 Fayl yuborildi';
        }

        const senderTitle = newMsg.sender_name || group?.name || 'Yangi xabar';

        // BARCHA QURILMALARDA BILDIRISHNOMA CHIQARISH LOGIKASI
        if ('serviceWorker' in navigator && Notification.permission === 'granted') {
          navigator.serviceWorker.ready.then((registration) => {
            registration.showNotification(senderTitle, {
              body: notificationBody,
              icon: '/icon-192.png',
              badge: '/icon-192.png',
              tag: `msg-${currentGroupId}`,
              renotify: true,
              data: { url: `/chat/${currentGroupId}` },
            }).catch(() => {});
          });
        }

        if (document.hidden) {
          if ('setAppBadge' in navigator) {
            unreadCounterRef.current += 1;
            navigator.setAppBadge(unreadCounterRef.current).catch(() => {});
          }
        } else {
          triggerHaptic('light');
          playReceiveSound();

          if ('clearAppBadge' in navigator) {
            navigator.clearAppBadge().catch(() => {});
            unreadCounterRef.current = 0;
          }
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(dataChannel);
      supabase.removeChannel(notifyChannel);
    };
  }, [isAuth, currentGroupId, isNewChat, fetchGroupData, dispatch, currentUser?.id, group?.name]);

  // XABAR YUBORISH VA PUSH NOTIFICATION CHAQIRISH
  const handleSendMessage = useCallback(async (payload) => {
    if (heBlockedMe && !isJoraAI) {
      showToast("Foydalanuvchi sizni bloklagan, xabar yuborib bo'lmaydi", "error");
      return { success: false };
    }
    if (iBlockedHim && !isJoraAI) {
      showToast("Avval foydalanuvchini blokdan chiqaring", "error");
      return { success: false };
    }

    try {
      if (payload.isEdit && payload.msgId) {
        await editMessage(payload.msgId, payload.content);
        return { success: true };
      }

      // Agar yangi chat bo'lsa, birinchi xabar yuborilayotganda bazada chat ochamiz
      if (isNewChat && pendingUserId) {
        let targetGroupId = null;

        // 1. RPC orqali mavjud yoki yangi private chatni topish/yaratish
        const { data: rpcGroupId, error: rpcErr } = await supabase.rpc('find_or_create_private_chat', {
          p_other_user_id: pendingUserId,
        });

        if (!rpcErr && rpcGroupId) {
          targetGroupId = rpcGroupId;
        } else {
          // Fallback: to'g'ridan-to'g'ri groups + group_members yaratish
          const { data: newGroup, error: gErr } = await supabase
            .from('groups')
            .insert({ type: 'private', name: isJoraAI ? 'Jora AI' : null })
            .select('id')
            .single();
          if (gErr) throw gErr;
          targetGroupId = newGroup.id;
          await supabase.from('group_members').insert([
            { group_id: targetGroupId, user_id: currentUser.id, role: 'member' },
            { group_id: targetGroupId, user_id: pendingUserId, role: 'member' },
          ]);
        }

        // Birinchi xabarni yuborish
        let fileUrl = null;
        if (payload.file) {
          const ext = payload.file.name?.split('.').pop() || 'bin';
          const path = `${targetGroupId}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
          const { error: upErr } = await supabase.storage.from('media').upload(path, payload.file);
          if (upErr) throw upErr;
          const { data: urlData } = supabase.storage.from('media').getPublicUrl(path);
          fileUrl = urlData?.publicUrl || null;
        }

        const msgType = payload.messageType || (payload.file ? 'file' : 'text');
        const { error: msgErr } = await supabase.from('messages').insert({
          group_id: targetGroupId,
          user_id: payload.user_id || currentUser.id,
          sender_id: payload.user_id || currentUser.id,
          content: payload.content || null,
          file_url: fileUrl,
          type: msgType,
          message_type: msgType,
          file_name: payload.file?.name || null,
          file_size: payload.file?.size || null,
          mime_type: payload.file?.type || null,
        });
        if (msgErr) throw msgErr;

        navigate(`/chat/${targetGroupId}`, { replace: true });
        return { success: true };
      }

      const result = await sendMessage({
        content: payload.content || null,
        file: payload.file,
        messageType: payload.messageType,
        extra: payload.extra,
        user_id: payload.user_id || currentUser?.id,
        onUploadProgress: payload.onUploadProgress,
      });

      dispatch(setShouldScrollToBottom(true));

      if ('clearAppBadge' in navigator) {
        navigator.clearAppBadge().catch(() => {});
      }

      // Xabar muvaffaqiyatli yuborilgach Edge Function orqali Push yuborish
      if (result && result.error == null && !isJoraAI) {
        let notificationText = payload.content;
        if (!notificationText) {
          if (payload.messageType === 'image') notificationText = '📷 Rasm';
          else if (payload.messageType === 'voice') notificationText = '🎙 Ovozli xabar';
          else if (payload.messageType === 'video_note') notificationText = '📹 Video xabar';
          else if (payload.messageType === 'file') notificationText = '📁 Fayl';
          else notificationText = 'Yangi xabar';
        }

        // Asinxron chaqiruv: foydalanuvchi interfeysi kutib qolmaydi
        supabase.functions.invoke('getstream-token', {
          body: {
            action: 'send-chat-notification',
            groupId: currentGroupId,
            messageText: notificationText,
          },
        }).catch((err) => console.error('Push bildirishnoma yuborishda xatolik:', err));
      }

      return result;
    } catch (err) {
      console.error("Xabar yuborishda xatolik:", err);
      return { success: false, error: err.message };
    }
  }, [sendMessage, editMessage, dispatch, currentUser, heBlockedMe, iBlockedHim, isJoraAI, currentGroupId, isNewChat, pendingUserId, navigate]);

  const handlePin = useCallback(async (messageId, shouldPin) => {
    await togglePinMessage(messageId, shouldPin);
  }, [togglePinMessage]);

  const handlePinnedClick = useCallback(
    async (msgOrId) => {
      const targetId = typeof msgOrId === 'string' ? msgOrId : msgOrId?.id;
      if (!targetId) return;
      if (document.getElementById(`msg-${targetId}`)) {
        scrollToMessageById(targetId);
        return;
      }
      // Xabar hali yuklanmagan bo'lsa, eski xabarlarni yuklab topamiz
      for (let attempt = 0; attempt < 4; attempt++) {
        await fetchMoreMessages?.();
        await new Promise((r) => setTimeout(r, 250));
        if (document.getElementById(`msg-${targetId}`)) {
          scrollToMessageById(targetId);
          return;
        }
      }
    },
    [fetchMoreMessages]
  );

  const handleStopVideoNote = useCallback(async () => {
    try {
      const result = await recorder.stopRecording();
      if (result?.file) {
        await handleSendMessage({ content: null, messageType: result.messageType, file: result.file, isEdit: false });
        triggerHaptic('success');
      }
    } catch (err) {
      console.error(err);
      recorder.cancelRecording();
    }
  }, [recorder, handleSendMessage]);

  const handleCancelVideoNote = useCallback(() => {
    recorder.cancelRecording();
    triggerHaptic('light');
  }, [recorder]);

  const displayGroup = useMemo(() => {
    if (!group) return null;
    const fullName = buddy ? `${buddy.first_name || ''} ${buddy.last_name || ''}`.trim() : '';

    return {
      ...group,
      private_buddy: buddy,
      buddy: buddy,
      is_joraai: isJoraAI,
      ...((chatType === 'private' || chatType === 'joraai') && buddy ? {
        name: group.name || fullName || buddy.username || (isJoraAI ? 'JoraAI Assistent' : 'Suhbatdosh'),
        avatar_url: group.avatar_url || buddy.avatar_url,
      } : {}),
    };
  }, [group, chatType, buddy, isJoraAI]);

  const isMember = useMemo(() => {
    if (chatType === 'private' || isJoraAI) {
      return members.some((member) => member.user_id === currentUser?.id);
    }
    return members.some((member) => member.user_id === currentUser?.id && (member.status === 'active' || !member.status || member.status === 'owner' || member.status === 'admin'));
  }, [members, currentUser?.id, chatType, isJoraAI]);

  const handleJoinGroup = useCallback(async () => {
    if (!currentUser?.id || !currentGroupId) return;

    try {
      const { data: existingMember, error: checkError } = await supabase
        .from('group_members')
        .select('id, status')
        .eq('group_id', currentGroupId)
        .eq('user_id', currentUser.id)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existingMember) {
        const { error: updateError } = await supabase
          .from('group_members')
          .update({ status: 'active', role: 'user' })
          .eq('id', existingMember.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from('group_members')
          .insert({
            group_id: currentGroupId,
            user_id: currentUser.id,
            role: 'user',
            status: 'active',
          });

        if (insertError) throw insertError;
      }

      showToast("Suhbatga muvaffaqiyatli qo'shildingiz", "success");
      triggerHaptic('success');
      await fetchGroupData();
    } catch (err) {
      console.error("Qo'shilishda xatolik:", err);
      showToast(err.message || "Qo'shilishda xatolik yuz berdi", "error");
    }
  }, [currentUser?.id, currentGroupId, fetchGroupData]);

  const handleUnblock = useCallback(async () => {
    if (!buddy?.id || !currentUser?.id) return;
    try {
      const { error } = await supabase
        .from('blocked_users')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('blocked_user_id', buddy.id);

      if (error) throw error;
      showToast("Foydalanuvchi blokdan chiqarildi", "success");
      fetchGroupData();
    } catch (err) {
      showToast("Xatolik yuz berdi", "error");
    }
  }, [buddy?.id, currentUser?.id, fetchGroupData]);

  const handleOpenSidebar = useCallback(() => setSidebarOpen(true), []);
  const handleBackToChats = useCallback(() => navigate('/chats'), [navigate]);
  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const isDesktop = useIsDesktop();
  useDocumentTitle(displayGroup?.name || null);

  if (!isInit) return <Loader fullScreen />;
  if (!isAuth) return null;
  if (isLoading || !group) return <Loader fullScreen text="Suhbat yuklanmoqda..." />;

  return (
    /* MUHIM: transform-gpu / translate-z-0 / backface-hidden olib tashlandi —
       aks holda ichki Liquid Glass SVG refraksiyalari orqadagi xabarlarni o'qiy olmaydi */
    <div
      className={`${isDesktop ? 'relative' : 'absolute top-0 left-0'} w-full flex flex-col bg-slate-100 dark:bg-[#09090b] overflow-hidden select-none transition-colors duration-300`}
      style={{
        height: isDesktop ? '100%' : viewportHeight,
        overscrollBehavior: 'none',
        WebkitTapHighlightColor: 'transparent',
        touchAction: 'manipulation',
      }}
    >
      <div className="relative flex-1 min-h-0 w-full">
        {/* 1. MESSAGES LIST — BUTUN EKRAN (inset-0):
            Xabarlar header, pinned bar va input ortidan o'tib, real refraksiya beradi */}
        <div className="absolute inset-0 z-10 flex flex-col min-h-0 w-full overscroll-y-contain">
          <MessageList
            onLoadMore={fetchMoreMessages}
            onDelete={deleteMessage}
            onReact={toggleReaction}
            onPin={handlePin}
            onMarkAsRead={markAsRead}
            members={members}
            group={displayGroup}
          />
        </div>

        {/* 2. TYPING INDICATOR — SUYUQ SHISHA TOMCHI */}
        <AnimatePresence>
          {typingText && !heBlockedMe && (
            <m.div
              initial={{ opacity: 0, scale: 0.85, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 8, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', stiffness: 450, damping: 28 }}
              style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
              className="absolute left-4 z-20 flex flex-col items-start pointer-events-none"
            >
              <LiquidChatSurface
                config={TYPING_GLASS_CONFIG}
                radius={999}
                className="rounded-full px-4 py-2.5 flex items-center gap-1.5"
              >
                <div className="relative z-10 flex items-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <m.div
                      key={i}
                      animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                      transition={{ duration: 1, repeat: Infinity, delay: i * 0.18 }}
                      className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
                    />
                  ))}
                </div>
              </LiquidChatSurface>
              <span className="text-[10.5px] text-neutral-600 dark:text-white/70 font-semibold mt-1 ml-2 tracking-wide drop-shadow-[0_1px_1px_rgba(255,255,255,0.4)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                {typingText.replace('yozmoqda...', '...')}
              </span>
            </m.div>
          )}
        </AnimatePresence>

        {/* 3. PINNED MESSAGES & GROUP BIRTHDAY BANNER — SUZUVCHI SHAFFOF QATLAM */}
        <div
          className="absolute left-0 right-0 z-30 flex flex-col gap-1.5 pointer-events-none"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 68px)' }}
        >
          <div className="pointer-events-auto">
            <PinnedMessageBar
              groupId={currentGroupId}
              canUnpin={group?.allow_pinning !== false}
              onScrollToMessage={handlePinnedClick}
              onUnpin={(id) => handlePin(id, false)}
            />
          </div>

          <AnimatePresence>
            {chatType === 'group' && birthdayMembers.length > 0 && !birthdayDismissed && (
              <LiquidChatSurface
                as={m.div}
                config={BIRTHDAY_GLASS_CONFIG}
                radius={18}
                variant="amber"
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="pointer-events-auto mx-3 px-3.5 py-2 rounded-[18px] flex items-center justify-between gap-2"
              >
                <div className="relative z-10 flex items-center gap-1.5 min-w-0 text-xs sm:text-sm font-medium text-neutral-900 dark:text-white overflow-x-auto no-scrollbar">
                  <span className="shrink-0">🎂 Bugun</span>
                  {birthdayMembers.map((member, idx) => {
                    const name = `${member.profiles?.first_name || ''} ${member.profiles?.last_name || ''}`.trim() || member.profiles?.username || 'User';
                    return (
                      <React.Fragment key={member.user_id || idx}>
                        {idx > 0 && <span className="opacity-50">,</span>}
                        <button
                          type="button"
                          onClick={() => navigate(`/profile/${member.user_id}`)}
                          className="font-semibold text-[var(--accent)] hover:underline shrink-0 bg-transparent border-0 cursor-pointer"
                        >
                          {name}
                        </button>
                      </React.Fragment>
                    );
                  })}
                  <span className="shrink-0">tug'ilgan kuni</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBirthdayDismissed(true)}
                  className="relative z-10 text-xs text-neutral-600 dark:text-white/65 hover:text-neutral-900 dark:hover:text-white shrink-0 px-1.5 bg-transparent border-0 cursor-pointer"
                >
                  ✕
                </button>
              </LiquidChatSurface>
            )}
          </AnimatePresence>
        </div>

        {/* 4. CHAT HEADER — ORQASIDAGI HAMMA PARDA, BLUR, BORDER VA SHADOW OLIB TASHLANDI */}
        <div
          className="absolute left-0 right-0 z-[45] pointer-events-none"
          style={{ top: 'env(safe-area-inset-top, 0px)' }}
        >
          <ChatHeader
            group={displayGroup || { name: 'Yuklanmoqda...' }}
            buddy={buddy}
            onlineCount={onlineCount}
            totalMembers={members.length}
            typingText={typingText}
            onOpenSidebar={handleOpenSidebar}
            onBack={handleBackToChats}
            isDesktop={isDesktop}
          />
        </div>

        {/* 5. INPUT CONTAINER — HAR BIR TUGMA VA INPUT ALOHIDA SUZUVCHI LIQUID GLASS */}
        <div
          className="absolute bottom-0 left-0 right-0 z-40 pointer-events-none px-2.5 sm:px-3 pt-1"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}
        >
          <div className="relative z-10 w-full pointer-events-none">
            <ChatInput
              onSend={handleSendMessage}
              groupSettings={displayGroup}
              buddy={buddy}
              onTyping={sendTyping}
              onStopTyping={stopTyping}
              recorder={recorder}
              groupId={currentGroupId}
              chatType={chatType}
              isJoraAI={isJoraAI}
              isBlocked={iBlockedHim}
              isBlockedByBuddy={heBlockedMe}
              isMember={isMember}
              onJoin={handleJoinGroup}
              onUnblock={handleUnblock}
            />
          </div>
        </div>
      </div>

      <AnimatePresence>
        {recorder.isRecording && recorder.recordingType === 'video' && (
          <Suspense fallback={null}>
            <VideoNoteModal
              stream={recorder.stream}
              isRecording={recorder.isRecording}
              duration={recorder.duration}
              onFlip={recorder.flipCamera}
              onStop={handleStopVideoNote}
              onCancel={handleCancelVideoNote}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {sidebarEverOpened && (
        <Suspense fallback={null}>
          <GroupSidebar
            isOpen={sidebarOpen}
            onClose={handleCloseSidebar}
            group={displayGroup}
            buddy={buddy}
            members={members}
            onlineCount={onlineCount}
          />
        </Suspense>
      )}
    </div>
  );
};

export default memo(ChatPage);