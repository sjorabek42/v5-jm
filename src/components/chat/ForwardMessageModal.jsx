import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X, Search, Forward, Check } from 'lucide-react';
import { useSelector } from 'react-redux';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { selectAllGroups } from '../../redux/groupSlice';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { useTranslation } from '../../i18n';

/**
 * Telegram-style Message Forwarding Modal
 * Reuses existing file_url & metadata without duplicating files in Storage.
 */
const ForwardMessageModal = ({ isOpen, onClose, message, sourceGroup }) => {
  const { t } = useTranslation();
  const currentUser = useSelector(selectUser);
  const groups = useSelector(selectAllGroups);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [sending, setSending] = useState(false);

  useHistoryBackClose(isOpen, onClose);

  const toggleChat = (id) => {
    triggerHaptic('light');
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const getChatDisplay = (chat) => {
    if ((chat.type === 'private' || chat.type === 'direct') && chat.private_buddy) {
      const b = chat.private_buddy;
      const name = `${b.first_name || ''} ${b.last_name || ''}`.trim() || b.username || 'User';
      return { name, avatar: b.avatar_url };
    }
    return { name: chat.name || chat.title || 'Chat', avatar: chat.avatar_url };
  };

  const filteredChats = useMemo(() => {
    const list = (groups || []).filter((g) => g.id && !g.isSyntheticJoraAi);
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => getChatDisplay(c).name.toLowerCase().includes(q));
  }, [groups, search]);

  const handleForward = async () => {
    if (!message || selectedIds.length === 0 || sending || !currentUser?.id) return;
    setSending(true);
    triggerHaptic('medium');

    try {
      const isChannelOrGroup =
        sourceGroup?.type === 'channel' || sourceGroup?.type === 'group';

      const senderName = message.profiles
        ? `${message.profiles.first_name || ''} ${message.profiles.last_name || ''}`.trim() ||
          message.profiles.username ||
          'User'
        : 'User';

      const originName =
        message.forwarded_from_name ||
        (isChannelOrGroup ? sourceGroup?.name : senderName);

      const originType =
        message.forwarded_from_type ||
        (sourceGroup?.type === 'channel'
          ? 'channel'
          : sourceGroup?.type === 'group'
            ? 'group'
            : 'user');

      const originUserId =
        message.forwarded_from_user_id || (!isChannelOrGroup ? message.user_id : null);
      const originGroupId =
        message.forwarded_from_group_id || (isChannelOrGroup ? sourceGroup?.id : null);

      const msgType = message.message_type || message.type || 'text';

      const rows = selectedIds.map((targetGroupId) => ({
        group_id: targetGroupId,
        user_id: currentUser.id,
        sender_id: currentUser.id,
        content: message.content || null,
        file_url: message.file_url || null,
        file_name: message.file_name || null,
        file_size: message.file_size || null,
        mime_type: message.mime_type || null,
        duration: message.duration || null,
        type: msgType,
        message_type: msgType,
        forwarded_from_user_id: originUserId,
        forwarded_from_group_id: originGroupId,
        forwarded_from_name: originName,
        forwarded_from_type: originType,
        forwarded_message_id: message.forwarded_message_id || message.id,
      }));

      const { error } = await supabase.from('messages').insert(rows);
      if (error) throw error;

      triggerHaptic('success');
      showToast(t('common.success'), 'success');
      setSelectedIds([]);
      setSearch('');
      onClose?.();
    } catch (err) {
      showToast(err.message || t('common.error'), 'error');
    } finally {
      setSending(false);
    }
  };

  if (typeof window === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-md"
          />

          <m.div
            initial={{ y: '100%', opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: '100%', opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full sm:max-w-md glass-liquid-thick rounded-t-[32px] sm:rounded-[30px] p-5 border border-white/25 dark:border-white/12 shadow-2xl flex flex-col max-h-[82dvh] pb-[max(env(safe-area-inset-bottom),20px)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
                  <Forward size={18} />
                </div>
                <div>
                  <h3 className="text-[16px] font-bold text-neutral-900 dark:text-white">
                    {t('share.select_chats')}
                  </h3>
                </div>
              </div>
              <m.button
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                className="p-2 rounded-full bg-black/5 dark:bg-white/10 text-neutral-500 dark:text-white/70"
              >
                <X size={18} />
              </m.button>
            </div>

            <div className="relative my-3">
              <input
                type="text"
                placeholder={t('common.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full glass-liquid-card text-sm text-neutral-900 dark:text-white px-4 py-3 pl-11 rounded-2xl border border-black/5 dark:border-white/10 focus:outline-none"
              />
              <Search className="absolute left-4 top-3.5 text-neutral-400" size={16} />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1 pr-1 custom-scrollbar min-h-[180px]">
              {filteredChats.map((chat) => {
                const { name, avatar } = getChatDisplay(chat);
                const isSelected = selectedIds.includes(chat.id);
                return (
                  <m.div
                    key={chat.id}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => toggleChat(chat.id)}
                    className={`flex items-center justify-between p-3 rounded-2xl cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-[var(--accent)]/15 border border-[var(--accent)]/45'
                        : 'hover:bg-black/5 dark:hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-10 h-10 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden">
                        {avatar ? (
                          <img src={avatar} alt="" className="w-full h-full object-cover" />
                        ) : (
                          name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <p className="font-semibold text-[14.5px] text-neutral-900 dark:text-white truncate">
                        {name}
                      </p>
                    </div>
                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
                        <Check size={14} strokeWidth={3} />
                      </div>
                    )}
                  </m.div>
                );
              })}
            </div>

            <div className="pt-3 mt-2 border-t border-black/5 dark:border-white/10">
              <m.button
                whileTap={{ scale: 0.97 }}
                disabled={selectedIds.length === 0 || sending}
                onClick={handleForward}
                className={`w-full py-3.5 rounded-2xl font-bold text-white transition-all flex items-center justify-center gap-2 ${
                  selectedIds.length > 0 && !sending
                    ? 'bg-[var(--accent)] shadow-lg shadow-[var(--accent)]/25'
                    : 'bg-neutral-300 dark:bg-white/10 text-neutral-500 dark:text-white/30 cursor-not-allowed'
                }`}
              >
                {sending ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  `${t('common.send')}${selectedIds.length > 0 ? ` (${selectedIds.length} ${t('share.selected')})` : ''}`
                )}
              </m.button>
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ForwardMessageModal;
