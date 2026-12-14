import { createSlice, createAsyncThunk, createSelector } from '@reduxjs/toolkit';
import { supabase } from '../config/supabaseClient';

// ==========================================
// ASYNC THUNKS (Dastlabki metadatalarni yuklash)
// ==========================================
export const fetchInitialChatMetaData = createAsyncThunk(
  'chat/fetchInitialChatMetaData',
  async (userId, { rejectWithValue }) => {
    try {
      const [myContactsRes, whoSavedMeRes, blockedRes, memberStatesRes, joraAiRes] = await Promise.all([
        supabase.from('contacts').select('contact_user_id, saved_name').eq('user_id', userId),
        supabase.from('contacts').select('user_id').eq('contact_user_id', userId),
        supabase.from('blocked_users').select('user_id, blocked_user_id').or(`user_id.eq.${userId},blocked_user_id.eq.${userId}`),
        supabase.from('group_members').select('group_id, is_pinned, is_muted').eq('user_id', userId),
        supabase.from('profiles').select('*').eq('username', 'joraai').maybeSingle(),
      ]);

      const contactsMap = {};
      if (myContactsRes.data) {
        myContactsRes.data.forEach((c) => {
          if (c.contact_user_id && c.saved_name) {
            contactsMap[c.contact_user_id] = c.saved_name;
          }
        });
      }

      const savedMeSet = (whoSavedMeRes.data || []).map((c) => c.user_id);

      const iBlocked = [];
      const blockedMe = [];
      if (blockedRes.data) {
        blockedRes.data.forEach((b) => {
          if (b.user_id === userId) iBlocked.push(b.blocked_user_id);
          if (b.blocked_user_id === userId) blockedMe.push(b.user_id);
        });
      }

      const pinnedList = [];
      const mutedList = [];
      if (memberStatesRes.data) {
        memberStatesRes.data.forEach((m) => {
          if (m.is_pinned) pinnedList.push(m.group_id);
          if (m.is_muted) mutedList.push(m.group_id);
        });
      }

      return {
        contactsMap,
        savedMeSet,
        iBlocked,
        blockedMe,
        pinnedList,
        mutedList,
        joraAiProfile: joraAiRes.data || null,
      };
    } catch (err) {
      return rejectWithValue(err.message);
    }
  }
);

// ==========================================
// INITIAL STATE (Yagona yaxlit holat)
// ==========================================
const initialState = {
  // --- METADATALAR VA CHATLAR RO'YXATI HOLATI ---
  isInitialized: false,
  contactsMap: {},
  savedMeSet: [],
  iBlockedSet: [],
  blockedMeSet: [],
  pinnedSet: [],
  mutedSet: [],
  buddyProfilesMap: {},
  privacyMap: {},
  typingUsers: {},
  joraAiProfile: null,

  // --- FAOL CHAT OYNASI HOLATI ---
  activeChatId: null,
  messages: [],
  replyTo: null,
  editingMessage: null,
  searchQuery: '',
  searchResults: [],
  isSearchOpen: false,
  isLoadingMore: false,
  hasMoreMessages: true,
  isLoading: false,
  error: null,
  shouldScrollToBottom: true,
  newMessagesCount: 0,
};

// ==========================================
// SLICE
// ==========================================
const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    // ---- CHAT METADATALARI VA SOZLAMALAR ----

    setContactsMap: (state, action) => {
      state.contactsMap = action.payload;
    },

    setSavedMeSet: (state, action) => {
      state.savedMeSet = action.payload;
    },

    setBlockedLists: (state, action) => {
      state.iBlockedSet = action.payload.iBlocked;
      state.blockedMeSet = action.payload.blockedMe;
    },

    setMemberStates: (state, action) => {
      state.pinnedSet = action.payload.pinned;
      state.mutedSet = action.payload.muted;
    },

    updateBuddyProfiles: (state, action) => {
      state.buddyProfilesMap = { ...state.buddyProfilesMap, ...action.payload.profiles };
      state.privacyMap = { ...state.privacyMap, ...action.payload.privacy };
    },

    setTypingStatus: (state, action) => {
      const { chatId, text } = action.payload;
      if (!text) {
        delete state.typingUsers[chatId];
      } else {
        state.typingUsers[chatId] = text;
      }
    },

    togglePinLocal: (state, action) => {
      const ids = action.payload;
      ids.forEach((id) => {
        if (state.pinnedSet.includes(id)) {
          state.pinnedSet = state.pinnedSet.filter((item) => item !== id);
        } else {
          state.pinnedSet.push(id);
        }
      });
    },

    toggleMuteLocal: (state, action) => {
      const ids = action.payload;
      ids.forEach((id) => {
        if (state.mutedSet.includes(id)) {
          state.mutedSet = state.mutedSet.filter((item) => item !== id);
        } else {
          state.mutedSet.push(id);
        }
      });
    },

    // ---- FAOL CHAT VA XABARLAR (UPSERT & DEDUPLICATION) ----

    setActiveChat(state, action) {
      if (state.activeChatId !== action.payload) {
        state.activeChatId = action.payload;
        state.messages = [];
        state.replyTo = null;
        state.editingMessage = null;
        state.searchQuery = '';
        state.searchResults = [];
        state.isSearchOpen = false;
        state.hasMoreMessages = true;
        state.shouldScrollToBottom = true;
        state.newMessagesCount = 0;
        state.error = null;
        state.isLoading = true;
      }
    },

    setMessages(state, action) {
      state.messages = action.payload;
      state.isLoading = false;
      state.shouldScrollToBottom = true;
    },

    addMessage(state, action) {
      const newMessage = action.payload;

      // Optimistic UI support: Temp ID ni server ID'siga almashtirish
      if (newMessage.tempId) {
        const index = state.messages.findIndex(
          (m) => m.id === newMessage.tempId || m.tempId === newMessage.tempId
        );
        if (index !== -1) {
          state.messages[index] = { ...state.messages[index], ...newMessage, tempId: undefined };
          return;
        }
      }

      const existingIndex = state.messages.findIndex((m) => m.id === newMessage.id);
      if (existingIndex !== -1) {
        state.messages[existingIndex] = { ...state.messages[existingIndex], ...newMessage };
      } else {
        state.messages.push(newMessage);
      }
    },

    updateMessage(state, action) {
      const index = state.messages.findIndex((m) => m.id === action.payload.id);
      if (index !== -1) {
        Object.assign(state.messages[index], action.payload);
      }
    },

    deleteMessage(state, action) {
      const { id, deleted_by, deleted_at } = action.payload;
      const message = state.messages.find((m) => m.id === id);
      if (message) {
        message.is_deleted_for_all = true;
        message.deleted_by = deleted_by;
        message.deleted_at = deleted_at;
        message.content = null;
        message.file_url = null;
        message.media = null;
      }
    },

    prependMessages(state, action) {
      const newMessages = action.payload;
      const existingIds = new Set(state.messages.map((m) => m.id));

      const filteredNewMessages = newMessages.filter((m) => !existingIds.has(m.id));

      state.messages = [...filteredNewMessages, ...state.messages];
      state.isLoadingMore = false;
      state.shouldScrollToBottom = false;
    },

    // ---- REAKSIYALAR VA STATUS ----

    updateMessageReactions(state, action) {
      const { messageId, reactions } = action.payload;
      const message = state.messages.find((m) => m.id === messageId);
      if (message) {
        message.reactions = reactions;
      }
    },

    updateMessageStatus(state, action) {
      const { id, status } = action.payload;
      const message = state.messages.find((m) => m.id === id);
      if (message) {
        message.status = status;
      }
    },

    // ---- REPLY VA EDIT ----

    setReplyTo(state, action) {
      state.replyTo = action.payload;
      state.editingMessage = null;
    },

    clearReplyTo(state) {
      state.replyTo = null;
    },

    setEditingMessage(state, action) {
      state.editingMessage = action.payload;
      state.replyTo = null;
    },

    clearEditingMessage(state) {
      state.editingMessage = null;
    },

    // ---- QIDIRUV ----

    setSearchQuery(state, action) {
      state.searchQuery = action.payload;
    },

    setSearchResults(state, action) {
      state.searchResults = action.payload;
    },

    toggleSearch(state) {
      state.isSearchOpen = !state.isSearchOpen;
      if (!state.isSearchOpen) {
        state.searchQuery = '';
        state.searchResults = [];
      }
    },

    // ---- YUKLASH VA INTERFEYS HOLATLARI ----

    setLoading(state, action) {
      state.isLoading = action.payload;
    },

    setLoadingMore(state, action) {
      state.isLoadingMore = action.payload;
    },

    setHasMoreMessages(state, action) {
      state.hasMoreMessages = action.payload;
    },

    setError(state, action) {
      state.error = action.payload;
      state.isLoading = false;
    },

    setShouldScrollToBottom(state, action) {
      state.shouldScrollToBottom = action.payload;
    },

    incrementNewMessages(state) {
      state.newMessagesCount += 1;
    },

    resetNewMessages(state) {
      state.newMessagesCount = 0;
    },

    clearChat(state) {
      Object.assign(state, initialState);
    },
  },

  extraReducers: (builder) => {
    builder.addCase(fetchInitialChatMetaData.fulfilled, (state, action) => {
      state.contactsMap = action.payload.contactsMap;
      state.savedMeSet = action.payload.savedMeSet;
      state.iBlockedSet = action.payload.iBlocked;
      state.blockedMeSet = action.payload.blockedMe;
      state.pinnedSet = action.payload.pinnedList;
      state.mutedSet = action.payload.mutedList;
      state.joraAiProfile = action.payload.joraAiProfile;
      state.isInitialized = true;
    });
  },
});

// ==========================================
// ACTIONS EXPORT
// ==========================================
export const {
  // Metadata actions
  setContactsMap,
  setSavedMeSet,
  setBlockedLists,
  setMemberStates,
  updateBuddyProfiles,
  setTypingStatus,
  togglePinLocal,
  toggleMuteLocal,
  // Active chat actions
  setActiveChat,
  setMessages,
  addMessage,
  updateMessage,
  deleteMessage,
  prependMessages,
  updateMessageReactions,
  updateMessageStatus,
  setReplyTo,
  clearReplyTo,
  setEditingMessage,
  clearEditingMessage,
  setSearchQuery,
  setSearchResults,
  toggleSearch,
  setLoading,
  setLoadingMore,
  setHasMoreMessages,
  setError,
  setShouldScrollToBottom,
  incrementNewMessages,
  resetNewMessages,
  clearChat,
} = chatSlice.actions;

// ==========================================
// SELECTORS (Memoized & Pure)
// ==========================================

// Bosh selector
export const selectChatState = (state) => state.chat;
// ChatsListPage mosligi uchun taxallus (alias)
export const selectChatsState = (state) => state.chat;

// Metadata Selectorlari
export const selectIsInitialized = (state) => state.chat.isInitialized;
export const selectContactsMap = (state) => state.chat.contactsMap;
export const selectSavedMeSet = (state) => state.chat.savedMeSet;
export const selectIBlockedSet = (state) => state.chat.iBlockedSet;
export const selectBlockedMeSet = (state) => state.chat.blockedMeSet;
export const selectPinnedSet = (state) => state.chat.pinnedSet;
export const selectMutedSet = (state) => state.chat.mutedSet;
export const selectBuddyProfilesMap = (state) => state.chat.buddyProfilesMap;
export const selectPrivacyMap = (state) => state.chat.privacyMap;
export const selectTypingUsers = (state) => state.chat.typingUsers;
export const selectJoraAiProfile = (state) => state.chat.joraAiProfile;

// Active Chat Selectorlari
export const selectActiveChatId = (state) => state.chat.activeChatId;
export const selectMessages = (state) => state.chat.messages;
export const selectReplyTo = (state) => state.chat.replyTo;
export const selectEditingMessage = (state) => state.chat.editingMessage;
export const selectSearchQuery = (state) => state.chat.searchQuery;
export const selectSearchResults = (state) => state.chat.searchResults;
export const selectIsSearchOpen = (state) => state.chat.isSearchOpen;
export const selectIsLoading = (state) => state.chat.isLoading;
export const selectIsLoadingMore = (state) => state.chat.isLoadingMore;
export const selectHasMoreMessages = (state) => state.chat.hasMoreMessages;
export const selectShouldScrollToBottom = (state) => state.chat.shouldScrollToBottom;
export const selectNewMessagesCount = (state) => state.chat.newMessagesCount;
export const selectChatError = (state) => state.chat.error;

// Hosilaviy (Memoized) Selectorlar
export const selectActiveMessagesCount = createSelector(
  [selectMessages],
  (messages) => messages.filter((m) => !m.is_deleted_for_all).length
);

export const selectMessageById = createSelector(
  [selectMessages, (_, id) => id],
  (messages, id) => messages.find((m) => m.id === id) ?? null
);

export const selectGroupedMessages = createSelector(
  [selectMessages],
  (messages) => {
    return messages.reduce((groups, message) => {
      const date = new Date(message.created_at || Date.now()).toISOString().split('T')[0];
      if (!groups[date]) {
        groups[date] = [];
      }
      groups[date].push(message);
      return groups;
    }, {});
  }
);

export default chatSlice.reducer;