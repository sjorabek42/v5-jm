import { createSlice, createSelector } from '@reduxjs/toolkit';

// ==========================================
// INITIAL STATE
// ==========================================
const initialState = {
  session: null,
  user: null,
  membership: null,
  isLoading: false,
  isInitialized: false,
  error: null,
};

// ==========================================
// SLICE
// ==========================================
const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setSession(state, action) {
      state.session = action.payload;
    },

    setUser(state, action) {
      state.user = action.payload;
    },

    setMembership(state, action) {
      state.membership = action.payload;
    },

    // Immer uchun optimallash: spread o'rniga Object.assign tezroq ishlaydi
    updateUserProfile(state, action) {
      if (state.user && action.payload) {
        Object.assign(state.user, action.payload);
      }
    },

    setTheme(state, action) {
      if (state.user) {
        state.user.theme = action.payload;
      }
    },

    setLoading(state, action) {
      state.isLoading = action.payload;
    },

    setInitialized(state) {
      state.isInitialized = true;
    },

    setError(state, action) {
      state.error = action.payload;
      state.isLoading = false;
    },

    clearAuth(state) {
      state.session = null;
      state.user = null;
      state.membership = null;
      state.isLoading = false;
      state.error = null;
    },
  },
});

// ==========================================
// ACTIONS
// ==========================================
export const {
  setSession,
  setUser,
  setMembership,
  updateUserProfile,
  setTheme,
  setLoading,
  setInitialized,
  setError,
  clearAuth,
} = authSlice.actions;

// ==========================================
// SELECTORS (Memoized via createSelector)
// ==========================================

// Boshlang'ich oddiy selektorlar
export const selectSession = (state) => state.auth.session;
export const selectUser = (state) => state.auth.user;
export const selectMembership = (state) => state.auth.membership;
export const selectIsLoading = (state) => state.auth.isLoading;
export const selectIsInitialized = (state) => state.auth.isInitialized;
export const selectAuthError = (state) => state.auth.error;

// Memoizatsiyalangan hosilaviy selektorlar (Redux keshidan foydalanadi)
export const selectIsAuthenticated = createSelector(
  [selectSession, selectUser],
  (session, user) => Boolean(session && user)
);

export const selectUserRole = createSelector(
  [selectMembership],
  (membership) => membership?.role ?? null
);

export const selectIsOwner = createSelector(
  [selectUserRole],
  (role) => role === 'owner'
);

export const selectIsAdmin = createSelector(
  [selectUserRole],
  (role) => role === 'admin' || role === 'owner'
);

// Ruxsatlar selektorlari (Memoized)
export const selectCanSendMessages = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_send_messages)
);

export const selectCanSendMedia = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_send_media)
);

export const selectCanSendVoiceVideoNotes = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_send_voice_video_notes)
);

export const selectCanReact = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_react)
);

export const selectCanSeeViewers = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_see_viewers)
);

export const selectCanDeleteOthers = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_delete_others_messages)
);

export const selectCanEditGroupInfo = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_edit_group_info)
);

export const selectCanManageSettings = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_manage_group_settings)
);

export const selectCanBlockUsers = createSelector(
  [selectMembership],
  (m) => Boolean(m?.can_block_users)
);

export default authSlice.reducer;
