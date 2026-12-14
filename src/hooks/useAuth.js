import { useEffect, useCallback, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { supabase } from '../config/supabaseClient';
import {
  setSession, setUser, setLoading,
  setInitialized, setError, clearAuth,
  selectUser, selectIsAuthenticated, selectIsInitialized,
  selectIsLoading, selectAuthError,
} from '../redux/authSlice';
import { clearAllGroups } from '../redux/groupSlice';
import { registerDeviceSession, heartbeatDeviceSession, getOrCreateDeviceId,removeDeviceSession } from '../utils/deviceSession';
import { clearStoredGroupSelection } from './useGroups';
import { showToast } from '../utils/notificationManager';

/**
 * TUZATILDI: bu hook endi group_members'ni O'ZI yuklamaydi — chunki
 * foydalanuvchi bir nechta guruhda bo'lishi mumkin, va "a'zolik" endi
 * joriy ochiq guruhga bog'liq holda useMembership(groupId) orqali
 * alohida yuklanadi (useGroups bilan birga ChatPage'da ishlatiladi).
 */
export const useAuth = () => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isInitialized = useSelector(selectIsInitialized);
  const isLoading = useSelector(selectIsLoading);
  const error = useSelector(selectAuthError);

  const isMounted = useRef(true);
  const heartbeatRef = useRef(null);

  const fetchProfile = useCallback(async (userId) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (error) throw error;
    return data;
  }, []);

  const loadUserData = useCallback(async (session) => {
    try {
      dispatch(setLoading(true));
      dispatch(setSession(session));

      const profile = await fetchProfile(session.user.id);

      if (profile?.is_blocked) {
        await supabase.auth.signOut();
        dispatch(clearAuth());
        showToast("Bu akkaunt bloklangan.", 'error');
        return;
      }

      dispatch(setUser(profile));
      registerDeviceSession(session.user.id);

      // --- TUZATILGAN QISM ---
      const updateOnlineStatus = async () => {
        try {
          await supabase.rpc('update_last_seen');
        } catch (e) {
          // Xatolikni yutib yuboramiz, lekin console-ga chiqarmaymiz
        }
      };

      updateOnlineStatus(); // Bir marta chaqirish

      clearInterval(heartbeatRef.current);
      heartbeatRef.current = setInterval(async () => {
        heartbeatDeviceSession(session.user.id);
        await updateOnlineStatus(); // Interval ichida
      }, 60_000);
      // -----------------------

    } catch (err) {
      console.error("Auth load error:", err);
      dispatch(setError("Tizimga kirishda xatolik yuz berdi."));
    } finally {
      dispatch(setInitialized());
      dispatch(setLoading(false));
    }
  }, [dispatch, fetchProfile]);

  useEffect(() => {
    isMounted.current = true;

    const initAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session && isMounted.current) {
          await loadUserData(session);
        } else if (isMounted.current) {
          dispatch(setInitialized());
        }
      } catch {
        if (isMounted.current) dispatch(setInitialized());
      }
    };

    initAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === 'SIGNED_IN' && session) loadUserData(session);
        if (event === 'SIGNED_OUT') {
          dispatch(clearAuth());
          dispatch(clearAllGroups());
          clearInterval(heartbeatRef.current);
        }
      }
    );

    return () => {
      isMounted.current = false;
      clearInterval(heartbeatRef.current);
      subscription.unsubscribe();
    };
  }, [dispatch, loadUserData]);

  // TUZATILDI: avval "boshqa qurilmani chiqarish" faqat bazadagi qatorni
  // o'chirardi — o'sha qurilmaning o'zi buni bilmasdi, sessiya haqiqiy
  // vaqtda tugamasdi. Endi joriy qurilma o'zining user_sessions qatoridagi
  // `revoked_at` maydonini real-vaqtda kuzatadi — agar admin/o'zi boshqa
  // joydan uni bekor qilsa, DARHOL (kutmasdan) avtomatik chiqib ketadi.
 // TUZATILGAN QISM:
useEffect(() => {
  if (!user?.id) return undefined;
  const myDeviceId = getOrCreateDeviceId();

  // Kanal nomiga Date.now() qo'shdik — bu toqnashuv (conflict) va xatolikni oldini oladi
  const channel = supabase
    .channel(`session-revocation-${user.id}-${myDeviceId}-${Date.now()}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'user_sessions', filter: `user_id=eq.${user.id}` },
      (payload) => {
        if (payload.new?.device_id === myDeviceId && payload.new?.revoked_at) {
          showToast('Sessiyangiz boshqa qurilmadan tugatildi', 'error', { duration: 4000 });
          removeDeviceSession(user?.id,myDeviceId)
          navigator.serviceWorker.controller?.postMessage({ type: 'LOGOUT' });
          supabase.auth.signOut();
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}, [user?.id]);

  const login = useCallback(async (email, password) => {
    dispatch(setLoading(true));
    dispatch(setError(null));
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await loadUserData(data.session);
      return { success: true };
    } catch (err) {
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    } finally {
      dispatch(setLoading(false));
    }
  }, [dispatch, loadUserData]);

  const logout = useCallback(async () => {
    dispatch(setLoading(true));
    try {
      if (user?.id) clearStoredGroupSelection(user.id);
      await supabase.auth.signOut();
      const myDeviceId = getOrCreateDeviceId();
      removeDeviceSession(user?.id,myDeviceId)
      navigator.serviceWorker.controller?.postMessage({ type: 'LOGOUT' });
      dispatch(clearAuth());
      dispatch(clearAllGroups());
    } catch (err) {
      dispatch(setError(err.message));
    } finally {
      dispatch(setLoading(false));
    }
  }, [dispatch, user?.id]);

  const updateProfile = useCallback(async (updates) => {
    if (!user) return { success: false };
    try {
      const { error } = await supabase.from('profiles').update(updates).eq('id', user.id);
      if (error) throw error;
      dispatch(setUser({ ...user, ...updates }));
      return { success: true };
    } catch (err) {
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    }
  }, [dispatch, user]);

  const uploadAvatar = useCallback(async (file) => {
    if (!user) return { success: false };
    try {
      const ext = file.name?.split('.').pop() || 'jpg';
      const filePath = `avatars/${user.id}_${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('media').upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('media').getPublicUrl(filePath);
      return await updateProfile({ avatar_url: data.publicUrl });
    } catch (err) {
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    }
  }, [dispatch, user, updateProfile]);

  const uploadCoverPhoto = useCallback(async (file) => {
    if (!user) return { success: false };
    try {
      const ext = file.name?.split('.').pop() || 'jpg';
      const filePath = `covers/${user.id}_${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from('media').upload(filePath, file);
      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('media').getPublicUrl(filePath);
      return await updateProfile({ cover_url: data.publicUrl });
    } catch (err) {
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    }
  }, [dispatch, user, updateProfile]);

  const changePassword = useCallback(async (newPassword) => {
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }, []);

  return {
    user, isAuthenticated, isInitialized, isLoading, error,
    login, logout, updateProfile, uploadAvatar, uploadCoverPhoto, changePassword,
  };
};
