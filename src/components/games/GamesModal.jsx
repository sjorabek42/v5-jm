import React, { useState, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { m, AnimatePresence } from 'framer-motion';
import { X, Grid3x3, Zap, Hash, Wifi, WifiOff, Crosshair, Target, Music } from 'lucide-react';
import { useHistoryBackClose } from '../../hooks/useHistoryBackClose';
import Loader from '../ui/Loader';

// PERFORMANCE: har bir o'yin o'zining alohida bo'lagida (chunk) — asosiy chat
// ekrani endi CS16/Neon War/Piano kabi "og'ir" o'yinlarning kodini
// ko'tarmaydi. Ular faqat foydalanuvchi aynan o'sha o'yinni ochganda
// yuklanadi (aksariyat odam hech qachon ochmaydi).
const Game2048 = lazy(() => import('./Game2048'));
const SnakeGame = lazy(() => import('./SnakeGame'));
const TicTacToeOnline = lazy(() => import('./TicTacToeOnline'));
const NeonWar = lazy(() => import('./NeonWar'));
const CS16Game = lazy(() => import('./CS16Game'));
const PianoGame = lazy(() => import('./PianoGame'));

const GAMES = [
  { id: 'cs16', title: 'Counter-Strike 1.6', desc: 'Original 3D Multiplayer jang', Icon: Target, color: 'from-orange-500 to-amber-600', mode: 'online' },
  { id: 'piano', title: 'Piano Academy', desc: 'Haqiqiy pianino chalishni o\'rganing', Icon: Music, color: 'from-emerald-500 to-teal-600', mode: 'offline' }, // Ro'yxatga qo'shildi
  { id: 'neon', title: 'Neon War', desc: 'Dahshatli kosmik action', Icon: Crosshair, color: 'from-pink-500 to-rose-600', mode: 'offline' },
  { id: '2048', title: '2048', desc: 'Raqamlarni birlashtiring', Icon: Grid3x3, color: 'from-amber-400 to-orange-500', mode: 'offline' },
  { id: 'snake', title: 'Ilon', desc: 'Klassik ilon o\'yini', Icon: Zap, color: 'from-emerald-400 to-teal-500', mode: 'offline' },
  { id: 'tictactoe', title: 'X-O', desc: 'Real vaqtda guruhdoshingiz bilan', Icon: Hash, color: 'from-blue-400 to-indigo-500', mode: 'online' },
];

/**
 * Barcha turdagi o'yinlarni birlashtiruvchi markaziy o'yinlar modali.
 * Neon War, CS 1.6 va Piano Academy kabi og'ir/keng o'yinlar uchun full-screen rejimini qo'llaydi.
 */
const GamesModal = ({ isOpen, onClose, groupId }) => {
  const [activeGame, setActiveGame] = useState(null);
  
  useHistoryBackClose(isOpen, onClose);
  useHistoryBackClose(!!activeGame, () => setActiveGame(null));

  const handleClose = () => {
    setActiveGame(null);
    onClose();
  };

  // Pianino ham keng ekran talab qilgani uchun uni ham Fullscreen ro'yxatiga kiritdik
  const isFullscreenGame = activeGame === 'neon' || activeGame === 'cs16' || activeGame === 'piano';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[1000] flex items-end sm:items-center sm:justify-center">
          
          {/* Orqa tarafdagi xira fon (Faqat kichik modal o'yinlari ochiqligida ko'rinadi) */}
          {!isFullscreenGame && (
            <m.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="absolute inset-0 bg-black/50 backdrop-blur-sm" 
              onClick={handleClose} 
            />
          )}

          {/* FULLSCREEN ACTION VA VISUAL O'YINLARINI RENDER QILISH */}
          <Suspense fallback={isFullscreenGame && <div className="fixed inset-0 z-[1000] bg-black flex items-center justify-center"><Loader /></div>}>
            {activeGame === 'neon' && <NeonWar onClose={() => setActiveGame(null)} />}
            {activeGame === 'cs16' && <CS16Game onClose={() => setActiveGame(null)} />}
            {activeGame === 'piano' && <PianoGame onClose={() => setActiveGame(null)} />}
          </Suspense>

          {/* KLASSIK MODAL O'YINLARINI RENDER QILISH */}
          {!isFullscreenGame && (
            <m.div
              initial={{ y: '100%' }} 
              animate={{ y: 0 }} 
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative w-full sm:max-w-md bg-white dark:bg-[#15161f] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[88vh] flex flex-col"
              style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            >
              {/* Mobil qurilmalar uchun tepadagi tortish chizig'i */}
              <div className="w-10 h-1 bg-neutral-300 dark:bg-white/20 rounded-full mx-auto mt-3 sm:hidden" />

              {/* Modal sarlavhasi */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 dark:border-white/10 shrink-0">
                <h3 className="text-[17px] font-bold text-neutral-900 dark:text-white">
                  {activeGame ? GAMES.find(g => g.id === activeGame)?.title : "O'yinlar bo'limi"}
                </h3>
                <button 
                  onClick={activeGame ? () => setActiveGame(null) : handleClose} 
                  className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-white rounded-full transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Ichki qism: Yo o'yinlar ro'yxati, yoki tanlangan oddiy o'yin */}
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                {!activeGame ? (
                  <div className="p-4 grid grid-cols-2 gap-3">
                    {GAMES.map(({ id, title, desc, Icon, color, mode }) => (
                      <button
                        key={id}
                        onClick={() => setActiveGame(id)}
                        className="flex flex-col items-start gap-2 p-4 rounded-2xl bg-neutral-50 dark:bg-white/5 border border-neutral-100 dark:border-white/10 active:scale-95 transition-transform text-left"
                      >
                        <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center shadow-md shadow-black/10`}>
                          <Icon size={20} className="text-white" />
                        </div>
                        <div className="flex-1 min-h-[50px]">
                          <p className="text-[14px] font-bold text-neutral-900 dark:text-white">{title}</p>
                          <p className="text-[11.5px] text-neutral-500 dark:text-white/50 leading-tight mt-0.5">{desc}</p>
                        </div>
                        <span className={`flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${mode === 'offline' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-blue-500/15 text-blue-500'}`}>
                          {mode === 'offline' ? <WifiOff size={10} /> : <Wifi size={10} />}
                          {mode === 'offline' ? 'Offline' : 'Online'}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 flex justify-center items-center min-h-[240px] w-full">
                    <Suspense fallback={<Loader />}>
                      {activeGame === '2048' && <Game2048 />}
                      {activeGame === 'snake' && <SnakeGame />}
                      {activeGame === 'tictactoe' && <TicTacToeOnline groupId={groupId} />}
                    </Suspense>
                  </div>
                )}
              </div>
            </m.div>
          )}

        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default GamesModal;
