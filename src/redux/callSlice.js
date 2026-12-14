import { createSlice, createSelector } from '@reduxjs/toolkit';

// ==========================================
// INITIAL STATE
// ==========================================
const initialState = {
  activeCall: null,
  participants: [],
  myStatus: {
    is_muted: true,
    is_video_on: false,
  },
  activeSpeakerId: null,
  isCallRoomOpen: false,
  isCallBarVisible: false,
  isLoading: false,
  error: null,
};

// ==========================================
// SLICE
// ==========================================
const callSlice = createSlice({
  name: 'call',
  initialState,
  reducers: {
    setActiveCall(state, action) {
      state.activeCall = action.payload;
      state.isCallBarVisible = Boolean(action.payload);
    },

    endCall(state) {
      state.activeCall = null;
      state.participants = [];
      state.myStatus.is_muted = true;
      state.myStatus.is_video_on = false;
      state.activeSpeakerId = null;
      state.isCallRoomOpen = false;
      state.isCallBarVisible = false;
    },

    // ---- ISHTIROKCHILAR ----

    setParticipants(state, action) {
      state.participants = action.payload;
    },

    addParticipant(state, action) {
      const exists = state.participants.some((p) => p.user_id === action.payload.user_id);
      if (!exists) {
        state.participants.push(action.payload);
      }
    },

    removeParticipant(state, action) {
      state.participants = state.participants.filter(
        (p) => p.user_id !== action.payload.user_id
      );
    },

    // Immer optimizatsiyasi: Ob'ektni to'liq nusxalamay, to'g'ridan-to'g'ri xususiyatlarni o'zgartirish
    updateParticipantStatus(state, action) {
      const { user_id, is_muted, is_video_on } = action.payload;
      const participant = state.participants.find((p) => p.user_id === user_id);
      if (participant) {
        if (is_muted !== undefined) participant.is_muted = is_muted;
        if (is_video_on !== undefined) participant.is_video_on = is_video_on;
      }
    },

    // ---- O'Z HOLATI ----

    toggleMyMute(state) {
      state.myStatus.is_muted = !state.myStatus.is_muted;
    },

    toggleMyVideo(state) {
      state.myStatus.is_video_on = !state.myStatus.is_video_on;
    },

    setMyStatus(state, action) {
      if (action.payload) {
        Object.assign(state.myStatus, action.payload);
      }
    },

    // ---- SPEAKING ----

    setActiveSpeaker(state, action) {
      state.activeSpeakerId = action.payload;
    },

    // ---- UI ----

    openCallRoom(state) {
      state.isCallRoomOpen = true;
    },

    closeCallRoom(state) {
      state.isCallRoomOpen = false;
    },

    setLoading(state, action) {
      state.isLoading = action.payload;
    },

    setError(state, action) {
      state.error = action.payload;
      state.isLoading = false;
    },
  },
});

// ==========================================
// ACTIONS
// ==========================================
export const {
  setActiveCall,
  endCall,
  setParticipants,
  addParticipant,
  removeParticipant,
  updateParticipantStatus,
  toggleMyMute,
  toggleMyVideo,
  setMyStatus,
  setActiveSpeaker,
  openCallRoom,
  closeCallRoom,
  setLoading,
  setError,
} = callSlice.actions;

// ==========================================
// SELECTORS (Memoized)
// ==========================================

// Asosiy selektorlar
export const selectActiveCall = (state) => state.call.activeCall;
export const selectParticipants = (state) => state.call.participants;
export const selectMyStatus = (state) => state.call.myStatus;
export const selectActiveSpeakerId = (state) => state.call.activeSpeakerId;
export const selectIsCallRoomOpen = (state) => state.call.isCallRoomOpen;
export const selectIsCallBarVisible = (state) => state.call.isCallBarVisible;
export const selectCallIsLoading = (state) => state.call.isLoading;
export const selectCallError = (state) => state.call.error;

// Memoizatsiyalangan hosilaviy selektorlar (Redux keshidan foydalanadi)

export const selectParticipantsCount = createSelector(
  [selectParticipants],
  (participants) => participants.length
);

export const selectIsCallActive = createSelector(
  [selectActiveCall],
  (activeCall) => Boolean(activeCall?.is_active)
);

// Parametrli memoizatsiyalangan selektor
export const selectParticipantById = createSelector(
  [selectParticipants, (_, userId) => userId],
  (participants, userId) => participants.find((p) => p.user_id === userId) ?? null
);

export default callSlice.reducer;
