import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X, Search, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast } from '../../utils/notificationManager';
import Avatar from '../ui/Avatar';

const PrivacyExceptionsModal = ({ isOpen, onClose, category, userId }) => {
  const [exceptions, setExceptions] = useState([]);
  const [addingMode, setAddingMode] = useState(null); // 'allow' | 'deny' | null
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  useHistoryBackClose(isOpen, onClose);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('privacy_exceptions')
      .select('*, profile:target_user_id(id, first_name, last_name, avatar_url)')
      .eq('user_id', userId)
      .eq('category', category);
    setExceptions(data || []);
  }, [userId, category]);

  useEffect(() => { if (isOpen) load(); }, [isOpen, load]);

  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('profiles').select('id, first_name, last_name, avatar_url').ilike('first_name', `%${query}%`).neq('id', userId).limit(10);
      setResults(data || []);
    }, 300);
    return () => clearTimeout(t);
  }, [query, userId]);

  const handleAdd = async (targetUserId) => {
    await supabase.from('privacy_exceptions').upsert({ user_id: userId, category, target_user_id: targetUserId, mode: addingMode }, { onConflict: 'user_id,category,target_user_id' });
    setAddingMode(null); setQuery(''); setResults([]);
    load();
    showToast('Istisno qo\'shildi', 'success');
  };

  const handleRemove = async (id) => {
    await supabase.from('privacy_exceptions').delete().eq('id', id);
    load();
  };

  const allowed = exceptions.filter((e) => e.mode === 'allow');
  const denied = exceptions.filter((e) => e.mode === 'deny');

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[999999] flex items-end sm:items-center justify-center">
          <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
          <m.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 28, stiffness: 300 }} className="relative w-full sm:max-w-sm bg-white dark:bg-[#161822] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[80dvh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-neutral-100 dark:border-white/10 shrink-0">
              <h3 className="text-[16px] font-bold text-neutral-900 dark:text-white">Istisnolar</h3>
              <button onClick={onClose} className="p-1.5 text-neutral-400"><X size={20} /></button>
            </div>

            {addingMode ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="p-4 shrink-0">
                  <div className="flex items-center gap-2 bg-neutral-100 dark:bg-white/5 rounded-xl px-3 h-10">
                    <Search size={14} className="text-neutral-400" />
                    <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ism bo'yicha qidirish..." className="flex-1 bg-transparent outline-none text-[13.5px] text-neutral-900 dark:text-white" />
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar px-2">
                  {results.map((u) => (
                    <button key={u.id} onClick={() => handleAdd(u.id)} className="w-full flex items-center gap-2.5 p-2.5 rounded-xl active:bg-neutral-100 dark:active:bg-white/5">
                      <Avatar src={u.avatar_url} firstName={u.first_name} lastName={u.last_name} userId={u.id} size="sm" />
                      <span className="text-[13.5px] text-neutral-900 dark:text-white">{u.first_name} {u.last_name}</span>
                    </button>
                  ))}
                </div>
                <button onClick={() => setAddingMode(null)} className="p-4 text-[13px] font-semibold text-neutral-400 shrink-0">Bekor qilish</button>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[12px] font-bold text-emerald-500 uppercase">Har doim ko'rsatish</p>
                    <button onClick={() => setAddingMode('allow')} className="p-1.5 rounded-full bg-emerald-500/10 text-emerald-500"><Plus size={14} /></button>
                  </div>
                  {allowed.length === 0 && <p className="text-[12px] text-neutral-400">Hech kim yo'q</p>}
                  {allowed.map((e) => (
                    <div key={e.id} className="flex items-center gap-2.5 py-1.5">
                      <Avatar src={e.profile?.avatar_url} firstName={e.profile?.first_name} size="sm" />
                      <span className="flex-1 text-[13.5px] text-neutral-900 dark:text-white">{e.profile?.first_name} {e.profile?.last_name}</span>
                      <button onClick={() => handleRemove(e.id)}><Trash2 size={14} className="text-neutral-400" /></button>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[12px] font-bold text-red-500 uppercase">Hech qachon ko'rsatmaslik</p>
                    <button onClick={() => setAddingMode('deny')} className="p-1.5 rounded-full bg-red-500/10 text-red-500"><Plus size={14} /></button>
                  </div>
                  {denied.length === 0 && <p className="text-[12px] text-neutral-400">Hech kim yo'q</p>}
                  {denied.map((e) => (
                    <div key={e.id} className="flex items-center gap-2.5 py-1.5">
                      <Avatar src={e.profile?.avatar_url} firstName={e.profile?.first_name} size="sm" />
                      <span className="flex-1 text-[13.5px] text-neutral-900 dark:text-white">{e.profile?.first_name} {e.profile?.last_name}</span>
                      <button onClick={() => handleRemove(e.id)}><Trash2 size={14} className="text-neutral-400" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default PrivacyExceptionsModal;
