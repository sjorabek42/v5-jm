import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X, UserPlus, Check, Mail, User } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { useSelector } from 'react-redux';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast, triggerHaptic } from '../../utils/notificationManager';
import { sanitizeText } from '../../utils/security';
import { useTranslation } from '../../i18n';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const AddContactModal = ({ isOpen, onClose, onAdded }) => {
  const currentUser = useSelector(selectUser);
  const { t } = useTranslation();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  useHistoryBackClose(isOpen, onClose);

  const handleClose = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    onClose?.();
  };

  const handleSaveContact = async (e) => {
    e?.preventDefault();
    if (saving || !currentUser?.id) return;

    const cleanFirst = sanitizeText(firstName.trim(), 60);
    const cleanLast = sanitizeText(lastName.trim(), 60);
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanFirst) {
      showToast('Ism kiritilishi shart', 'error');
      return;
    }
    if (!EMAIL_REGEX.test(cleanEmail)) {
      showToast("To'g'ri email manzilini kiriting", 'error');
      return;
    }

    setSaving(true);
    triggerHaptic('light');

    try {
      // 1. Bazada ushbu emailga ega foydalanuvchi bor-yo'qligini tekshirish
      const { data: targetUser, error: findError } = await supabase
        .from('profiles')
        .select('id, email, first_name, last_name')
        .ilike('email', cleanEmail)
        .maybeSingle();

      if (findError) throw findError;

      if (!targetUser) {
        showToast("Bunday emailga ega foydalanuvchi tizimda topilmadi", 'error');
        setSaving(false);
        return;
      }

      if (targetUser.id === currentUser.id) {
        showToast("O'zingizni kontakt sifatida qo'sha olmaysiz", 'error');
        setSaving(false);
        return;
      }

      // 2. Kontaktga saqlash
      const savedName = `${cleanFirst} ${cleanLast}`.trim();
      const { error: insertError } = await supabase.from('contacts').insert({
        user_id: currentUser.id,
        contact_user_id: targetUser.id,
        saved_name: savedName,
      });

      if (insertError) {
        if (insertError.code === '23505') {
          showToast("Bu foydalanuvchi allaqachon kontaktlaringizda mavjud", 'error');
        } else {
          throw insertError;
        }
        return;
      }

      triggerHaptic('success');
      showToast(`${savedName} kontaktlaringizga qo'shildi`, 'success');
      onAdded?.();
      handleClose();
    } catch (err) {
      showToast(err.message || t('common.error'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-md"
          />

          <m.form
            onSubmit={handleSaveContact}
            initial={{ y: '100%', opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: '100%', opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full sm:max-w-md glass-liquid-thick rounded-t-[32px] sm:rounded-[30px] p-5 sm:p-6 border border-white/25 dark:border-white/12 shadow-2xl space-y-4 pb-safe"
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-black/5 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
                  <UserPlus size={18} />
                </div>
                <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white">
                  {t('nav.contacts')} +
                </h3>
              </div>
              <m.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={handleClose}
                className="p-2 rounded-full bg-black/5 dark:bg-white/10 text-neutral-500 dark:text-white/70"
              >
                <X size={18} />
              </m.button>
            </div>

            {/* Fields: Ism, Familiya, Email */}
            <div className="space-y-3">
              <div className="relative">
                <User size={16} className="absolute left-4 top-3.5 text-neutral-400" />
                <input
                  type="text"
                  required
                  placeholder="Ism *"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full glass-liquid-card rounded-2xl pl-11 pr-4 py-3 text-[15px] text-neutral-900 dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>

              <div className="relative">
                <User size={16} className="absolute left-4 top-3.5 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Familiya"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full glass-liquid-card rounded-2xl pl-11 pr-4 py-3 text-[15px] text-neutral-900 dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>

              <div className="relative">
                <Mail size={16} className="absolute left-4 top-3.5 text-neutral-400" />
                <input
                  type="email"
                  required
                  placeholder="Email *"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full glass-liquid-card rounded-2xl pl-11 pr-4 py-3 text-[15px] text-neutral-900 dark:text-white border border-black/5 dark:border-white/10"
                />
              </div>
            </div>

            <m.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              disabled={saving}
              className="w-full py-3.5 rounded-2xl bg-[var(--accent)] text-white font-semibold text-[15px] shadow-lg shadow-[var(--accent)]/25 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Check size={18} />
                  <span>{t('common.save')}</span>
                </>
              )}
            </m.button>
          </m.form>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default AddContactModal;
