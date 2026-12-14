import React, { useEffect, useState, useMemo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { X, Search, Share2, FileText, Check } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { validateUploadFile, sanitizeFileName, sanitizeText } from '../../utils/security';
import { useTranslation } from '../../i18n';

const getMediaDuration = (file) => {
  return new Promise((resolve) => {
    if (!file?.type?.startsWith('video/') && !file?.type?.startsWith('audio/')) {
      return resolve(null);
    }
    const media = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio');
    media.preload = 'metadata';
    const objUrl = URL.createObjectURL(file);
    media.onloadedmetadata = () => {
      URL.revokeObjectURL(objUrl);
      resolve(Number.isFinite(media.duration) ? Math.round(media.duration) : null);
    };
    media.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(null);
    };
    media.src = objUrl;
  });
};

const inferMessageType = (file) => {
  const mime = (file?.type || '').toLowerCase();
  const name = (file?.name || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|heic|svg)$/.test(name)) return 'image';
  if (mime.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/.test(name)) return 'video';
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac)$/.test(name)) return 'voice';
  return 'file';
};

const inferMimeType = (file) => {
  if (file?.type && file.type !== 'application/octet-stream') return file.type;
  const name = (file?.name || '').toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.doc')) return 'application/msword';
  if (name.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (name.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (name.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (name.endsWith('.txt')) return 'text/plain';
  if (name.endsWith('.zip')) return 'application/zip';
  return file?.type || 'application/octet-stream';
};

const ShareTargetModal = ({ isOpen, onClose, payload, currentUser, onSuccess }) => {
  const { t } = useTranslation();
  const [chats, setChats] = useState([]);
  const [selectedChatIds, setSelectedChatIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingChats, setLoadingChats] = useState(true);
  const [isSending, setIsSending] = useState(false);

  const toggleChatSelection = (id) => {
    triggerHaptic('light');
    setSelectedChatIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  useEffect(() => {
    if (!isOpen || !currentUser?.id) return;

    const fetchUserChats = async () => {
      setLoadingChats(true);
      try {
        const { data: memberGroups, error } = await supabase
          .from('group_members')
          .select('group_id, status, groups(*)')
          .eq('user_id', currentUser.id)
          .neq('status', 'left')
          .neq('status', 'kicked');

        if (error) throw error;

        if (memberGroups?.length > 0) {
          let activeChats = memberGroups.map((item) => item.groups).filter(Boolean);
          const privateGroupIds = activeChats
            .filter((chat) => chat.type === 'private')
            .map((chat) => chat.id);

          if (privateGroupIds.length > 0) {
            const { data: otherMembersData, error: profileError } = await supabase
              .from('group_members')
              .select('group_id, user_id, profiles!user_id ( id, first_name, last_name, avatar_url )')
              .in('group_id', privateGroupIds)
              .neq('user_id', currentUser.id);

            if (!profileError && otherMembersData) {
              activeChats = activeChats.map((chat) => {
                if (chat.type === 'private') {
                  const otherMember = otherMembersData.find((m) => m.group_id === chat.id);
                  if (otherMember?.profiles) {
                    return { ...chat, otherMemberProfile: otherMember.profiles };
                  }
                }
                return chat;
              });
            }
          }
          setChats(activeChats);
        } else {
          setChats([]);
        }
      } catch (err) {
        console.error('Chatlarni yuklashda xatolik:', err);
        setChats([]);
      } finally {
        setLoadingChats(false);
      }
    };
    fetchUserChats();
  }, [isOpen, currentUser?.id]);

  const handleSendFile = async () => {
    if (selectedChatIds.length === 0 || isSending || !currentUser?.id) return;
    setIsSending(true);
    triggerHaptic('medium');

    try {
      let fileUrl = null;
      let msgType = 'text';
      let fileMetadata = {
        file_name: null,
        file_size: null,
        mime_type: null,
        duration: null,
      };

      if (payload?.file) {
        const file = payload.file;
        const validation = validateUploadFile(file, 50);
        if (!validation.valid) {
          throw new Error(t('common.error'));
        }

        const safeOriginalName = sanitizeFileName(file.name);
        const fileExt = safeOriginalName.includes('.') ? safeOriginalName.split('.').pop() : 'bin';
        const uniqueName = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
        const filePath = `shared/${selectedChatIds[0]}/${uniqueName}`;
        const mimeType = inferMimeType(file);

        let targetBucket = 'media';
        const uploadOpts = { contentType: mimeType, upsert: false };
        let { error: uploadError } = await supabase.storage
          .from(targetBucket)
          .upload(filePath, file, uploadOpts);

        if (uploadError) {
          targetBucket = 'chat-attachments';
          const { error: fallbackError } = await supabase.storage
            .from(targetBucket)
            .upload(filePath, file, uploadOpts);
          if (fallbackError) throw new Error(fallbackError.message);
        }

        const { data: urlData } = supabase.storage.from(targetBucket).getPublicUrl(filePath);
        fileUrl = urlData?.publicUrl || null;
        msgType = inferMessageType(file);

        const mediaDuration = await getMediaDuration(file);
        fileMetadata = {
          file_name: file.name || safeOriginalName,
          file_size: file.size,
          mime_type: mimeType,
          duration: mediaDuration,
        };
      }

      const rawText =
        payload?.text ||
        payload?.url ||
        payload?.title ||
        (payload?.file ? payload.file.name : t('chat.share_title'));
      const contentText = sanitizeText(rawText);

      const rows = selectedChatIds.map((chatId) => ({
        group_id: chatId,
        user_id: currentUser.id,
        sender_id: currentUser.id,
        content: contentText,
        file_url: fileUrl,
        type: msgType,
        message_type: msgType,
        file_name: fileMetadata.file_name,
        file_size: fileMetadata.file_size,
        mime_type: fileMetadata.mime_type,
        duration: fileMetadata.duration,
      }));

      const { error: insertError } = await supabase.from('messages').insert(rows);
      if (insertError) throw insertError;

      showToast(t('common.success'), 'success');
      const firstId = selectedChatIds[0];
      setSelectedChatIds([]);
      onSuccess(firstId);
    } catch (err) {
      console.error('Faylni ulashishda xatolik:', err);
      showToast(err.message || t('common.error'), 'error');
    } finally {
      setIsSending(false);
    }
  };

  const getDisplayInfo = (chat) => {
    if (chat.type === 'private' && chat.otherMemberProfile) {
      const { first_name, last_name, avatar_url } = chat.otherMemberProfile;
      const fullName = `${first_name || ''} ${last_name || ''}`.trim();
      return { name: fullName || 'User', avatar: avatar_url };
    }
    return { name: chat.name || chat.title || 'Chat', avatar: chat.avatar_url };
  };

  const filteredChats = useMemo(() => {
    if (!searchQuery) return chats;
    const lowerQuery = searchQuery.toLowerCase();
    return chats.filter((c) => getDisplayInfo(c).name.toLowerCase().includes(lowerQuery));
  }, [chats, searchQuery]);

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[9999999] bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 transform-gpu"
        >
          <m.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 32, mass: 0.8 }}
            className="w-full sm:max-w-md glass-liquid-thick rounded-t-[32px] sm:rounded-[28px] p-5 shadow-2xl border border-white/25 dark:border-white/12 flex flex-col max-h-[85vh] will-change-transform"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10">
              <div>
                <h3 className="text-lg font-bold text-neutral-900 dark:text-white">
                  {t('chat.share_title')}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-white/50">
                  {t('chat.share_subtitle')}
                </p>
              </div>
              <m.button
                whileTap={{ scale: 0.9 }}
                onClick={onClose}
                className="p-2 rounded-full bg-black/5 dark:bg-white/10 text-neutral-500 dark:text-white/70 hover:text-black dark:hover:text-white transition-colors"
              >
                <X size={18} />
              </m.button>
            </div>

            {/* Preview */}
            {payload && (
              <div className="mt-3 p-3 rounded-2xl bg-[var(--accent)]/10 border border-[var(--accent)]/25 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/20 text-[var(--accent)] flex items-center justify-center shrink-0">
                  {payload.file ? <FileText size={20} /> : <Share2 size={20} />}
                </div>
                <div className="overflow-hidden text-xs">
                  <p className="font-semibold text-neutral-900 dark:text-white truncate">
                    {payload.file ? payload.file.name : payload.title || t('chat.share_title')}
                  </p>
                  <p className="text-neutral-500 dark:text-white/55 truncate">
                    {payload.text ||
                      payload.url ||
                      (payload.file ? `${(payload.file.size / 1024 / 1024).toFixed(2)} MB` : '')}
                  </p>
                </div>
              </div>
            )}

            {/* Search */}
            <div className="relative my-3">
              <input
                type="text"
                placeholder={t('common.search')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full glass-liquid-card text-sm text-neutral-900 dark:text-white px-4 py-3 pl-11 rounded-2xl border border-black/5 dark:border-white/10 focus:outline-none"
              />
              <Search className="absolute left-4 top-3.5 text-neutral-400" size={16} />
            </div>

            {/* Chats list */}
            <div className="flex-1 overflow-y-auto space-y-1 pr-1 custom-scrollbar min-h-[180px]">
              {loadingChats ? (
                <div className="py-12 text-center text-neutral-400 text-sm">
                  {t('common.loading')}
                </div>
              ) : filteredChats.length === 0 ? (
                <div className="py-12 text-center text-neutral-400 text-sm">
                  {t('chat.no_chats')}
                </div>
              ) : (
                filteredChats.map((chat) => {
                  const { name: displayName, avatar: displayAvatar } = getDisplayInfo(chat);
                  const isSelected = selectedChatIds.includes(chat.id);
                  return (
                    <m.div
                      key={chat.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => toggleChatSelection(chat.id)}
                      className={`flex items-center justify-between p-3 rounded-2xl cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[var(--accent)]/15 border border-[var(--accent)]/45 shadow-sm'
                          : 'hover:bg-black/5 dark:hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-md">
                          {displayAvatar ? (
                            <img
                              src={displayAvatar}
                              alt=""
                              className="w-full h-full rounded-2xl object-cover"
                            />
                          ) : (
                            displayName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="overflow-hidden">
                          <p className="font-semibold text-[15px] text-neutral-900 dark:text-white truncate">
                            {displayName}
                          </p>
                          <p className="text-xs text-neutral-500 dark:text-white/50 truncate">
                            {chat.type === 'private'
                              ? t('chat.private_chat')
                              : chat.description || t('chat.group')}
                          </p>
                        </div>
                      </div>
                      {isSelected && (
                        <div className="w-6 h-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
                          <Check size={14} strokeWidth={3} />
                        </div>
                      )}
                    </m.div>
                  );
                })
              )}
            </div>

            {/* Action button */}
            <div className="pt-3 mt-2 border-t border-black/5 dark:border-white/10">
              <m.button
                whileTap={{ scale: 0.97 }}
                disabled={selectedChatIds.length === 0 || isSending}
                onClick={handleSendFile}
                className={`w-full py-3.5 rounded-2xl font-bold text-white transition-all flex items-center justify-center gap-2 ${
                  selectedChatIds.length > 0 && !isSending
                    ? 'bg-[var(--accent)] shadow-lg shadow-[var(--accent)]/25'
                    : 'bg-neutral-300 dark:bg-white/10 text-neutral-500 dark:text-white/30 cursor-not-allowed'
                }`}
              >
                {isSending ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>{t('common.sending')}</span>
                  </>
                ) : (
                  `${t('common.send')}${selectedChatIds.length > 0 ? ` (${selectedChatIds.length} ${t('share.selected')})` : ''}`
                )}
              </m.button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default ShareTargetModal;
