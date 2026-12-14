import { createSlice, createSelector } from '@reduxjs/toolkit';

// ==========================================
// INITIAL STATE
// ==========================================
const initialState = {
  groups: [],
  currentGroupId: null,
  isLoading: true,
  isInitialized: false,
  error: null,
};

// ==========================================
// SLICE
// ==========================================
const groupSlice = createSlice({
  name: 'groups',
  initialState,
  reducers: {
    setGroups(state, action) {
      state.groups = action.payload;
      state.isLoading = false;
      state.isInitialized = true;
    },

    setCurrentGroupId(state, action) {
      state.currentGroupId = action.payload;
    },

    // Immer optimizatsiyasi: Yangi ob'ekt nusxasini yaratmay, to'g'ridan-to'g'ri yangilash
    upsertGroup(state, action) {
      const group = state.groups.find((g) => g.id === action.payload.id);
      if (group) {
        Object.assign(group, action.payload);
      } else {
        state.groups.push(action.payload);
      }
    },

    removeGroup(state, action) {
      state.groups = state.groups.filter((g) => g.id !== action.payload);
      if (state.currentGroupId === action.payload) {
        state.currentGroupId = null;
      }
    },

    setGroupsLoading(state, action) {
      state.isLoading = action.payload;
    },

    setGroupsError(state, action) {
      state.error = action.payload;
      state.isLoading = false;
    },

    bumpGroupPreview(state, action) {
      const { groupId, preview, timestamp, isOwnMessage } = action.payload;
      const group = state.groups.find((g) => g.id === groupId);
      if (group) {
        group.last_message_preview = preview;
        group.last_message_at = timestamp;
        if (!isOwnMessage && groupId !== state.currentGroupId) {
          group.unread_count = (group.unread_count || 0) + 1;
        }
      }
    },

    clearGroupUnread(state, action) {
      const group = state.groups.find((g) => g.id === action.payload);
      if (group) {
        group.unread_count = 0;
      }
    },

    clearAllGroups(state) {
      state.groups = [];
      state.currentGroupId = null;
      state.isLoading = true;
      state.isInitialized = false;
      state.error = null;
    },
  },
});

// ==========================================
// ACTIONS
// ==========================================
export const {
  setGroups,
  setCurrentGroupId,
  upsertGroup,
  removeGroup,
  setGroupsLoading,
  setGroupsError,
  bumpGroupPreview,
  clearGroupUnread,
  clearAllGroups,
} = groupSlice.actions;

// ==========================================
// SELECTORS (Memoized)
// ==========================================

// Asosiy selektorlar
export const selectAllGroups = (state) => state.groups.groups;
export const selectCurrentGroupId = (state) => state.groups.currentGroupId;
export const selectIsGroupsLoading = (state) => state.groups.isLoading;
export const selectIsGroupsInitialized = (state) => state.groups.isInitialized;
export const selectGroupsError = (state) => state.groups.error;

// Memoizatsiyalangan hosilaviy selektorlar (Redux keshidan foydalanadi)

// Joriy guruhni izlash faqat `groups` yoki `currentGroupId` o'zgargandagina ishlaydi
export const selectCurrentGroup = createSelector(
  [selectAllGroups, selectCurrentGroupId],
  (groups, currentGroupId) => groups.find((g) => g.id === currentGroupId) ?? null
);

export const selectHasMultipleGroups = createSelector(
  [selectAllGroups],
  (groups) => groups.length > 1
);

export const selectHasNoGroups = createSelector(
  [selectAllGroups, selectIsGroupsInitialized],
  (groups, isInitialized) => isInitialized && groups.length === 0
);

// Jami o'qilmagan xabarlar sonini hisoblash `.reduce` keshlanadi
export const selectTotalUnreadAcrossGroups = createSelector(
  [selectAllGroups],
  (groups) => groups.reduce((sum, g) => sum + (g.unread_count || 0), 0)
);

// Parametrli memoizatsiyalangan selektor
export const selectGroupById = createSelector(
  [selectAllGroups, (_, groupId) => groupId],
  (groups, groupId) => groups.find((g) => g.id === groupId) ?? null
);

export default groupSlice.reducer;
