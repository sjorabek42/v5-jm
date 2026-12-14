import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  X, MessageCircle, BellOff, Bell, Phone, Video, MoreVertical,
  UserMinus, UserPlus, Ban, ShieldCheck, Mail, Clock, Edit3, Check,
  Calendar, Link2, Send, Camera, MapPin, Copy, ExternalLink, Lock,
  Globe, ChevronDown, ChevronUp, Cake, FileText
} from 'lucide-react';
import Loader from '../ui/Loader';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { useSelector } from 'react-redux';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { useCallActions } from '../../contexts/CallContext';
import { showToast } from '../../utils/notificationManager';
import { formatMessageTime } from '../../utils/formatters';
import { useTranslation } from '../../i18n';

const calcAge = (dob) => {
  if (!dob) return null;
  const birthDate = new Date(dob);
  if (isNaN(birthDate.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--;
  return age > 0 ? age : null;
};

const isBirthdayToday = (dob) => {
  if (!dob) return false;
  const d = new Date(dob);
  const today = new Date();
  return d.getDate() === today.getDate() && d.getMonth() === today.getMonth();
};

const parseSocials = (socials) => {
  try {
    if (!socials) return {};
    if (typeof socials === 'string') return JSON.parse(socials);
    return socials;
  } catch { return {}; }
};

const ContactProfileModal = ({ isOpen: externalIsOpen, contact, userId, onClose, onRefresh, readOnly = false }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentUser = useSelector(selectUser);

  // ID ni har xil obyekt strukturasiga mos holda olish (contact_user_id yoki id)
  const targetId = contact?.contact_user_id || contact?.id || userId;
  const isOpen = externalIsOpen !== undefined ? (externalIsOpen && !!targetId) : !!targetId;

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isContact, setIsContact] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [privateChatId, setPrivateChatId] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  
  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [isBlockedByOther, setIsBlockedByOther] = useState(false);

  useHistoryBackClose(isOpen, onClose);

  useEffect(() => {
    if (contact) {
      setSavedName(contact.saved_name || '');
    }
  }, [contact]);

  // Paralellashtirilgan so'rovlar
  const load = useCallback(async () => {
    if (!targetId) return;
    if (readOnly || !currentUser?.id) {
      setLoading(true);
      try {
        const { data } = await supabase.rpc('get_visible_profile', { p_target_user_id: targetId });
        const prof = Array.isArray(data) ? data[0] : data;
        setProfile(prof || contact || null);
      } catch {
        setProfile(contact || null);
      } finally {
        setLoading(false);
      }
      return;
    }
    setLoading(true);

    try {
      const [blockedRes, profileRes, contactRes, groupMembersRes] = await Promise.all([
        supabase
          .from('blocked_users')
          .select('user_id, blocked_user_id')
          .or(`and(user_id.eq.${currentUser.id},blocked_user_id.eq.${targetId}),and(user_id.eq.${targetId},blocked_user_id.eq.${currentUser.id})`),
        supabase.rpc('get_visible_profile', { p_target_user_id: targetId }),
        supabase
          .from('contacts')
          .select('saved_name')
          .eq('user_id', currentUser.id)
          .eq('contact_user_id', targetId)
          .maybeSingle(),
        supabase
          .from('group_members')
          .select('group_id, is_muted, groups!inner(type)')
          .eq('user_id', currentUser.id)
          .eq('groups.type', 'private')
      ]);

      const blockedList = blockedRes.data || [];
      setIsBlockedByMe(blockedList.some(b => b.user_id === currentUser.id && b.blocked_user_id === targetId));
      setIsBlockedByOther(blockedList.some(b => b.user_id === targetId && b.blocked_user_id === currentUser.id));

      setProfile(profileRes.data || null);

      setIsContact(!!contactRes.data);
      if (contactRes.data?.saved_name) {
        setSavedName(contactRes.data.saved_name);
      }

      if (groupMembersRes.data && groupMembersRes.data.length > 0) {
        const myGroupIds = groupMembersRes.data.map((m) => m.group_id);
        const { data: partnerMember } = await supabase
          .from('group_members')
          .select('group_id')
          .in('group_id', myGroupIds)
          .eq('user_id', targetId)
          .limit(1)
          .maybeSingle();

        if (partnerMember) {
          setPrivateChatId(partnerMember.group_id);
          const myMember = groupMembersRes.data.find(g => g.group_id === partnerMember.group_id);
          setIsMuted(!!myMember?.is_muted);
        }
      }
    } catch (err) {
      console.error('Profil yuklashda xatolik:', err);
    } finally {
      setLoading(false);
    }
  }, [targetId, currentUser?.id]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  const avatarUrl = useMemo(() => {
    if (!profile?.avatar_url) return null;
    const v = profile.updated_at ? new Date(profile.updated_at).getTime() : '';
    return `${profile.avatar_url}${profile.avatar_url.includes('?') ? '&' : '?'}v=${v}`;
  }, [profile?.avatar_url, profile?.updated_at]);

  const sLinks = useMemo(() => parseSocials(profile?.social_links), [profile?.social_links]);

  const isRestrictedOrBlocked = profile?.is_blocked || isBlockedByMe || isBlockedByOther;
  const displayName = savedName.trim() || (profile ? `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() : 'Foydalanuvchi');
  const mapsUrl = profile?.last_location?.lat ? `https://maps.google.com/?q=${profile?.last_location?.lat},${profile?.last_location?.lng}` : null;

  const handleCopy = (text, label) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    showToast(`${label} nusxalandi`, 'success');
  };

  const handleMessage = async () => {
    if (isRestrictedOrBlocked) {
      showToast('Bloklangan foydalanuvchi bilan chat ochib bo\'lmaydi', 'error');
      return;
    }
    setStarting(true);
    try {
      const targetPath = privateChatId ? `/chat/${privateChatId}` : `/chat/new?userId=${targetId}`;
      onClose?.();
      setTimeout(() => {
        navigate(targetPath);
      }, 40);
    } catch (err) {
      showToast(err.message || 'Chat ochilmadi', 'error');
    } finally {
      setStarting(false);
    }
  };

  const handleToggleMute = async () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    showToast(nextMute ? 'Ovozsiz rejimga o\'tkazildi' : 'Ovozli rejim yoqildi', 'info');

    try {
      let chatId = privateChatId;
      if (!chatId) {
        const { data, error } = await supabase.rpc('find_or_create_private_chat', { p_other_user_id: targetId });
        if (error) throw error;
        chatId = data;
        setPrivateChatId(chatId);
      }
      await supabase.from('group_members').update({ is_muted: nextMute }).eq('group_id', chatId).eq('user_id', currentUser.id);
    } catch (err) {
      setIsMuted(!nextMute);
      showToast('Xatolik yuz berdi', 'error');
    }
  };

  const { startCall, hasActiveCall: hasActiveCallElsewhere } = useCallActions();

  const handleCall = async (isVideo) => {
    if (isRestrictedOrBlocked) {
      showToast('Qo\'ng\'iroq qilib bo\'lmaydi', 'error');
      return;
    }
    if (hasActiveCallElsewhere) {
      showToast('Siz allaqachon boshqa qo\'ng\'iroqdasiz', 'error');
      return;
    }
    onClose();
    await startCall(targetId, { video: isVideo });
  };

  const handleAddContact = async () => {
    setIsContact(true);
    setMenuOpen(false);
    showToast('Kontaktga qo\'shildi', 'success');
    try {
      await supabase.from('contacts').upsert({ user_id: currentUser.id, contact_user_id: targetId, saved_name: savedName || null });
      onRefresh?.();
    } catch (err) {
      setIsContact(false);
      showToast(err.message || 'Qo\'shishda xatolik', 'error');
    }
  };

  const handleUpdateSavedName = async () => {
    try {
      await supabase.from('contacts').update({ saved_name: savedName }).eq('user_id', currentUser.id).eq('contact_user_id', targetId);
      setIsEditingName(false);
      showToast('Ism yangilandi', 'success');
      onRefresh?.();
    } catch (err) {
      showToast('Ismni yangilab bo\'lmadi', 'error');
    }
  };

  const handleRemoveContact = async () => {
    setIsContact(false);
    setSavedName('');
    setMenuOpen(false);
    showToast('Kontaktdan o\'chirildi', 'success');
    try {
      await supabase.from('contacts').delete().eq('user_id', currentUser.id).eq('contact_user_id', targetId);
      onRefresh?.();
    } catch (err) {
      showToast('O\'chirishda xatolik', 'error');
    }
  };

  const handleBlockToggle = async () => {
    const prevBlocked = isBlockedByMe;
    setIsBlockedByMe(!prevBlocked);
    setMenuOpen(false);
    showToast(!prevBlocked ? 'Foydalanuvchi bloklandi' : 'Blokdan chiqarildi', 'success');

    try {
      if (prevBlocked) {
        await supabase.from('blocked_users').delete().eq('user_id', currentUser.id).eq('blocked_user_id', targetId);
      } else {
        await supabase.from('blocked_users').insert({ user_id: currentUser.id, blocked_user_id: targetId });
      }
      load();
    } catch (err) {
      setIsBlockedByMe(prevBlocked);
      showToast('Amalni bajarishda xatolik', 'error');
    }
  };

  const liquidContainerClass = 
    "pointer-events-auto bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md dark:backdrop-blur-lg " +
    "border border-white/60 dark:border-white/10 " +
    "shadow-[0_20px_50px_rgba(0,0,0,0.2)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.7)] " +
    "transform-gpu will-change-transform";

  const liquidCardClass = 
    "bg-white/40 dark:bg-white/5 border border-white/60 dark:border-white/10 " +
    "rounded-2xl p-3.5 shadow-sm transition-all active:scale-[0.99]";

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1050] flex items-end sm:items-center justify-center p-0 sm:p-4 select-none">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm transform-gpu"
            onClick={onClose}
          />

          <m.div
            initial={{ y: '100%', opacity: 0.8, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: '100%', opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 350, mass: 0.6 }}
            className={`relative w-full sm:max-w-[420px] rounded-t-[36px] sm:rounded-[36px] max-h-[88dvh] overflow-hidden flex flex-col ${liquidContainerClass}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/80 dark:via-white/20 to-transparent z-20 pointer-events-none" />

            {/* Header Avatar Section */}
            <div className="relative h-[230px] sm:h-[250px] w-full shrink-0 bg-neutral-900/60 overflow-hidden group">
              {loading ? (
                <div className="w-full h-full bg-neutral-800/50 flex items-center justify-center">
                  <Loader />
                </div>
              ) : avatarUrl && !isRestrictedOrBlocked ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  onClick={() => setIsPreviewOpen(true)}
                  className="w-full h-full object-cover cursor-pointer transition-transform duration-500 group-hover:scale-105 transform-gpu"
                  loading="eager"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 flex items-center justify-center">
                  <span className="text-6xl font-extrabold text-white uppercase tracking-wider drop-shadow-lg">
                    {displayName.charAt(0)}
                  </span>
                </div>
              )}

              {/* Top Controls Overlay */}
              <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
                <button
                  onClick={onClose}
                  className="p-2.5 rounded-2xl bg-black/30 text-white backdrop-blur-md border border-white/20 hover:bg-black/50 transition-all active:scale-90"
                >
                  <X size={18} />
                </button>

                <div className="relative">
                  <button
                    onClick={() => setMenuOpen((v) => !v)}
                    className="p-2.5 rounded-2xl bg-black/30 text-white backdrop-blur-md border border-white/20 hover:bg-black/50 transition-all active:scale-90"
                  >
                    <MoreVertical size={18} />
                  </button>

                  <AnimatePresence>
                    {menuOpen && (
                      <m.div
                        initial={{ opacity: 0, scale: 0.9, y: -8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="absolute right-0 top-[115%] w-52 rounded-2xl bg-white/90 dark:bg-neutral-900/90 backdrop-blur-xl border border-white/40 dark:border-white/10 p-1.5 z-30 shadow-2xl"
                      >
                        {isContact ? (
                          <>
                            <button
                              onClick={() => { setIsEditingName(true); setMenuOpen(false); }}
                              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-bold text-neutral-800 dark:text-white/90 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
                            >
                              <Edit3 size={15} /> Ismni tahrirlash
                            </button>
                            <button
                              onClick={handleRemoveContact}
                              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-bold text-red-500 hover:bg-red-500/10 transition-colors"
                            >
                              <UserMinus size={15} /> Kontaktdan o'chirish
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={handleAddContact}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-bold text-[var(--accent)] hover:bg-[var(--accent)]/10 transition-colors"
                          >
                            <UserPlus size={15} /> Kontaktga qo'shish
                          </button>
                        )}
                        <button
                          onClick={handleBlockToggle}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-bold text-red-500 hover:bg-red-500/10 transition-colors"
                        >
                          <Ban size={15} /> {isBlockedByMe ? 'Blokdan chiqarish' : 'Bloklash'}
                        </button>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* User Title Overlay */}
              <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none">
                {isEditingName ? (
                  <div className="flex items-center gap-2 pointer-events-auto">
                    <input
                      type="text"
                      value={savedName}
                      onChange={(e) => setSavedName(e.target.value)}
                      placeholder="Ism kiriting..."
                      className="flex-1 bg-white/20 backdrop-blur-md px-3 py-1 rounded-xl text-base font-bold text-white outline-none border border-white/30 focus:border-white transition-colors"
                      autoFocus
                    />
                    <button
                      onClick={handleUpdateSavedName}
                      className="p-1.5 rounded-xl bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-md"
                    >
                      <Check size={16} />
                    </button>
                  </div>
                ) : (
                  <h2 className="text-xl font-extrabold text-white tracking-tight truncate drop-shadow-sm">
                    {displayName}
                  </h2>
                )}

                {profile?.username && !isRestrictedOrBlocked && (
                  <p
                    onClick={() => handleCopy(`@${profile.username}`, 'Username')}
                    className="text-[13px] text-white/80 font-semibold cursor-pointer hover:underline inline-block pointer-events-auto mt-0.5"
                  >
                    @{profile.username}
                  </p>
                )}

                {!isRestrictedOrBlocked && profile?.last_seen && (
                  <p className="text-[11.5px] text-white/70 mt-0.5 flex items-center gap-1 font-medium">
                    <Clock size={11} /> Oxirgi marta {formatMessageTime(profile.last_seen)} da onlayn edi
                  </p>
                )}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar relative z-10 transform-gpu">
              {loading ? (
                <div className="space-y-3 animate-pulse">
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-16 rounded-2xl bg-black/5 dark:bg-white/5" />
                    ))}
                  </div>
                  <div className="h-20 rounded-2xl bg-black/5 dark:bg-white/5" />
                  <div className="h-14 rounded-2xl bg-black/5 dark:bg-white/5" />
                </div>
              ) : (
                <>
                  {isRestrictedOrBlocked && (
                    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 dark:text-red-400">
                      <Lock size={20} className="shrink-0" />
                      <div className="text-[12px] leading-snug">
                        <p className="font-bold">Kirish cheklangan</p>
                        <p className="opacity-80">
                          {isBlockedByMe 
                            ? "Siz ushbu foydalanuvchini bloklagansiz." 
                            : isBlockedByOther 
                            ? "Siz ushbu foydalanuvchi tomonidan bloklangansiz." 
                            : "Ushbu profil ma'lumotlari yopiq yoki bloklangan."}
                        </p>
                      </div>
                    </div>
                  )}

                  {!readOnly ? (
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { label: t('profile.send_message'), icon: MessageCircle, color: 'text-[var(--accent)]', action: handleMessage, disabled: starting },
                        { label: isMuted ? t('call.mic_muted') : t('settings.notifications'), icon: isMuted ? BellOff : Bell, color: isMuted ? 'text-neutral-400' : 'text-[var(--accent)]', action: handleToggleMute },
                        { label: t('profile.audio_call'), icon: Phone, color: 'text-emerald-500', action: () => handleCall(false) },
                        { label: t('profile.video_call'), icon: Video, color: 'text-emerald-500', action: () => handleCall(true) },
                      ].map((btn, idx) => (
                        <m.button
                          key={idx}
                          whileTap={{ scale: 0.92 }}
                          onClick={btn.action}
                          disabled={btn.disabled || isRestrictedOrBlocked}
                          className={`${liquidCardClass} flex flex-col items-center justify-center gap-1.5 py-3 border border-white/60 dark:border-white/10 hover:bg-white/60 dark:hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none`}
                        >
                          <btn.icon size={19} className={btn.color} />
                          <span className="text-[10.5px] font-bold text-neutral-800 dark:text-white/90">{btn.label}</span>
                        </m.button>
                      ))}
                    </div>
                  ) : (
                    <m.button
                      whileTap={{ scale: 0.96 }}
                      onClick={() => navigate('/login')}
                      className="w-full py-3 rounded-2xl bg-[var(--accent)] text-white text-sm font-semibold shadow-lg shadow-[var(--accent)]/25"
                    >
                      {t('public.login_btn')}
                    </m.button>
                  )}

                  {profile?.bio && !isRestrictedOrBlocked && (
                    <div className={liquidCardClass}>
                      <h4 className="text-[10.5px] font-extrabold text-[var(--accent)] uppercase tracking-wider mb-1 flex items-center gap-1">
                        <FileText size={11} /> {t('profile.bio')}
                      </h4>
                      <p className="text-[13.5px] font-medium text-neutral-800 dark:text-white/90 leading-relaxed whitespace-pre-wrap break-words">
                        {isBioExpanded || profile.bio.length <= 110
                          ? profile.bio
                          : `${profile.bio.slice(0, 110)}...`}
                      </p>
                      {profile.bio.length > 110 && (
                        <button
                          onClick={() => setIsBioExpanded(!isBioExpanded)}
                          className="mt-1.5 text-[12px] font-bold text-[var(--accent)] flex items-center gap-1 hover:underline"
                        >
                          {isBioExpanded ? <>Qisqartirish <ChevronUp size={13} /></> : <>Ko'proq ko'rsat <ChevronDown size={13} /></>}
                        </button>
                      )}
                    </div>
                  )}

                  {!isRestrictedOrBlocked && (
                    <div className="space-y-2">
                      {profile?.email && (
                        <div
                          onClick={() => handleCopy(profile.email, 'Email')}
                          className={`${liquidCardClass} flex items-center justify-between cursor-pointer hover:bg-white/60 dark:hover:bg-white/10`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center">
                              <Mail size={16} className="text-[var(--accent)]" />
                            </div>
                            <div>
                              <p className="text-[10px] font-extrabold text-neutral-400 dark:text-white/40 uppercase">{t('auth.email')}</p>
                              <p className="text-[13px] font-bold text-neutral-800 dark:text-white/90">{profile.email}</p>
                            </div>
                          </div>
                          <Copy size={15} className="text-neutral-400" />
                        </div>
                      )}

                      {profile?.dob && (
                        <div className={`${liquidCardClass} flex items-center justify-between`}>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-purple-500/10 flex items-center justify-center">
                              <Calendar size={16} className="text-purple-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-extrabold text-neutral-400 dark:text-white/40 uppercase">Yosh / Tug'ilgan kun</p>
                              <p className="text-[13px] font-bold text-neutral-800 dark:text-white/90">
                                {calcAge(profile.dob)} yosh ({profile.dob})
                              </p>
                            </div>
                          </div>
                          {isBirthdayToday(profile.dob) && (
                            <span className="flex items-center gap-1 text-[10.5px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-lg">
                              <Cake size={13} /> Bugun!
                            </span>
                          )}
                        </div>
                      )}

                      {mapsUrl && (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${liquidCardClass} flex items-center justify-between hover:bg-white/60 dark:hover:bg-white/10`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                              <MapPin size={16} className="text-emerald-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-extrabold text-neutral-400 dark:text-white/40 uppercase">{t('attach.location')}</p>
                              <p className="text-[13px] font-bold text-neutral-800 dark:text-white/90">Xaritada ko'rish</p>
                            </div>
                          </div>
                          <ExternalLink size={15} className="text-neutral-400" />
                        </a>
                      )}
                    </div>
                  )}

                  {!isRestrictedOrBlocked && Object.keys(sLinks).length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <h4 className="text-[10.5px] font-extrabold text-[var(--accent)] uppercase tracking-wider px-1">
                        Ijtimoiy tarmoqlar
                      </h4>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { key: 'telegram', label: 'Telegram', icon: Send, color: 'text-sky-500', url: (v) => `https://t.me/${v.replace('@', '')}` },
                          { key: 'instagram', label: 'Instagram', icon: Camera, color: 'text-pink-500', url: (v) => `https://instagram.com/${v.replace('@', '')}` },
                          { key: 'youtube', label: 'YouTube', icon: Link2, color: 'text-red-500', url: (v) => v.startsWith('http') ? v : `https://youtube.com/${v}` },
                          { key: 'github', label: 'GitHub', icon: Link2, color: 'text-purple-400', url: (v) => v.startsWith('http') ? v : `https://github.com/${v}` },
                          { key: 'twitter', label: 'Twitter / X', icon: Link2, color: 'text-sky-400', url: (v) => v.startsWith('http') ? v : `https://twitter.com/${v.replace('@', '')}` },
                          { key: 'linkedin', label: 'LinkedIn', icon: Link2, color: 'text-blue-500', url: (v) => v.startsWith('http') ? v : `https://linkedin.com/in/${v}` },
                        ].map(({ key, label, icon: Icon, color, url }) => {
                          if (!sLinks[key]) return null;
                          return (
                            <a
                              key={key}
                              href={url(sLinks[key])}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`${liquidCardClass} flex items-center gap-2 py-2.5 hover:bg-white/60 dark:hover:bg-white/10`}
                            >
                              <Icon size={15} className={color} />
                              <span className="text-[12.5px] font-bold text-neutral-800 dark:text-white/90 truncate">{label}</span>
                            </a>
                          );
                        })}

                        {sLinks.website && (
                          <a
                            href={sLinks.website.startsWith('http') ? sLinks.website : `https://${sLinks.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`${liquidCardClass} flex items-center gap-2 py-2.5 hover:bg-white/60 dark:hover:bg-white/10 col-span-2`}
                          >
                            <Globe size={15} className="text-emerald-500" />
                            <span className="text-[12.5px] font-bold text-neutral-800 dark:text-white/90 truncate">{sLinks.website}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {profile?.is_super_admin && !isRestrictedOrBlocked && (
                    <div className="flex items-center gap-2 text-[12px] font-extrabold text-[var(--accent)] bg-[var(--accent)]/10 border border-[var(--accent)]/20 px-3 py-2 rounded-xl w-fit">
                      <ShieldCheck size={16} /> Administrator
                    </div>
                  )}
                </>
              )}
            </div>
          </m.div>

          <AnimatePresence>
            {isPreviewOpen && avatarUrl && !isRestrictedOrBlocked && (
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[1100] bg-black/95 backdrop-blur-xl flex flex-col justify-between items-center p-4 select-none transform-gpu"
                onClick={() => setIsPreviewOpen(false)}
              >
                <div className="w-full flex items-center justify-between z-10 pt-2 px-2 max-w-2xl">
                  <span className="text-white font-bold text-sm truncate max-w-[250px]">{displayName}</span>
                  <button
                    onClick={() => setIsPreviewOpen(false)}
                    className="p-2 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="relative flex-1 w-full flex items-center justify-center p-2">
                  <m.img
                    initial={{ scale: 0.9, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.9, opacity: 0 }}
                    transition={{ type: 'spring', damping: 25 }}
                    src={avatarUrl}
                    alt={displayName}
                    className="max-h-[80vh] max-w-full object-contain rounded-2xl shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default ContactProfileModal;