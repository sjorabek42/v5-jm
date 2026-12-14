import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Search, X, Crown, ShieldCheck, ShieldOff,
  UserX, UserCheck, MoreVertical, SlidersHorizontal, Settings2, Image, Mic,
  Smile, Download, LogOut, UserPlus
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import Avatar from '../ui/Avatar';
import { selectUser, selectIsOwner, selectIsAdmin } from '../../redux/authSlice';
import { usePermissions } from '../../hooks/usePermissions';
import { usePresence } from '../../hooks/usePresence';
import ContactProfileModal from '../contacts/ContactProfileModal';
import { showToast } from '../../utils/notificationManager';
import { useTranslation } from '../../i18n';

const ToggleSwitch = ({ checked, onChange, disabled }) => (
  <button
    type="button"
    onClick={() => !disabled && onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-300 ease-in-out focus:outline-none ${checked ? 'bg-emerald-500' : 'bg-neutral-300 dark:bg-white/10'} ${disabled ? 'opacity-50 cursor-wait' : 'active:scale-95'}`}
  >
    <span
      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition-transform duration-300 ease-in-out ${checked ? 'translate-x-5' : 'translate-x-0'}`}
    />
  </button>
);

const RoleBadge = ({ role }) => {
  const config = {
    owner: { label: 'Asoschi', icon: Crown, cls: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 dark:bg-amber-500/15 border-amber-500/20' },
    admin: { label: 'Admin', icon: ShieldCheck, cls: 'text-blue-600 dark:text-[var(--accent)] bg-blue-500/10 dark:bg-[var(--accent)]/15 border-blue-500/20 dark:border-[var(--accent)]/20' },
    user: { label: null, icon: null, cls: null },
  };

  const c = config[role] ?? config.user;
  if (!c.label) return null;

  return (
    <span className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${c.cls} transition-colors duration-300`}>
      {c.icon && <c.icon size={10} strokeWidth={2.5} />}
      {c.label}
    </span>
  );
};

/* --- A'ZO QO'SHISH MODALI --- */
const AddMemberModal = ({ groupId, groupName, isChannel, existingMemberUserIds, currentUser, onClose, onMemberAdded }) => {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingId, setAddingId] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchCandidates = async () => {
      setLoading(true);
      try {
        const { data: contactsData } = await supabase
          .from('contacts')
          .select('contact_user_id, saved_name, profiles:contact_user_id(*)')
          .eq('user_id', currentUser.id);

        const { data: myGroupMembers } = await supabase
          .from('group_members')
          .select('group_id')
          .eq('user_id', currentUser.id);

        let chatParticipantsData = [];
        if (myGroupMembers && myGroupMembers.length > 0) {
          const groupIds = myGroupMembers.map(m => m.group_id);

          const { data: privateGroups } = await supabase
            .from('groups')
            .select('id')
            .in('id', groupIds)
            .eq('type', 'private');

          if (privateGroups && privateGroups.length > 0) {
            const privateGroupIds = privateGroups.map(g => g.id);

            const { data: participants } = await supabase
              .from('group_members')
              .select('user_id, group_id, profiles:user_id(*)')
              .in('group_id', privateGroupIds)
              .neq('user_id', currentUser.id);

            chatParticipantsData = participants || [];
          }
        }

        const candidateMap = new Map();

        if (contactsData) {
          contactsData.forEach(c => {
            if (!c.contact_user_id || existingMemberUserIds.has(c.contact_user_id)) return;
            candidateMap.set(c.contact_user_id, {
              user_id: c.contact_user_id,
              displayName: c.saved_name || `${c.profiles?.first_name || ''} ${c.profiles?.last_name || ''}`.trim() || 'Foydalanuvchi',
              profile: c.profiles,
              isContact: true,
            });
          });
        }

        if (chatParticipantsData) {
          chatParticipantsData.forEach(ch => {
            if (!ch.user_id || existingMemberUserIds.has(ch.user_id) || ch.user_id === currentUser.id) return;
            if (!candidateMap.has(ch.user_id)) {
              candidateMap.set(ch.user_id, {
                user_id: ch.user_id,
                displayName: `${ch.profiles?.first_name || ''} ${ch.profiles?.last_name || ''}`.trim() || 'Foydalanuvchi',
                profile: ch.profiles,
                isContact: false,
              });
            }
          });
        }

        setCandidates(Array.from(candidateMap.values()));
      } catch (err) {
        console.error('Nomzodlarni yuklashda xatolik:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchCandidates();
  }, [currentUser.id, existingMemberUserIds]);

  const handleAddUser = async (candidate) => {
    const targetUserId = candidate.user_id;
    setAddingId(targetUserId);

    try {
      const { data: blockCheck } = await supabase
        .from('blocked_users')
        .select('id')
        .or(`and(user_id.eq.${currentUser.id},blocked_user_id.eq.${targetUserId}),and(user_id.eq.${targetUserId},blocked_user_id.eq.${currentUser.id})`);

      if (blockCheck && blockCheck.length > 0) {
        showToast("Foydalanuvchini guruhga qo'shib bo'lmaydi (Bloklangan).", 'error');
        setAddingId(null);
        return;
      }

      const { data: targetProfile } = await supabase
        .from('profiles')
        .select('privacy_settings')
        .eq('id', targetUserId)
        .maybeSingle();

      const privacySetting = targetProfile?.privacy_settings?.invite_to_groups || 'everybody';

      if (privacySetting === 'nobody') {
        showToast(`${candidate.displayName} uni guruhlarga qo'shishni taqiqlab qo'ygan.`, 'error');
        setAddingId(null);
        return;
      }

      if (privacySetting === 'contacts') {
        const { data: inHisContacts } = await supabase
          .from('contacts')
          .select('id')
          .eq('user_id', targetUserId)
          .eq('contact_user_id', currentUser.id)
          .maybeSingle();

        if (!inHisContacts) {
          showToast(`${candidate.displayName} faqat o'z kontaktlariga guruhga qo'shishga ruxsat bergan.`, 'error');
          setAddingId(null);
          return;
        }
      }

      const { error: insertError } = await supabase
        .from('group_members')
        .insert([{
          group_id: groupId,
          user_id: targetUserId,
          role: 'user',
          can_send_messages: true,
        }]);

      if (insertError) throw insertError;

      showToast(`${candidate.displayName} guruhga qo'shildi!`, 'success');
      onMemberAdded();
      onClose();
    } catch (err) {
      console.error(err);
      showToast(err.message || "A'zoni qo'shishda xatolik bo'ldi", 'error');
    } finally {
      setAddingId(null);
    }
  };

  const filteredCandidates = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return candidates;
    return candidates.filter(c => 
      c.displayName.toLowerCase().includes(q) || 
      c.profile?.username?.toLowerCase().includes(q)
    );
  }, [candidates, search]);

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
      <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <m.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-[420px] max-h-[80vh] flex flex-col rounded-[24px] overflow-hidden shadow-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] transition-colors duration-300"
      >
        <div className="px-5 py-4 border-b border-neutral-100 dark:border-white/5 flex items-center justify-between">
          <div>
            <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white">A'zo qo'shish</h3>
            <p className="text-[12px] text-neutral-500 dark:text-slate-400 mt-0.5 truncate max-w-[240px]">{groupName}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 text-neutral-500 dark:text-slate-400 active:scale-90 transition-all">
            <X size={18} />
          </button>
        </div>

        <div className="p-3 shrink-0">
          <div className="flex items-center h-10 bg-neutral-100 dark:bg-white/5 rounded-xl px-3 border border-neutral-200 dark:border-white/5">
            <Search size={16} className="text-neutral-400 shrink-0 mr-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Kontakt va chatlardan izlash..."
              className="flex-1 bg-transparent text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-4 custom-scrollbar">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-neutral-400">
              <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-[13px]">Kontaktlar va chatlar ko'rilmoqda...</span>
            </div>
          ) : filteredCandidates.length === 0 ? (
            <div className="text-center py-12 text-neutral-400 text-[14px]">
              Qo'shish uchun mos a'zolar topilmadi
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {filteredCandidates.map((cand) => (
                <div
                  key={cand.user_id}
                  onClick={() => !addingId && handleAddUser(cand)}
                  className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-white/5 border border-neutral-200/80 dark:border-white/10 shadow-sm hover:shadow-md cursor-pointer transition-all active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 truncate">
                    <Avatar
                      src={cand.profile?.avatar_url}
                      firstName={cand.displayName.split(' ')[0]}
                      lastName={cand.displayName.split(' ')[1]}
                      userId={cand.user_id}
                      size="md"
                    />
                    <div className="truncate">
                      <p className="text-[15px] font-bold text-neutral-900 dark:text-white truncate">{cand.displayName}</p>
                      <p className="text-[12px] text-neutral-500 dark:text-slate-400 truncate">
                        {cand.isContact ? 'Kontaktlaringizdan' : 'Aktiv chatlaringizdan'}
                      </p>
                    </div>
                  </div>

                  <button
                    disabled={addingId === cand.user_id}
                    className="shrink-0 ml-2 p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition-all"
                  >
                    {addingId === cand.user_id ? (
                      <div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <UserPlus size={18} />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </m.div>
    </div>
  );
};

/* --- RUXSATLAR MODALI --- */
const PermissionsModal = ({ member, fullName, groupId, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [perms, setPerms] = useState({
    can_send_messages: member.can_send_messages ?? true,
    can_send_media: member.can_send_media ?? true,
    can_send_voice_video_notes: member.can_send_voice_video_notes ?? true,
    can_react: member.can_react ?? true,
    can_download_media: member.can_download_media ?? true,
  });

  const handleToggle = async (key, value) => {
    setPerms(p => ({ ...p, [key]: value }));
    setLoading(true);
    try {
      await supabase
        .from('group_members')
        .update({ [key]: value })
        .eq('user_id', member.user_id)
        .eq('group_id', groupId);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <m.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-[340px] rounded-[24px] overflow-hidden shadow-2xl border border-neutral-200 dark:border-white/10 bg-white dark:bg-[#1c1c1e] transition-colors duration-300"
      >
        <div className="px-5 py-4 border-b border-neutral-100 dark:border-white/5 flex items-center justify-between transition-colors duration-300">
          <div>
            <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white tracking-tight transition-colors duration-300">Ruxsatlar</h3>
            <p className="text-[13px] text-neutral-500 dark:text-slate-400 truncate max-w-[200px] mt-0.5 transition-colors duration-300">{fullName}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 text-neutral-500 dark:text-slate-400 active:scale-90 transition-all">
            <X size={18} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-[10px] bg-blue-500/10 text-blue-600 dark:text-[var(--accent)]"><Settings2 size={18} /></div>
              <span className="text-[15px] font-semibold text-neutral-900 dark:text-white transition-colors duration-300">Xabar yozish</span>
            </div>
            <ToggleSwitch disabled={loading} checked={perms.can_send_messages} onChange={(v) => handleToggle('can_send_messages', v)} />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-[10px] bg-purple-500/10 text-purple-600 dark:text-purple-400"><Image size={18} /></div>
              <span className="text-[15px] font-semibold text-neutral-900 dark:text-white transition-colors duration-300">Media yuborish</span>
            </div>
            <ToggleSwitch disabled={loading} checked={perms.can_send_media} onChange={(v) => handleToggle('can_send_media', v)} />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-[10px] bg-orange-500/10 text-orange-600 dark:text-orange-400"><Mic size={18} /></div>
              <span className="text-[15px] font-semibold text-neutral-900 dark:text-white transition-colors duration-300">Ovozli/Video xabar</span>
            </div>
            <ToggleSwitch disabled={loading} checked={perms.can_send_voice_video_notes} onChange={(v) => handleToggle('can_send_voice_video_notes', v)} />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400"><Smile size={18} /></div>
              <span className="text-[15px] font-semibold text-neutral-900 dark:text-white transition-colors duration-300">Reaksiya bosish</span>
            </div>
            <ToggleSwitch disabled={loading} checked={perms.can_react} onChange={(v) => handleToggle('can_react', v)} />
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-[10px] bg-slate-500/10 text-slate-600 dark:text-slate-400"><Download size={18} /></div>
              <span className="text-[15px] font-semibold text-neutral-900 dark:text-white transition-colors duration-300">Media yuklab olish</span>
            </div>
            <ToggleSwitch disabled={loading} checked={perms.can_download_media} onChange={(v) => handleToggle('can_download_media', v)} />
          </div>
        </div>
      </m.div>
    </div>
  );
};

/* --- FOYDALANUVCHI AMALLARI MENUSI --- */
const MemberMenu = ({
  member, fullName, onClose, canPromote, canDemote, canBlock, canManagePerms, canKick,
  onPromote, onDemote, onBlock, onUnblock, onOpenPerms, onKick
}) => {
  const isBlocked = member.is_blocked ?? false;
  const isAdmin = member.role === 'admin';

  const actions = [
    canManagePerms && !isAdmin && member.role !== 'owner' && {
      icon: SlidersHorizontal, label: 'Ruxsatlarni sozlash', color: 'text-neutral-900 dark:text-[var(--accent)]', action: onOpenPerms,
    },
    canPromote && !isAdmin && member.role === 'user' && {
      icon: ShieldCheck, label: 'Admin qilish', color: 'text-emerald-600 dark:text-emerald-500', action: onPromote,
    },
    canDemote && isAdmin && {
      icon: ShieldOff, label: 'Adminlikdan olish', color: 'text-orange-600 dark:text-orange-500', action: onDemote,
    },
    canBlock && !isBlocked && member.role !== 'owner' && {
      icon: UserX, label: 'Guruhda bloklash', color: 'text-red-600 dark:text-red-500', action: onBlock,
    },
    canBlock && isBlocked && {
      icon: UserCheck, label: 'Blokdan chiqarish', color: 'text-emerald-600 dark:text-emerald-500', action: onUnblock,
    },
    canKick && member.role !== 'owner' && {
      icon: LogOut, label: "Guruhdan chiqarib yuborish", color: 'text-red-600 dark:text-red-500', action: onKick,
    },
  ].filter(Boolean);

  if (actions.length === 0) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-3 sm:p-0">
      <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      
      <m.div
        initial={{ y: '100%', opacity: 0 }} 
        animate={{ y: 0, opacity: 1 }} 
        exit={{ y: '100%', opacity: 0 }} 
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative w-full max-w-[380px] flex flex-col gap-2 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="bg-white/95 dark:bg-[#1c1c1e]/95 backdrop-blur-2xl rounded-2xl overflow-hidden shadow-2xl transition-colors duration-300">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-white/5 text-center transition-colors duration-300">
            <span className="text-[13px] font-medium text-neutral-500 dark:text-slate-400">{fullName}</span>
          </div>
          <div className="flex flex-col">
            {actions.map(({ icon: Icon, label, color, action }, idx) => (
              <button
                key={label}
                onClick={() => { action(); onClose(); }}
                className={`w-full flex items-center justify-between px-5 py-4 text-[16px] font-semibold active:bg-neutral-100 dark:active:bg-white/10 transition-colors duration-200 ${color} ${idx !== 0 ? 'border-t border-neutral-200 dark:border-white/5' : ''}`}
              >
                {label}
                <Icon size={20} strokeWidth={2} />
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full bg-white/95 dark:bg-[#1c1c1e]/95 backdrop-blur-2xl rounded-2xl px-5 py-4 text-[16px] font-bold text-neutral-900 dark:text-white active:bg-neutral-100 dark:active:bg-white/10 transition-colors duration-300 shadow-2xl"
        >
          Bekor qilish
        </button>
      </m.div>
    </div>
  );
};

/* --- CARD STILIDA FOYDALANUVCHI QATORI --- */
const MemberRow = ({
  member, isMe, isOnline, groupId, isChannel, canManage, canPromote, canDemote, canBlock, canManagePerms, canKick, onUpdate, onSelectUser, contactsMap
}) => {
  const currentUser = useSelector(selectUser);
  const [menuOpen, setMenuOpen] = useState(false);
  const [permsOpen, setPermsOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const [visibleProfile, setVisibleProfile] = useState(null);
  const [heBlockedMe, setHeBlockedMe] = useState(false);

  const fetchMemberDetails = useCallback(async () => {
    if (!currentUser?.id || !member?.user_id) return;

    try {
      if (!isMe) {
        const { data: blocks } = await supabase
          .from('blocked_users')
          .select('user_id, blocked_user_id')
          .or(`and(user_id.eq.${currentUser.id},blocked_user_id.eq.${member.user_id}),and(user_id.eq.${member.user_id},blocked_user_id.eq.${currentUser.id})`);

        const heBlocked = blocks?.some(b => b.user_id === member.user_id && b.blocked_user_id === currentUser.id) || false;
        setHeBlockedMe(heBlocked);
      }

      const { data: profData, error: profErr } = await supabase.rpc('get_visible_profile', {
        p_target_user_id: member.user_id,
      });

      if (!profErr && profData) {
        setVisibleProfile(profData);
      }
    } catch (err) {
      console.error('MemberRow profilini yuklashda xatolik:', err);
    }
  }, [currentUser?.id, member?.user_id, isMe]);

  useEffect(() => {
    fetchMemberDetails();
  }, [fetchMemberDetails]);

  const profile = visibleProfile || member.profiles;

  const savedName = contactsMap?.[member.user_id];
  const defaultFullName = profile ? `${profile.first_name ?? ''} ${profile.last_name ?? ''}`.trim() : 'Foydalanuvchi';
  const fullName = savedName?.trim() ? savedName.trim() : (defaultFullName || 'Foydalanuvchi');

  const isBlocked = member.is_blocked ?? false;
  const showMenu = (canManage || canManagePerms || canKick) && !isMe && member.role !== 'owner';

  const avatarUrl = heBlockedMe ? null : profile?.avatar_url;
  const showOnlineDot = isOnline && !heBlockedMe;

  const getSubtext = () => {
    if (showOnlineDot) {
      return <span className="text-emerald-600 dark:text-emerald-400 font-semibold">onlayn</span>;
    }
    if (heBlockedMe) {
      return 'yaqinda onlayn edi';
    }
    if (profile?.username) {
      return `@${profile.username}`;
    }
    if (profile?.email) {
      return profile.email;
    }
    return '';
  };

  const handlePromote = async () => {
    setLoading(true);
    await supabase.from('group_members').update({ role: 'admin', can_delete_others_messages: true, can_edit_group_info: true }).eq('user_id', member.user_id).eq('group_id', groupId);
    setLoading(false);
    if (onUpdate) onUpdate();
  };

  const handleDemote = async () => {
    setLoading(true);
    await supabase.from('group_members').update({ role: 'user', can_delete_others_messages: false, can_edit_group_info: false, can_manage_group_settings: false, can_block_users: false }).eq('user_id', member.user_id).eq('group_id', groupId);
    setLoading(false);
    if (onUpdate) onUpdate();
  };

  const handleBlock = async () => {
    setLoading(true);
    await supabase.from('group_members').update({ is_blocked: true }).eq('user_id', member.user_id).eq('group_id', groupId);
    setLoading(false);
    if (onUpdate) onUpdate();
  };

  const handleUnblock = async () => {
    setLoading(true);
    await supabase.from('group_members').update({ is_blocked: false }).eq('user_id', member.user_id).eq('group_id', groupId);
    setLoading(false);
    if (onUpdate) onUpdate();
  };

  const handleKick = async () => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', member.user_id);

      if (error) throw error;

      showToast(`${fullName} guruhdan chiqarib yuborildi`, 'success');
      onUpdate?.(member.user_id);
    } catch (err) {
      showToast(err.message || 'Xatolik yuz berdi', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div 
        onClick={() => onSelectUser(member.user_id)}
        className={`group relative flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-white/[0.04] border border-neutral-200/80 dark:border-white/10 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-md hover:border-emerald-500/30 dark:hover:border-emerald-500/30 transition-all cursor-pointer active:scale-[0.985] ${isBlocked ? 'opacity-60 grayscale-[50%]' : ''}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="shrink-0 relative">
            <Avatar src={avatarUrl} firstName={fullName.split(' ')[0]} lastName={fullName.split(' ')[1]} userId={member.user_id} size="md" />
            {showOnlineDot && <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-white dark:border-[#1c1c1e] rounded-full transition-colors duration-300" />}
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[15.5px] font-bold leading-tight tracking-tight truncate ${isMe ? 'text-blue-600 dark:text-[var(--accent)]' : 'text-neutral-900 dark:text-white'} transition-colors duration-300`}>
                {isMe ? 'Siz' : fullName}
              </span>
              <RoleBadge role={member.role} />
              {isBlocked && (
                <span className="text-[9px] text-red-600 dark:text-red-400 font-bold bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20 uppercase tracking-wider">
                  Bloklangan
                </span>
              )}
              {!member.can_send_messages && member.role === 'user' && (
                <span className="text-[9px] text-neutral-500 dark:text-slate-400 font-bold bg-neutral-200 dark:bg-white/5 px-1.5 py-0.5 rounded border border-neutral-300 dark:border-white/10 uppercase tracking-wider transition-colors duration-300">
                  Cheklangan
                </span>
              )}
            </div>
            <p className="text-[12px] font-medium text-neutral-500 dark:text-slate-400 mt-0.5 truncate transition-colors duration-300">
              {getSubtext()}
            </p>
          </div>
        </div>

        {showMenu && (
          <div className="relative shrink-0 ml-2">
            <button 
              onClick={(e) => { e.stopPropagation(); setMenuOpen(true); }} 
              disabled={loading} 
              className={`p-2 rounded-xl text-neutral-500 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white bg-neutral-100 dark:bg-white/5 hover:bg-neutral-200 dark:hover:bg-white/10 transition-all active:scale-90 ${loading ? 'opacity-50 cursor-wait' : ''}`}
            >
              {loading ? <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" /> : <MoreVertical size={18} />}
            </button>
          </div>
        )}
      </div>

      <AnimatePresence>
        {menuOpen && (
          <MemberMenu
            member={member} fullName={fullName} onClose={() => setMenuOpen(false)}
            canPromote={canPromote} canDemote={canDemote} canBlock={canBlock} canManagePerms={canManagePerms} canKick={canKick}
            onPromote={handlePromote} onDemote={handleDemote} onBlock={handleBlock} onUnblock={handleUnblock} onKick={handleKick}
            onOpenPerms={() => { setMenuOpen(false); setTimeout(() => setPermsOpen(true), 200); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {permsOpen && <PermissionsModal member={member} fullName={fullName} groupId={groupId} onClose={() => setPermsOpen(false)} />}
      </AnimatePresence>
    </>
  );
};

/* --- ASOSIY A'ZOLAR RO'YXATI COMPONENTI --- */
const MembersList = ({ members: initialMembers = [], group, onCloseSidebar }) => {
  const { t } = useTranslation();
  const currentUser = useSelector(selectUser);
  const isOwner = useSelector(selectIsOwner);
  const isAdmin = useSelector(selectIsAdmin);
  const { canBlockUsers, isHigherThan } = usePermissions();
  const { isUserOnline } = usePresence(group?.id);
  const groupId = group?.id;
  const isChannel = group?.type === 'channel' || group?.is_channel === true;

  const [search, setSearch] = useState('');
  const [localMembers, setLocalMembers] = useState(initialMembers);
  const [visibleCount, setVisibleCount] = useState(10);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [contactsMap, setContactsMap] = useState({});
  const [addModalOpen, setAddModalOpen] = useState(false);

  const fetchContacts = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const { data, error } = await supabase
        .from('contacts')
        .select('contact_user_id, saved_name')
        .eq('user_id', currentUser.id);

      if (!error && data) {
        const map = {};
        data.forEach((c) => {
          map[c.contact_user_id] = c.saved_name;
        });
        setContactsMap(map);
      }
    } catch (err) {
      console.error('Kontaktlarni yuklashda xatolik:', err);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    fetchContacts();

    const channel = supabase.channel(`user_contacts_realtime_${currentUser?.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'contacts', filter: `user_id=eq.${currentUser?.id}` }, () => {
        fetchContacts();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, fetchContacts]);

  useEffect(() => {
    setLocalMembers(initialMembers);
  }, [initialMembers]);

  useEffect(() => {
    if (!groupId) return undefined;

    const channel = supabase.channel(`members_list_realtime_${groupId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` }, async (payload) => {
        const { data: prof } = await supabase.from('profiles').select('*').eq('id', payload.new.user_id).single();
        setLocalMembers(prev => [...prev, { ...payload.new, profiles: prof }]);
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` }, (payload) => {
        setLocalMembers(prev => prev.map(m => m.user_id === payload.new.user_id ? { ...m, ...payload.new } : m));
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` }, (payload) => {
        setLocalMembers(prev => prev.filter(m => m.user_id !== payload.old.user_id));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId]);

  const existingMemberUserIds = useMemo(() => {
    return new Set(localMembers.map(m => m.user_id));
  }, [localMembers]);

  const isCurrentUserMember = Boolean(currentUser?.id && existingMemberUserIds.has(currentUser.id));

  const handleMemberKicked = (kickedUserId) => {
    setLocalMembers(prev => prev.filter(m => m.user_id !== kickedUserId));
  };

  const filteredMembers = useMemo(() => {
    // Kanalda faqat admin va asoschilar ko'rinadi
    const baseList = isChannel
      ? localMembers.filter((m) => m.role === 'owner' || m.role === 'admin')
      : localMembers;

    const q = search.toLowerCase().trim();
    if (!q) return baseList;
    return baseList.filter(m => {
      const savedName = contactsMap[m.user_id];
      const fullName = savedName || `${m.profiles?.first_name || ''} ${m.profiles?.last_name || ''}`;
      return (
        fullName.toLowerCase().includes(q) ||
        m.profiles?.username?.toLowerCase().includes(q)
      );
    });
  }, [localMembers, search, contactsMap, isChannel]);

  const displayedMembers = useMemo(
    () => filteredMembers.slice(0, visibleCount),
    [filteredMembers, visibleCount]
  );

  const handleCloseAll = () => {
    setSelectedUserId(null);
    if (onCloseSidebar) {
      onCloseSidebar();
    }
  };

  return (
    <div className="flex flex-col gap-3.5 p-1 sm:p-2">
      {/* TEPADAGI QIDIRUV VA A'ZO QO'SHISH TUGMASI BO'LIMI */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex-1 flex items-center h-11 bg-neutral-100 dark:bg-white/5 rounded-2xl px-3.5 border border-neutral-200/80 dark:border-white/10 shadow-sm focus-within:border-emerald-500/50 transition-all">
          <Search size={18} className="text-neutral-400 shrink-0 mr-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="A'zolardan izlash..."
            className="flex-1 bg-transparent text-[14px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none"
          />
        </div>
        {isCurrentUserMember && (
          <button
            onClick={() => setAddModalOpen(true)}
            className="h-11 px-4 rounded-2xl bg-[var(--accent)] hover:brightness-110 active:scale-95 text-white font-bold text-[14px] flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--accent)]/25 shrink-0 w-full sm:w-auto"
          >
            <UserPlus size={18} />
            <span>{t('group.add_member')}</span>
          </button>
        )}
      </div>

      {/* A'ZOLAR RO'YXATI (CARD STYLE — 10 tadan sahifalanadi) */}
      <div className="flex flex-col gap-2.5 py-1">
        {displayedMembers.map((m) => {
          const isMe = m.user_id === currentUser?.id;
          const canManage = isOwner || (isAdmin && m.role === 'user');
          const canPromote = isOwner;
          const canDemote = isOwner;
          const canBlock = isOwner || (isAdmin && canBlockUsers && isHigherThan(currentUser?.role, m.role));
          const canManagePerms = isOwner || isAdmin;
          const canKick = isOwner || (isAdmin && m.role === 'user');

          return (
            <MemberRow
              key={m.user_id}
              member={m}
              isMe={isMe}
              isOnline={isUserOnline(m.user_id)}
              groupId={groupId}
              isChannel={isChannel}
              canManage={canManage}
              canPromote={canPromote}
              canDemote={canDemote}
              canBlock={canBlock}
              canManagePerms={canManagePerms}
              canKick={canKick}
              onUpdate={handleMemberKicked}
              onSelectUser={setSelectedUserId}
              contactsMap={contactsMap}
            />
          );
        })}
        {filteredMembers.length > visibleCount && (
          <button
            type="button"
            onClick={() => setVisibleCount((c) => c + 10)}
            className="mt-1 py-2.5 px-4 rounded-2xl glass-liquid-card border border-black/5 dark:border-white/10 text-xs font-semibold text-[var(--accent)] hover:bg-black/[0.03] dark:hover:bg-white/[0.06] active:scale-[0.98] transition-all"
          >
            {t('group.load_more')} ({filteredMembers.length - visibleCount})
          </button>
        )}
      </div>

      <AnimatePresence>
        {addModalOpen && (
          <AddMemberModal
            groupId={groupId}
            groupName={group?.name}
            isChannel={isChannel}
            existingMemberUserIds={existingMemberUserIds}
            currentUser={currentUser}
            onClose={() => setAddModalOpen(false)}
            onMemberAdded={() => {}}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedUserId && (
          <ContactProfileModal
            userId={selectedUserId}
            onClose={() => setSelectedUserId(null)}
            onStartChat={handleCloseAll}
            onCloseSidebar={onCloseSidebar}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default MembersList;