import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import { applyLiquidGlass } from '../../utils/liquidGlass';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MODAL_GLASS_CONFIG = {
  glassThickness: 56,
  bezelWidth: 30,
  ior: 1.5,
  scaleRatio: 0.92,
  blur: 1.0,
  specularOpacity: 0.76,
  balancedSpecular: false,
  specZIndex: 5,
};

const CLOSE_GLASS_CONFIG = {
  glassThickness: 28,
  bezelWidth: 14,
  ior: 1.52,
  scaleRatio: 0.9,
  blur: 0,
  specularOpacity: 0.85,
  balancedSpecular: true,
  specZIndex: 5,
};

const CTA_GLASS_CONFIG = {
  glassThickness: 36,
  bezelWidth: 18,
  ior: 1.5,
  scaleRatio: 0.9,
  blur: 0.4,
  specularOpacity: 0.8,
  balancedSpecular: false,
  specZIndex: 5,
};

const ContactModalSheet = ({
  firstName,
  setFirstName,
  lastName,
  setLastName,
  email,
  setEmail,
  saving,
  onClose,
  onSubmit,
  t,
}) => {
  const sheetRef = useRef(null);
  const fillRef = useRef(null);
  const glowRef = useRef(null);
  const closeBtnRef = useRef(null);
  const ctaBtnRef = useRef(null);

  const hoverRafRef = useRef(null);
  const hoverPtRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });

  useEffect(() => {
    const instances = [
      applyLiquidGlass(sheetRef.current, MODAL_GLASS_CONFIG),
      applyLiquidGlass(closeBtnRef.current, CLOSE_GLASS_CONFIG),
      applyLiquidGlass(ctaBtnRef.current, CTA_GLASS_CONFIG),
    ];

    return () => {
      if (hoverRafRef.current) {
        cancelAnimationFrame(hoverRafRef.current);
        hoverRafRef.current = null;
      }
      instances.forEach((inst) => inst?.destroy());
    };
  }, []);

  const handlePointerEnter = useCallback(() => {
    const el = fillRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
      scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
    };
  }, []);

  const handlePointerMove = useCallback((e) => {
    hoverPtRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (!hoverRafRef.current) {
      hoverRafRef.current = requestAnimationFrame(() => {
        hoverRafRef.current = null;
        const pt = hoverPtRef.current;
        const glow = glowRef.current;
        if (!pt || !glow) return;
        const { left, top, scaleX, scaleY } = rectRef.current;
        const x = (pt.clientX - left) * scaleX;
        const y = (pt.clientY - top) * scaleY;
        glow.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        glow.style.opacity = '1';
      });
    }
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (hoverRafRef.current) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
    hoverPtRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, []);

  return (
    <m.form
      ref={sheetRef}
      data-radius="32"
      onSubmit={onSubmit}
      initial={{ y: '100%', opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: '100%', opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      onClick={(e) => e.stopPropagation()}
      className="lg-modal-sheet relative z-10 w-full sm:max-w-md"
    >
      <div
        ref={fillRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="lg-modal-fill p-5 sm:p-6 space-y-4"
      >
        <div ref={glowRef} className="lg-modal-glow" aria-hidden="true" />

        {/* Mobil uchun yuqori shisha tutqich */}
        <div className="sm:hidden flex justify-center -mt-1.5 mb-0.5 relative z-10">
          <div className="lg-modal-handle w-10 h-1 rounded-full" />
        </div>

        {/* Header */}
        <div className="relative z-10 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="lg-modal-icon-glass w-10 h-10 rounded-[14px] text-[var(--accent)] flex items-center justify-center shrink-0">
                <UserPlus size={19} strokeWidth={2.2} className="relative z-10" />
              </div>
              <h3 className="text-[17.5px] font-bold tracking-tight text-neutral-900 dark:text-white">
                {t('nav.contacts')} +
              </h3>
            </div>

            <m.button
              ref={closeBtnRef}
              data-radius="999"
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="lg-modal-close w-9 h-9 p-0 border-0 cursor-pointer outline-none shrink-0"
              style={{ WebkitTapHighlightColor: 'transparent' }}
            >
              <span className="lg-modal-close-fill w-full h-full flex items-center justify-center text-neutral-600 dark:text-white/80">
                <X size={17} strokeWidth={2.3} className="relative z-10" />
              </span>
            </m.button>
          </div>

          <div className="lg-modal-divider" aria-hidden="true" />
        </div>

        {/* Fields: Ism, Familiya, Email */}
        <div className="relative z-10 space-y-3">
          <div className="lg-modal-input-wrap">
            <User
              size={17}
              strokeWidth={2.1}
              className="lg-modal-input-icon absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500/80 dark:text-white/45 pointer-events-none transition-colors duration-150"
            />
            <input
              type="text"
              required
              placeholder="Ism *"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="lg-modal-input w-full rounded-[20px] pl-11 pr-4 py-3 text-[15px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-500/75 dark:placeholder:text-white/40"
            />
          </div>

          <div className="lg-modal-input-wrap">
            <User
              size={17}
              strokeWidth={2.1}
              className="lg-modal-input-icon absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500/80 dark:text-white/45 pointer-events-none transition-colors duration-150"
            />
            <input
              type="text"
              placeholder="Familiya"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="lg-modal-input w-full rounded-[20px] pl-11 pr-4 py-3 text-[15px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-500/75 dark:placeholder:text-white/40"
            />
          </div>

          <div className="lg-modal-input-wrap">
            <Mail
              size={17}
              strokeWidth={2.1}
              className="lg-modal-input-icon absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500/80 dark:text-white/45 pointer-events-none transition-colors duration-150"
            />
            <input
              type="email"
              required
              placeholder="Email *"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="lg-modal-input w-full rounded-[20px] pl-11 pr-4 py-3 text-[15px] font-medium text-neutral-900 dark:text-white placeholder:text-neutral-500/75 dark:placeholder:text-white/40"
            />
          </div>
        </div>

        {/* Save button */}
        <m.button
          ref={ctaBtnRef}
          data-radius="20"
          type="submit"
          whileTap={{ scale: 0.975 }}
          transition={{ type: 'spring', stiffness: 520, damping: 30 }}
          disabled={saving}
          className="lg-modal-cta relative z-10 w-full p-0 border-0 cursor-pointer outline-none disabled:opacity-55 disabled:cursor-not-allowed"
          style={{ WebkitTapHighlightColor: 'transparent' }}
        >
          <span className="lg-modal-cta-fill w-full py-3.5 flex items-center justify-center gap-2 text-white font-semibold text-[15px] tracking-tight">
            {saving ? (
              <div className="relative z-10 w-5 h-5 border-2 border-white/35 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Check size={18} strokeWidth={2.5} className="relative z-10" />
                <span className="relative z-10">{t('common.save')}</span>
              </>
            )}
          </span>
        </m.button>
      </div>
    </m.form>
  );
};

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
        <div
          className="lg-modal-root fixed inset-0 z-[1100] flex items-end sm:items-center justify-center p-3 sm:p-4"
          style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
        >
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleClose}
            className="lg-modal-overlay fixed inset-0"
          />

          <ContactModalSheet
            firstName={firstName}
            setFirstName={setFirstName}
            lastName={lastName}
            setLastName={setLastName}
            email={email}
            setEmail={setEmail}
            saving={saving}
            onClose={handleClose}
            onSubmit={handleSaveContact}
            t={t}
          />
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default AddContactModal;