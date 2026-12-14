import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  // Asosiy trek va pleylist holati
  currentTrack: null, // { id, url, title, senderName, messageId, groupId, coverUrl, ... }
  playlist: [],       // Barcha treklarning massivi
  currentIndex: -1,   // Joriy trekning pleylistdagi indeksi

  // Ijro holatlari
  isPlaying: false,
  isLoading: false,   // Trek yuklanayotgan paytda ortiqcha buyruqlarni bloklash uchun
  currentTime: 0,
  duration: 0,

  // Qo'shimcha pleyer sozlamalari
  volume: 1,          // 0.0 dan 1.0 gacha
  isMuted: false,
  isShuffle: false,
  repeatMode: 'off',  // 'off' | 'all' | 'one'
  playbackRate: 1,    // 1x, 1.25x, 1.5x, 2x va h.k.
};

const audioSlice = createSlice({
  name: 'audio',
  initialState,
  reducers: {
    // 1. Trekni o'rnatish (Har qanday dublyaj va qayta yuklanishni oldini oladi)
    setTrack: (state, action) => {
      const newTrack = action.payload;
      if (!newTrack || !newTrack.url) return;

      const isSameTrack = 
        state.currentTrack && 
        String(state.currentTrack.id) === String(newTrack.id);

      if (isSameTrack) {
        // Bitta trek ustiga qayta bosilsa - shunchaki Play/Pause toggle bo'ladi
        state.isPlaying = !state.isPlaying;
      } else {
        // Yangi trek o'rnatilganda eski vaqtlarni nollaymiz (Dublyaj va sakrash oldi olinadi)
        state.currentTrack = newTrack;
        state.isPlaying = true;
        state.isLoading = true;
        state.currentTime = 0;
        state.duration = 0;

        // Pleylistdagi indeksini aniqlash
        if (state.playlist.length > 0) {
          const idx = state.playlist.findIndex(
            (t) => String(t.id) === String(newTrack.id)
          );
          state.currentIndex = idx !== -1 ? idx : state.currentIndex;
        }
      }
    },

    // 2. Pleylistni to'liq yuklash va ixtiyoriy ravishda birinchi trekni boshlash
    setPlaylist: (state, action) => {
      const { items = [], startIndex = 0, autoPlay = false } = action.payload;
      state.playlist = items;
      
      if (items.length > 0 && startIndex >= 0 && startIndex < items.length) {
        state.currentIndex = startIndex;
        if (autoPlay) {
          const track = items[startIndex];
          state.currentTrack = track;
          state.isPlaying = true;
          state.isLoading = true;
          state.currentTime = 0;
          state.duration = 0;
        }
      }
    },

    // 3. Play / Pause holatini xavfsiz almashish
    togglePlayPause: (state) => {
      if (state.currentTrack) {
        state.isPlaying = !state.isPlaying;
      }
    },

    setIsPlaying: (state, action) => {
      state.isPlaying = action.payload;
    },

    setIsLoading: (state, action) => {
      state.isLoading = action.payload;
    },

    // 4. Vaqt va davomiylikni yangilash
    updateProgress: (state, action) => {
      state.currentTime = action.payload;
    },

    setDuration: (state, action) => {
      state.duration = action.payload;
      state.isLoading = false; // Metadata yuklangach loading to'xtaydi
    },

    // 5. Keyingi trekka o'tish (Shuffle va Repeat hisobga olingan)
    nextTrack: (state) => {
      if (!state.playlist.length) return;

      let nextIndex = state.currentIndex + 1;

      if (state.isShuffle && state.playlist.length > 1) {
        do {
          nextIndex = Math.floor(Math.random() * state.playlist.length);
        } while (nextIndex === state.currentIndex);
      } else if (nextIndex >= state.playlist.length) {
        nextIndex = state.repeatMode === 'all' ? 0 : -1;
      }

      if (nextIndex !== -1 && state.playlist[nextIndex]) {
        state.currentIndex = nextIndex;
        state.currentTrack = state.playlist[nextIndex];
        state.isPlaying = true;
        state.isLoading = true;
        state.currentTime = 0;
        state.duration = 0;
      } else {
        state.isPlaying = false;
      }
    },

    // 6. Oldingi trekka o'tish
    prevTrack: (state) => {
      if (!state.playlist.length) return;

      // Agar 3 soniyadan ko'p qo'yilgan bo'lsa, boshiga qaytaradi
      if (state.currentTime > 3) {
        state.currentTime = 0;
        return;
      }

      let prevIndex = state.currentIndex - 1;
      if (prevIndex < 0) {
        prevIndex = state.repeatMode === 'all' ? state.playlist.length - 1 : 0;
      }

      if (state.playlist[prevIndex]) {
        state.currentIndex = prevIndex;
        state.currentTrack = state.playlist[prevIndex];
        state.isPlaying = true;
        state.isLoading = true;
        state.currentTime = 0;
        state.duration = 0;
      }
    },

    // 7. Rejimlar (Shuffle, Repeat, Speed, Volume)
    toggleShuffle: (state) => {
      state.isShuffle = !state.isShuffle;
    },

    setRepeatMode: (state, action) => {
      // action.payload: 'off' | 'all' | 'one'
      state.repeatMode = action.payload;
    },

    setVolume: (state, action) => {
      state.volume = Math.max(0, Math.min(1, action.payload));
      state.isMuted = state.volume === 0;
    },

    toggleMute: (state) => {
      state.isMuted = !state.isMuted;
    },

    setPlaybackRate: (state, action) => {
      state.playbackRate = action.payload;
    },

    // 8. Pleyerni to'liq to'xtatish va tozalash
    stopAudio: (state) => {
      state.currentTrack = null;
      state.isPlaying = false;
      state.isLoading = false;
      state.currentTime = 0;
      state.duration = 0;
      state.currentIndex = -1;
    },
  },
});

export const {
  setTrack,
  setPlaylist,
  togglePlayPause,
  setIsPlaying,
  setIsLoading,
  updateProgress,
  setDuration,
  nextTrack,
  prevTrack,
  toggleShuffle,
  setRepeatMode,
  setVolume,
  toggleMute,
  setPlaybackRate,
  stopAudio,
} = audioSlice.actions;

export const selectAudio = (state) => state.audio;

export default audioSlice.reducer;