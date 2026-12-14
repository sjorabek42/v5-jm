import React, { useState, useCallback, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { upsertGroup } from '../../redux/groupSlice';
import { m, AnimatePresence } from 'framer-motion';
import {
  MessageSquare, Paperclip, Volume2, Video,
  Mic, Video as VideoIcon, Smile, ShieldCheck,
  AlertTriangle, Info, Trash2, HelpCircle,
  Loader2, X
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { usePermissions } from '../../hooks/usePermissions';
import { showToast } from '../../utils/notificationManager';

const ToggleSwitch = ({ checked, onChange, disabled }) => (
  <button
    type="button"
    onClick={() => !disabled && onChange(!checked)}
    className={`relative inline-flex h-[30px] w-[50px] shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none ${
      checked ? 'bg-[var(--accent)]' : 'bg-neutral-300 dark:bg-white/15'
    } ${disabled ? 'opacity-50 cursor-wait' : 'active:scale-95'}`}
  >
    <span
      className={`pointer-events-none inline-block h-[26px] w-[26px] transform rounded-full bg-white shadow-md ring-0 transition-transform duration-300 ease-in-out ${
        checked ? 'translate-x-[20px]' : 'translate-x-0'
      }`}
    />
  </button>
);

const SettingRow = ({ icon: Icon, iconColor, iconBg, label, description, value, onChange, disabled }) => (
  <div className="flex items-center justify-between p-3.5 rounded-2xl glass-liquid-card border border-black/5 dark:border-white/8 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.06]">
    <div className="flex items-center gap-3 min-w-0 pr-3">
      <div className={`shrink-0 w-9 h-9 rounded-xl ${iconBg} flex items-center justify-center`}>
        <Icon size={18} className={iconColor} strokeWidth={2.2} />
      </div>
      <div className="flex flex-col min-w-0">
        <span className="text-[14.5px] text-neutral-900 dark:text-white font-semibold leading-tight truncate">{label}</span>
        {description && (
          <span className="text-[12px] text-neutral-500 dark:text-white/50 leading-snug truncate mt-0.5">{description}</span>
        )}
      </div>
    </div>
    <ToggleSwitch checked={value} onChange={onChange} disabled={disabled} />
  </div>
);

const GroupSettings = ({ members, group, onDeleteSuccess }) => {
  const dispatch = useDispatch();
  const currentUser = useSelector(selectUser);
  const { canManageSettings } = usePermissions();

  // Guruh asoschisini (Owner) faqat 'members' massivi orqali aniqlash
  const currentUserMember = members?.find(
    (m) => m.user_id === currentUser?.id || m.id === currentUser?.id || m.user_id === currentUser?.sub
  );
  const isGroupOwner = currentUserMember?.role === 'owner' || currentUserMember?.is_owner === true;

  const canEdit = isGroupOwner || canManageSettings;

  const [settings, setSettings] = useState({
    allow_messages: group?.allow_messages ?? true,
    allow_files: group?.allow_files ?? true,
    allow_audio: group?.allow_audio ?? true,
    allow_video: group?.allow_video ?? true,
    allow_voice_notes: group?.allow_voice_notes ?? true,
    allow_video_notes: group?.allow_video_notes ?? true,
    allow_reactions: group?.allow_reactions ?? true,
    allow_polls: group?.allow_polls ?? true,
    allow_pinning: group?.allow_pinning ?? true,
    allow_location: group?.allow_location ?? true,
    allow_stickers: group?.allow_stickers ?? true,
    allow_download_media: group?.allow_download_media ?? true,
    allow_forwarding: group?.allow_forwarding ?? true,
  });

  const [savingKey, setSavingKey] = useState(null);
  const [error, setError] = useState('');

  // Delete Group State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [confirmGroupName, setConfirmGroupName] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (group) {
      setSettings({
        allow_messages: group.allow_messages ?? true,
        allow_files: group.allow_files ?? true,
        allow_audio: group.allow_audio ?? true,
        allow_video: group.allow_video ?? true,
        allow_voice_notes: group.allow_voice_notes ?? true,
        allow_video_notes: group.allow_video_notes ?? true,
        allow_reactions: group.allow_reactions ?? true,
        allow_polls: group.allow_polls ?? true,
        allow_pinning: group.allow_pinning ?? true,
        allow_location: group.allow_location ?? true,
        allow_stickers: group.allow_stickers ?? true,
        allow_download_media: group.allow_download_media ?? true,
        allow_forwarding: group.allow_forwarding ?? true,
      });
    }
  }, [group]);

  const handleToggle = useCallback(async (key, newValue) => {
    if (!canEdit || !group?.id) return;

    setSettings((prev) => ({ ...prev, [key]: newValue }));
    setSavingKey(key);
    setError('');

    try {
      const { error: dbError } = await supabase
        .from('groups')
        .update({ [key]: newValue })
        .eq('id', group.id);

      if (dbError) throw dbError;
      dispatch(upsertGroup({ id: group.id, [key]: newValue }));
    } catch (err) {
      setSettings((prev) => ({ ...prev, [key]: !newValue }));
      setError("Saqlashda xatolik yuz berdi. Qayta urinib ko'ring.");
    } finally {
      setSavingKey(null);
    }
  }, [canEdit, group?.id, dispatch]);

  // Guruhni va undagi barcha a'zolarni to'liq o'chirish
  const handleDeleteGroup = async () => {
    if (!isGroupOwner || !group?.id) return;

    setIsDeleting(true);
    try {
      // 1. Guruh xabarlarini o'chirish
      await supabase.from('group_messages').delete().eq('group_id', group.id);

      // 2. Guruh a'zolarini o'chirish
      const { error: membersErr } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', group.id);

      if (membersErr) throw membersErr;

      // 3. Guruhning o'zini o'chirish
      const { error: groupErr } = await supabase
        .from('groups')
        .delete()
        .eq('id', group.id);

      if (groupErr) throw groupErr;

      showToast("Guruh va undagi barcha ma'lumotlar o'chirildi", "success");
      setIsDeleteModalOpen(false);
      onDeleteSuccess?.();
    } catch (err) {
      console.error('Delete group error:', err);
      showToast("Guruhni o'chirishda xatolik yuz berdi", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const settingsConfig = [
    {
      section: "Xabar turlari",
      items: [
        { key: 'allow_messages', Icon: MessageSquare, iconColor: 'text-blue-600 dark:text-[var(--accent)]', iconBg: 'bg-blue-100 dark:bg-[var(--accent)]/10', label: 'Matnli xabarlar', description: "Oddiy matn yozish" },
        { key: 'allow_files', Icon: Paperclip, iconColor: 'text-purple-600 dark:text-purple-500', iconBg: 'bg-purple-100 dark:bg-purple-500/10', label: 'Fayl va rasmlar', description: "Hujjat va media yuklash" },
        { key: 'allow_audio', Icon: Volume2, iconColor: 'text-green-600 dark:text-green-500', iconBg: 'bg-green-100 dark:bg-green-500/10', label: 'Audio fayllar', description: "MP3 va musiqalar" },
        { key: 'allow_video', Icon: VideoIcon, iconColor: 'text-rose-600 dark:text-rose-500', iconBg: 'bg-rose-100 dark:bg-rose-500/10', label: 'Video fayllar', description: "Galereyadan video yuklash" },
      ],
    },
    {
      section: "Jonli yozish",
      items: [
        { key: 'allow_voice_notes', Icon: Mic, iconColor: 'text-orange-600 dark:text-orange-500', iconBg: 'bg-orange-100 dark:bg-orange-500/10', label: 'Ovozli xabarlar', description: "Mikrofon orqali yozish" },
        { key: 'allow_video_notes', Icon: Video, iconColor: 'text-cyan-600 dark:text-cyan-500', iconBg: 'bg-cyan-100 dark:bg-cyan-500/10', label: 'Video xabarlar', description: "Kameradan yumaloq video" },
      ],
    },
    {
      section: "Interaktiv elementlar",
      items: [
        { key: 'allow_reactions', Icon: Smile, iconColor: 'text-amber-600 dark:text-amber-500', iconBg: 'bg-amber-100 dark:bg-amber-500/10', label: 'Reaksiyalar', description: "Xabarlarga emoji qo'yish" },
        { key: 'allow_stickers', Icon: Smile, iconColor: 'text-pink-600 dark:text-pink-500', iconBg: 'bg-pink-100 dark:bg-pink-500/10', label: 'Stikerlar', description: "Sticker jo'natish" },
        { key: 'allow_polls', Icon: HelpCircle, iconColor: 'text-indigo-600 dark:text-indigo-500', iconBg: 'bg-indigo-100 dark:bg-indigo-500/10', label: "So'rovnomalar", description: "Poll yaratish" },
      ],
    },
    {
      section: "Boshqaruv va Xavfsizlik",
      items: [
        { key: 'allow_pinning', Icon: ShieldCheck, iconColor: 'text-red-600 dark:text-red-500', iconBg: 'bg-red-100 dark:bg-red-500/10', label: 'Xabarlarni qadash', description: "Adminlar xabar pin qilishi" },
        { key: 'allow_download_media', Icon: Paperclip, iconColor: 'text-slate-600 dark:text-slate-400', iconBg: 'bg-slate-100 dark:bg-slate-500/10', label: 'Media yuklab olish', description: "A'zolar rasm/video saqlashi" },
        { key: 'allow_forwarding', Icon: ShieldCheck, iconColor: 'text-cyan-600 dark:text-cyan-400', iconBg: 'bg-cyan-100 dark:bg-cyan-500/10', label: 'Xabarlarni uzatish', description: "Xabarlarni boshqa chatga uzatish" },
      ],
    },
  ];

  if (!canEdit) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-6 h-full">
        <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 flex items-center justify-center shadow-inner mb-4 transition-colors">
          <ShieldCheck size={32} className="text-neutral-400 dark:text-slate-400" />
        </div>
        <h3 className="text-[18px] font-bold text-neutral-900 dark:text-white mb-2 transition-colors">Ruxsat yo'q</h3>
        <p className="text-[14px] text-neutral-500 dark:text-slate-500 text-center leading-relaxed transition-colors">
          Ushbu sozlamalarni faqat guruh asoschisi va maxsus ruxsatga ega adminlar boshqara oladi.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto custom-scrollbar pb-10">
      
      {/* Ma'lumot Bannersi */}
      <div className="px-4 pt-4 pb-2">
        <div className="flex items-start gap-3 p-3.5 rounded-2xl glass-liquid-card border border-[var(--accent)]/25">
          <Info size={18} className="text-[var(--accent)] shrink-0 mt-0.5" />
          <p className="text-[13px] text-neutral-700 dark:text-white/80 leading-relaxed font-medium">
            Global ruxsatlar guruhdagi barcha oddiy a'zolarga ta'sir qiladi. Adminlar bu cheklovlardan mustasno.
          </p>
        </div>
      </div>

      {/* Xatolik xabari */}
      <AnimatePresence>
        {error && (
          <m.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="px-4"
          >
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 mb-2 transition-colors">
              <AlertTriangle size={18} className="text-red-600 dark:text-red-500 shrink-0" />
              <p className="text-[13px] font-semibold text-red-700 dark:text-red-400">{error}</p>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Sozlamalar guruhlari */}
      <div className="flex flex-col gap-6 px-4 py-2">
        {settingsConfig.map(({ section, items }) => (
          <div key={section} className="flex flex-col">
            <span className="text-[12px] font-bold text-neutral-500 dark:text-slate-500 uppercase tracking-widest ml-4 mb-2 transition-colors">
              {section}
            </span>
            <div className="space-y-2">
              {items.map(({ key, Icon, iconColor, iconBg, label, description }) => (
                <SettingRow
                  key={key}
                  icon={Icon}
                  iconColor={iconColor}
                  iconBg={iconBg}
                  label={label}
                  description={description}
                  value={settings[key]}
                  onChange={(val) => handleToggle(key, val)}
                  disabled={savingKey === key}
                />
              ))}
            </div>
          </div>
        ))}

        {/* HAVFLI HUDUD - FAQAT GURUH OWNER'I UCHUN */}
        {isGroupOwner && (
          <div className="flex flex-col pt-4">
            <span className="text-[12px] font-bold text-red-500 uppercase tracking-widest ml-4 mb-2">
              Xavfli Hudud
            </span>
            <div className="bg-red-50/50 dark:bg-red-500/5 rounded-[20px] p-4 border border-red-200 dark:border-red-500/20 space-y-3">
              <div className="flex items-start gap-3">
                <Trash2 size={20} className="text-red-600 dark:text-red-500 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-[15px] font-bold text-red-600 dark:text-red-500">Guruhni to'liq o'chirish</h4>
                  <p className="text-[12.5px] text-red-700/80 dark:text-red-400/80 mt-0.5 leading-snug">
                    Guruh va undagi barcha a'zolar, xabarlar va fayllar butunlay o'chib ketadi. Buni ortga qaytarib bo'lmaydi.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(true)}
                className="w-full py-3 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white rounded-xl font-bold text-[14px] transition-all shadow-md shadow-red-600/20"
              >
                Guruhni o'chirish
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Guruhni O'chirish Tasdiqlash Modali */}
      <AnimatePresence>
        {isDeleteModalOpen && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4">
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDeleteModalOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <m.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-sm bg-white dark:bg-[#1c1c1e] border border-neutral-200 dark:border-white/10 rounded-[28px] p-6 shadow-2xl z-10"
            >
              <button
                onClick={() => setIsDeleteModalOpen(false)}
                className="absolute top-4 right-4 p-2 text-neutral-400 hover:text-neutral-600 dark:hover:text-white rounded-full"
              >
                <X size={18} />
              </button>

              <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-500/10 text-red-600 dark:text-red-500 flex items-center justify-center mb-4">
                <AlertTriangle size={24} />
              </div>

              <h3 className="text-[18px] font-bold text-neutral-900 dark:text-white mb-2">
                Guruhni o'chirishni tasdiqlaysizmi?
              </h3>
              <p className="text-[13px] text-neutral-500 dark:text-slate-400 leading-relaxed mb-4">
                Tasdiqlash uchun guruh nomi (<span className="font-bold text-neutral-800 dark:text-white">{group?.name}</span>) ni pastga yozing:
              </p>

              <input
                type="text"
                value={confirmGroupName}
                onChange={(e) => setConfirmGroupName(e.target.value)}
                placeholder={group?.name}
                className="w-full h-11 bg-neutral-100 dark:bg-white/5 border border-neutral-200 dark:border-white/10 rounded-xl px-4 text-[14px] text-neutral-900 dark:text-white outline-none focus:border-red-500 transition-all mb-5"
              />

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="flex-1 py-2.5 bg-neutral-100 dark:bg-white/10 text-neutral-700 dark:text-white font-semibold rounded-xl text-[14px]"
                >
                  Bekor qilish
                </button>
                <button
                  type="button"
                  disabled={confirmGroupName !== group?.name || isDeleting}
                  onClick={handleDeleteGroup}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold rounded-xl text-[14px] flex items-center justify-center gap-2 transition-all"
                >
                  {isDeleting ? <Loader2 size={16} className="animate-spin" /> : "O'chirish"}
                </button>
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default GroupSettings;