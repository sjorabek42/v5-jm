
import React, { useEffect, useRef, useCallback, useState, useMemo, memo, useLayoutEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { isToday, isYesterday, format, isSameDay } from 'date-fns';
import { uz } from 'date-fns/locale';
import { m, AnimatePresence } from 'framer-motion';
import { 
  ArrowDown, MessageSquareOff, Loader2, Clock, Reply, Ban, 
  Copy, Check, Download, ExternalLink, Bot 
} from 'lucide-react';
import { scrollToMessageById } from '../../utils/scrollToMessage';
import ContactProfileModal from '../contacts/ContactProfileModal';
import { selectUser } from '../../redux/authSlice';
import {
  selectMessages,
  selectIsLoading,
  selectIsLoadingMore,
  selectHasMoreMessages,
  selectShouldScrollToBottom,
  setShouldScrollToBottom,
  selectSearchQuery,
  selectNewMessagesCount,
  incrementNewMessages,
  resetNewMessages,
  setReplyTo
} from '../../redux/chatSlice';

import { supabase } from '../../config/supabaseClient';

import TextBubble from './bubbles/TextBubble';
import AudioBubble from './bubbles/AudioBubble';
import VoiceNoteBubble from './bubbles/VoiceNoteBubble';
import VideoBubble from './bubbles/VideoBubble';
import VideoNoteBubble from './bubbles/VideoNoteBubble';
import FileBubble from './bubbles/FileBubble';
import ImageBubble from './bubbles/ImageBubble';
import LocationBubble from './bubbles/LocationBubble';
import PollBubble from './bubbles/PollBubble';
import StickerBubble from './bubbles/StickerBubble';
import GifBubble from './bubbles/GifBubble';
import BirthdayVideoBubble from './bubbles/BirthdayVideoBubble';
import GameInviteBubble from './bubbles/GameInviteBubble';
import SystemMessage from './SystemMessage';

// ==========================================
// KOD BLOKI KOMPONENTI (Nusxalash tugmasi bilan)
// ==========================================
const CodeBlock = memo(({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [code]);

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-neutral-700/50 bg-[#1e1e1e] text-neutral-200 text-xs font-mono shadow-md select-text">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#252526] border-b border-neutral-700/40 text-neutral-400 select-none">
        <span className="font-semibold text-[11px] uppercase tracking-wider">{language || 'code'}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-white/10 text-neutral-300 transition-colors active:scale-95"
          title="Nusxalash"
        >
          {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          <span className="text-[11px] font-sans">{copied ? "Nusxalandi!" : "Nusxalash"}</span>
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono custom-scrollbar">
        <code>{code}</code>
      </pre>
    </div>
  );
});
CodeBlock.displayName = 'CodeBlock';

// ==========================================
// RICH MEDIA VA KODLASH FORMATER
// ==========================================
const FormattedAiContent = memo(({ content = '' }) => {
  const parts = useMemo(() => {
    if (!content) return [];
    const codeRegex = /```(\w+)?\n([\s\S]*?)```/g;
    const result = [];
    let lastIndex = 0;
    let match;

    while ((match = codeRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        result.push({ type: 'text', data: content.substring(lastIndex, match.index) });
      }
      result.push({
        type: 'code',
        language: match[1] || 'text',
        data: match[2].trim()
      });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      result.push({ type: 'text', data: content.substring(lastIndex) });
    }

    return result;
  }, [content]);

  const renderTextWithMedia = useCallback((text) => {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const textParts = text.split(urlRegex);

    return textParts.map((part, idx) => {
      if (urlRegex.test(part)) {
        const isImage = /\.(jpg|jpeg|png|webp|gif)($|\?)/i.test(part);
        if (isImage) {
          return (
            <div key={idx} className="my-2 group relative inline-block max-w-full rounded-xl overflow-hidden border border-neutral-200 dark:border-white/10 shadow-sm">
              <img src={part} alt="AI Media" className="max-h-60 object-cover rounded-xl w-full" loading="lazy" />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <a
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/40 transition"
                  title="Yuklab olish"
                >
                  <Download size={16} />
                </a>
                <a
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/40 transition"
                  title="Ochish"
                >
                  <ExternalLink size={16} />
                </a>
              </div>
            </div>
          );
        }
        return (
          <a key={idx} href={part} target="_blank" rel="noreferrer" className="text-blue-500 underline break-all hover:text-blue-600">
            {part}
          </a>
        );
      }
      return part;
    });
  }, []);

  return (
    <div className="space-y-1">
      {parts.map((p, index) => {
        if (p.type === 'code') {
          return <CodeBlock key={index} language={p.language} code={p.data} />;
        }
        return <span key={index} className="whitespace-pre-wrap">{renderTextWithMedia(p.data)}</span>;
      })}
    </div>
  );
});
FormattedAiContent.displayName = 'FormattedAiContent';

// ==========================================
// TYPEWRITER (KLAVIATURA CHIQARISH EFFEKTI)
// ==========================================
const TypewriterText = memo(({ text = '', speed = 12, onComplete }) => {
  const [displayedText, setDisplayedText] = useState('');
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    let index = 0;
    setDisplayedText('');
    setIsDone(false);

    if (!text) {
      setIsDone(true);
      if (onComplete) onComplete();
      return;
    }

    const timer = setInterval(() => {
      if (index < text.length) {
        setDisplayedText((prev) => prev + text.charAt(index));
        index++;
      } else {
        clearInterval(timer);
        setIsDone(true);
        if (onComplete) onComplete();
      }
    }, speed);

    return () => clearInterval(timer);
  }, [text, speed, onComplete]);

  return (
    <div className="whitespace-pre-wrap">
      <FormattedAiContent content={displayedText} />
      {!isDone && (
        <span className="inline-block w-1.5 h-4 ml-1 bg-emerald-500 animate-pulse align-middle rounded-full" />
      )}
    </div>
  );
});
TypewriterText.displayName = 'TypewriterText';

// ==========================================
// JORA AI "YOZMOQDA..." INDIKATORI
// ==========================================
const AiTypingIndicator = memo(() => (
  <m.div
    initial={{ opacity: 0, y: 10, scale: 0.95 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: 10, scale: 0.95 }}
    className="flex items-center gap-2 mb-3.5 ml-1 select-none"
  >
    <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white shadow-md">
      <Bot size={15} />
    </div>
    <div className="px-3.5 py-2 rounded-2xl bg-neutral-100 dark:bg-white/10 text-neutral-600 dark:text-neutral-300 text-xs flex items-center gap-2 shadow-sm border border-neutral-200/50 dark:border-white/5 backdrop-blur-md">
      <span className="font-medium flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
        <Bot size={13} className="animate-pulse" /> Jora AI yozmoqda
      </span>
      <div className="flex items-center gap-1 ml-1">
        <m.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0 }} className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
        <m.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
        <m.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
      </div>
    </div>
  </m.div>
));
AiTypingIndicator.displayName = 'AiTypingIndicator';

const DateDivider = memo(({ date }) => {
  const label = useMemo(() => {
    const d = new Date(date);
    return isToday(d) ? 'Bugun' : isYesterday(d) ? 'Kecha' : format(d, "d MMMM, yyyy", { locale: uz });
  }, [date]);

  return (
    <div className="flex flex-col items-center justify-center py-3 my-1 select-none w-full clear-both">
      <span className="text-[11px] font-semibold text-neutral-500 dark:text-white/40 uppercase tracking-widest bg-neutral-100 dark:bg-white/5 px-3 py-0.5 rounded-full backdrop-blur-md">
        {label}
      </span>
    </div>
  );
});
DateDivider.displayName = 'DateDivider';

const UnreadDivider = memo(() => (
  <div className="flex items-center gap-2 py-2 my-1 select-none w-full clear-both px-2">
    <div className="flex-1 h-px bg-red-400/30" />
    <span className="text-[10.5px] font-bold text-red-400 uppercase tracking-widest">Yangi xabarlar</span>
    <div className="flex-1 h-px bg-red-400/30" />
  </div>
));
UnreadDivider.displayName = 'UnreadDivider';

const BUBBLE_COMPONENTS = {
  text: TextBubble,
  link: TextBubble,
  audio: AudioBubble,
  voice_note: VoiceNoteBubble,
  video: VideoBubble,
  video_note: VideoNoteBubble,
  file: FileBubble,
  image: ImageBubble,
  location: LocationBubble,
  poll: PollBubble,
  sticker: StickerBubble,
  gif: GifBubble,
  birthday: BirthdayVideoBubble,
  game_invite: GameInviteBubble,
};

// Scroll pozitsiyasini chat bo'yicha eslab qolish
const scrollMemoryMap = new Map();

const MessageList = ({
  onLoadMore,
  onDelete,
  onReact,
  onPin,
  members = [],
  onMarkAsRead,
  group,
  isAiTyping = false,
  onMentionClick: externalMentionClick
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const currentUser = useSelector(selectUser);
  const messages = useSelector(selectMessages);
  const isLoading = useSelector(selectIsLoading);
  const isLoadingMore = useSelector(selectIsLoadingMore);
  const hasMoreMessages = useSelector(selectHasMoreMessages);
  const shouldScrollToBottom = useSelector(selectShouldScrollToBottom);
  const newMessagesCount = useSelector(selectNewMessagesCount);
  const searchQuery = useSelector(selectSearchQuery);

  const [selectedUser, setSelectedUser] = useState(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [swipedMessageId, setSwipedMessageId] = useState(null);
  const [unreadDividerId, setUnreadDividerId] = useState(null);
  const [isMentionSearching, setIsMentionSearching] = useState(false);
  const [targetScrollId, setTargetScrollId] = useState(null);

  const [contactsMap, setContactsMap] = useState({});
  const [blockedSet, setBlockedSet] = useState(() => new Set());

  const listRef = useRef(null);
  const bottomRef = useRef(null);
  const prevScrollHeightRef = useRef(0);
  const isUserScrollingRef = useRef(false);
  const isInitialMount = useRef(true);
  const lastSeenLastMessageIdRef = useRef(null);

  // Contacts va Blocked userlar keshini fonda bir marta yuklash
  useEffect(() => {
    if (!currentUser?.id) return;

    let isSubscribed = true;

    const fetchPrivacyAndContacts = async () => {
      try {
        const [{ data: contactsData }, { data: blockedList }] = await Promise.all([
          supabase.from('contacts').select('contact_user_id, saved_name').eq('user_id', currentUser.id),
          supabase.from('blocked_users').select('user_id, blocked_user_id').or(`user_id.eq.${currentUser.id},blocked_user_id.eq.${currentUser.id}`)
        ]);

        if (!isSubscribed) return;

        const cMap = {};
        contactsData?.forEach((c) => {
          if (c.contact_user_id && c.saved_name) cMap[c.contact_user_id] = c.saved_name;
        });
        setContactsMap(cMap);

        const bSet = new Set();
        blockedList?.forEach((b) => {
          if (b.user_id === currentUser.id) bSet.add(b.blocked_user_id);
          if (b.blocked_user_id === currentUser.id) bSet.add(b.user_id);
        });
        setBlockedSet(bSet);
      } catch (err) {
        console.error("Maxfiylik ma'lumotlarini olishda xatolik:", err);
      }
    };

    fetchPrivacyAndContacts();
    return () => { isSubscribed = false; };
  }, [currentUser?.id]);

  const handleMentionClick = useCallback(async (username, event) => {
    if (!username) return;
    const cleanUsername = username.replace(/^@/, '').toLowerCase().trim();
    if (!cleanUsername) return;

    setIsMentionSearching(true);

    try {
      const [userRes, groupRes] = await Promise.all([
        supabase.from('profiles').select('*').ilike('username', cleanUsername).maybeSingle(),
        supabase.from('groups').select('*').ilike('username', cleanUsername).maybeSingle()
      ]);

      const userProfile = userRes.data;
      const groupData = groupRes.data;

      if (userProfile) {
        const localMember = members.find(m => (m.user_id || m.id) === userProfile.id);
        const isBlocked = blockedSet.has(userProfile.id);
        const savedName = contactsMap[userProfile.id];

        setSelectedUser({
          ...userProfile,
          first_name: savedName || userProfile.first_name,
          last_name: savedName ? '' : userProfile.last_name,
          avatar_url: isBlocked ? null : userProfile.avatar_url,
          id: userProfile.id,
          role: localMember?.role,
          isOnline: isBlocked ? false : localMember?.is_online
        });

        if (externalMentionClick) {
          externalMentionClick(cleanUsername, event, { type: 'user', data: userProfile });
        }
        return;
      }

      if (groupData) {
        if (externalMentionClick) {
          externalMentionClick(cleanUsername, event, { type: 'group', data: groupData });
        }
        navigate(`/chat/${groupData.id}`);
        return;
      }

      if (externalMentionClick) {
        await externalMentionClick(cleanUsername, event);
      }
    } catch (err) {
      console.error("Mention search error:", err);
    } finally {
      setIsMentionSearching(false);
    }
  }, [members, externalMentionClick, navigate, blockedSet, contactsMap]);

  const scrollToBottom = useCallback((smooth = true) => {
    if (listRef.current) {
      listRef.current.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
    }
  }, []);

  const markAllUnreadAsRead = useCallback(() => {
    if (!messages || !currentUser?.id || !onMarkAsRead) return;
    messages.forEach((msg) => {
      if (msg.user_id !== currentUser.id) {
        const isRead = (msg.reads || msg.message_reads || []).some((r) => r.user_id === currentUser.id);
        if (!isRead) {
          onMarkAsRead(msg.id);
        }
      }
    });
  }, [messages, currentUser?.id, onMarkAsRead]);

  useEffect(() => {
    if (shouldScrollToBottom) {
      scrollToBottom(true);
      dispatch(setShouldScrollToBottom(false));
      dispatch(resetNewMessages());
      markAllUnreadAsRead();
    }
  }, [shouldScrollToBottom, scrollToBottom, dispatch, markAllUnreadAsRead]);

  useLayoutEffect(() => {
    if (messages.length === 0) return;

    if (isInitialMount.current) {
      isInitialMount.current = false;
      lastSeenLastMessageIdRef.current = messages[messages.length - 1]?.id ?? null;

      const firstUnread = messages.find((m) => {
        if (m.user_id === currentUser?.id) return false;
        const read = (m.reads || m.message_reads || []).some((r) => r.user_id === currentUser?.id);
        return !read;
      });

      if (!firstUnread) {
        scrollToBottom(false);
        return;
      }

      setUnreadDividerId(firstUnread.id);
      requestAnimationFrame(() => {
        const savedScroll = group?.id ? scrollMemoryMap.get(group.id) : null;
        if (savedScroll && !savedScroll.atBottom && listRef.current) {
          listRef.current.scrollTop = savedScroll.scrollTop;
          isUserScrollingRef.current = true;
          setShowScrollBtn(true);
          return;
        }
        const el = document.getElementById(`msg-${firstUnread.id}`);
        if (el && listRef.current) {
          const listRect = listRef.current.getBoundingClientRect();
          const elRect = el.getBoundingClientRect();
          const offset = elRect.top - listRect.top - 80;
          listRef.current.scrollTop += offset;
        } else {
          scrollToBottom(false);
        }
      });
      return;
    }

    const lastMsg = messages[messages.length - 1];
    const isGenuinelyNew = lastMsg && lastMsg.id !== lastSeenLastMessageIdRef.current;
    if (!isGenuinelyNew) return;

    lastSeenLastMessageIdRef.current = lastMsg.id;

    if (!isUserScrollingRef.current) {
      scrollToBottom(true);
      dispatch(resetNewMessages());
      markAllUnreadAsRead();
    } else if (lastMsg.user_id !== currentUser?.id) {
      dispatch(incrementNewMessages());
    }
  }, [messages, scrollToBottom, dispatch, currentUser?.id, markAllUnreadAsRead]);

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (group?.id) {
      scrollMemoryMap.set(group.id, {
        scrollTop: el.scrollTop,
        atBottom: distanceFromBottom <= 120,
      });
    }

    if (distanceFromBottom <= 120) {
      isUserScrollingRef.current = false;
      setShowScrollBtn(false);
      dispatch(resetNewMessages());
      markAllUnreadAsRead();
    } else {
      isUserScrollingRef.current = true;
      setShowScrollBtn(true);
    }

    if (el.scrollTop < 150 && !isLoadingMore && hasMoreMessages) {
      prevScrollHeightRef.current = el.scrollHeight;
      if (onLoadMore) onLoadMore();
    }
  }, [isLoadingMore, hasMoreMessages, onLoadMore, dispatch, markAllUnreadAsRead]);

  useLayoutEffect(() => {
    if (!isLoadingMore && prevScrollHeightRef.current) {
      const el = listRef.current;
      if (el) {
        const diff = el.scrollHeight - prevScrollHeightRef.current;
        el.scrollTop += diff;
      }
      prevScrollHeightRef.current = 0;
    }
  }, [isLoadingMore, messages.length]);

  const scrollToMessage = useCallback((msgId) => {
    if (!msgId) return;

    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      scrollToMessageById(msgId);
      setTargetScrollId(null);
    } else {
      setTargetScrollId(msgId);
      if (hasMoreMessages && onLoadMore) {
        onLoadMore();
      }
    }
  }, [hasMoreMessages, onLoadMore]);

  useEffect(() => {
    if (!targetScrollId) return;

    const el = document.getElementById(`msg-${targetScrollId}`);
    if (el) {
      const timer = setTimeout(() => {
        scrollToMessageById(targetScrollId);
        setTargetScrollId(null);
      }, 100);
      return () => clearTimeout(timer);
    } else if (!isLoadingMore && hasMoreMessages) {
      if (onLoadMore) onLoadMore();
    } else if (!hasMoreMessages) {
      setTargetScrollId(null);
    }
  }, [messages, targetScrollId, isLoadingMore, hasMoreMessages, onLoadMore]);

  const handleSwipeReply = useCallback((msg) => {
    dispatch(setReplyTo(msg));
    if (navigator.vibrate) navigator.vibrate(20);
  }, [dispatch]);

  const lastMessageId = useMemo(() => messages[messages.length - 1]?.id, [messages]);

  const groupedItems = useMemo(() => {
    if (!Array.isArray(messages)) return [];

    const filteredMessages = searchQuery
      ? messages.filter((m) =>
          !m.is_deleted_for_all && m.content?.toLowerCase().includes(searchQuery.toLowerCase())
        )
      : messages;

    const items = [];

    filteredMessages.forEach((msg, index) => {
      if (!msg || (!msg.created_at && !msg.isPending)) return;

      const msgDate = new Date(msg.created_at || Date.now());
      const prevMsg = filteredMessages[index - 1];
      const prevMsgDate = prevMsg ? new Date(prevMsg.created_at || Date.now()) : null;

      if (!prevMsgDate || !isSameDay(msgDate, prevMsgDate)) {
        items.push({
          type: 'date_separator',
          id: `date-${msgDate.getTime()}-${index}`,
          date: msg.created_at || Date.now()
        });
      }

      if (msg.id === unreadDividerId) {
        items.push({ type: 'unread_separator', id: `unread-${msg.id}` });
      }

      let showAvatar = true;
      let showName = true;
      const nextMsg = filteredMessages[index + 1];

      if (prevMsg?.user_id === msg.user_id && prevMsgDate && isSameDay(msgDate, prevMsgDate) && prevMsg?.message_type !== 'system') {
        showName = false;
      }
      if (nextMsg?.user_id === msg.user_id && isSameDay(new Date(nextMsg.created_at || Date.now()), msgDate)) {
        showAvatar = false;
      }

      const memberInfo = members.find(m => (m.user_id || m.id) === msg.user_id);
      const rawProfile = memberInfo?.profiles || msg.profiles || {};

      const senderId = msg.user_id;
      const isOwnMsg = senderId === currentUser?.id;
      const isBlocked = blockedSet.has(senderId);
      const savedName = contactsMap[senderId];

      const processedProfile = {
        ...rawProfile,
        first_name: !isOwnMsg && savedName ? savedName : (rawProfile.first_name || ''),
        last_name: !isOwnMsg && savedName ? '' : (rawProfile.last_name || ''),
        avatar_url: isBlocked || rawProfile.is_blocked ? null : rawProfile.avatar_url,
        last_seen: isBlocked ? null : rawProfile.last_seen
      };

      const realTimeMsg = {
        ...msg,
        profiles: processedProfile
      };

      const isJoraAi = (rawProfile.username?.toLowerCase() === 'jora_ai' || msg.is_ai || msg.sender_type === 'ai');
      const isLatestMessage = msg.id === lastMessageId;

      items.push({
        type: msg.message_type === 'system' ? 'system' : 'message',
        data: realTimeMsg,
        showAvatar,
        showName,
        isOwn: isOwnMsg,
        isJoraAi,
        isLatestAi: isJoraAi && isLatestMessage,
        role: memberInfo?.role || 'user',
        isOnline: isBlocked ? false : (memberInfo?.is_online || false)
      });
    });

    return items;
  }, [messages, searchQuery, currentUser, members, unreadDividerId, contactsMap, blockedSet, lastMessageId]);

  const isWaitingForAi = useMemo(() => {
    if (isAiTyping) return true;
    const lastMsg = messages[messages.length - 1];
    if (!lastMsg) return false;
    const isAiChat = group?.is_ai || group?.type === 'ai' || members.some(m => m.profiles?.username?.toLowerCase() === 'jora_ai');
    return isAiChat && lastMsg.user_id === currentUser?.id;
  }, [isAiTyping, messages, group, members, currentUser?.id]);

  return (
    <div className="relative flex-1 min-h-0 chat-wallpaper-bg transition-colors duration-200 select-none sm:select-auto" style={{ WebkitTapHighlightColor: 'transparent' }}>
      
      {/* Mention yoki qidiruv yuklanishi modal tepasida */}
      <AnimatePresence>
        {(isMentionSearching || targetScrollId) && (
          <m.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-neutral-900/90 dark:bg-white/90 text-white dark:text-black text-xs px-4 py-1.5 rounded-full shadow-lg flex items-center gap-2 backdrop-blur-md"
          >
            <Loader2 size={13} className="animate-spin text-emerald-500" />
            <span>{targetScrollId ? "Xabar izlanmoqda..." : "Qidirilmoqda..."}</span>
          </m.div>
        )}
      </AnimatePresence>

      <div
        ref={listRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto overflow-x-hidden px-2 sm:px-4 pt-3 pb-[130px] custom-scrollbar relative flex flex-col"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {/* Yuqoridan eski xabarlarni yuklash indikatori */}
        {isLoadingMore && (
          <div className="flex justify-center py-2 w-full shrink-0">
            <Loader2 className="animate-spin text-emerald-500" size={20} />
          </div>
        )}

        {/* Birinchi marta yuklanayotgan yengil skelet yoki bo'sh holat */}
        {isLoading && messages.length === 0 && (
          <div className="flex justify-center items-center h-full w-full opacity-50">
            <Loader2 className="animate-spin text-emerald-500" size={24} />
          </div>
        )}

        {groupedItems.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full gap-3 py-16 opacity-60 flex-1">
            <div className="w-14 h-14 rounded-full bg-neutral-100 dark:bg-white/5 flex items-center justify-center shadow-inner">
              <MessageSquareOff size={28} className="text-neutral-400 dark:text-white/40" />
            </div>
            <div className="text-center">
              <p className="text-[14px] font-medium text-neutral-700 dark:text-white/80">
                {searchQuery ? 'Hech narsa topilmadi' : 'Hali xabarlar yo\'q'}
              </p>
              <p className="text-xs text-neutral-400 dark:text-white/40 mt-0.5">
                {searchQuery ? `"${searchQuery}" bo'yicha natija yo'q` : 'Birinchi bo\'lib xabar yozing!'}
              </p>
            </div>
          </div>
        )}

        {/* Xabarlar ro'yxati */}
        {groupedItems.map((item) => {
          if (item.type === 'date_separator') {
            return <DateDivider key={item.id} date={item.date} />;
          }
          if (item.type === 'unread_separator') {
            return <UnreadDivider key={item.id} />;
          }

          const msg = item.data;

          if (item.type === 'system') {
            return <SystemMessage key={msg.id} message={msg} />;
          }

          if (msg.is_deleted_for_all) {
            return (
              <div
                key={msg.id}
                className={`flex w-full ${item.isOwn ? 'justify-end' : 'justify-start'} ${item.showAvatar ? 'mb-3' : 'mb-1'}`}
              >
                <div className="px-3 py-1 rounded-[12px] text-[11px] font-medium flex items-center gap-1 border bg-neutral-100 dark:bg-white/5 text-neutral-400 dark:text-white/40 border-neutral-200 dark:border-white/5">
                  <Ban size={11} className="opacity-60" /> Xabar o'chirildi
                </div>
              </div>
            );
          }

          const BubbleComponent = BUBBLE_COMPONENTS[msg.message_type] || TextBubble;
          const isPending = msg.isPending || msg.status === 'pending' || !msg.id;
          const isBirthday = msg.message_type === 'birthday';

          return (
            <div
              key={msg.id || `pending-${msg.created_at}`}
              id={`msg-${msg.id}`}
              className={`flex items-end w-full relative group ${
                isBirthday 
                  ? 'justify-center' 
                  : item.isOwn 
                    ? 'justify-end' 
                    : 'justify-start'
              } ${item.showAvatar ? 'mb-3' : 'mb-[2px]'}`}
            >
              <m.div
                drag={isBirthday ? false : "x"}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.08}
                onDrag={(e, info) => {
                  if (!isBirthday && Math.abs(info.offset.x) > 40 && swipedMessageId !== msg.id) {
                    setSwipedMessageId(msg.id);
                  }
                }}
                onDragEnd={(e, info) => {
                  if (!isBirthday) {
                    setSwipedMessageId(null);
                    if (Math.abs(info.offset.x) > 50) {
                      handleSwipeReply(msg);
                    }
                  }
                }}
                className={`${
                  isBirthday ? 'max-w-full w-full flex justify-center' : 'max-w-[85%] sm:max-w-[70%]'
                } relative flex items-end gap-2 ${
                  isBirthday ? 'justify-center' : item.isOwn ? 'ml-auto flex-row-reverse' : 'mr-auto'
                }`}
              >
                <div className="relative flex items-end w-full justify-center">
                  {item.isJoraAi ? (
                    <div className="p-3 rounded-2xl bg-gradient-to-br from-neutral-50 to-neutral-100 dark:from-[#1a1a1a] dark:to-[#121212] border border-neutral-200/60 dark:border-white/10 text-neutral-800 dark:text-neutral-100 shadow-sm rounded-bl-sm">
                      {item.isLatestAi ? (
                        <TypewriterText text={msg.content || ''} onComplete={() => scrollToBottom(true)} />
                      ) : (
                        <FormattedAiContent content={msg.content || ''} />
                      )}
                    </div>
                  ) : (
                    <BubbleComponent
                      message={msg}
                      videoSrc={msg.media_url || msg.file_url || msg.video_url || msg.url}
                      senderName={msg.profiles ? `${msg.profiles.first_name || ''} ${msg.profiles.last_name || ''}`.trim() : null}
                      isOwn={item.isOwn}
                      showAvatar={item.showAvatar}
                      showName={item.showName}
                      role={item.role}
                      groupSettings={group}
                      onUserClick={() => {
                        const targetId = msg.user_id || msg.profiles?.id;
                        if (!targetId) return;

                        setSelectedUser({
                          ...(msg.profiles || {}),
                          id: targetId,
                          role: item.role,
                          isOnline: item.isOnline
                        });
                      }}
                      onMentionClick={handleMentionClick}
                      onDelete={onDelete}
                      onReact={onReact}
                      onPin={onPin}
                      totalMembers={members}
                      onScrollToMessage={scrollToMessage}
                    />
                  )}

                  {isPending && item.isOwn && !isBirthday && (
                    <div className="absolute -right-4 bottom-1 flex items-center justify-center w-[16px] h-[16px] bg-neutral-200/80 dark:bg-black/60 rounded-full backdrop-blur-sm shadow-sm">
                      <Clock size={9} className="text-neutral-600 dark:text-white/80" />
                    </div>
                  )}
                </div>

                <AnimatePresence>
                  {swipedMessageId === msg.id && (
                    <m.div
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0, opacity: 0 }}
                      className="w-7 h-7 flex items-center justify-center rounded-full bg-neutral-100 dark:bg-[#ffffff1a] shrink-0 mb-1"
                    >
                      <Reply size={14} className="text-neutral-600 dark:text-white" />
                    </m.div>
                  )}
                </AnimatePresence>
              </m.div>
            </div>
          );
        })}

        <AnimatePresence>
          {isWaitingForAi && <AiTypingIndicator />}
        </AnimatePresence>

        <div ref={bottomRef} className="h-2 w-full float-left clear-both" />
      </div>

      {/* Pastga tushish tugmasi */}
      <AnimatePresence>
        {showScrollBtn && (
          <m.button
            key="scroll-bottom-btn"
            initial={{ opacity: 0, scale: 0.5, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.5, y: 30, transition: { duration: 0.15 } }}
            transition={{ type: 'spring', stiffness: 450, damping: 25 }}
            onClick={() => {
              isUserScrollingRef.current = false;
              scrollToBottom(true);
              dispatch(resetNewMessages());
              markAllUnreadAsRead();
            }}
            className="absolute bottom-20 right-4 sm:right-6 z-30 w-[42px] h-[42px] rounded-full bg-white/90 dark:bg-[#1c1c1e]/90 text-neutral-800 dark:text-white border border-neutral-200 dark:border-white/10 shadow-[0_8px_25px_rgba(0,0,0,0.12)] flex items-center justify-center transition-transform active:scale-90"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <ArrowDown size={20} strokeWidth={2.5} className="text-emerald-500" />
            {newMessagesCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-[#0a0a0a]">
                {newMessagesCount > 99 ? '99+' : newMessagesCount}
              </span>
            )}
          </m.button>
        )}
      </AnimatePresence>

      {/* User profil modali */}
      {selectedUser && selectedUser.id && (
        <ContactProfileModal
          userId={selectedUser.id}
          user={selectedUser}
          onClose={() => setSelectedUser(null)}
        />
      )}
    </div>
  );
};

export default memo(MessageList);
