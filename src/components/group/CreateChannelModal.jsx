import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Loader2, Radio, Camera, Globe, Lock } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { useSelector } from 'react-redux';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast } from '../../utils/notificationManager';

/**
 * Kanal — faqat owner/tayinlanganlar yoza oladi, qolganlar obunachi.
 */
const CreateChannelModal = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const currentUser = useSelector(selectUser);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [username, setUsername] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  useHistoryBackClose(isOpen, onClose);

  // Rasm tanlash
  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  // Formalarni tozalash va yopish
  const handleResetAndClose = () => {
    setName('');
    setDescription('');
    setIsPublic(false);
    setUsername('');
    setAvatarFile(null);
    setAvatarPreview(null);
    onClose();
  };

  const handleCreate = async () => {
    if (!name.trim()) {
      showToast('Kanal nomini kiriting', 'error');
      return;
    }

    let cleanUsername = null;

    // Ommaviy bo'lsa username'ni tekshiramiz
    if (isPublic) {
      cleanUsername = username.trim().toLowerCase().replace(/^@/, '');

      if (!cleanUsername) {
        showToast('Ommaviy kanal uchun username kiriting', 'error');
        return;
      }

      if (cleanUsername.length < 5) {
        showToast("Username kamida 5 ta belgidan iborat bo'lishi kerak", 'error');
        return;
      }

      const usernameRegex = /^[a-zA-Z0-9_]+$/;
      if (!usernameRegex.test(cleanUsername)) {
        showToast("Username faqat lotin harflari, raqamlar va '_' belgisidan iborat bo'lishi kerak", 'error');
        return;
      }
    }

    setLoading(true);

    try {
      // 1. Username bandligini profiles va groups jadvallarida tekshirish
      if (isPublic && cleanUsername) {
        // Profiles jadvalidan izlash
        const { data: profileCheck } = await supabase
          .from('profiles')
          .select('id')
          .eq('username', cleanUsername)
          .maybeSingle();

        if (profileCheck) {
          showToast("Bu username allaqachon  band qilingan", 'error');
          setLoading(false);
          return;
        }

        // Groups jadvalidan izlash (guruh va kanallar)
        const { data: groupCheck } = await supabase
          .from('groups')
          .select('id')
          .eq('username', cleanUsername)
          .maybeSingle();

        if (groupCheck) {
          showToast("Bu username allaqachon  band qilingan", 'error');
          setLoading(false);
          return;
        }
      }

      // 2. Rasm yuklash (agar tanlangan bo'lsa)
      let avatarUrl = null;
      if (avatarFile) {
        const fileExt = avatarFile.name.split('.').pop();
        const fileName = `channel_${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;
        const filePath = `channels/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(filePath, avatarFile);

        if (uploadError) {
          console.error('Rasm yuklashda xatolik:', uploadError);
        } else {
          const { data: urlData } = supabase.storage
            .from('avatars')
            .getPublicUrl(filePath);
          avatarUrl = urlData.publicUrl;
        }
      }

      // 3. Kanal yaratish
      const { data: group, error: groupError } = await supabase
        .from('groups')
        .insert({
          name: name.trim(),
          description: description.trim() || null,
          type: 'channel',
          is_public: isPublic,
          username: isPublic ? cleanUsername : null,
          avatar_url: avatarUrl,
        })
        .select()
        .single();

      if (groupError) throw groupError;

      // 4. Kanal egasini (owner) a'zolar jadvaliga qo'shish
      const { error: memberError } = await supabase.from('group_members').insert({
        group_id: group.id,
        user_id: currentUser.id,
        role: 'owner',
        can_send_messages: true,
        can_send_media: true,
        can_send_voice_video_notes: true,
        can_react: true,
        can_see_viewers: true,
        can_delete_others_messages: true,
        can_edit_group_info: true,
        can_manage_group_settings: true,
        can_block_users: true,
        can_download_media: true,
        can_send_location: true,
        can_send_polls: true,
      });

      if (memberError) throw memberError;

      showToast('Kanal yaratildi', 'success');
      handleResetAndClose();
      navigate(`/chat/${group.id}`);
    } catch (err) {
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
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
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

            {/* Sarlavha va Rasm Yuklash */}
            <div className="flex flex-col items-center mb-5">
              <div className="relative mb-3">
                <label
                  htmlFor="channel-avatar-input"
                  className="relative flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 cursor-pointer overflow-hidden shadow-lg group border-2 border-white dark:border-neutral-800"
                >
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Kanal rasmi"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Radio size={32} className="text-white" />
                  )}
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Camera size={22} className="text-white" />
                  </div>
                </label>
                <input
                  type="file"
                  id="channel-avatar-input"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <label
                  htmlFor="channel-avatar-input"
                  className="absolute bottom-0 right-0 p-1.5 bg-violet-600 text-white rounded-full shadow-md cursor-pointer hover:bg-violet-700 transition"
                >
                  <Camera size={14} />
                </label>
              </div>

              <h3 className="text-[18px] font-bold text-neutral-900 dark:text-white">
                Yangi kanal yaratish
              </h3>
            </div>

            {/* Form Maydonlari */}
            <div className="space-y-4">
              {/* Nomi */}
              <input
                placeholder="Kanal nomi *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-12 px-4 bg-neutral-100 dark:bg-white/5 rounded-2xl text-[15px] text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-violet-500/50"
              />

              {/* Tavsif */}
              <textarea
                placeholder="Tavsif (ixtiyoriy)"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-3 bg-neutral-100 dark:bg-white/5 rounded-2xl text-[14px] text-neutral-900 dark:text-white outline-none resize-none focus:ring-2 focus:ring-violet-500/50"
              />

              {/* Ommaviy / Xususiy Toggle */}
              <div className="flex items-center justify-between p-3.5 bg-neutral-100 dark:bg-white/5 rounded-2xl">
                <div className="flex items-center gap-3">
                  {isPublic ? (
                    <Globe size={20} className="text-violet-500" />
                  ) : (
                    <Lock size={20} className="text-neutral-400" />
                  )}
                  <div>
                    <p className="text-[14px] font-semibold text-neutral-900 dark:text-white">
                      {isPublic ? 'Ommaviy kanal' : 'Xususiy kanal'}
                    </p>
                    <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                      {isPublic
                        ? "Qidiruvda va username orqali topiladi"
                        : "Faqat havola orqali qo'shilish mumkin"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsPublic(!isPublic)}
                  className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 ${
                    isPublic ? 'bg-violet-600 justify-end' : 'bg-neutral-300 dark:bg-white/20 justify-start'
                  }`}
                >
                  <m.div
                    layout
                    className="w-5 h-5 bg-white rounded-full shadow-md"
                  />
                </button>
              </div>

              {/* Username Input (Faqat Ommaviy bo'lsa) */}
              <AnimatePresence>
                {isPublic && (
                  <m.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="relative flex items-center">
                      <span className="absolute left-4 text-neutral-400 text-[15px] font-medium">
                        @
                      </span>
                      <input
                        type="text"
                        placeholder="username (kamida 5 ta belgi)"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full h-12 pl-9 pr-4 bg-neutral-100 dark:bg-white/5 rounded-2xl text-[15px] text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-violet-500/50"
                      />
                    </div>
                  </m.div>
                )}
              </AnimatePresence>

              {/* Yaratish Tugmasi */}
              <button
                onClick={handleCreate}
                disabled={loading}
                className="w-full h-12 py-3 bg-violet-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-60 hover:opacity-90 transition shadow-lg shadow-violet-500/20"
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  'Kanal Yaratish'
                )}
              </button>
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default CreateChannelModal;