import React, { memo, useMemo } from 'react';
import { m } from 'framer-motion';
import { Check, Radio, Users, Image as ImageIcon, Video, Mic, FileText, MapPin, BarChart3, Ban } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { uz } from 'date-fns/locale';
import Avatar from '../ui/Avatar';

const TYPE_PREVIEW = {
  image: { Icon: ImageIcon, label: 'Rasm' },
  video: { Icon: Video, label: 'Video' },
  audio: { Icon: Mic, label: 'Audio' },
  voice_note: { Icon: Mic, label: 'Ovozli xabar' },
  video_note: { Icon: Video, label: 'Videoxabar' },
  file: { Icon: FileText, label: 'Fayl' },
  location: { Icon: MapPin, label: 'Joylashuv' },
  poll: { Icon: BarChart3, label: "So'rovnoma" },
  sticker: { Icon: null, label: 'Stiker' },
  gif: { Icon: ImageIcon, label: 'GIF' },
};

const isRecentlyOnline = (lastSeen) => {
  if (!lastSeen) return false;
  const diff = Date.now() - new Date(lastSeen).getTime();
  return diff > 0 && diff < 45_000;
};

const ChatListItem = ({ conversation, isEditMode, isSelected, isActiveChat = false, onToggleSelect, onOpen }) => {
  const isPrivate = conversation.type === 'private';
  const isChannel = conversation.type === 'channel';
  const buddy = conversation.private_buddy;
  const isBlocked = conversation.isBlocked;

  // Nomi va Avatar ma'lumotlarini hisoblash
  const displayName = useMemo(() => {
    if (isPrivate) {
      if (!buddy) return 'Foydalanuvchi';
      return `${buddy.first_name ?? ''} ${buddy.last_name ?? ''}`.trim() || 'Foydalanuvchi';
    }
    return conversation.name || 'Suhbat';
  }, [isPrivate, buddy, conversation.name]);

  const displayAvatar = isPrivate ? (isBlocked ? null : buddy?.avatar_url) : conversation.avatar_url;
  const isOnline = !isBlocked && isPrivate && isRecentlyOnline(buddy?.last_seen);

  // Oxirgi xabar vaqti va preview matni
  const formattedTime = useMemo(() => {
    if (!conversation.last_message_at) return '';
    try {
      return formatDistanceToNowStrict(new Date(conversation.last_message_at), {
        locale: uz,
        addSuffix: false,
      });
    } catch {
      return '';
    }
  }, [conversation.last_message_at]);

  const previewMeta = TYPE_PREVIEW[conversation.last_message_type];
  const PreviewIcon = previewMeta?.Icon;
  const previewText = conversation.last_message_preview || (previewMeta ? previewMeta.label : '');

  const handleClick = () => {
    if (isEditMode) {
      onToggleSelect(conversation.id);
    } else {
      onOpen(conversation.id);
    }
  };

  return (
    <m.button
      layout
      onClick={handleClick}
      className={`w-full flex items-center gap-3 px-4 py-2.5 transition-colors group relative rounded-2xl ${
        isActiveChat
          ? 'bg-[var(--accent)]/10 dark:bg-[var(--accent)]/15'
          : 'active:bg-neutral-100 dark:active:bg-white/5 hover:bg-neutral-50 dark:hover:bg-white/[0.02]'
      }`}
    >
      {/* Desktopda hozir ochiq turgan suhbatni chapdan ajratib ko'rsatadigan chiziq */}
      {isActiveChat && (
        <m.div
          layoutId="active-chat-indicator"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-8 rounded-full bg-[var(--accent)]"
          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
        />
      )}
      {/* Edit Mode Selection Checkbox */}
      {isEditMode && (
        <m.div
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 24, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
            isSelected
              ? 'bg-[var(--accent)] border-[var(--accent)]'
              : 'border-neutral-300 dark:border-white/20'
          }`}
        >
          {isSelected && <Check size={14} className="text-white" strokeWidth={3} />}
        </m.div>
      )}

      {/* Avatar Container */}
      <div className="relative shrink-0">
        <Avatar
          src={displayAvatar}
          firstName={displayName?.split(' ')[0]}
          lastName={displayName?.split(' ')[1]}
          userId={conversation.id}
          size="lg"
          isRound={!isChannel}
        />

        {/* Status va Tur belgilari */}
        {isBlocked ? (
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center border-2 border-white dark:border-neutral-900 shadow-sm">
            <Ban size={10} className="text-white" />
          </div>
        ) : isChannel ? (
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-violet-500 flex items-center justify-center border-2 border-white dark:border-neutral-900 shadow-sm">
            <Radio size={9} className="text-white" />
          </div>
        ) : !isPrivate ? (
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center border-2 border-white dark:border-neutral-900 shadow-sm">
            <Users size={9} className="text-white" />
          </div>
        ) : isOnline ? (
          <div className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-neutral-900" />
        ) : null}
      </div>

      {/* Content / Info Container */}
      <div className="flex-1 min-w-0 text-left border-b border-neutral-100 dark:border-white/5 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[15px] font-bold text-neutral-900 dark:text-white truncate">
            {displayName}
          </p>
          {formattedTime && (
            <span
              className={`text-[11px] font-medium shrink-0 ${
                conversation.unread_count > 0
                  ? 'text-[var(--accent)] font-bold'
                  : 'text-neutral-400 dark:text-white/40'
              }`}
            >
              {formattedTime}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 mt-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {!isBlocked && PreviewIcon && (
              <PreviewIcon size={14} className="shrink-0 text-neutral-400 dark:text-white/40" />
            )}
            <p className="text-[13px] text-neutral-500 dark:text-white/50 truncate leading-snug">
              {isBlocked ? "Foydalanuvchi bloklangan" : previewText || "Xabarlar yo'q"}
            </p>
          </div>

          {conversation.unread_count > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--accent)] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {conversation.unread_count > 99 ? '99+' : conversation.unread_count}
            </span>
          )}
        </div>
      </div>
    </m.button>
  );
};

export default memo(ChatListItem);
