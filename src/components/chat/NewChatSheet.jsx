import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { UserPlus, Users, Radio, ChevronRight, MessageSquarePlus } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import NewChatModal from './NewChatModal';
import CreateGroupModal from '../group/CreateGroupModal';
import CreateChannelModal from '../group/CreateChannelModal';

const OPTIONS = [
  {
    id: 'chat',
    label: 'Yangi chat',
    desc: 'Username orqali shaxsiy suhbat boshlang',
    Icon: UserPlus,
    gradient: 'from-blue-500 to-indigo-600',
  },
  {
    id: 'group',
    label: 'Yangi guruh',
    desc: "Ko'plab a'zolar bilan jamoaviy suhbat",
    Icon: Users,
    gradient: 'from-emerald-500 to-teal-600',
  },
  {
    id: 'channel',
    label: 'Yangi kanal',
    desc: "Katta auditoriyaga ma'lumotlar tarqating",
    Icon: Radio,
    gradient: 'from-purple-500 to-indigo-600',
  },
];

const springTransition = {
  type: 'spring',
  damping: 30,
  stiffness: 380,
  mass: 0.6,
};

const NewChatSheet = ({ isOpen, onClose }) => {
  const [activeModal, setActiveModal] = useState(null);
  useHistoryBackClose(isOpen, onClose);

  const handleSelect = (id) => {
    onClose();
    setTimeout(() => setActiveModal(id), 180);
  };

  const liquidGlassCapsuleClass = 
    "pointer-events-auto backdrop-blur-1xl bg-white/75 dark:bg-zinc-900/65 " +
    "border border-white/80 dark:border-white/15 " +
    "shadow-[0_8px_25px_-5px_rgba(0,0,0,0.12),inset_0_1px_2px_0_rgba(255,255,255,0.95)] " +
    "dark:shadow-[0_10px_30px_rgba(0,0,0,0.5),inset_0_1px_1px_0_rgba(255,255,255,0.15)] " +
    "transition-all duration-300";

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <>
              {/* Tiniq shaffof orqa fon (Backdrop) - Orqasidagi kontent ko'rinib turadi */}
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-[900] bg-black/15 dark:bg-black/35 backdrop-blur-md"
                onClick={onClose}
              />

              {/* Minimalist Liquid Glass Bottom Sheet */}
              <m.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={springTransition}
                drag="y"
                dragConstraints={{ top: 0 }}
                dragElastic={0.12}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 80 || info.velocity.y > 400) {
                    onClose();
                  }
                }}
                className={`fixed bottom-0 left-0 right-0 z-[901] max-w-lg mx-auto rounded-t-[36px] p-5 select-none overflow-hidden pointer-events-auto shrink-0 ${liquidGlassCapsuleClass}`}
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 16px) + 20px)' }}
              >
                {/* Tepadagi nozik shisha nuri (Specular Reflection Line) */}
                <div className="" />

                {/* Suyuq Drag Indicator Bar */}
                <div className="" />

                {/* Sarlavha Qismi */}
                <div className="flex items-center gap-2.5 px-1 mb-4">
                  <div className="w-7 h-7 rounded-full bg-blue-500/10 dark:bg-white/10 flex items-center justify-center text-blue-600 dark:text-white">
                    <MessageSquarePlus size={16} strokeWidth={2.2} />
                  </div>
                  <h3 className="text-[16px] font-bold text-neutral-900 dark:text-white tracking-tight">
                    Yangi muloqot
                  </h3>
                </div>

                {/* Shaffof Liquid Kartochkalar */}
                <div className="space-y-2.5">
                  {OPTIONS.map(({ id, label, desc, Icon, gradient }) => (
                    <m.button
                      key={id}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                      onClick={() => handleSelect(id)}
                      className="w-full flex items-center gap-3.5 p-3.5 rounded-[22px] text-left outline-none relative overflow-hidden group
                                 bg-white/40 dark:bg-white/[0.05]
                                 backdrop-blur-xl backdrop-saturate-150
                                 border border-white/70 dark:border-white/10
                                 shadow-[0_4px_16px_rgba(0,0,0,0.02)] dark:shadow-[0_6px_20px_rgba(0,0,0,0.2)]
                                 hover:bg-white/60 dark:hover:bg-white/[0.09]
                                 transition-all duration-200"
                    >
                      {/* Ikona Kapsulasi (Yumshoq Gradient) */}
                      <div className={`w-11 h-11 rounded-[18px] bg-gradient-to-br ${gradient} flex items-center justify-center shrink-0 shadow-sm text-white`}>
                        <Icon size={20} strokeWidth={2.1} />
                      </div>

                      {/* Matn Qismi */}
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-bold text-neutral-900 dark:text-white tracking-tight">
                          {label}
                        </p>
                        <p className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                          {desc}
                        </p>
                      </div>

                      {/* Yoqimli Chevron Arrow */}
                      <div className="w-7 h-7 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-400 dark:text-white/50 group-hover:text-neutral-800 dark:group-hover:text-white transition-colors">
                        <ChevronRight size={16} strokeWidth={2.4} />
                      </div>
                    </m.button>
                  ))}
                </div>
              </m.div>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}

      <NewChatModal isOpen={activeModal === 'chat'} onClose={() => setActiveModal(null)} />
      <CreateGroupModal isOpen={activeModal === 'group'} onClose={() => setActiveModal(null)} />
      <CreateChannelModal isOpen={activeModal === 'channel'} onClose={() => setActiveModal(null)} />
    </>
  );
};

export default NewChatSheet;
