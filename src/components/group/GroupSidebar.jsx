import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense, memo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux'; // Redux selector context
import { useSelector as useReduxSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Image, FileText, Link2, Mic, Users, Settings,
  Edit3, Loader2, Camera, AtSign, CheckCircle2, XCircle,
  Globe, Lock, Copy, Check, ChevronLeft
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { selectIsAdmin, selectIsOwner } from '../../redux/authSlice';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast } from '../../utils/notificationManager';

// og'ir tablarni tezroq yuklash uchun Lazy Loading
const MediaTab = lazy(() => import('./media_gallery/MediaTab'));
const FilesTab = lazy(() => import('./media_gallery/FilesTab'));
const LinksTab = lazy(() => import('./media_gallery/LinksTab'));
const VoiceTab = lazy(() => import('./media_gallery/VoiceTab'));
const MembersList = lazy(() => import('./MembersList'));
const GroupSettings = lazy(() => import('./GroupSettings'));

import { useTranslation } from '../../i18n';

const TABS = [
  { id: 'members', labelKey: 'group.members', Icon: Users },
  { id: 'media', labelKey: 'group.media', Icon: Image },
  { id: 'files', labelKey: 'group.files', Icon: FileText },
  { id: 'links', labelKey: 'group.links', Icon: Link2 },
  { id: 'voice', labelKey: 'group.voice', Icon: Mic },
  { id: 'settings', labelKey: 'group.settings', Icon: Settings },
];

const USERNAME_REGEX = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/;

const TabFallback = () => (
  <div className="w-full py-12 flex items-center justify-center text-neutral-400 dark:text-neutral-500">
    <Loader2 size={22} className="animate-spin" />
  </div>
);

const SettingsSubHeader = memo(({ title, onBackOverride }) => {
  const navigate = useNavigate();

  const handleBack = useCallback(() => {
    if (onBackOverride) {
      onBackOverride();
    } else {
      navigate('/');
    }
  }, [onBackOverride, navigate]);

  return (
    <div className="sticky top-0 z-30 w-full flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+10px)] pb-3 shrink-0 select-none backdrop-blur-xl bg-white/45 dark:bg-zinc-900/45 border-b border-white/60 dark:border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.08),inset_0_1px_1px_rgba(255,255,255,0.8)] dark:shadow-[0_8px_25px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.1)] transition-all duration-300">
      <m.button
        whileTap={{ scale: 0.9 }}
        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        onClick={handleBack}
        className="w-9 h-9 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/15 backdrop-blur-md border border-black/5 dark:border-white/15 text-neutral-900 dark:text-white shadow-sm hover:bg-black/10 dark:hover:bg-white/25 transition-all outline-none shrink-0"
        aria-label="Orqaga"
      >
        <ChevronLeft size={20} strokeWidth={2.5} className="-ml-0.5" />
      </m.button>

      <h1 className="absolute left-1/2 -translate-x-1/2 text-[17px] font-semibold text-neutral-900 dark:text-white tracking-tight truncate max-w-[60%] text-center">
        {title}
      </h1>

      <div className="w-9 h-9 shrink-0" />
    </div>
  );
});

SettingsSubHeader.displayName = 'SettingsSubHeader';

const GroupSidebar = memo(({ isOpen, onClose, group: initialGroup, members = [], onlineCount = 0 }) => {
  const { t } = useTranslation();
  const isAdmin = useReduxSelector(selectIsAdmin);
  const isOwner = useReduxSelector(selectIsOwner);
  const canEdit = useMemo(() => isAdmin || isOwner, [isAdmin, isOwner]);

  const fileInputRef = useRef(null);

  const [group, setGroup] = useState(initialGroup);
  const canDownload = useMemo(() => group?.allow_download_media, [group?.allow_download_media]);

  const isDirectChat = useMemo(() => Boolean(
    group?.type === 'private' || 
    group?.type === 'dm' || 
    group?.type === 'private_chat' || 
    group?.is_direct
  ), [group?.type, group?.is_direct]);

  const [activeTab, setActiveTab] = useState('members');
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({ 
    name: '', 
    description: '', 
    username: '', 
    is_public: false 
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);

  const [usernameStatus, setUsernameStatus] = useState('idle');
  const [usernameMessage, setUsernameMessage] = useState('');

  useHistoryBackClose(isOpen && !isDirectChat, onClose);

  useEffect(() => {
    if (initialGroup) {
      setGroup(initialGroup);
      const isPub = Boolean(initialGroup.is_public || initialGroup.type === 'public' || initialGroup.type === 'channel');
      setForm({
        name: initialGroup.name || '',
        description: initialGroup.description || '',
        username: initialGroup.username || '',
        is_public: isPub,
      });
      setAvatarError(false);
      setUsernameStatus('idle');
      setUsernameMessage('');
    }
  }, [initialGroup]);

  const handleStartEditing = useCallback(() => {
    const isPub = Boolean(group?.is_public || group?.type === 'public' || group?.type === 'channel');
    setForm({
      name: group?.name || '',
      description: group?.description || '',
      username: group?.username || '',
      is_public: isPub,
    });
    setUsernameStatus('idle');
    setUsernameMessage('');
    setIsEditing(true);
  }, [group]);

  const handleCancelEditing = useCallback(() => {
    setIsEditing(false);
    const isPub = Boolean(group?.is_public || group?.type === 'public' || group?.type === 'channel');
    setForm({
      name: group?.name || '',
      description: group?.description || '',
      username: group?.username || '',
      is_public: isPub,
    });
    setUsernameStatus('idle');
    setUsernameMessage('');
  }, [group]);

  // Username tekshirish (Async Race Condition oldini oluvchi debounced effect)
  useEffect(() => {
    if (!isEditing || !form.is_public) {
      setUsernameStatus('idle');
      setUsernameMessage('');
      return;
    }

    const rawUsername = form.username.trim().replace(/^@/, '');
    const currentUsername = (group?.username || '').trim();

    if (!rawUsername) {
      setUsernameStatus('idle');
      setUsernameMessage('');
      return;
    }

    if (currentUsername && rawUsername.toLowerCase() === currentUsername.toLowerCase()) {
      setUsernameStatus('current');
      setUsernameMessage("Bu sizning joriy username'ingiz");
      return;
    }

    if (!USERNAME_REGEX.test(rawUsername)) {
      setUsernameStatus('invalid');
      setUsernameMessage("Username 5-32 ta belgi, harf bilan boshlanishi va faqat (a-z, 0-9, _) dan iborat bo'lishi kerak");
      return;
    }

    setUsernameStatus('checking');
    setUsernameMessage('Tekshirilmoqda...');

    let isCancelled = false;

    const timer = setTimeout(async () => {
      try {
        const [groupRes, profileRes] = await Promise.all([
          supabase
            .from('groups')
            .select('id')
            .ilike('username', rawUsername)
            .neq('id', group?.id)
            .maybeSingle(),
          supabase
            .from('profiles')
            .select('id')
            .ilike('username', rawUsername)
            .maybeSingle()
        ]);

        if (isCancelled) return;

        if (groupRes.error) throw groupRes.error;
        if (profileRes.error) throw profileRes.error;

        if (groupRes.data || profileRes.data) {
          setUsernameStatus('taken');
          setUsernameMessage('Bu username band. Boshqa tanlang.');
        } else {
          setUsernameStatus('available');
          setUsernameMessage("Bu username bo'sh!");
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Username check error:', err);
          setUsernameStatus('idle');
          setUsernameMessage('');
        }
      }
    }, 400);

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [form.username, form.is_public, isEditing, group?.id, group?.username]);

  const handleSave = useCallback(async () => {
    if (!group?.id) return;
    if (!form.name.trim()) {
      showToast('Guruh nomini kiriting', 'error');
      return;
    }

    const cleanUsername = form.username.trim().replace(/^@/, '');

    if (form.is_public && cleanUsername) {
      if (!USERNAME_REGEX.test(cleanUsername)) {
        showToast("Username formati noto'g'ri", 'error');
        return;
      }
      if (usernameStatus === 'taken') {
        showToast('Ushbu username band, boshqa tanlang', 'error');
        return;
      }
      if (usernameStatus === 'invalid') {
        showToast("Username talablarga javob bermaydi", 'error');
        return;
      }
    }

    setIsSaving(true);
    try {
      const updateData = {
        name: form.name.trim(),
        description: form.description.trim(),
        is_public: form.is_public,
        username: form.is_public && cleanUsername ? cleanUsername : null,
      };

      const { error } = await supabase
        .from('groups')
        .update(updateData)
        .eq('id', group.id);

      if (error) throw error;

      setGroup((prev) => ({ ...prev, ...updateData }));
      setIsEditing(false);
      showToast('Guruh ma\'lumotlari yangilandi', 'success');
    } catch (err) {
      showToast(err.message || 'Saqlashda xato yuz berdi', 'error');
    } finally {
      setIsSaving(false);
    }
  }, [group?.id, form, usernameStatus]);

  const handleCopyUsername = useCallback(() => {
    if (!group?.username) return;
    navigator.clipboard.writeText(`@${group.username}`);
    setCopiedUsername(true);
    showToast('Username nusxalandi', 'success');
    setTimeout(() => setCopiedUsername(false), 2000);
  }, [group?.username]);

  const handleAvatarPick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleAvatarChange = useCallback(async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !group?.id) return;

    if (!file.type.startsWith('image/')) {
      showToast('Faqat rasm fayllarini tanlang', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Rasm 5 MB dan oshmasligi kerak', 'error');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `group-avatars/${group.id}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('media').upload(path, file, { upsert: true });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('media').getPublicUrl(path);
      const publicUrl = urlData?.publicUrl;

      const { error: updateError } = await supabase
        .from('groups')
        .update({ avatar_url: publicUrl })
        .eq('id', group.id);
      if (updateError) throw updateError;

      setGroup((g) => ({ ...g, avatar_url: publicUrl }));
      setAvatarError(false);
      showToast('Guruh rasmi yangilandi', 'success');
    } catch (err) {
      showToast(err.message || 'Rasm yuklashda xato', 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  }, [group?.id]);

  const renderActiveTab = useCallback(() => {
    if (!group?.id) return null;
    switch (activeTab) {
      case 'members':
        return <MembersList members={members} group={group} />;
      case 'media':
        return <MediaTab canDownload={canDownload} groupId={group.id} />;
      case 'files':
        return <FilesTab canDownload={canDownload} groupId={group.id} />;
      case 'links':
        return <LinksTab groupId={group.id} />;
      case 'voice':
        return <VoiceTab groupId={group.id} />;
      case 'settings':
        return <GroupSettings members={members} group={group} />;
      default:
        return null;
    }
  }, [activeTab, members, group, canDownload]);

  if (isDirectChat) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1000] flex justify-end">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
          />

          <m.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 350 }}
            className="relative w-full sm:max-w-[420px] h-full bg-white dark:bg-[#15161f] shadow-2xl flex flex-col select-none transition-colors duration-300 will-change-transform"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            <SettingsSubHeader title={group?.name || ''} onBackOverride={onClose} />
            
            <div className="flex-1 overflow-y-auto custom-scrollbar overscroll-contain">
              {/* Hero Image Section */}
              <div className="relative h-[280px] w-full shrink-0 bg-gradient-to-br from-blue-500 to-indigo-600">
                {group?.avatar_url && !avatarError ? (
                  <img
                    src={group.avatar_url}
                    className="w-full h-full object-cover"
                    alt="Group"
                    onError={() => setAvatarError(true)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/90 text-7xl font-bold">
                    {(group?.name || '?').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-[#15161f] via-black/20 to-transparent transition-colors duration-300" />

                {canEdit && (
                  <>
                    <button
                      onClick={handleAvatarPick}
                      disabled={isUploadingAvatar}
                      className="absolute bottom-6 right-6 p-3 bg-black/50 text-white rounded-full backdrop-blur-md active:scale-90 transition-transform shadow-lg hover:bg-black/70"
                    >
                      {isUploadingAvatar ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
                    </button>
                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
                  </>
                )}

                <div className="absolute bottom-6 left-6 right-20">
                  {isEditing ? (
                    <input
                      autoFocus
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="w-full bg-black/40 dark:bg-white/20 text-white font-bold text-xl rounded-lg px-2.5 py-1.5 outline-none backdrop-blur-md transition-colors border border-white/20 focus:border-white"
                      placeholder="Guruh nomi..."
                    />
                  ) : (
                    <>
                      <h1 className="text-2xl font-bold text-white drop-shadow-lg transition-colors truncate">{group?.name}</h1>
                      {group?.username && (
                        <button 
                          onClick={handleCopyUsername}
                          className="mt-0.5 text-white/90 hover:text-white text-sm font-medium drop-shadow flex items-center gap-1 bg-black/30 backdrop-blur-md px-2 py-0.5 rounded-md hover:bg-black/40 active:scale-95 transition-all"
                        >
                          <span>@{group.username}</span>
                          {copiedUsername ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} className="opacity-70" />}
                        </button>
                      )}
                    </>
                  )}
                  <p className="text-white/80 text-xs sm:text-sm mt-1 drop-shadow transition-colors">
                    {members.length} a'zo • {onlineCount} onlayn
                  </p>
                </div>
              </div>

              {/* Info & Edit Section */}
              <div className="px-6 py-4">
                {isEditing ? (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5 uppercase tracking-wider">
                        Guruh turi
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-1 bg-neutral-100 dark:bg-white/5 rounded-xl border border-neutral-200 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, is_public: false })}
                          className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-all ${
                            !form.is_public
                              ? 'bg-white dark:bg-white/10 text-neutral-900 dark:text-white shadow-sm'
                              : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                          }`}
                        >
                          <Lock size={14} />
                          Xususiy
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, is_public: true })}
                          className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition-all ${
                            form.is_public
                              ? 'bg-[var(--accent)] text-white shadow-sm'
                              : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
                          }`}
                        >
                          <Globe size={14} />
                          Ommaviy
                        </button>
                      </div>
                    </div>

                    {form.is_public && (
                      <m.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                        <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1 uppercase tracking-wider">
                          Username
                        </label>
                        <div className="relative flex items-center">
                          <span className="absolute left-3 text-neutral-400 font-bold"><AtSign size={16} /></span>
                          <input
                            type="text"
                            value={form.username}
                            onChange={(e) => setForm({ ...form, username: e.target.value })}
                            className="w-full bg-neutral-100 dark:bg-white/5 text-neutral-900 dark:text-white pl-9 pr-9 py-2.5 rounded-xl text-[14px] outline-none border border-neutral-200 dark:border-white/10 focus:border-[var(--accent)] transition-colors"
                            placeholder="username"
                          />
                          <div className="absolute right-3">
                            {usernameStatus === 'checking' && <Loader2 size={16} className="animate-spin text-neutral-400" />}
                            {(usernameStatus === 'available' || usernameStatus === 'current') && <CheckCircle2 size={16} className="text-emerald-500" />}
                            {(usernameStatus === 'taken' || usernameStatus === 'invalid') && <XCircle size={16} className="text-red-500" />}
                          </div>
                        </div>
                        {usernameMessage && (
                          <p className={`text-[12px] mt-1 font-medium ${
                            (usernameStatus === 'available' || usernameStatus === 'current') ? 'text-emerald-500' :
                            usernameStatus === 'checking' ? 'text-neutral-400' : 'text-red-500'
                          }`}>
                            {usernameMessage}
                          </p>
                        )}
                      </m.div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1 uppercase tracking-wider">
                        Tavsif (Info)
                      </label>
                      <textarea
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        className="w-full bg-neutral-100 dark:bg-white/5 text-neutral-900 dark:text-white/80 p-3 rounded-xl text-[14px] outline-none border border-neutral-200 dark:border-white/10 focus:border-[var(--accent)] transition-colors resize-none"
                        rows={3}
                        placeholder="Guruh haqida ma'lumot..."
                      />
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={handleSave}
                        disabled={isSaving || usernameStatus === 'checking' || usernameStatus === 'taken' || usernameStatus === 'invalid'}
                        className="flex-1 bg-[var(--accent)] text-white py-2.5 rounded-xl font-semibold text-sm hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
                      >
                        {isSaving ? <Loader2 className="animate-spin mx-auto" size={18} /> : 'Saqlash'}
                      </button>
                      <button
                        onClick={handleCancelEditing}
                        className="px-4 py-2.5 bg-neutral-200 dark:bg-white/10 text-neutral-900 dark:text-white rounded-xl font-semibold text-sm hover:bg-neutral-300 dark:hover:bg-white/20 active:scale-95 transition-all"
                      >
                        Bekor
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="relative pr-8">
                    <p className="text-[15px] text-neutral-700 dark:text-white/80 leading-relaxed transition-colors whitespace-pre-wrap break-words">
                      {group?.description || 'Guruh haqida ma\'lumot kiritilmagan'}
                    </p>
                    {canEdit && (
                      <button
                        onClick={handleStartEditing}
                        className="absolute top-0 right-0 p-2 text-neutral-400 dark:text-white/30 hover:text-neutral-900 dark:hover:text-white transition-colors active:scale-90 rounded-full hover:bg-neutral-100 dark:hover:bg-white/5"
                        title="Tahrirlash"
                      >
                        <Edit3 size={16} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Tabs Section */}
              <div className="sticky top-0 z-20 bg-white/90 dark:bg-[#15161f]/90 backdrop-blur-xl border-b border-neutral-200 dark:border-white/5 p-1 flex gap-0.5 transition-colors duration-300 overflow-x-auto no-scrollbar">
                {TABS.map(({ id, Icon, labelKey }) => (
                  <button
                    key={id}
                    onClick={() => setActiveTab(id)}
                    className={`shrink-0 min-w-[76px] flex flex-col items-center py-2.5 px-2 text-[10.5px] font-bold uppercase tracking-wide transition-all rounded-xl ${
                      activeTab === id ? 'text-[var(--accent)] bg-[var(--accent)]/10' : 'text-neutral-400 dark:text-white/40'
                    }`}
                  >
                    <Icon size={19} className="mb-1" />
                    {t(labelKey)}
                  </button>
                ))}
              </div>

              {/* Dynamic Lazy Tab Content */}
              <div className="min-h-[300px]">
                <AnimatePresence mode="wait">
                  <m.div 
                    key={activeTab} 
                    initial={{ opacity: 0, y: 4 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                  >
                    <Suspense fallback={<TabFallback />}>
                      {renderActiveTab()}
                    </Suspense>
                  </m.div>
                </AnimatePresence>
              </div>
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
});

GroupSidebar.displayName = 'GroupSidebar';

export default GroupSidebar;