import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Search, Loader2, X, ArrowRight, MessageSquarePlus } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast } from '../../utils/notificationManager';

const NewChatModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  useHistoryBackClose(isOpen, onClose);

  const handleResetAndClose = () => {
    setQuery('');
    setLoading(false);
    onClose();
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const cleanQuery = query.trim().replace(/^@/, '').toLowerCase();

    if (!cleanQuery) {
      showToast('Username yoki email kiriting', 'error');
      return;
    }

    setLoading(true);

    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();

      if (!currentUser) {
        showToast('Tizimga kirilmagan', 'error');
        setLoading(false);
        return;
      }

      // 1. Profiles (Foydalanuvchilar) jadvalidan izlash
      const { data: targetUser } = await supabase
        .from('profiles')
        .select('id, username, email')
        .or(`username.ilike.${cleanQuery},email.ilike.${cleanQuery}`)
        .maybeSingle();

      if (targetUser) {
        if (targetUser.id === currentUser.id) {
          showToast("O'zingiz bilan chat ocha olmaysiz", 'error');
          setLoading(false);
          return;
        }

        // Direct chat mavjudligini tekshirish
        const { data: myMemberships } = await supabase
          .from('group_members')
          .select('group_id')
          .eq('user_id', currentUser.id);

        let existingChatId = null;

        if (myMemberships && myMemberships.length > 0) {
          const myGroupIds = myMemberships.map((m) => m.group_id);

          const { data: commonChat } = await supabase
            .from('group_members')
            .select('group_id, groups!inner(type)')
            .in('group_id', myGroupIds)
            .eq('user_id', targetUser.id)
            .eq('groups.type', 'direct')
            .maybeSingle();

          if (commonChat) {
            existingChatId = commonChat.group_id;
          }
        }

        if (existingChatId) {
          handleResetAndClose();
          navigate(`/chat/${existingChatId}`);
          return;
        }

        // Bloklanganligini tekshirish
        const { data: blockCheck } = await supabase
          .from('blocked_users')
          .select('id')
          .eq('blocker_id', targetUser.id)
          .eq('blocked_id', currentUser.id)
          .maybeSingle();

        if (blockCheck) {
          showToast("Ushbu foydalanuvchi sizni bloklagan. Chat ochib bo'lmaydi.", 'error');
          setLoading(false);
          return;
        }

        // Xabar yozilmaguncha bazada yangi chat ochilmaydi
        handleResetAndClose();
        navigate(`/chat/new?userId=${targetUser.id}`);
        return;
      }

      // 2. Guruh yoki Kanallardan izlash
      const { data: groupMatch } = await supabase
        .from('groups')
        .select('id, username, is_public')
        .ilike('username', cleanQuery)
        .maybeSingle();

      if (groupMatch) {
        handleResetAndClose();
        navigate(`/chat/${groupMatch.id}`);
        return;
      }

      showToast('Foydalanuvchi yoki guruh topilmadi', 'error');

    } catch (err) {
      console.error('NewChatModal error:', err);
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[950] flex items-end sm:items-center justify-center">
          {/* Backdrop */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={handleResetAndClose}
          />

          {/* Modal Container */}
          <m.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="relative w-full sm:max-w-md bg-white dark:bg-[#161822] rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 max-h-[90vh] overflow-y-auto"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
          >
            <div className="w-10 h-1 bg-neutral-300 dark:bg-white/20 rounded-full mx-auto mb-4 sm:hidden" />
            {/* Header */}
            <div className="flex flex-col items-center mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                  <MessageSquarePlus size={18} />
                </div>
                <h3 className="text-[16px] font-bold text-neutral-900 dark:text-white">
                  Yangi chat
                </h3>
              </div>

            </div>

            {/* Qidiruv Formasi */}
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Ixcham va standart Input */}
              <div className="relative flex items-center">
                <Search
                  size={17}
                  className="absolute left-3.5 text-neutral-400 pointer-events-none"
                />

                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="@username yoki email..."
                  className="w-full h-11 pl-10 pr-9 bg-neutral-100 dark:bg-white/5 border border-transparent focus:border-emerald-500/40 rounded-xl text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none transition"
                />

                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2.5 p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <p className="text-[11.5px] text-neutral-400 dark:text-neutral-500 px-1 leading-tight">
                Foydalanuvchi yoki guruh <b>@username</b>ini kiriting.
              </p>

              {/* Katta va Qulay Submit Button */}
              <button
                type="submit"
                disabled={loading || !query.trim()}
                className="w-full h-12 mt-1 bg-emerald-500 hover:bg-emerald-600 active:scale-[0.98] text-white rounded-xl font-semibold text-[14.5px] flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none transition cursor-pointer shadow-md shadow-emerald-500/20"
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <>
                    <span>Chatni boshlash</span>
                    <ArrowRight size={17} />
                  </>
                )}
              </button>
            </form>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default NewChatModal;