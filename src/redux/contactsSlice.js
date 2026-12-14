import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { supabase } from '../config/supabaseClient';

// Contacts va Blocked foydalanuvchilarni parallel yuklash thunk-i
export const fetchContacts = createAsyncThunk(
  'contacts/fetchContacts',
  async ({ userId }, { rejectWithValue }) => {
    try {
      const [contactsRes, blockedRes] = await Promise.all([
        supabase
          .from('contacts')
          .select('*, profile:contact_user_id(id, username, first_name, last_name, avatar_url, bio, last_seen, is_blocked)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('blocked_users')
          .select('user_id, blocked_user_id')
          .or(`user_id.eq.${userId},blocked_user_id.eq.${userId}`),
      ]);

      if (contactsRes.error) throw contactsRes.error;

      const contactsData = contactsRes.data || [];
      const blockedList = blockedRes.data || [];

      if (contactsData.length === 0) return [];

      const blockedMeSet = new Set(
        blockedList.filter((b) => b.blocked_user_id === userId).map((b) => b.user_id)
      );
      const myBlockedSet = new Set(
        blockedList.filter((b) => b.user_id === userId).map((b) => b.blocked_user_id)
      );

      const processedContacts = await Promise.all(
        contactsData.map(async (c) => {
          const targetId = c.contact_user_id;
          const isBlockedByMe = myBlockedSet.has(targetId);
          const isBlockedByOther = blockedMeSet.has(targetId);

          let finalProfile = { ...(c.profile || {}) };

          if (isBlockedByMe || isBlockedByOther || finalProfile.is_blocked) {
            finalProfile.avatar_url = null;
            finalProfile.last_seen = null;
          } else {
            const { data: visibleProf } = await supabase.rpc('get_visible_profile', {
              p_target_user_id: targetId,
            });
            if (visibleProf) finalProfile = visibleProf;
          }

          return {
            ...c,
            profile: finalProfile,
            isBlockedByMe,
            isBlockedByOther,
          };
        })
      );

      return processedContacts;
    } catch (err) {
      return rejectWithValue(err.message || 'Xatolik yuz berdi');
    }
  }
);

const contactsSlice = createSlice({
  name: 'contacts',
  initialState: {
    items: [],
    loading: false,
    initialized: false, // Birinchi martaki yuklanishni kuzatish
  },
  reducers: {
    // Real-time o'zgarish sodir bo'lganda keshni lokal yangilash uchun
    setContacts: (state, action) => {
      state.items = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchContacts.pending, (state, action) => {
        // Agar hali biror marta ham yuklanmagan bo'lsagina Loader yoqiladi
        if (!state.initialized && !action.meta.arg?.isSilent) {
          state.loading = true;
        }
      })
      .addCase(fetchContacts.fulfilled, (state, action) => {
        state.items = action.payload;
        state.loading = false;
        state.initialized = true;
      })
      .addCase(fetchContacts.rejected, (state) => {
        state.loading = false;
        state.initialized = true;
      });
  },
});

export const { setContacts } = contactsSlice.actions;

export const selectContacts = (state) => state.contacts.items;
export const selectContactsLoading = (state) => state.contacts.loading;
export const selectContactsInitialized = (state) => state.contacts.initialized;

export default contactsSlice.reducer;