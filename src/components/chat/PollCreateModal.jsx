import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { BarChart3, Plus, X, Loader2 } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import { showToast } from '../../utils/notificationManager';

const PollCreateModal = ({ isOpen, onClose, onCreate }) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowsMultiple, setAllowsMultiple] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useHistoryBackClose(isOpen, onClose);

  const updateOption = (i, value) =>
    setOptions((prev) => prev.map((o, idx) => (idx === i ? value : o)));
  const addOption = () => {
    if (options.length < 10) setOptions((prev) => [...prev, '']);
  };
  const removeOption = (i) =>
    setOptions((prev) => prev.filter((_, idx) => idx !== i));

  const handleSubmit = async () => {
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim()) {
      showToast('Savol kiriting', 'error');
      return;
    }
    if (cleanOptions.length < 2) {
      showToast('Kamida 2 ta variant kerak', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreate({
        question: question.trim(),
        options: cleanOptions,
        allowsMultiple,
        isAnonymous,
      });
      setQuestion('');
      setOptions(['', '']);
      setAllowsMultiple(false);
      setIsAnonymous(false);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* iOS Liquid Glass Backdrop Overlay */}
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[900] bg-black/40 dark:bg-black/60 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Liquid Glass Bottom Sheet */}
          <m.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="fixed bottom-0 left-0 right-0 z-[901] bg-white/85 dark:bg-[#121216]/85 backdrop-blur-2xl border-t border-white/40 dark:border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.12)] dark:shadow-[0_-10px_40px_rgba(0,0,0,0.6)] rounded-t-[28px] max-h-[88vh] flex flex-col overflow-hidden"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
          >
            {/* iOS Drag Handle */}
            <div className="w-10 h-1 bg-neutral-300/80 dark:bg-white/20 rounded-full mx-auto mt-2.5 shrink-0" />

            {/* Header (iOS Glass Header) */}
            <div className="px-5 py-3 flex items-center justify-between border-b border-neutral-200/50 dark:border-white/5 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 dark:bg-amber-500/20 border border-amber-500/20 dark:border-amber-500/30 flex items-center justify-center text-amber-500 shadow-sm backdrop-blur-md">
                  <BarChart3 size={18} strokeWidth={2.2} />
                </div>
                <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white tracking-tight">
                  Yangi so'rovnoma
                </h3>
              </div>

              {/* iOS Glass Close Button */}
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-neutral-200/50 dark:bg-white/10 backdrop-blur-md border border-white/20 dark:border-white/10 flex items-center justify-center text-neutral-500 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white transition-all active:scale-90"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-5">
              {/* Savol Kirish Maydoni */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 dark:text-white/40 mb-1.5 block px-0.5">
                  Savol
                </label>
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Savolingizni yozing..."
                  className="w-full bg-neutral-200/40 dark:bg-white/[0.06] border border-neutral-300/40 dark:border-white/10 backdrop-blur-md rounded-2xl px-4 py-3 text-sm text-neutral-900 dark:text-white outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 transition-all duration-200 placeholder:text-neutral-400 dark:placeholder:text-white/30"
                />
              </div>

              {/* Variantlar */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-widest text-neutral-400 dark:text-white/40 mb-1.5 block px-0.5">
                  Variantlar
                </label>
                <div className="space-y-2.5">
                  {options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        value={opt}
                        onChange={(e) => updateOption(i, e.target.value)}
                        placeholder={`Variant ${i + 1}`}
                        className="flex-1 bg-neutral-200/40 dark:bg-white/[0.06] border border-neutral-300/40 dark:border-white/10 backdrop-blur-md rounded-2xl px-4 py-2.5 text-sm text-neutral-900 dark:text-white outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 transition-all duration-200 placeholder:text-neutral-400 dark:placeholder:text-white/30"
                      />
                      {options.length > 2 && (
                        <button
                          onClick={() => removeOption(i)}
                          className="w-9 h-9 shrink-0 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-500 flex items-center justify-center transition-all active:scale-90 border border-red-500/20"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {options.length < 10 && (
                  <button
                    onClick={addOption}
                    className="flex items-center gap-2 text-[var(--accent)] text-xs font-bold mt-3 px-3.5 py-2 rounded-xl bg-[var(--accent)]/10 hover:bg-[var(--accent)]/15 border border-[var(--accent)]/20 transition-all active:scale-95"
                  >
                    <Plus size={15} strokeWidth={2.5} />
                    <span>Variant qo'shish</span>
                  </button>
                )}
              </div>

              {/* Sozlamalar (iOS Glass Switches Container) */}
              <div className="p-3.5 rounded-2xl bg-neutral-200/30 dark:bg-white/[0.04] border border-neutral-200/50 dark:border-white/5 backdrop-blur-md space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-800 dark:text-white/90">
                    Bir nechta javob tanlash
                  </span>
                  <button
                    onClick={() => setAllowsMultiple((v) => !v)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 relative border border-black/5 dark:border-white/10 ${
                      allowsMultiple ? 'bg-[var(--accent)]' : 'bg-neutral-300/80 dark:bg-white/20'
                    }`}
                  >
                    <m.div
                      animate={{ x: allowsMultiple ? 20 : 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                      className="w-5 h-5 bg-white rounded-full shadow-md"
                    />
                  </button>
                </div>

                <div className="h-[1px] bg-neutral-200/60 dark:bg-white/5" />

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-800 dark:text-white/90">
                    Anonim so'rovnoma
                  </span>
                  <button
                    onClick={() => setIsAnonymous((v) => !v)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 relative border border-black/5 dark:border-white/10 ${
                      isAnonymous ? 'bg-[var(--accent)]' : 'bg-neutral-300/80 dark:bg-white/20'
                    }`}
                  >
                    <m.div
                      animate={{ x: isAnonymous ? 20 : 0 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                      className="w-5 h-5 bg-white rounded-full shadow-md"
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="p-5 pt-2 shrink-0">
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="w-full bg-[var(--accent)] hover:opacity-95 text-white py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[var(--accent)]/25 active:scale-[0.98] transition-all duration-200 border border-white/20 disabled:opacity-70 disabled:pointer-events-none"
              >
                {isSubmitting ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  "So'rovnoma yaratish"
                )}
              </button>
            </div>
          </m.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default PollCreateModal;
