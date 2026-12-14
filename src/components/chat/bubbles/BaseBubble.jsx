import { useState, useRef, useCallback, memo } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  CornerUpLeft, Pencil, Trash2, Check, CheckCheck, Eye, Copy, Pin, PinOff, Forward
} from 'lucide-react';

import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../config/supabaseClient';
import { selectUser } from '../../../redux/authSlice';
import { setReplyTo, setEditingMessage } from '../../../redux/chatSlice';
import { usePermissions } from '../../../hooks/usePermissions';
import { useHistoryBackClose } from '../../../hooks/useHistoryBackClose';
import { formatMessageTime } from '../../../utils/formatters';
import { showToast, triggerHaptic } from '../../../utils/notificationManager';
import Avatar from '../../ui/Avatar';
import ViewersModal from '../viewers/ViewersModal';
import ReactionViewersSheet from '../ReactionViewersSheet';
import ForwardMessageModal from '../ForwardMessageModal';

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const MOVE_CANCEL_THRESHOLD = 10;

/**
 * Matn ichidagi @username, https:// va #hashtag larni Telegram stilingizda
 * interaktiv (bosiladigan) elementlarga aylantiruvchi komponent.
 */
export const FormattedText = memo(({ text, onMentionClick, isMe }) => {
  if (!text) return null;

  // @username, URL va #hashtag larni ajratuvchi RegEx
  const regex = /(@[a-zA-Z0-9_]{3,32}|https?:\/\/[^\s]+|#[a-zA-Z0-9_]+)/g;
  const parts = text.split(regex);

  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part, index) => {
        // 1. Mentions: @username
        if (part.startsWith('@')) {
          const username = part.slice(1);
          return (
            <span
              key={index}
              onClick={(e) => {
                e.stopPropagation(); // Bubble touch/longpress hodisasini to'xtatadi
                triggerHaptic('light');
                onMentionClick?.(username, e);
              }}
              className={`font-semibold cursor-pointer transition-opacity active:opacity-60 hover:underline ${
                isMe
                  ? 'text-sky-200 dark:text-sky-200 font-bold'
                  : 'text-[var(--accent)] dark:text-[var(--accent-light)]'
              }`}
            >
              {part}
            </span>
          );
        }

        // 2. Havolalar: https://...
        if (part.match(/^https?:\/\//)) {
          return (
            <a
              key={index}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`underline font-medium break-all transition-opacity hover:opacity-80 ${
                isMe ? 'text-sky-100' : 'text-blue-600 dark:text-blue-400'
              }`}
            >
              {part}
            </a>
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

const ContextMenuOverlay = ({
  isOpen, position, isMe, message, children,
  onReply, onEdit, onDelete, onReact, onCopy, onViewers, onPin, onForward, onClose,
  canEdit, canDelete, canReply, canForward, canReactGroup, canSeeViewersGroup, canPin, isPinned,
}) => {
  useHistoryBackClose(isOpen, onClose);
  if (!isOpen) return null;

  const menuItems = [
    canReply && { icon: CornerUpLeft, label: 'Javob berish', action: onReply, color: 'text-neutral-900 dark:text-white' },
    canForward && { icon: Forward, label: 'Uzatish', action: onForward, color: 'text-neutral-900 dark:text-white' },
    message.content && { icon: Copy, label: 'Nusxa olish', action: onCopy, color: 'text-neutral-900 dark:text-white' },
    canPin && { icon: isPinned ? PinOff : Pin, label: isPinned ? 'Bo\'shatish' : 'Qadash', action: onPin, color: 'text-amber-500' },
    (isMe && canSeeViewersGroup) && { icon: Eye, label: "Ko'rganlar", action: onViewers, color: 'text-neutral-900 dark:text-white' },
    (canEdit && isMe) && { icon: Pencil, label: 'Tahrirlash', action: onEdit, color: 'text-[var(--accent)]' },
    canDelete && { icon: Trash2, label: "O'chirish", action: onDelete, color: 'text-red-500' },
  ].filter(Boolean);

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-auto" onClick={onClose}>
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="absolute inset-0 bg-black/20 dark:bg-black/50 backdrop-blur-md"
      />

      <div className="relative z-10 w-full h-full pointer-events-none">
        <m.div
          initial={{ scale: 1, opacity: 0.8 }}
          animate={{ scale: 1.04, opacity: 1 }}
          exit={{ scale: 1, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          className="absolute pointer-events-auto"
          style={{
            top: position.bubbleTop,
            left: position.bubbleLeft,
            width: position.bubbleWidth,
            transformOrigin: isMe ? 'right center' : 'left center',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </m.div>

        <m.div
          initial={{ opacity: 0, scale: 0.8, y: position.isBottomSpace ? -10 : 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: position.isBottomSpace ? -10 : 10 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25, delay: 0.05 }}
          className="absolute pointer-events-auto flex flex-col gap-2 min-w-[240px] max-w-[calc(100vw-24px)]"
          style={{
            top: position.menuTop,
            left: isMe ? undefined : Math.max(10, position.bubbleLeft),
            right: isMe ? Math.max(10, window.innerWidth - (position.bubbleLeft + position.bubbleWidth)) : undefined,
            transformOrigin: position.isBottomSpace ? 'top' : 'bottom',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {canReactGroup && (
            <div className="flex items-center justify-between bg-white/95 dark:bg-[#1c1c1e]/90 backdrop-blur-2xl px-3 py-2.5 rounded-full border border-neutral-200 dark:border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.4)] transition-colors duration-300">
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => { onReact(emoji); onClose(); }}
                  className="text-[22px] hover:scale-125 hover:-translate-y-1 transition-all duration-200 p-1 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {menuItems.length > 0 && (
            <div className="bg-white/95 dark:bg-[#1c1c1e]/90 backdrop-blur-2xl rounded-2xl overflow-hidden border border-neutral-200 dark:border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.4)] flex flex-col transition-colors duration-300">
              {menuItems.map((item, idx) => (
                <button
                  key={item.label}
                  onClick={() => { item.action(); onClose(); }}
                  className={`flex items-center justify-between px-4 py-3.5 text-[15px] font-medium hover:bg-neutral-100 dark:hover:bg-white/10 active:bg-neutral-200 dark:active:bg-white/20 transition-colors duration-200 ${item.color} ${idx !== 0 ? 'border-t border-neutral-100 dark:border-white/5' : ''}`}
                >
                  {item.label} <item.icon size={18} strokeWidth={2.5} />
                </button>
              ))}
            </div>
          )}
        </m.div>
      </div>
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
    onMentionClick, // <-- Yangi prop: @username bosilganda ishlaydi
    onScrollToMessage,
    role,
    showAvatar,
    showName,
    groupSettings
  } = props;

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const currentUser = useSelector(selectUser);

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
  const fullName = message.profiles ? `${message.profiles.first_name ?? ''} ${message.profiles.last_name ?? ''}`.trim() : 'Foydalanuvchi';

  const handleOpenMenu = useCallback(() => {
    if (isDeleted || !bubbleRef.current) return;
    triggerHaptic('medium');

    const rect = bubbleRef.current.getBoundingClientRect();
    const menuHeightEstimate = 270;
    const bottomReserved = 120; // ChatInput va safe-area uchun bo'sh joy
    const isBottomSpace = (window.innerHeight - bottomReserved - rect.bottom) > menuHeightEstimate;

    setMenuData({
      bubbleTop: rect.top,
      bubbleLeft: rect.left,
      bubbleWidth: rect.width,
      menuTop: isBottomSpace
        ? rect.bottom + 12
        : Math.max(56, rect.top - menuHeightEstimate - 12),
      isBottomSpace,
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
      <div className={`flex items-end gap-2 px-3 py-1 ${isMe ? 'flex-row-reverse' : ''}`}>
        <div className="px-3 py-1.5 rounded-[14px] text-[12px] font-medium text-neutral-400 dark:text-white/40 border border-neutral-200 dark:border-white/5 bg-neutral-50 dark:bg-white/5 flex items-center gap-1.5 transition-colors duration-300">
          <Trash2 size={12} className="opacity-60" /> Xabar o'chirildi
        </div>
      </div>
    );
  }

  const groupedReactions = (message.reactions || []).reduce((acc, r) => {
    if (!acc[r.reaction]) acc[r.reaction] = [];
    acc[r.reaction].push(r);
    return acc;
  }, {});

  // Agar children oddiy matn (string) bo'lsa, uni FormattedText bilan formatlaymiz.
  // Aks holda kelgan children (rasm, fayl va b.) o'zi ko'rsatiladi.
  const renderedContent = typeof children === 'string' ? (
    <FormattedText text={children} onMentionClick={onMentionClick} isMe={isMe} />
  ) : (
    children
  );

  const activeGroup = useSelector((s) => s.groups?.groups?.find((g) => g.id === message?.group_id));
  const isPrivateChat = activeGroup?.type === 'private' || activeGroup?.type === 'direct' || activeGroup?.type === 'joraai';
  const isChannelChat = activeGroup?.type === 'channel' || activeGroup?.is_channel === true;
  const viewCount = message.views_count ?? message.reads?.length ?? 0;

  const bubbleContent = (
    <div
      className={`relative overflow-hidden shadow-sm transition-all duration-300 ${
        isMe
          ? 'bg-[var(--accent)] text-white rounded-[20px] rounded-br-sm px-3.5 py-2'
          : 'bg-[#e9e9eb] dark:bg-[#262628] text-neutral-900 dark:text-white rounded-[20px] rounded-bl-sm border border-neutral-200/50 dark:border-white/5 px-3.5 py-2'
      }`}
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
          className={`flex items-center gap-1 pb-1 text-[11px] font-semibold hover:underline cursor-pointer text-left ${isMe ? 'text-white/85' : 'text-[var(--accent)]'}`}
        >
          <Forward size={11} className="shrink-0" />
          <span className="truncate">{message.forwarded_from_name}</span>
        </button>
      )}

      {message.is_pinned && (
        <div className={`flex items-center gap-1 pb-1 text-[10px] font-bold uppercase tracking-wide ${isMe ? 'text-white/70' : 'text-neutral-500 dark:text-white/50'}`}>
          <Pin size={10} /> Qadalgan
        </div>
      )}

      {renderedContent}

      <div className={`flex items-center gap-1.5 pt-1 opacity-70 ${isMe ? 'justify-end' : 'justify-start'}`}>
        {message.is_edited && (
          <span className={`text-[10px] ${isMe ? 'text-white/70' : 'text-neutral-500 dark:text-white/50'}`}>tahrirlangan</span>
        )}
        <span className={`text-[10px] font-medium tabular-nums ${isMe ? 'text-white/80' : 'text-neutral-500 dark:text-white/60'}`}>{formatMessageTime(message.created_at)}</span>
        {isChannelChat && (
          <span className={`inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums ${isMe ? 'text-white/80' : 'text-neutral-500 dark:text-white/60'}`}>
            <Eye size={11} />
            {viewCount}
          </span>
        )}
        {isMe && !isChannelChat && (
          <button type="button" className="cursor-pointer" onClick={(e) => { e.stopPropagation(); setViewersOpen(true); }}>
            {(message.reads?.length > 0) ? <CheckCheck size={14} className="text-[var(--accent-light)]" /> : <Check size={14} className="text-white/80" />}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className={`relative flex items-end gap-2 px-2 py-0.5 w-full ${isMe ? 'flex-row-reverse' : ''}`}>
        {!isMe && showAvatar && (
          <button type="button" className="cursor-pointer z-10 active:scale-95 transition-transform shrink-0" onClick={() => onUserClick?.()}>
            <Avatar src={message.profiles?.avatar_url} firstName={message.profiles?.first_name} lastName={message.profiles?.last_name} userId={message.user_id} size="sm" />
          </button>
        )}

        <div
          ref={bubbleRef}
          className={`relative flex flex-col max-w-[80%] ${isMe ? 'items-end' : 'items-start'}`}
          onContextMenu={(e) => { e.preventDefault(); handleOpenMenu(); }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          style={{ WebkitUserSelect: 'none', userSelect: 'none', touchAction: 'pan-y' }}
        >
          {!isMe && showName && (
            <button type="button" className="flex items-center gap-1.5 mb-1 ml-1 cursor-pointer active:opacity-70 transition-opacity" onClick={() => onUserClick?.()}>
              <span className="text-[12px] font-semibold text-[var(--accent)] dark:text-[var(--accent-light)]">{fullName}</span>
              {!isPrivateChat && role === 'owner' && <span className="text-[9px] font-bold bg-amber-500/15 text-amber-500 px-1.5 py-0.5 rounded border border-amber-500/20 uppercase tracking-wide">Asoschi</span>}
              {!isPrivateChat && role === 'admin' && <span className="text-[9px] font-bold bg-[var(--accent)]/15 text-[var(--accent)] px-1.5 py-0.5 rounded border border-[var(--accent)]/20 uppercase tracking-wide">Admin</span>}
            </button>
          )}

          {message.reply_message && (
            <button type="button" className="w-full mb-1 cursor-pointer active:scale-[0.98] transition-transform text-left" onClick={() => onScrollToMessage(message.reply_message.id)}>
              <div className="bg-neutral-100 dark:bg-white/10 backdrop-blur-sm border-l-[3px] border-[var(--accent)] dark:border-l-[var(--accent-light)] px-2.5 py-1.5 rounded-lg text-[12px] truncate overflow-hidden transition-colors duration-300">
                <p className="font-bold text-[var(--accent)] dark:text-[var(--accent-light)] mb-0.5">{message.reply_message.profiles?.first_name}</p>
                <p className="truncate text-neutral-600 dark:text-white/80 text-[11px] transition-colors duration-300">{message.reply_message.content}</p>
              </div>
            </button>
          )}

          {bubbleContent}

          {Object.keys(groupedReactions).length > 0 && (
            <div className={`flex flex-wrap gap-1 mt-[-8px] z-10 px-2 ${isMe ? 'justify-end' : 'justify-start'}`}>
              {Object.entries(groupedReactions).map(([emoji, reactors]) => {
                const iReacted = reactors.some((r) => r.user_id === currentUser?.id);
                return (
                  <m.button
                    type="button"
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    key={emoji}
                    onClick={() => handleReactionPillTap(emoji, reactors)}
                    className={`border rounded-full px-1.5 py-0.5 text-[11px] flex items-center gap-1 shadow-sm backdrop-blur-md transition-colors duration-300 active:scale-90 ${
                      iReacted
                        ? 'bg-[var(--accent)]/15 border-[var(--accent)]/40'
                        : 'bg-white dark:bg-[#1c1c1e] border-neutral-200 dark:border-white/10'
                    }`}
                  >
                    {emoji} <span className="font-bold text-neutral-700 dark:text-white/90 transition-colors duration-300">{reactors.length}</span>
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
            canForward={(props.groupSettings?.allow_forwarding ?? activeGroup?.allow_forwarding) !== false}
            canReactGroup={canReact}
            canSeeViewersGroup={canSeeViewers}
            canPin={canPinMessages}
            isPinned={message.is_pinned}
            onClose={() => setMenuOpen(false)}
            onReply={() => dispatch(setReplyTo(message))}
            onForward={() => setForwardOpen(true)}
            onEdit={() => dispatch(setEditingMessage(message))}
            onCopy={() => { navigator.clipboard.writeText(message.content || ''); showToast('Nusxa olindi', 'success', { duration: 1200 }); }}
            onDelete={() => onDelete(message.id)}
            onReact={(emoji) => onReact(message.id, emoji)}
            onViewers={() => setViewersOpen(true)}
            onPin={() => onPin?.(message.id, !message.is_pinned)}
          >
            <div className={isMe ? 'flex flex-col items-end' : 'flex flex-col items-start'}>
              {bubbleContent}
            </div>
          </ContextMenuOverlay>
        )}
      </AnimatePresence>

      {viewersOpen && <ViewersModal isOpen={viewersOpen} onClose={() => setViewersOpen(false)} reads={message.reads} />}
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
