import React, {
  useEffect,
  useRef,
  useCallback,
  useState,
  useMemo,
  memo,
  useLayoutEffect,
} from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { isToday, isYesterday, format, isSameDay } from 'date-fns';
import { uz } from 'date-fns/locale';
import { m, AnimatePresence } from 'framer-motion';
import {
  ArrowDown,
  MessageSquareOff,
  Loader2,
  Clock,
  Reply,
  Ban,
  Copy,
  Check,
  Download,
  ExternalLink,
  Bot,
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
  setReplyTo,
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
// KOD BLOKI (Liquid Glass + Nusxalash)
// ==========================================
const CodeBlock = memo(({ language, code }) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleCopy = useCallback(() => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2000);
  }, [code]);

  return (
    <div className="my-2 rounded-2xl overflow-hidden border border-white/15 bg-[#15171c]/90 backdrop-blur-md text-neutral-100 text-xs font-mono shadow-lg select-text">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-white/[0.06] border-b border-white/10 text-neutral-300 select-none">
        <span className="font-semibold text-[11px] uppercase tracking-wider">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/12 text-neutral-200 transition-colors active:scale-95 cursor-pointer"
          title="Nusxalash"
        >
          {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          <span className="text-[11px] font-sans">{copied ? 'Nusxalandi!' : 'Nusxalash'}</span>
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
        data: match[2].trim(),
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
      if (/^https?:\/\/[^\s]+$/.test(part)) {
        const isImage = /\.(jpg|jpeg|png|webp|gif)($|\?)/i.test(part);
        if (isImage) {
          return (
            <div
              key={idx}
              className="my-2 group relative inline-block max-w-full rounded-2xl overflow-hidden border border-white/20 shadow-sm"
            >
              <img
                src={part}
                alt="AI Media"
                className="max-h-60 object-cover rounded-2xl w-full"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <a
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/35 border border-white/25 transition"
                  title="Yuklab olish"
                >
                  <Download size={16} />
                </a>
                <a
                  href={part}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/35 border border-white/25 transition"
                  title="Ochish"
                >
                  <ExternalLink size={16} />
                </a>
              </div>
            </div>
          );
        }
        return (
          <a
            key={idx}
            href={part}
            target="_blank"
            rel="noreferrer"
            className="text-sky-500 dark:text-sky-400 underline break-all hover:opacity-80"
          >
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
        return (
          <span key={index} className="whitespace-pre-wrap">
            {renderTextWithMedia(p.data)}
          </span>
        );
      })}
    </div>
  );
});
FormattedAiContent.displayName = 'FormattedAiContent';

// ==========================================
// TYPEWRITER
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
      onComplete?.();
      return undefined;
    }

    const timer = setInterval(() => {
      if (index < text.length) {
        index += 2;
        setDisplayedText(text.slice(0, index));
      } else {
        clearInterval(timer);
        setIsDone(true);
        onComplete?.();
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
  <div className="flex items-end gap-2 mb-3 px-1 select-none">
    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center text-white shadow-md ring-2 ring-white/30 shrink-0">
      <Bot size={16} />
    </div>
    <div className="px-4 py-2.5 rounded-2xl rounded-bl-sm bg-white/75 dark:bg-white/10 text-neutral-700 dark:text-neutral-200 text-xs flex items-center gap-2 shadow-sm border border-black/8 dark:border-white/12 backdrop-blur-xl">
      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
        Jora AI yozmoqda
      </span>
      <span className="flex items-center gap-1">
        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.2s]" />
        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.1s]" />
        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" />
      </span>
    </div>
  </div>
));
AiTypingIndicator.displayName = 'AiTypingIndicator';

const DateDivider = memo(({ date }) => {
  const label = useMemo(() => {
    const d = new Date(date);
    return isToday(d)
      ? 'Bugun'
      : isYesterday(d)
        ? 'Kecha'
        : format(d, 'd MMMM, yyyy', { locale: uz });
  }, [date]);

  return (
    <div className="flex items-center justify-center py-3 my-1 select-none w-full">
      <span className="text-[11px] font-semibold text-neutral-600 dark:text-white/60 uppercase tracking-widest bg-white/65 dark:bg-white/[0.08] border border-black/8 dark:border-white/12 px-3.5 py-1 rounded-full backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
        {label}
      </span>
    </div>
  );
});
DateDivider.displayName = 'DateDivider';

const UnreadDivider = memo(() => (
  <div className="flex items-center gap-2.5 py-2.5 my-1 select-none w-full px-2">
    <div className="flex-1 h-px bg-rose-400/35" />
    <span className="text-[10.5px] font-bold text-rose-500 dark:text-rose-400 uppercase tracking-widest px-2 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 backdrop-blur-sm">
      Yangi xabarlar
    </span>
    <div className="flex-1 h-px bg-rose-400/35" />
  </div>
));
UnreadDivider.displayName = 'UnreadDivider';

// ==========================================
// TELEGRAM USLUBIDAGI PASTKI USER ICON / AVATAR
// ==========================================
const BottomUserAvatar = memo(({ profile, isOwn, onClick }) => {
  const initials = useMemo(() => {
    const f = profile?.first_name?.[0] || '';
    const l = profile?.last_name?.[0] || '';
    return (f + l).toUpperCase() || 'U';
  }, [profile?.first_name, profile?.last_name]);

  const label = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || 'Foydalanuvchi';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      title={label}
      aria-label={`${label} profili`}
      className={[
        'w-8 h-8 sm:w-9 sm:h-9 rounded-full shrink-0 overflow-hidden cursor-pointer',
        'flex items-center justify-center text-[11px] font-bold select-none',
        'backdrop-blur-md border transition-transform duration-150 active:scale-90',
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_4px_12px_-4px_rgba(15,23,42,0.28)]',
        isOwn
          ? 'bg-[var(--accent)]/85 border-white/40 text-white'
          : 'bg-white/75 dark:bg-white/12 border-black/12 dark:border-white/20 text-neutral-800 dark:text-white',
      ].join(' ')}
    >
      {profile?.avatar_url ? (
        <img
          src={profile.avatar_url}
          alt={label}
          loading="lazy"
          draggable="false"
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </button>
  );
});
BottomUserAvatar.displayName = 'BottomUserAvatar';

// ==========================================
// YENGIL SWIPE-TO-REPLY WRAPPER (QOTMAYDI)
// ==========================================
const SwipeableMessageRow = memo(({
  msg,
  isBirthday,
  isOwn,
  showAvatar,
  profile,
  onUserClick,
  onSwipeReply,
  children,
}) => {
  const rowRef = useRef(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const trackingRef = useRef(false);
  const triggeredRef = useRef(false);
  const [showReplyHint, setShowReplyHint] = useState(false);

  const handlePointerDown = useCallback(
    (e) => {
      if (isBirthday || e.pointerType === 'mouse') return;
      startXRef.current = e.clientX;
      startYRef.current = e.clientY;
      trackingRef.current = true;
      triggeredRef.current = false;
    },
    [isBirthday]
  );

  const handlePointerMove = useCallback((e) => {
    if (!trackingRef.current || !rowRef.current) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    // Vertikal scroll bo'lsa swipe'ni darhol bekor qilamiz
    if (Math.abs(dy) > 14 && Math.abs(dx) < Math.abs(dy)) {
      trackingRef.current = false;
      rowRef.current.style.transform = '';
      setShowReplyHint(false);
      return;
    }

    const clamped = isOwn
      ? Math.max(-72, Math.min(0, dx))
      : Math.max(0, Math.min(72, dx));

    if (Math.abs(clamped) > 8) {
      rowRef.current.style.transform = `translate3d(${clamped}px,0,0)`;
      if (Math.abs(clamped) >= 48 && !triggeredRef.current) {
        triggeredRef.current = true;
        setShowReplyHint(true);
      }
    }
  }, [isOwn]);

  const finishSwipe = useCallback(() => {
    if (!trackingRef.current) return;
    trackingRef.current = false;
    if (rowRef.current) {
      rowRef.current.style.transform = '';
    }
    if (triggeredRef.current) {
      onSwipeReply?.(msg);
      if (navigator.vibrate) navigator.vibrate(18);
    }
    setShowReplyHint(false);
  }, [msg, onSwipeReply]);

  if (isBirthday) {
    return <div className="w-full flex justify-center min-w-0">{children}</div>;
  }

  return (
    <div
      className={`relative flex items-end gap-2 w-full min-w-0 ${
        isOwn ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* Reply badge (faqat swipe paytida) */}
      {showReplyHint && !isOwn && (
        <div className="w-7 h-7 rounded-full bg-white/80 dark:bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0 mb-1">
          <Reply size={14} className="text-[var(--accent)] dark:text-[var(--accent-light)]" />
        </div>
      )}

      <div
        ref={rowRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        className={`flex items-end gap-2 min-w-0 max-w-[90%] sm:max-w-[74%] transition-transform duration-150 ease-out ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        }`}
        style={{ willChange: 'transform', touchAction: 'pan-y' }}
      >
        <div className="relative flex items-end min-w-0 flex-1">{children}</div>
      </div>

      {showReplyHint && isOwn && (
        <div className="w-7 h-7 rounded-full bg-white/80 dark:bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0 mb-1">
          <Reply size={14} className="text-[var(--accent)] dark:text-[var(--accent-light)]" />
        </div>
      )}
    </div>
  );
});
SwipeableMessageRow.displayName = 'SwipeableMessageRow';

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
  onMentionClick: externalMentionClick,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const currentUser = useSelector(selectUser);
  const currentUserId = currentUser?.id;
  const messages = useSelector(selectMessages);
  const isLoading = useSelector(selectIsLoading);
  const isLoadingMore = useSelector(selectIsLoadingMore);
  const hasMoreMessages = useSelector(selectHasMoreMessages);
  const shouldScrollToBottom = useSelector(selectShouldScrollToBottom);
  const newMessagesCount = useSelector(selectNewMessagesCount);
  const searchQuery = useSelector(selectSearchQuery);

  const [selectedUser, setSelectedUser] = useState(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [unreadDividerId, setUnreadDividerId] = useState(null);
  const [isMentionSearching, setIsMentionSearching] = useState(false);
  const [targetScrollId, setTargetScrollId] = useState(null);

  const [contactsMap, setContactsMap] = useState({});
  const [blockedSet, setBlockedSet] = useState(() => new Set());

  const listRef = useRef(null);
  const prevScrollHeightRef = useRef(0);
  const isUserScrollingRef = useRef(false);
  const isInitialMount = useRef(true);
  const lastSeenLastMessageIdRef = useRef(null);
  const scrollRafRef = useRef(null);
  const readSentIdsRef = useRef(new Set());

  useEffect(() => {
    if (!currentUserId) return undefined;
    let active = true;

    (async () => {
      try {
        const [{ data: contactsData }, { data: blockedList }] = await Promise.all([
          supabase
            .from('contacts')
            .select('contact_user_id, saved_name')
            .eq('user_id', currentUserId),
          supabase
            .from('blocked_users')
            .select('user_id, blocked_user_id')
            .or(`user_id.eq.${currentUserId},blocked_user_id.eq.${currentUserId}`),
        ]);
        if (!active) return;

        const cMap = {};
        contactsData?.forEach((c) => {
          if (c.contact_user_id && c.saved_name) cMap[c.contact_user_id] = c.saved_name;
        });
        setContactsMap(cMap);

        const bSet = new Set();
        blockedList?.forEach((b) => {
          if (b.user_id === currentUserId) bSet.add(b.blocked_user_id);
          if (b.blocked_user_id === currentUserId) bSet.add(b.user_id);
        });
        setBlockedSet(bSet);
      } catch (err) {
        console.error("Maxfiylik ma'lumotlarini olishda xatolik:", err);
      }
    })();

    return () => {
      active = false;
    };
  }, [currentUserId]);

  const membersById = useMemo(() => {
    const map = new Map();
    for (const m of members) {
      const id = m?.user_id || m?.id;
      if (id) map.set(id, m);
    }
    return map;
  }, [members]);

  const handleMentionClick = useCallback(
    async (username, event) => {
      if (!username) return;
      const cleanUsername = username.replace(/^@/, '').toLowerCase().trim();
      if (!cleanUsername) return;

      setIsMentionSearching(true);
      try {
        const [userRes, groupRes] = await Promise.all([
          supabase.from('profiles').select('*').ilike('username', cleanUsername).maybeSingle(),
          supabase.from('groups').select('*').ilike('username', cleanUsername).maybeSingle(),
        ]);

        const userProfile = userRes.data;
        const groupData = groupRes.data;

        if (userProfile) {
          const localMember = membersById.get(userProfile.id);
          const isBlocked = blockedSet.has(userProfile.id);
          const savedName = contactsMap[userProfile.id];

          setSelectedUser({
            ...userProfile,
            first_name: savedName || userProfile.first_name,
            last_name: savedName ? '' : userProfile.last_name,
            avatar_url: isBlocked ? null : userProfile.avatar_url,
            id: userProfile.id,
            role: localMember?.role,
            isOnline: isBlocked ? false : localMember?.is_online,
          });

          externalMentionClick?.(cleanUsername, event, { type: 'user', data: userProfile });
          return;
        }

        if (groupData) {
          externalMentionClick?.(cleanUsername, event, { type: 'group', data: groupData });
          navigate(`/chat/${groupData.id}`);
          return;
        }

        await externalMentionClick?.(cleanUsername, event);
      } catch (err) {
        console.error('Mention search error:', err);
      } finally {
        setIsMentionSearching(false);
      }
    },
    [membersById, externalMentionClick, navigate, blockedSet, contactsMap]
  );

  const scrollToBottom = useCallback((smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const markAllUnreadAsRead = useCallback(() => {
    if (!messages?.length || !currentUserId || !onMarkAsRead) return;
    for (const msg of messages) {
      if (!msg?.id || msg.user_id === currentUserId || readSentIdsRef.current.has(msg.id)) {
        continue;
      }
      const isRead = (msg.reads || msg.message_reads || []).some(
        (r) => r.user_id === currentUserId
      );
      if (!isRead) {
        readSentIdsRef.current.add(msg.id);
        onMarkAsRead(msg.id);
      }
    }
  }, [messages, currentUserId, onMarkAsRead]);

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
        if (m.user_id === currentUserId) return false;
        return !(m.reads || m.message_reads || []).some((r) => r.user_id === currentUserId);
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
          listRef.current.scrollTop += elRect.top - listRect.top - 80;
        } else {
          scrollToBottom(false);
        }
      });
      return;
    }

    const lastMsg = messages[messages.length - 1];
    if (!lastMsg || lastMsg.id === lastSeenLastMessageIdRef.current) return;
    lastSeenLastMessageIdRef.current = lastMsg.id;

    if (!isUserScrollingRef.current) {
      scrollToBottom(true);
      dispatch(resetNewMessages());
      markAllUnreadAsRead();
    } else if (lastMsg.user_id !== currentUserId) {
      dispatch(incrementNewMessages());
    }
  }, [messages, scrollToBottom, dispatch, currentUserId, markAllUnreadAsRead, group?.id]);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = listRef.current;
      if (!el) return;

      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (group?.id) {
        scrollMemoryMap.set(group.id, {
          scrollTop: el.scrollTop,
          atBottom: distanceFromBottom <= 140,
        });
      }

      if (distanceFromBottom <= 140) {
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
        onLoadMore?.();
      }
    });
  }, [group?.id, isLoadingMore, hasMoreMessages, onLoadMore, dispatch, markAllUnreadAsRead]);

  useEffect(() => () => cancelAnimationFrame(scrollRafRef.current), []);

  useLayoutEffect(() => {
    if (!isLoadingMore && prevScrollHeightRef.current) {
      const el = listRef.current;
      if (el) {
        el.scrollTop += el.scrollHeight - prevScrollHeightRef.current;
      }
      prevScrollHeightRef.current = 0;
    }
  }, [isLoadingMore, messages.length]);

  const scrollToMessage = useCallback(
    (msgId) => {
      if (!msgId) return;
      const el = document.getElementById(`msg-${msgId}`);
      if (el) {
        scrollToMessageById(msgId);
        setTargetScrollId(null);
      } else {
        setTargetScrollId(msgId);
        if (hasMoreMessages) onLoadMore?.();
      }
    },
    [hasMoreMessages, onLoadMore]
  );

  useEffect(() => {
    if (!targetScrollId) return undefined;
    const el = document.getElementById(`msg-${targetScrollId}`);
    if (el) {
      const timer = setTimeout(() => {
        scrollToMessageById(targetScrollId);
        setTargetScrollId(null);
      }, 100);
      return () => clearTimeout(timer);
    }
    if (!isLoadingMore && hasMoreMessages) {
      onLoadMore?.();
    } else if (!hasMoreMessages) {
      setTargetScrollId(null);
    }
    return undefined;
  }, [messages, targetScrollId, isLoadingMore, hasMoreMessages, onLoadMore]);

  const handleSwipeReply = useCallback(
    (msg) => {
      dispatch(setReplyTo(msg));
    },
    [dispatch]
  );

  const lastMessageId = useMemo(() => messages[messages.length - 1]?.id, [messages]);

  const groupedItems = useMemo(() => {
    if (!Array.isArray(messages)) return [];

    const q = searchQuery?.toLowerCase();
    const filteredMessages = q
      ? messages.filter(
          (m) => !m.is_deleted_for_all && m.content?.toLowerCase().includes(q)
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
          date: msg.created_at || Date.now(),
        });
      }

      if (msg.id === unreadDividerId) {
        items.push({ type: 'unread_separator', id: `unread-${msg.id}` });
      }

      const nextMsg = filteredMessages[index + 1];
      const showName = !(
        prevMsg?.user_id === msg.user_id &&
        prevMsgDate &&
        isSameDay(msgDate, prevMsgDate) &&
        prevMsg?.message_type !== 'system'
      );
      const showAvatar = !(
        nextMsg?.user_id === msg.user_id &&
        isSameDay(new Date(nextMsg.created_at || Date.now()), msgDate)
      );

      const memberInfo = membersById.get(msg.user_id);
      const rawProfile = memberInfo?.profiles || msg.profiles || {};
      const senderId = msg.user_id;
      const isOwnMsg = senderId === currentUserId;
      const isBlocked = blockedSet.has(senderId);
      const savedName = contactsMap[senderId];

      const processedProfile = {
        ...rawProfile,
        first_name: !isOwnMsg && savedName ? savedName : rawProfile.first_name || '',
        last_name: !isOwnMsg && savedName ? '' : rawProfile.last_name || '',
        avatar_url: isBlocked || rawProfile.is_blocked ? null : rawProfile.avatar_url,
        last_seen: isBlocked ? null : rawProfile.last_seen,
      };

      const isJoraAi =
        rawProfile.username?.toLowerCase() === 'jora_ai' ||
        msg.is_ai ||
        msg.sender_type === 'ai';

      items.push({
        type: msg.message_type === 'system' ? 'system' : 'message',
        data: { ...msg, profiles: processedProfile },
        showAvatar,
        showName,
        isOwn: isOwnMsg,
        isJoraAi,
        isLatestAi: isJoraAi && msg.id === lastMessageId,
        role: memberInfo?.role || 'user',
        isOnline: isBlocked ? false : Boolean(memberInfo?.is_online),
      });
    });

    return items;
  }, [messages, searchQuery, currentUserId, membersById, unreadDividerId, contactsMap, blockedSet, lastMessageId]);

  const isWaitingForAi = useMemo(() => {
    if (isAiTyping) return true;
    const lastMsg = messages[messages.length - 1];
    if (!lastMsg) return false;
    const isAiChat =
      group?.is_ai ||
      group?.type === 'ai' ||
      members.some((m) => m.profiles?.username?.toLowerCase() === 'jora_ai');
    return isAiChat && lastMsg.user_id === currentUserId;
  }, [isAiTyping, messages, group, members, currentUserId]);

  return (
    <div
      className="relative flex-1 min-h-0 chat-wallpaper-bg transition-colors duration-200 select-none sm:select-auto"
      style={{ WebkitTapHighlightColor: 'transparent', contain: 'strict' }}
    >
      {/* Mention / qidiruv Liquid Glass kapsulasi */}
      <AnimatePresence>
        {(isMentionSearching || targetScrollId) && (
          <m.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-neutral-900/85 dark:bg-white/90 text-white dark:text-neutral-950 text-xs font-medium px-4 py-1.5 rounded-full shadow-lg flex items-center gap-2 backdrop-blur-xl border border-white/20"
          >
            <Loader2 size={13} className="animate-spin text-emerald-500" />
            <span>{targetScrollId ? 'Xabar izlanmoqda...' : 'Qidirilmoqda...'}</span>
          </m.div>
        )}
      </AnimatePresence>

      <div
        ref={listRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto overflow-x-hidden px-2 sm:px-4 pt-3 pb-[128px] custom-scrollbar flex flex-col"
        style={{
          WebkitOverflowScrolling: 'touch',
          overscrollBehaviorY: 'contain',
        }}
      >
        {isLoadingMore && (
          <div className="flex justify-center py-2 w-full shrink-0">
            <Loader2 className="animate-spin text-[var(--accent)]" size={20} />
          </div>
        )}

        {isLoading && messages.length === 0 && (
          <div className="flex justify-center items-center flex-1 w-full opacity-60">
            <Loader2 className="animate-spin text-[var(--accent)]" size={24} />
          </div>
        )}

        {groupedItems.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center flex-1 gap-3 py-16 opacity-70">
            <div className="w-14 h-14 rounded-full bg-white/70 dark:bg-white/10 backdrop-blur-md border border-black/8 dark:border-white/15 flex items-center justify-center shadow-inner">
              <MessageSquareOff size={26} className="text-neutral-500 dark:text-white/50" />
            </div>
            <div className="text-center">
              <p className="text-[14px] font-semibold text-neutral-800 dark:text-white/85">
                {searchQuery ? 'Hech narsa topilmadi' : "Hali xabarlar yo'q"}
              </p>
              <p className="text-xs text-neutral-500 dark:text-white/50 mt-0.5">
                {searchQuery
                  ? `"${searchQuery}" bo'yicha natija yo'q`
                  : "Birinchi bo'lib xabar yozing!"}
              </p>
            </div>
          </div>
        )}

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
                className={`flex w-full ${item.isOwn ? 'justify-end' : 'justify-start'} ${
                  item.showAvatar ? 'mb-3' : 'mb-1'
                }`}
              >
                <div className="px-3.5 py-1.5 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 border bg-white/60 dark:bg-white/[0.06] backdrop-blur-md text-neutral-500 dark:text-white/50 border-black/8 dark:border-white/10">
                  <Ban size={12} className="opacity-70" /> Xabar o&apos;chirildi
                </div>
              </div>
            );
          }

          const BubbleComponent = BUBBLE_COMPONENTS[msg.message_type] || TextBubble;
          const isPending = msg.isPending || msg.status === 'pending' || !msg.id;
          const isBirthday = msg.message_type === 'birthday';
          const targetUserId = msg.user_id || msg.profiles?.id;

          const openProfile = () => {
            if (!targetUserId) return;
            setSelectedUser({
              ...(msg.profiles || {}),
              id: targetUserId,
              role: item.role,
              isOnline: item.isOnline,
            });
          };

          return (
            <div
              key={msg.id || `pending-${msg.created_at}`}
              id={`msg-${msg.id}`}
              className={`flex w-full min-w-0 ${item.showAvatar ? 'mb-3' : 'mb-[3px]'}`}
              style={{ contentVisibility: 'auto', containIntrinsicSize: '0 72px' }}
            >
              <SwipeableMessageRow
                msg={msg}
                isBirthday={isBirthday}
                isOwn={item.isOwn}
                showAvatar={item.showAvatar}
                profile={msg.profiles}
                onUserClick={openProfile}
                onSwipeReply={handleSwipeReply}
              >
                {item.isJoraAi ? (
                  <div className="p-3.5 rounded-2xl rounded-bl-md bg-white/80 dark:bg-[#17191f]/85 backdrop-blur-xl border border-black/10 dark:border-white/12 text-neutral-800 dark:text-neutral-100 shadow-sm min-w-0 max-w-full">
                    {item.isLatestAi ? (
                      <TypewriterText
                        text={msg.content || ''}
                        onComplete={() => scrollToBottom(true)}
                      />
                    ) : (
                      <FormattedAiContent content={msg.content || ''} />
                    )}
                  </div>
                ) : (
                  <BubbleComponent
                    message={msg}
                    videoSrc={msg.media_url || msg.file_url || msg.video_url || msg.url}
                    senderName={
                      msg.profiles
                        ? `${msg.profiles.first_name || ''} ${msg.profiles.last_name || ''}`.trim()
                        : null
                    }
                    isOwn={item.isOwn}
                    showAvatar={item.showAvatar}
                    showName={item.showName}
                    role={item.role}
                    groupSettings={group}
                    onUserClick={openProfile}
                    onMentionClick={handleMentionClick}
                    onDelete={onDelete}
                    onReact={onReact}
                    onPin={onPin}
                    totalMembers={members}
                    onScrollToMessage={scrollToMessage}
                  />
                )}

                {isPending && item.isOwn && !isBirthday && (
                  <div className="ml-1.5 mb-1 flex items-center justify-center w-4 h-4 rounded-full bg-black/15 dark:bg-white/15 backdrop-blur-sm shrink-0">
                    <Clock size={9} className="text-neutral-700 dark:text-white/85" />
                  </div>
                )}
              </SwipeableMessageRow>
            </div>
          );
        })}

        <AnimatePresence>{isWaitingForAi && <AiTypingIndicator />}</AnimatePresence>
      </div>

      {/* Liquid Glass pastga tushish tugmasi */}
      <AnimatePresence>
        {showScrollBtn && (
          <m.button
            key="scroll-bottom-btn"
            type="button"
            initial={{ opacity: 0, scale: 0.7, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7, y: 20, transition: { duration: 0.14 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={() => {
              isUserScrollingRef.current = false;
              scrollToBottom(true);
              dispatch(resetNewMessages());
              markAllUnreadAsRead();
            }}
            aria-label="Pastga tushish"
            className="lg-chat-capsule lg-fallback absolute bottom-20 right-4 sm:right-6 z-30 w-11 h-11 rounded-full text-neutral-900 dark:text-white flex items-center justify-center cursor-pointer transition-transform active:scale-90"
            style={{ WebkitTapHighlightColor: 'transparent' }}
          >
            <span className="lg-chat-tint" aria-hidden="true" />
            <ArrowDown size={20} strokeWidth={2.4} className="relative z-10 text-[var(--accent)] dark:text-[var(--accent-light)]" />
            {newMessagesCount > 0 && (
              <span className="absolute -top-1 -right-1 z-20 min-w-[19px] h-[19px] px-1 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-[#0d0f14]">
                {newMessagesCount > 99 ? '99+' : newMessagesCount}
              </span>
            )}
          </m.button>
        )}
      </AnimatePresence>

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