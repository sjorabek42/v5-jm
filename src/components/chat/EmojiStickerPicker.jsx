import React, { useState, useEffect, useCallback } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Search, X, Smile, Image as ImageIcon, Film, Loader2 } from 'lucide-react';

// Tenor (O'zbekistonda bloklanmagan, bepul). Xohlasangiz .env ga VITE_TENOR_API_KEY qo'shishingiz mumkin.
const TENOR_V2_KEY = import.meta.env.VITE_TENOR_API_KEY || '';
const TENOR_V1_KEY = 'LIVDSRZULELA';

const FALLBACK_GIFS = [
  'https://media.tenor.com/images/0e6b4f3a1b8e2f6f2e9c7a4d1e2b3c4d/tenor.gif',
  'https://media.tenor.com/x8v1oNUOmg4AAAAd/rickroll-roll.gif',
  'https://media.tenor.com/6d0d5a4b5d1e8c4f9b7d6a5c/tenor.gif',
];

const EMOJI_CATEGORIES = [
  {
    id: 'smileys',
    title: '😀 Kulgu va hislar',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '🥹', '☺️', '😊', '😇',
      '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛',
      '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏', '😒',
      '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢',
      '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰',
      '😥', '😓', '🤗', '🤔', '🫣', '🤭', '🤫', '🤥', '😶', '😐', '😑', '🫡',
    ],
  },
  {
    id: 'gestures',
    title: "👍 Qo'llar va ishoralar",
    emojis: [
      '👋', '🤚', '🖐', '✋', '🖖', '🫱', '🫲', '🫳', '🫴', '👌', '🤌', '🤏',
      '✌️', '🤞', '🫰', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️',
      '🫵', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '🫶', '👐', '🤲',
      '🤝', '🙏', '✍️', '💅', '🤳', '💪', '🦾', '🦵', '🦶', '👂', '👀', '🧠',
    ],
  },
  {
    id: 'hearts',
    title: '❤️ Yuraklar va bayram',
    emojis: [
      '❤️', '🩷', '🧡', '💛', '💚', '💙', '🩵', '💜', '🖤', '🩶', '🤍', '🤎',
      '💔', '❤️‍🔥', '❤️‍🩹', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟',
      '🔥', '💥', '✨', '🌟', '💫', '⚡', '💯', '🎉', '🎊', '🎈', '🎂', '🎁',
      '🏆', '🥇', '🥈', '🥉', '🎯', '🚀', '💎', '👑',
    ],
  },
  {
    id: 'animals',
    title: '🐱 Hayvonlar va tabiat',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨', '🐯', '🦁',
      '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤',
      '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🦋',
      '🌸', '🌺', '🌻', '🌹', '🌷', '🌿', '🍀', '🌈', '☀️', '🌙', '⭐', '❄️',
    ],
  },
  {
    id: 'food',
    title: '🍕 Taomlar va ichimliklar',
    emojis: [
      '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒',
      '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🥑', '🥦', '🥒', '🌽', '🥕', '🥔',
      '🥐', '🥯', '🍞', '🥖', '🧀', '🥚', '🍳', '🥞', '🧇', '🥩', '🍗', '🌭',
      '🍔', '🍟', '🍕', '🌮', '🌯', '🍜', '🍝', '🍣', '🍦', '🍩', '🍪', '☕',
    ],
  },
  {
    id: 'activity',
    title: '⚽ Sport va texnika',
    emojis: [
      '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🎱', '🏓', '🏸', '🥊', '🎮', '🕹️',
      '🎲', '♟️', '🎭', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹', '🎸', '📱', '💻',
      '⌨️', '🖥️', '📷', '📹', '🎥', '📺', '📻', '⏰', '💡', '🔋', '🔌', '🚗',
      '🚕', '🏎️', '✈️', '🛸', '⛵', '🏠', '🏢', '🕌',
    ],
  },
];

const STICKER_PACKS = [
  {
    id: 'pack_1',
    name: 'Duck Reaction',
    stickers: [
      'https://cdn-icons-png.flaticon.com/512/4712/4712010.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712027.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712035.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712038.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712044.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712051.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712062.png',
      'https://cdn-icons-png.flaticon.com/512/4712/4712074.png',
    ],
  },
  {
    id: 'pack_2',
    name: 'Cute Cats',
    stickers: [
      'https://cdn-icons-png.flaticon.com/512/616/616430.png',
      'https://cdn-icons-png.flaticon.com/512/616/616438.png',
      'https://cdn-icons-png.flaticon.com/512/616/616440.png',
      'https://cdn-icons-png.flaticon.com/512/616/616450.png',
      'https://cdn-icons-png.flaticon.com/512/616/616467.png',
      'https://cdn-icons-png.flaticon.com/512/616/616408.png',
      'https://cdn-icons-png.flaticon.com/512/616/616412.png',
      'https://cdn-icons-png.flaticon.com/512/616/616554.png',
    ],
  },
  {
    id: 'pack_3',
    name: 'Emojis 3D',
    stickers: [
      'https://cdn-icons-png.flaticon.com/512/742/742751.png',
      'https://cdn-icons-png.flaticon.com/512/742/742752.png',
      'https://cdn-icons-png.flaticon.com/512/742/742760.png',
      'https://cdn-icons-png.flaticon.com/512/742/742920.png',
      'https://cdn-icons-png.flaticon.com/512/742/742774.png',
      'https://cdn-icons-png.flaticon.com/512/742/742745.png',
      'https://cdn-icons-png.flaticon.com/512/742/742758.png',
      'https://cdn-icons-png.flaticon.com/512/742/742822.png',
    ],
  },
  {
    id: 'pack_4',
    name: 'Party & Love',
    stickers: [
      'https://cdn-icons-png.flaticon.com/512/3159/3159066.png',
      'https://cdn-icons-png.flaticon.com/512/833/833472.png',
      'https://cdn-icons-png.flaticon.com/512/2583/2583344.png',
      'https://cdn-icons-png.flaticon.com/512/1029/1029183.png',
      'https://cdn-icons-png.flaticon.com/512/4213/4213652.png',
      'https://cdn-icons-png.flaticon.com/512/4213/4213732.png',
      'https://cdn-icons-png.flaticon.com/512/1161/1161388.png',
      'https://cdn-icons-png.flaticon.com/512/744/744922.png',
    ],
  },
];

const TABS = [
  { id: 'emoji', label: 'Emojilar', Icon: Smile },
  { id: 'sticker', label: 'Stikerlar', Icon: ImageIcon },
  { id: 'gif', label: "GIF'lar", Icon: Film },
];

const EmojiStickerPicker = ({ isOpen, onClose, onSelectEmoji, onSelectSticker, onSelectGif }) => {
  const [activeTab, setActiveTab] = useState('emoji');
  const [search, setSearch] = useState('');
  const [gifs, setGifs] = useState([]);
  const [loadingGifs, setLoadingGifs] = useState(false);

  // Tenor API (O'zbekistonda ishlaydi) orqali GIF yuklash
  const fetchGifs = useCallback(async (query = '') => {
    setLoadingGifs(true);
    try {
      let urls = [];
      if (TENOR_V2_KEY) {
        const endpoint = query.trim()
          ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query)}&key=${TENOR_V2_KEY}&limit=24&media_filter=tinygif,gif`
          : `https://tenor.googleapis.com/v2/featured?key=${TENOR_V2_KEY}&limit=24&media_filter=tinygif,gif`;
        const res = await fetch(endpoint);
        const data = await res.json();
        urls = (data?.results || [])
          .map((item) => item.media_formats?.tinygif?.url || item.media_formats?.gif?.url)
          .filter(Boolean);
      } else {
        const endpoint = query.trim()
          ? `https://g.tenor.com/v1/search?q=${encodeURIComponent(query)}&key=${TENOR_V1_KEY}&limit=24&media_filter=minimal`
          : `https://g.tenor.com/v1/trending?key=${TENOR_V1_KEY}&limit=24&media_filter=minimal`;
        const res = await fetch(endpoint);
        const data = await res.json();
        urls = (data?.results || [])
          .map((item) => item.media?.[0]?.tinygif?.url || item.media?.[0]?.gif?.url)
          .filter(Boolean);
      }
      setGifs(urls.length > 0 ? urls : FALLBACK_GIFS);
    } catch (err) {
      console.error('GIF yuklashda xatolik:', err);
      setGifs(FALLBACK_GIFS);
    } finally {
      setLoadingGifs(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'gif' && isOpen) {
      const timer = setTimeout(() => {
        fetchGifs(search);
      }, 280);
      return () => clearTimeout(timer);
    }
  }, [activeTab, search, isOpen, fetchGifs]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <m.div
        initial={{ y: '100%', opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 340 }}
        className="fixed bottom-0 left-0 right-0 z-[100] h-[360px] sm:h-[390px] bg-white/85 dark:bg-[#121216]/90 backdrop-blur-2xl border-t border-white/40 dark:border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.12)] dark:shadow-[0_-10px_40px_rgba(0,0,0,0.6)] rounded-t-[28px] overflow-hidden flex flex-col"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 8px)' }}
      >
        <div className="w-10 h-1 bg-neutral-300/80 dark:bg-white/20 rounded-full mx-auto mt-2.5 mb-1" />

        <div className="flex items-center justify-between px-3.5 py-1.5 gap-2 border-b border-neutral-200/50 dark:border-white/5">
          <div className="flex items-center gap-1 bg-neutral-200/50 dark:bg-white/[0.06] p-1 rounded-2xl border border-white/20 dark:border-white/5 backdrop-blur-md flex-1 max-w-xs">
            {TABS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`relative flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-xl transition-all duration-200 z-10 ${
                    isActive
                      ? 'text-neutral-900 dark:text-white'
                      : 'text-neutral-500 hover:text-neutral-800 dark:text-white/50 dark:hover:text-white/80'
                  }`}
                >
                  <Icon size={15} strokeWidth={isActive ? 2.3 : 1.8} />
                  <span>{label}</span>

                  {isActive && (
                    <m.div
                      layoutId="activePickerTab"
                      transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                      className="absolute inset-0 bg-white dark:bg-white/15 rounded-xl shadow-sm border border-black/5 dark:border-white/10 -z-10"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-neutral-200/50 dark:bg-white/10 backdrop-blur-md border border-white/20 dark:border-white/10 flex items-center justify-center text-neutral-500 dark:text-white/70 hover:text-neutral-900 dark:hover:text-white transition-all active:scale-90"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-3.5 py-2 border-b border-neutral-200/40 dark:border-white/5 bg-neutral-50/30 dark:bg-transparent">
          <div className="flex items-center gap-2 bg-neutral-200/40 dark:bg-white/[0.06] border border-neutral-300/40 dark:border-white/10 backdrop-blur-md rounded-2xl px-3 h-9 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent)]/20 transition-all duration-200">
            <Search size={14} className="text-neutral-400 dark:text-white/40 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeTab === 'emoji'
                  ? 'Emojilarni qidirish...'
                  : activeTab === 'sticker'
                  ? 'Stikerlarni qidirish...'
                  : 'GIF qidirish (Tenor)...'
              }
              className="flex-1 bg-transparent text-xs text-neutral-900 dark:text-white outline-none placeholder:text-neutral-400 dark:placeholder:text-white/30"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="p-0.5 rounded-full bg-neutral-300/60 dark:bg-white/20 text-neutral-600 dark:text-white/70 hover:opacity-80 transition-opacity"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-3.5 space-y-4">
          {activeTab === 'emoji' && (
            <div className="space-y-4">
              {EMOJI_CATEGORIES.map((cat) => {
                const filtered = cat.emojis.filter((e) => !search || e.includes(search));
                if (filtered.length === 0) return null;
                return (
                  <div key={cat.id}>
                    <p className="text-[11px] font-bold text-neutral-400 dark:text-white/40 mb-2 uppercase tracking-widest px-1">
                      {cat.title}
                    </p>
                    <div className="grid grid-cols-8 sm:grid-cols-10 gap-1 sm:gap-1.5">
                      {filtered.map((emoji, idx) => (
                        <button
                          key={idx}
                          onClick={() => onSelectEmoji(emoji)}
                          className="h-10 w-10 text-2xl flex items-center justify-center rounded-2xl hover:bg-neutral-200/50 dark:hover:bg-white/10 active:scale-125 transition-transform duration-150"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'sticker' && (
            <div className="space-y-4">
              {STICKER_PACKS.filter(
                (p) => !search || p.name.toLowerCase().includes(search.toLowerCase())
              ).map((pack) => (
                <div key={pack.id}>
                  <p className="text-[11px] font-bold text-neutral-400 dark:text-white/40 mb-2.5 uppercase tracking-widest px-1">
                    {pack.name}
                  </p>
                  <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
                    {pack.stickers.map((st, idx) => (
                      <button
                        key={idx}
                        onClick={() => onSelectSticker(st)}
                        className="p-2.5 rounded-2xl bg-white/40 dark:bg-white/[0.04] border border-neutral-200/60 dark:border-white/10 shadow-sm hover:shadow-md hover:bg-white/70 dark:hover:bg-white/[0.08] active:scale-95 transition-all duration-200 flex items-center justify-center group"
                      >
                        <img
                          src={st}
                          alt="sticker"
                          loading="lazy"
                          className="w-16 h-16 object-contain group-hover:scale-110 transition-transform duration-200"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'gif' && (
            <div>
              {loadingGifs ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-neutral-400 dark:text-white/40">
                  <Loader2 size={24} className="animate-spin text-[var(--accent)]" />
                  <span className="text-xs">GIF'lar yuklanmoqda...</span>
                </div>
              ) : gifs.length === 0 ? (
                <p className="text-center text-xs text-neutral-400 dark:text-white/40 py-12">
                  Afsuski, GIF topilmadi
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {gifs.map((gifUrl, idx) => (
                    <button
                      key={idx}
                      onClick={() => onSelectGif(gifUrl)}
                      className="rounded-2xl overflow-hidden aspect-square border border-neutral-200/60 dark:border-white/10 bg-neutral-100/50 dark:bg-white/[0.03] shadow-sm hover:shadow-md active:scale-95 transition-all duration-200 group relative"
                    >
                      <img
                        src={gifUrl}
                        alt="gif"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </m.div>
    </AnimatePresence>
  );
};

export default EmojiStickerPicker;
