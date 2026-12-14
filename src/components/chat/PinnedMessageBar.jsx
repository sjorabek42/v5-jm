import React, { useEffect, useState, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Pin, X, Image, Film, FileText, Mic, Video, Volume2 } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';

/**
 * Qadalgan xabar bori — iOS Liquid Glass uslubidagi minimalist va tezkor komponent.
 */
const PinnedMessageBar = ({ groupId, canUnpin, onScrollToMessage, onUnpin }) => {
  const [pinned, setPinned] = useState(null);

  const fetchPinnedMessage = useCallback(async () => {
    if (!groupId) return;

    try {
      const { data } = await supabase
        .from('messages')
        .select('id, content, message_type, file_name, profiles:user_id(first_name, last_name)')
        .eq('group_id', groupId)
        .eq('is_pinned', true)
        .order('pinned_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      setPinned(data || null);
    } catch (err) {
      console.error('Qadalgan xabarni yuklashda xatolik:', err);
    }
  }, [groupId]);

  useEffect(() => {
    if (!groupId) {
      setPinned(null);
      return undefined;
    }

    fetchPinnedMessage();

    const channel = supabase
      .channel(`pinned-msg-realtime-${groupId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `group_id=eq.${groupId}`,
        },
        () => fetchPinnedMessage()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, fetchPinnedMessage]);

  const handleUnpin = (e) => {
    e.stopPropagation();
    if (!pinned?.id) return;
    
    const unpinnedId = pinned.id;
    // Tezkor UI javobi (Optimistic UI update)
    setPinned(null);
    onUnpin?.(unpinnedId);
  };

  const renderContentPreview = () => {
    if (!pinned) return null;

    if (pinned.content?.trim()) {
      return (
        <span className="truncate">
          {pinned.content}
        </span>
      );
    }

    switch (pinned.message_type) {
      case 'image':
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
            <Image size={13} className="text-blue-500 shrink-0" />
            <span>Rasm</span>
          </span>
        );
      case 'video':
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
            <Film size={13} className="text-purple-500 shrink-0" />
            <span>Video</span>
          </span>
        );
      case 'video_note':
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
            <Video size={13} className="text-emerald-500 shrink-0" />
            <span>Video xabar</span>
          </span>
        );
      case 'voice':
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
            <Mic size={13} className="text-amber-500 shrink-0" />
            <span>Ovozli xabar</span>
          </span>
        );
      case 'audio':
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
            <Volume2 size={13} className="text-indigo-500 shrink-0" />
            <span>Audio fayl</span>
          </span>
        );
      case 'file':
        return (
          <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 truncate">
            <FileText size={13} className="text-sky-500 shrink-0" />
            <span className="truncate">{pinned.file_name || 'Fayl'}</span>
          </span>
        );
      default:
        return <span>Xabar</span>;
    }
  };

  return (
    <AnimatePresence initial={false}>
      {pinned && (
        <m.div
          key="pinned-message-bar"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 380 }}
          className="w-full shrink-0 overflow-hidden relative z-20  transition-colors select-none mt-[67px]"
        >
          <div className="flex items-center justify-between px-3.5 py-1.5 gap-2">
            {/* Xabarga o'tish (Scroll) */}
            <button
              type="button"
              onClick={() => onScrollToMessage?.(pinned.id)}
              className="flex-1 min-w-0 flex items-center gap-2.5 py-0.5 px-1 rounded-xl text-left active:opacity-70 transition-opacity group"
            >
              {/* iOS Telegram style accent liniya */}
              <div className="w-0.5 h-7 rounded-full bg-[var(--accent)] shrink-0 transition-transform group-active:scale-y-90" />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[var(--accent)]">
                  <Pin size={11} className="shrink-0 fill-[var(--accent)] stroke-[2.2]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider leading-none">
                    Qadalgan xabar
                  </span>
                </div>
                
                <div className="text-[12px] font-medium text-neutral-800 dark:text-neutral-100 truncate mt-0.5 leading-snug">
                  {renderContentPreview()}
                </div>
              </div>
            </button>

            {/* Unpin Tugmasi */}
            {canUnpin && (
              <button
                type="button"
                onClick={handleUnpin}
                className="w-6 h-6 rounded-full bg-neutral-200/60 dark:bg-white/10 flex items-center justify-center text-neutral-500 dark:text-neutral-400 hover:text-red-500 dark:hover:text-red-400 active:scale-90 transition-all shrink-0"
                title="Qadashni bekor qilish"
              >
                <X size={13} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

export default React.memo(PinnedMessageBar);
