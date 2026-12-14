import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import chatReducer from './chatSlice';
import callReducer from './callSlice';
import groupsReducer from './groupSlice'
import contactsReducer from './contactsSlice'
import audioReducer from './audioSlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    chat: chatReducer,
    groups: groupsReducer,
     call: callReducer,
    contacts: contactsReducer,
    audio: audioReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      // Katta xabarlar va guruhlar ro'yxatida render vaqtida sotiladigan tekshiruv chegarasini kengaytirish
      immutableCheck: {
        warnAfter: 128,
      },
      serializableCheck: {
        warnAfter: 128,
        // Supabase session ob'ektidagi non-serializable metodlar ogohlantirish bermasligi uchun
        ignoredActions: ['auth/setSession'],
        ignoredPaths: ['auth.session'],
      },
    }),
  devTools: process.env.NODE_ENV !== 'production',
});

export default store;
