import { useState, useRef, useCallback, useEffect, useLayoutEffect, memo } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  CornerUpLeft, Pencil, Trash2, Check, CheckCheck, Eye, Copy, Pin, PinOff, Forward, ChevronDown
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../config/supabaseClient';
import { selectUser } from '../../../redux/authSlice';
import { setReplyTo, setEditingMessage } from '../../../redux/chatSlice';
import { usePermissions } from '../../../hooks/usePermissions';
import { useHistoryBackClose } from '../../../hooks/useHistoryBackClose';
import { formatMessageTime } from '../../../utils/formatters';
import { showToast, triggerHaptic } from '../../../utils/notificationManager';
import { applyLiquidGlass } from '../../../utils/liquidGlass';
import Avatar from '../../ui/Avatar';
import ViewersModal from '../viewers/ViewersModal';
import ReactionViewersSheet from '../ReactionViewersSheet';
import ForwardMessageModal from '../ForwardMessageModal';

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const MORE_REACTIONS = [
  '👍', '👎', '❤️', '🩷', '🧡', '💛', '💚', '💙', '🩵', '💜', '🖤', '🤍', '💔', '❤️‍🔥',
  '😂', '🤣', '🥹', '😊', '😍', '🥰', '😘', '🤩', '🥳', '😎', '🤓', '🧐', '🤨', '😏',
  '😮', '😲', '🤯', '😳', '🥺', '😢', '😭', '😤', '😡', '🤬', '😱', '😨', '😰', '🤔',
  '🤫', '🤭', '🫣', '🫡', '🫠', '😴', '🤤', '🤮', '🤢', '🤧', '🤒', '🤕', '😈', '👻',
  '🔥', '💥', '✨', '🌟', '💫', '⚡', '💯', '🎉', '🎊', '🎈', '🎂', '🎁', '🏆', '🥇',
  '👏', '🙌', '🫶', '🤝', '🙏', '✌️', '🤞', '🤟', '🤘', '🤙', '👌', '🤌', '💪', '👀',
  '🐳', '🦄', '🐝', '🦋', '🦅', '🐺', '🦊', '🦁', '🐱', '🐶', '🐼', '🐨', '🐸', '🐵',
  '🌹', '🌸', '🌺', '🌻', '☀️', '🌙', '⭐', '❄️', '🌈', '☕', '🍕', '🍔', '🍓', '🚀',
];
const MOVE_CANCEL_THRESHOLD = 10;

// Haqiqiy SVG refraksiya konfiguratsiyalari (blur: 0 — oddiy blur emas)
const CTX_REACTION_CONFIG = {
  glassThickness: 62,
  bezelWidth: 18,
  ior: 1.6,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.46,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const CTX_MENU_CONFIG = {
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
  stiffness: 430,
  damping: 31,
  mass: 0.8,
};

const TOKEN_REGEX = /(@[a-zA-Z0-9_]{3,32}|https?:\/\/[^\s<]+|#[a-zA-Z0-9_\u0400-\u04FF]+)/g;

const splitUrlTrailing = (raw) => {
  let url = raw;
  let trailing = '';
  while (url.length > 0 && /[.,!?;:\]]$/.test(url)) {
    trailing = url.slice(-1) + trailing;
    url = url.slice(0, -1);
  }
  while (
    url.endsWith(')') &&
    (url.match(/\(/g)?.length || 0) < (url.match(/\)/g)?.length || 0)
  ) {
    trailing = ')' + trailing;
    url = url.slice(0, -1);
  }
  return { url, trailing };
};

const LiquidMenuSurface = ({
  config,
  radius = 22,
  menu = true,
  className = '',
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
  }, []);

  const handlePointerMove = useCallback((e) => {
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
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ptRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, []);

  return (
    <m.div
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
    </m.div>
  );
};

/**
 * Matn ichidagi @username, https:// va #hashtag larni Telegram uslubida
 * interaktiv (bosiladigan) va so'z bo'lmaydigan responsive elementlarga aylantiradi.
 */
export const FormattedText = memo(({ text, onMentionClick, isMe }) => {
  if (!text) return null;

  const parts = String(text).split(TOKEN_REGEX);

  return (
    <span className="lg-msg-text">
      {parts.map((part, index) => {
        if (!part) return null;

        // 1. Mentions: @username
        if (part.startsWith('@')) {
          const username = part.slice(1);
          return (
            <span
              key={index}
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('light');
                onMentionClick?.(username, e);
              }}
              className={`font-semibold cursor-pointer transition-opacity active:opacity-60 hover:underline ${
                isMe
                  ? 'text-sky-100 font-bold'
                  : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              {part}
            </span>
          );
        }

        // 2. Havolalar: https://... (oxiridagi nuqta/vergul ajratiladi)
        if (/^https?:\/\//.test(part)) {
          const { url, trailing } = splitUrlTrailing(part);
          return (
            <span key={index}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={`lg-msg-link underline font-medium transition-opacity hover:opacity-80 ${
                  isMe ? 'text-sky-100' : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {url}
              </a>
              {trailing}
            </span>
          );
        }

        // 3. Heshteglar: #hashtag
        if (part.startsWith('#')) {
          return (
            <span
              key={index}
              onClick={(e) => e.stopPropagation()}
              className={`font-medium cursor-pointer hover:underline ${
                isMe ? 'text-amber-200' : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {part}
            </span>
          );
        }

        // 4. Oddiy matn
        return part;
      })}
    </span>
  );
});

FormattedText.displayName = 'FormattedText';

const ContextMenuOverlay = ({
  isOpen, position, isMe, message, children,
  onReply, onEdit, onDelete, onReact, onCopy, onViewers, onPin, onForward, onClose,
  canEdit, canDelete, canReply, canForward, canReactGroup, canSeeViewersGroup, canPin, isPinned,
}) => {
  useHistoryBackClose(isOpen, onClose);

  const reactionsMeasureRef = useRef(null);
  const menuMeasureRef = useRef(null);
  const [layout, setLayout] = useState(null);
  const [allReactionsOpen, setAllReactionsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) setAllReactionsOpen(false);
  }, [isOpen]);

  const menuItems = [
    canReply && { icon: CornerUpLeft, label: 'Javob berish', action: onReply, color: 'text-neutral-900 dark:text-white' },
    canForward && { icon: Forward, label: 'Uzatish', action: onForward, color: 'text-neutral-900 dark:text-white' },
    message.content && { icon: Copy, label: 'Nusxa olish', action: onCopy, color: 'text-neutral-900 dark:text-white' },
    canPin && { icon: isPinned ? PinOff : Pin, label: isPinned ? "Bo'shatish" : 'Qadash', action: onPin, color: 'text-amber-600 dark:text-amber-400' },
    (isMe && canSeeViewersGroup) && { icon: Eye, label: "Ko'rganlar", action: onViewers, color: 'text-neutral-900 dark:text-white' },
    (canEdit && isMe) && { icon: Pencil, label: 'Tahrirlash', action: onEdit, color: 'text-[var(--accent)]' },
    canDelete && { icon: Trash2, label: "O'chirish", action: onDelete, color: 'text-red-600 dark:text-red-400' },
  ].filter(Boolean);

  // Escape va resize boshqaruvi
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    const handleResize = () => onClose?.();
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, onClose]);

  // Ekran chegaralaridan chiqmaydigan aniq Telegram stacking hisobi
  useLayoutEffect(() => {
    if (!isOpen || !position?.bubbleWidth) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const padX = 12;
    const safeTop = 52;
    const safeBottom = 22;
    const gap = 10;

    const reactW = Math.min(296, vw - padX * 2);
    const menuW = Math.min(252, vw - padX * 2);

    // +1px zaxira: subpiksel yaxlitlashda "Salom" kabi so'zlar sinmasligi uchun
    const previewW = Math.min(Math.ceil(position.bubbleWidth) + 1, vw - padX * 2);
    const previewLeft = Math.max(padX, Math.min(position.bubbleLeft, vw - padX - previewW));

    const reactH = canReactGroup
      ? Math.ceil(reactionsMeasureRef.current?.getBoundingClientRect().height || 52)
      : 0;
    const rawMenuH = menuItems.length > 0
      ? Math.ceil(menuMeasureRef.current?.scrollHeight || menuItems.length * 46 + 12)
      : 0;

    const availH = Math.max(180, vh - safeTop - safeBottom);
    const reactGap = reactH > 0 ? gap : 0;
    const menuGap = rawMenuH > 0 ? gap : 0;

    // Juda kichik landscape ekranda menyu scroll bo'lsin, kesilmasin
    const maxMenuH = Math.max(110, availH - reactH - reactGap - 84 - menuGap);
    const menuH = Math.min(rawMenuH, maxMenuH);

    const maxBubbleH = Math.max(72, availH - reactH - reactGap - menuH - menuGap);
    const clampedBubbleH = Math.min(Math.ceil(position.bubbleHeight || 48), maxBubbleH);

    const minBubbleTop = safeTop + reactH + reactGap;
    const maxBubbleTop = vh - safeBottom - menuH - menuGap - clampedBubbleH;
    const bubbleTop = Math.max(minBubbleTop, Math.min(position.bubbleTop, Math.max(minBubbleTop, maxBubbleTop)));

    const reactionsTop = Math.max(safeTop, bubbleTop - reactGap - reactH);
    const menuTop = Math.min(vh - safeBottom - menuH, bubbleTop + clampedBubbleH + menuGap);

    const anchorRight = previewLeft + previewW;
    const reactLeft = isMe
      ? Math.max(padX, Math.min(anchorRight - reactW, vw - padX - reactW))
      : Math.max(padX, Math.min(previewLeft, vw - padX - reactW));

    const menuLeft = isMe
      ? Math.max(padX, Math.min(anchorRight - menuW, vw - padX - menuW))
      : Math.max(padX, Math.min(previewLeft, vw - padX - menuW));

    setLayout({
      previewW,
      previewLeft,
      bubbleTop,
      clampedBubbleH,
      isBubbleScrollable: position.bubbleHeight > maxBubbleH,
      reactW,
      reactLeft,
      reactionsTop,
      menuW,
      menuLeft,
      menuTop,
      menuMaxH: menuH,
    });
  }, [isOpen, position, isMe, canReactGroup, menuItems.length]);

  if (!isOpen || !position?.bubbleWidth || typeof document === 'undefined') return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const fallbackPreviewW = Math.min(Math.ceil(position.bubbleWidth) + 1, vw - 24);
  const fallbackLeft = Math.max(12, Math.min(position.bubbleLeft, vw - 12 - fallbackPreviewW));

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] pointer-events-auto select-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      {/* Yengil qoraytirilgan fon — heavy backdrop-blur yo'q, shisha chetlarida haqiqiy chat sinadi */}
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 bg-black/28 dark:bg-black/48"
        aria-hidden="true"
      />

      {/* 1. Pufakcha Preview */}
      <m.div
        initial={{ scale: 1, opacity: 0.85 }}
        animate={{ scale: 1.015, opacity: 1 }}
        exit={{ scale: 0.98, opacity: 0 }}
        transition={springTransition}
        className="fixed z-10 lg-ctx-preview-wrap pointer-events-auto"
        style={{
          top: layout ? layout.bubbleTop : position.bubbleTop,
          left: layout ? layout.previewLeft : fallbackLeft,
          width: layout ? layout.previewW : fallbackPreviewW,
          maxHeight: layout ? layout.clampedBubbleH : undefined,
          overflowY: layout?.isBubbleScrollable ? 'auto' : 'visible',
          transformOrigin: isMe ? 'right center' : 'left center',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </m.div>

      {/* 2. Reaksiyalar kapsulasi (Haqiqiy SVG refraksiya) */}
      {canReactGroup && (
        <div
          ref={reactionsMeasureRef}
          className="fixed z-20 pointer-events-none"
          style={{
            top: layout ? layout.reactionsTop : Math.max(52, position.bubbleTop - 62),
            left: layout ? layout.reactLeft : fallbackLeft,
            width: layout ? layout.reactW : Math.min(296, vw - 24),
            visibility: layout ? 'visible' : 'hidden',
          }}
        >
          <LiquidMenuSurface
            config={CTX_REACTION_CONFIG}
            radius={999}
            menu={false}
            initial={{ opacity: 0, scale: 0.84, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.84, y: 8 }}
            transition={springTransition}
            onClick={(e) => e.stopPropagation()}
            className="lg-ctx-reactions relative w-full rounded-full px-2.5 py-2"
          >
            <div className="relative z-10 flex items-center justify-between gap-0.5">
              {REACTIONS.map((emoji) => (
                <m.button
                  key={emoji}
                  type="button"
                  whileTap={{ scale: 0.82 }}
                  onClick={() => {
                    triggerHaptic('light');
                    onReact(emoji);
                    onClose();
                  }}
                  aria-label={emoji}
                  className="lg-ctx-emoji w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-full text-[21px] sm:text-[23px] leading-none bg-transparent border-0 cursor-pointer shrink-0"
                >
                  {emoji}
                </m.button>
              ))}
              <m.button
                type="button"
                whileTap={{ scale: 0.85 }}
                onClick={() => {
                  triggerHaptic('light');
                  setAllReactionsOpen((v) => !v);
                }}
                aria-label="Barcha reaksiyalar"
                className="w-8 h-8 flex items-center justify-center rounded-full bg-black/10 dark:bg-white/15 text-neutral-800 dark:text-white border-0 cursor-pointer shrink-0"
              >
                <ChevronDown
                  size={16}
                  className={`transition-transform duration-200 ${allReactionsOpen ? 'rotate-180' : ''}`}
                />
              </m.button>
            </div>
          </LiquidMenuSurface>

          <AnimatePresence>
            {allReactionsOpen && (
              <m.div
                initial={{ opacity: 0, y: -6, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.95 }}
                transition={{ duration: 0.16 }}
                onClick={(e) => e.stopPropagation()}
                className="lg-ctx-menu lg-chat-menu pointer-events-auto mt-2 w-full rounded-[22px] p-2.5 max-h-[210px] overflow-y-auto custom-scrollbar"
              >
                <div className="relative z-10 grid grid-cols-7 gap-1">
                  {MORE_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        onReact(emoji);
                        onClose();
                      }}
                      className="h-9 flex items-center justify-center rounded-xl text-[20px] hover:bg-black/10 dark:hover:bg-white/15 active:scale-110 transition-all bg-transparent border-0 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* 3. Kontekst menyu (Haqiqiy SVG refraksiya) */}
      {menuItems.length > 0 && (
        <div
          className="fixed z-20 pointer-events-none"
          style={{
            top: layout ? layout.menuTop : position.bubbleTop + (position.bubbleHeight || 48) + 10,
            left: layout ? layout.menuLeft : fallbackLeft,
            width: layout ? layout.menuW : Math.min(252, vw - 24),
            visibility: layout ? 'visible' : 'hidden',
          }}
        >
          <LiquidMenuSurface
            config={CTX_MENU_CONFIG}
            radius={22}
            menu={true}
            role="menu"
            initial={{ opacity: 0, scale: 0.88, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.88, y: -8 }}
            transition={{ ...springTransition, delay: 0.03 }}
            onClick={(e) => e.stopPropagation()}
            className="lg-ctx-menu relative w-full rounded-[22px] p-1.5"
          >
            <div
              ref={menuMeasureRef}
              className="relative z-10 flex flex-col overflow-y-auto overscroll-contain"
              style={{ maxHeight: layout ? layout.menuMaxH : undefined }}
            >
              {menuItems.map((item, idx) => (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    triggerHaptic('light');
                    item.action();
                    onClose();
                  }}
                  className={`lg-ctx-item w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[14px] text-[14.5px] font-bold tracking-[-0.01em] bg-transparent hover:bg-black/[0.06] dark:hover:bg-white/[0.09] active:scale-[0.98] transition-all border-0 cursor-pointer text-left ${item.color} ${
                    idx !== 0 ? 'mt-0.5' : ''
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  <item.icon size={18} strokeWidth={2.3} className="shrink-0" />
                </button>
              ))}
            </div>
          </LiquidMenuSurface>
        </div>
      )}
    </div>,
    document.body
  );
};

const BaseBubble = (props) => {
  const {
    message,
    children,
    onDelete,
    onReact,
    onPin,
    onUserClick,
    onMentionClick,
    onScrollToMessage,
    role,
    showAvatar,
    showName,
    groupSettings,
    noBubble = false,
  } = props;

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector(selectUser);
  // BUG FIX: useSelector conditional return'dan OLDIN chaqiriladi (Rules of Hooks)
  const activeGroup = useSelector((s) =>
    s.groups?.groups?.find((g) => g.id === message?.group_id)
  );

  const { canDeleteMessage, canReact, canSeeViewers, canPinMessages } = usePermissions(groupSettings);

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuData, setMenuData] = useState({});
  const [viewersOpen, setViewersOpen] = useState(false);
  const [forwardOpen, setForwardOpen] = useState(false);
  const [reactionSheet, setReactionSheet] = useState(null);

  const bubbleRef = useRef(null);
  const longPressTimer = useRef(null);
  const touchStartPos = useRef({ x: 0, y: 0 });
  const isCancelledRef = useRef(false);

  const isMe = message.user_id === currentUser?.id;
  const isDeleted = message.is_deleted_for_all;
  const fullName = message.profiles
    ? `${message.profiles.first_name ?? ''} ${message.profiles.last_name ?? ''}`.trim() || 'Foydalanuvchi'
    : 'Foydalanuvchi';

  const handleOpenMenu = useCallback(() => {
    if (isDeleted || !bubbleRef.current) return;
    triggerHaptic('medium');

    const rect = bubbleRef.current.getBoundingClientRect();
    setMenuData({
      bubbleTop: rect.top,
      bubbleLeft: rect.left,
      bubbleWidth: rect.width,
      bubbleHeight: rect.height,
    });
    setMenuOpen(true);
  }, [isDeleted]);

  const onTouchStart = (e) => {
    isCancelledRef.current = false;
    const t = e.touches[0];
    touchStartPos.current = { x: t.clientX, y: t.clientY };
    longPressTimer.current = setTimeout(() => {
      if (!isCancelledRef.current) handleOpenMenu();
    }, 380);
  };

  const onTouchMove = (e) => {
    const t = e.touches[0];
    const dx = Math.abs(t.clientX - touchStartPos.current.x);
    const dy = Math.abs(t.clientY - touchStartPos.current.y);
    if (dx > MOVE_CANCEL_THRESHOLD || dy > MOVE_CANCEL_THRESHOLD) {
      isCancelledRef.current = true;
      clearTimeout(longPressTimer.current);
    }
  };

  const onTouchEnd = () => {
    clearTimeout(longPressTimer.current);
  };

  useEffect(() => {
    return () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
    };
  }, []);

  const handleReactionPillTap = (emoji, reactorsForEmoji) => {
    const iReacted = reactorsForEmoji.some((r) => r.user_id === currentUser?.id);
    if (iReacted && reactorsForEmoji.length === 1) {
      onReact(message.id, emoji);
    } else {
      setReactionSheet({ emoji, reactors: reactorsForEmoji });
    }
  };

  if (isDeleted) {
    return (
      <div className={`flex items-end gap-2 px-2 sm:px-3 py-0.5 w-full max-w-full min-w-0 ${isMe ? 'flex-row-reverse' : ''}`}>
        <div className="lg-msg-deleted px-3 py-1.5 rounded-[16px] text-[12px] font-medium text-neutral-500 dark:text-white/50 flex items-center gap-1.5">
          <Trash2 size={12} className="opacity-65 shrink-0" />
          <span className="whitespace-nowrap">Xabar o'chirildi</span>
        </div>
      </div>
    );
  }

  const groupedReactions = (message.reactions || []).reduce((acc, r) => {
    if (!acc[r.reaction]) acc[r.reaction] = [];
    acc[r.reaction].push(r);
    return acc;
  }, {});

  const isPrivateChat =
    activeGroup?.type === 'private' ||
    activeGroup?.type === 'direct' ||
    activeGroup?.type === 'joraai';
  const isChannelChat = activeGroup?.type === 'channel' || activeGroup?.is_channel === true;
  const viewCount = message.views_count ?? message.reads?.length ?? 0;
  const isPlainString = typeof children === 'string';
  const timeText = formatMessageTime(message.created_at);

  const metaContent = (
    <>
      {message.is_edited && (
        <span className={isMe ? 'text-white/75' : 'text-neutral-500 dark:text-white/50'}>
          tahrirlangan
        </span>
      )}
      <span className={`font-medium ${isMe ? 'text-white/85' : 'text-neutral-500 dark:text-white/60'}`}>
        {timeText}
      </span>
      {isChannelChat && (
        <span className={`inline-flex items-center gap-0.5 font-medium ${isMe ? 'text-white/85' : 'text-neutral-500 dark:text-white/60'}`}>
          <Eye size={11} className="shrink-0" />
          {viewCount}
        </span>
      )}
      {isMe && !isChannelChat && (
        <button
          type="button"
          className="cursor-pointer bg-transparent border-0 p-0 inline-flex items-center"
          onClick={(e) => {
            e.stopPropagation();
            setViewersOpen(true);
          }}
          aria-label="Ko'rganlar"
        >
          {message.reads?.length > 0 ? (
            <CheckCheck size={14} className="text-sky-100 shrink-0" />
          ) : (
            <Check size={14} className="text-white/85 shrink-0" />
          )}
        </button>
      )}
    </>
  );

  const renderBubble = (isPreview = false) => (
    <div
      ref={isPreview ? undefined : bubbleRef}
      className={
        noBubble
          ? `relative flex flex-col max-w-full min-w-0 bg-transparent border-0 p-0 shadow-none ${
              isPreview ? 'lg-msg-bubble-preview' : ''
            }`
          : `lg-msg-bubble ${
              isMe ? 'lg-msg-bubble-me' : 'lg-msg-bubble-them'
            } ${isPreview ? 'lg-msg-bubble-preview' : ''}`
      }
    >
      {message.forwarded_from_name && (
        <button
          type="button"
          onClick={async (e) => {
            e.stopPropagation();
            if (message.forwarded_from_user_id) {
              navigate(`/profile/${message.forwarded_from_user_id}`);
              return;
            }
            if (message.forwarded_from_group_id) {
              const { data } = await supabase
                .from('groups')
                .select('id, is_public, type')
                .eq('id', message.forwarded_from_group_id)
                .maybeSingle();
              if (data && (data.is_public || data.type === 'public')) {
                navigate(`/chat/${data.id}`);
              } else {
                showToast('Yopiq guruh yoki kanal', 'info');
              }
            }
          }}
          className={`relative z-10 flex items-center gap-1 pb-1 max-w-full min-w-0 text-[11.5px] font-semibold hover:underline cursor-pointer text-left bg-transparent border-0 p-0 ${
            isMe ? 'text-white/90' : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
          }`}
        >
          <Forward size={11} className="shrink-0" />
          <span className="truncate">{message.forwarded_from_name}</span>
        </button>
      )}

      {message.is_pinned && (
        <div
          className={`relative z-10 flex items-center gap-1 pb-1 text-[10px] font-bold uppercase tracking-wide ${
            isMe ? 'text-white/75' : 'text-neutral-500 dark:text-white/55'
          }`}
        >
          <Pin size={10} className="shrink-0" />
          <span className="whitespace-nowrap">Qadalgan</span>
        </div>
      )}

      {isPlainString ? (
        <>
          <div className="lg-msg-text-flow" dir="auto">
            <FormattedText text={children} onMentionClick={onMentionClick} isMe={isMe} />
            {/* Vaqt bilan to'qnashmasligi uchun aniq o'lchamli ko'rinmas zaxira joy */}
            <span className="lg-msg-meta-spacer" aria-hidden="true">
              {message.is_edited && <span>tahrirlangan</span>}
              <span>{timeText}</span>
              {isChannelChat && (
                <span className="inline-flex items-center gap-0.5">
                  <Eye size={11} />
                  {viewCount}
                </span>
              )}
              {isMe && !isChannelChat && <CheckCheck size={14} />}
            </span>
          </div>
          <div className="lg-msg-meta lg-msg-meta-float">{metaContent}</div>
        </>
      ) : noBubble ? (
        <>
          <div className="lg-msg-content" dir="auto">
            {children}
          </div>
          <div className={`relative z-10 flex pt-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
            <div className="lg-msg-meta px-2 py-0.5 rounded-full bg-black/40 dark:bg-black/55 backdrop-blur-md border border-white/20 text-white shadow-sm">
              {metaContent}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="lg-msg-content" dir="auto">
            {children}
          </div>
          <div className={`relative z-10 flex pt-1 ${isMe ? 'justify-end' : 'justify-end'}`}>
            <div className="lg-msg-meta">{metaContent}</div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <div
        className={`relative flex items-end gap-1.5 sm:gap-2 px-2 sm:px-3 py-0.5 w-full max-w-full min-w-0 ${
          noBubble ? '' : 'overflow-x-clip'
        } ${isMe ? 'flex-row-reverse' : ''}`}
      >
        {!isMe && (
          showAvatar ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUserClick?.();
              }}
              aria-label={`${fullName} profili`}
              className="shrink-0 mb-0.5 rounded-full cursor-pointer active:scale-90 transition-transform bg-transparent border-0 p-0"
            >
              <Avatar
                src={message.profiles?.avatar_url}
                firstName={message.profiles?.first_name || fullName}
                lastName={message.profiles?.last_name}
                size="sm"
                isRound
              />
            </button>
          ) : (
            !isPrivateChat && <div className="w-8 shrink-0" aria-hidden="true" />
          )
        )}

        <div
          className={`lg-msg-interact relative flex flex-col ${
            noBubble
              ? isMe
                ? 'items-end shrink-0'
                : 'items-start shrink-0'
              : isMe
                ? 'lg-msg-col items-end'
                : showAvatar
                  ? 'lg-msg-col-them-avatar items-start'
                  : 'lg-msg-col items-start'
          }`}
          onContextMenu={(e) => {
            e.preventDefault();
            handleOpenMenu();
          }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
        >
          {!isMe && showName && (
            <button
              type="button"
              className="flex items-center gap-1.5 mb-1 ml-1 max-w-full min-w-0 cursor-pointer active:opacity-70 transition-opacity bg-transparent border-0 p-0"
              onClick={() => onUserClick?.()}
            >
              <span className="text-[12.5px] font-semibold text-[var(--accent)] dark:text-[var(--accent-light)] truncate">
                {fullName}
              </span>
              {!isPrivateChat && role === 'owner' && (
                <span className="text-[9px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded border border-amber-500/25 uppercase tracking-wide shrink-0 whitespace-nowrap">
                  Asoschi
                </span>
              )}
              {!isPrivateChat && role === 'admin' && (
                <span className="text-[9px] font-bold bg-[var(--accent)]/15 text-[var(--accent)] px-1.5 py-0.5 rounded border border-[var(--accent)]/25 uppercase tracking-wide shrink-0 whitespace-nowrap">
                  Admin
                </span>
              )}
            </button>
          )}

          {message.reply_message && (
            <button
              type="button"
              className="w-full max-w-full min-w-0 mb-1 cursor-pointer active:scale-[0.98] transition-transform text-left bg-transparent border-0 p-0"
              onClick={() => onScrollToMessage?.(message.reply_message.id)}
            >
              <div className="lg-msg-reply px-2.5 py-1.5 rounded-[12px] overflow-hidden min-w-0">
                <p className="font-bold text-[11.5px] text-[var(--accent)] dark:text-[var(--accent-light)] truncate leading-snug">
                  {message.reply_message.profiles?.first_name}
                </p>
                <p className="text-[11.5px] text-neutral-700 dark:text-white/80 truncate leading-snug">
                  {message.reply_message.content}
                </p>
              </div>
            </button>
          )}

          {renderBubble(false)}

          {Object.keys(groupedReactions).length > 0 && (
            <div
              className={`flex flex-wrap gap-1 -mt-1 z-10 px-1.5 max-w-full min-w-0 ${
                isMe ? 'justify-end' : 'justify-start'
              }`}
            >
              {Object.entries(groupedReactions).map(([emoji, reactors]) => {
                const iReacted = reactors.some((r) => r.user_id === currentUser?.id);
                return (
                  <m.button
                    key={emoji}
                    type="button"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => handleReactionPillTap(emoji, reactors)}
                    className={`lg-msg-reaction rounded-full px-2 py-0.5 text-[11.5px] flex items-center gap-1 cursor-pointer ${
                      iReacted ? 'lg-msg-reaction-mine' : ''
                    }`}
                  >
                    <span>{emoji}</span>
                    <span className="font-bold text-neutral-800 dark:text-white/95 tabular-nums">
                      {reactors.length}
                    </span>
                  </m.button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <ContextMenuOverlay
            isOpen={menuOpen}
            position={menuData}
            isMe={isMe}
            message={message}
            canEdit={isMe}
            canDelete={canDeleteMessage(message.user_id, currentUser?.id)}
            canReply
            canForward={(groupSettings?.allow_forwarding ?? activeGroup?.allow_forwarding) !== false}
            canReactGroup={canReact}
            canSeeViewersGroup={canSeeViewers}
            canPin={canPinMessages}
            isPinned={message.is_pinned}
            onClose={() => setMenuOpen(false)}
            onReply={() => dispatch(setReplyTo(message))}
            onForward={() => setForwardOpen(true)}
            onEdit={() => dispatch(setEditingMessage(message))}
            onCopy={() => {
              try {
                navigator.clipboard?.writeText(message.content || '');
                showToast('Nusxa olindi', 'success', { duration: 1200 });
              } catch {
                showToast("Nusxa olib bo'lmadi", 'error');
              }
            }}
            onDelete={() => onDelete(message.id)}
            onReact={(emoji) => onReact(message.id, emoji)}
            onViewers={() => setViewersOpen(true)}
            onPin={() => onPin?.(message.id, !message.is_pinned)}
          >
            {renderBubble(true)}
          </ContextMenuOverlay>
        )}
      </AnimatePresence>

      {viewersOpen && (
        <ViewersModal
          isOpen={viewersOpen}
          onClose={() => setViewersOpen(false)}
          reads={message.reads}
        />
      )}
      {forwardOpen && (
        <ForwardMessageModal
          isOpen={forwardOpen}
          onClose={() => setForwardOpen(false)}
          message={message}
          sourceGroup={activeGroup}
        />
      )}
      {reactionSheet && (
        <ReactionViewersSheet
          isOpen={!!reactionSheet}
          emoji={reactionSheet.emoji}
          reactors={reactionSheet.reactors}
          onClose={() => setReactionSheet(null)}
        />
      )}
    </>
  );
};

export default BaseBubble;