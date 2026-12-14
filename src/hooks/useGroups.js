import { useEffect, useRef, useCallback, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { supabase } from '../config/supabaseClient';
import {
  setGroups,
  setCurrentGroupId,
  upsertGroup,
  setGroupsLoading,
  setGroupsError,
  selectAllGroups,
  selectCurrentGroupId,
} from '../redux/groupSlice';

// ==========================================
// localStorage orqali "oxirgi ochilgan guruh"ni saqlash
// ==========================================
const storageKey = (userId) => `jora_last_group_${userId}`;

export const getStoredGroupId = (userId) => {
  if (!userId) return null;
  try {
    return localStorage.getItem(storageKey(userId));
  } catch {
    return null;
  }
};

export const setStoredGroupId = (userId, groupId) => {
  if (!userId) return;
  try {
    if (groupId) {
      localStorage.setItem(storageKey(userId), groupId);
    } else {
      localStorage.removeItem(storageKey(userId));
    }
  } catch {
    /* localStorage mavjud emas */
  }
};

export const clearStoredGroupSelection = (userId) => {
  if (!userId) return;
  try {
    localStorage.removeItem(storageKey(userId));
  } catch {
    /* noop */
  }
};

export const useGroups = (currentUser) => {
  const dispatch = useDispatch();
  const groups = useSelector(selectAllGroups);
  const currentGroupId = useSelector(selectCurrentGroupId);
  
  const userId = currentUser?.id;
  const hasRestoredRef = useRef(false);
  const groupsRef = useRef(groups);

  // Stale closure oldini olish uchun joriy guruhlar ro'yxatini ref'da tutib turamiz
  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);

  // Foydalanuvchi almashtirilganda yoki logout qilinganda qayta tiklash flagini nollaymiz
  useEffect(() => {
    hasRestoredRef.current = false;
  }, [userId]);

  const fetchGroups = useCallback(async () => {
    if (!userId) return;
    dispatch(setGroupsLoading(true));
    try {
      const { data, error } = await supabase
        .from('my_groups_view')
        .select('*')
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (error) throw error;
      const fetchedGroups = data || [];
      dispatch(setGroups(fetchedGroups));

      // Faqat birinchi yuklashda avtomatik tanlash mantig'i
      if (!hasRestoredRef.current) {
        hasRestoredRef.current = true;
        const stored = getStoredGroupId(userId);
        const storedStillValid = fetchedGroups.some((g) => g.id === stored);

        if (storedStillValid) {
          dispatch(setCurrentGroupId(stored));
        } else if (fetchedGroups.length === 1) {
          dispatch(setCurrentGroupId(fetchedGroups[0].id));
          setStoredGroupId(userId, fetchedGroups[0].id);
        } else {
          dispatch(setCurrentGroupId(null));
        }
      }
    } catch (err) {
      console.error('Guruhlarni yuklashda xato:', err);
      dispatch(setGroupsError(err?.message || 'Guruhlarni yuklab bo\'lmadi'));
    }
  }, [userId, dispatch]);

  const selectGroup = useCallback(
    (groupId) => {
      dispatch(setCurrentGroupId(groupId));
      if (userId) setStoredGroupId(userId, groupId);
    },
    [userId, dispatch]
  );

  useEffect(() => {
    if (!userId) return;
    fetchGroups();
  }, [userId, fetchGroups]);

  // Real-time: A'zolik o'zgarishlarini kuzatish
  useEffect(() => {
    if (!userId) return;

    const memberChannel = supabase
      .channel(`my-memberships-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members', filter: `user_id=eq.${userId}` },
        () => {
          fetchGroups();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(memberChannel);
    };
  }, [userId, fetchGroups]);

  // Real-time: A'zo bo'lingan guruhlar ma'lumotlari o'zgarganda (UPDATE)
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`my-groups-updates-${userId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'groups' },
        (payload) => {
          const isMine = groupsRef.current.some((g) => g.id === payload.new.id);
          if (isMine) {
            dispatch(upsertGroup({ ...payload.new }));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, dispatch]);

  // Komponentlar qayta keraksiz render bo'lmasligi uchun qaytariladigan ob'ektni memoizatsiya qilamiz
  return useMemo(
    () => ({
      groups,
      currentGroupId,
      selectGroup,
      refetchGroups: fetchGroups,
      isEmpty: groups.length === 0,
      needsSelection: !currentGroupId && groups.length > 0,
    }),
    [groups, currentGroupId, selectGroup, fetchGroups]
  );
};

export default useGroups;
