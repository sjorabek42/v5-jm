import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { MapPin, Loader2, Navigation } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast } from '../../utils/notificationManager';

const LocationShareModal = ({ isOpen, onClose, onShare }) => {
  const [loading, setLoading] = useState(false);
  useHistoryBackClose(isOpen, onClose);

  const handleShare = () => {
    if (!navigator.geolocation) {
      showToast("Brauzeringiz joylashuvni qo'llab-quvvatlamaydi", 'error');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoading(false);
        onShare({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Joriy joylashuv' });
        onClose();
      },
      (err) => {
        setLoading(false);
        showToast("Joylashuvga ruxsat berilmadi", 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[900] bg-black/40 backdrop-blur-sm" onClick={onClose} />
          <m.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 340 }}
            className="fixed bottom-0 left-0 right-0 z-[901] bg-white dark:bg-[#161822] rounded-t-3xl shadow-2xl p-6 flex flex-col items-center text-center"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }}
          >
            <div className="w-10 h-1 bg-neutral-300 dark:bg-white/20 rounded-full mb-5" />
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 flex items-center justify-center mb-3">
              <MapPin size={28} className="text-emerald-500" />
            </div>
            <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white mb-1">Joylashuvni yuborish</h3>
            <p className="text-[13px] text-neutral-500 dark:text-white/50 mb-5">Joriy joylashuvingiz suhbatga xabar sifatida jo'natiladi</p>
            <button
              onClick={handleShare}
              disabled={loading}
              className="w-full bg-[var(--accent)] text-white py-3.5 rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-70"
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Navigation size={18} />}
              {loading ? 'Aniqlanmoqda...' : 'Joylashuvni jo\'natish'}
            </button>
          </m.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default LocationShareModal;
