import React, { useEffect, useState, useCallback } from 'react';
import { Smartphone, Monitor, Trash2, Loader2, MapPin, Clock } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { getOrCreateDeviceId, removeDeviceSession } from '../../utils/deviceSession';
import { showToast } from '../../utils/notificationManager';
import { formatMessageTime } from '../../utils/formatters';

/**
 * Sozlamalar → Qurilmalar. Hisobga kirgan barcha qurilmalar, ularning
 * OS/brauzeri, taxminiy joylashuvi (IP orqali) va oxirgi faollik vaqti.
 * Joriy qurilma alohida belgilanadi va o'chirib bo'lmaydi (o'zini
 * chiqarib yubormasin uchun).
 *
 * TUZATILDI: avval "o'chirish" faqat ro'yxatdagi qatorni o'chirardi —
 * boshqa qurilma HAQIQATDA tizimdan chiqmasdi (real-time emas edi). Endi
 * `revoked_at` belgilanadi, va o'sha qurilmaning o'zi (agar ochiq bo'lsa)
 * buni real-vaqtda kuzatib, DARHOL avtomatik chiqib ketadi (useAuth.js
 * ichida shunga obuna bor). Bundan tashqari, "hammasini chiqarish" tugmasi
 * Supabase'ning o'z signOut({scope:'others'}) mexanizmi orqali haqiqatan
 * ham boshqa JWT sessiyalarni bekor qiladi.
 */
const DevicesTab = ({ userId, canRevoke = true }) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState(null);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const myDeviceId = getOrCreateDeviceId();

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const { data } = await supabase
      .from('user_sessions')
      .select('*')
      .eq('user_id', userId)
      .is('revoked_at', null)
      .order('last_active', { ascending: false });
    setSessions(data || []);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const handleRemove = async (deviceId) => {
    if (!canRevoke) {
      showToast("Bu qurilma hali yosh — 7 kundan keyin boshqa seanslarni tugata olasiz", 'error');
      return;
    }
    setRemovingId(deviceId);
    try {
      const { error } = await supabase
        .from('user_sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('device_id', deviceId);
      if (error) throw error;
      setSessions((prev) => prev.filter((s) => s.device_id !== deviceId));
      showToast("Qurilma tizimdan chiqarildi", 'success');
    } catch (err) {
      showToast(err.message || "Xatolik yuz berdi", 'error');
    } finally {
      setRemovingId(null);
    }
  };

  const handleSignOutAllOthers = async () => {
    if (!canRevoke) {
      showToast("Bu qurilma hali yosh — 7 kundan keyin bajarilishi mumkin", 'error');
      return;
    }
    setSigningOutAll(true);
    try {
      await supabase
        .from('user_sessions')
        .update({ revoked_at: new Date().toISOString() })
        .eq('user_id', userId)
        .neq('device_id', myDeviceId)
        .is('revoked_at', null);
      // Supabase'ning o'z mexanizmi — boshqa barcha refresh tokenlarni
      // haqiqatan bekor qiladi (server darajasida)
      await supabase.auth.signOut({ scope: 'others' });
      showToast('Boshqa barcha qurilmalar chiqarildi', 'success');
      load();
    } catch (err) {
      showToast(err.message || 'Xatolik', 'error');
    } finally {
      setSigningOutAll(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-8"><Loader2 className="animate-spin text-[var(--accent)]" /></div>;
  }

  if (sessions.length === 0) {
    return <p className="text-center text-[13px] text-neutral-400 dark:text-white/40 py-8">Qurilmalar topilmadi</p>;
  }

  return (
    <div className="space-y-2 px-1">
      {sessions.filter((s) => s.device_id !== myDeviceId).length > 0 && (
        <button
          onClick={handleSignOutAllOthers}
          disabled={signingOutAll || !canRevoke}
          className="w-full flex items-center justify-center gap-2 py-3 mb-2 rounded-2xl bg-red-500/10 text-red-500 font-semibold text-[13px] disabled:opacity-50"
        >
          {signingOutAll ? <Loader2 size={14} className="animate-spin" /> : null}
          Boshqa barcha qurilmalardan chiqish
        </button>
      )}
      {sessions.map((s) => {
        const isCurrent = s.device_id === myDeviceId;
        const isRecent = s.last_active && (Date.now() - new Date(s.last_active).getTime()) < 3 * 60 * 1000;
        const Icon = /iPhone|iPad|Android/i.test(s.os || '') ? Smartphone : Monitor;

        return (
          <div key={s.id} className="flex items-start gap-3 p-3 rounded-2xl bg-neutral-50 dark:bg-white/5 border border-neutral-100 dark:border-white/5">
            <div className={`p-2.5 rounded-xl shrink-0 ${isCurrent ? 'bg-[var(--accent)]/15 text-[var(--accent)]' : 'bg-neutral-200 dark:bg-white/10 text-neutral-500 dark:text-white/50'}`}>
              <Icon size={18} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-[13.5px] font-bold text-neutral-900 dark:text-white">{s.device_name || 'Noma\'lum qurilma'}</p>
                {isCurrent && <span className="text-[9px] font-bold uppercase bg-emerald-500/15 text-emerald-500 px-1.5 py-0.5 rounded-full">Joriy</span>}
                {!isCurrent && isRecent && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
              </div>
              <p className="text-[11.5px] text-neutral-500 dark:text-white/50 mt-0.5">{s.os}{s.browser ? ` · ${s.browser}` : ''}</p>
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                {(s.location_city || s.location_country) && (
                  <span className="flex items-center gap-1 text-[10.5px] text-neutral-400 dark:text-white/40">
                    <MapPin size={10} /> {[s.location_city, s.location_country].filter(Boolean).join(', ')}
                  </span>
                )}
                <span className="flex items-center gap-1 text-[10.5px] text-neutral-400 dark:text-white/40">
                  <Clock size={10} /> {isRecent ? 'Hozir faol' : formatMessageTime(s.last_active)}
                </span>
              </div>
              {s.ip_address && <p className="text-[10px] text-neutral-300 dark:text-white/25 mt-1 font-mono">{s.ip_address}</p>}
            </div>
            {!isCurrent && (
              <button
                onClick={() => handleRemove(s.device_id)}
                disabled={removingId === s.device_id || !canRevoke}
                className="p-2 text-neutral-400 hover:text-red-500 transition-colors shrink-0 disabled:opacity-40"
              >
                {removingId === s.device_id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default DevicesTab;
