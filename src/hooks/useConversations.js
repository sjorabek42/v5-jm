import { useEffect, useCallback, useRef, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { supabase } from '../config/supabaseClient';
import {
  setGroups,
  upsertGroup,
  setGroupsLoading,
  setGroupsError,
  selectAllGroups,
} from '../redux/groupSlice';

export const useConversations = (currentUser) => {
  const dispatch = useDispatch();
  const conversations = useSelector(selectAllGroups);
  const isMounted = useRef(true);

  const userId = currentUser?.id;

  const fetchConversations = useCallback(async () => {
    if (!userId) return;
    dispatch(setGroupsLoading(true));
    try {
      const { data, error } = await supabase
        .from('my_groups_view')
        .select('*')
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (error) throw error;
      if (isMounted.current) {
        dispatch(setGroups(data || []));
      }
    } catch (err) {
      console.error('Suhbatlarni yuklashda xato:', err);
      if (isMounted.current) {
        dispatch(setGroupsError(err?.message || 'Suhbatlarni yuklab bo\'lmadi'));
      }
    }
  }, [userId, dispatch]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    fetchConversations();
  }, [userId, fetchConversations]);

  // Real-time: A'zolik o'zgarishlari (qo'shildi/chiqdi)
  useEffect(() => {
    if (!userId) return undefined;

    const memberChannel = supabase
      .channel(`my-memberships-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members', filter: `user_id=eq.${userId}` },
        () => {
          if (isMounted.current) fetchConversations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(memberChannel);
    };
  }, [userId, fetchConversations]);

  // Real-time: Yangi xabarlar kelishi va guruh ma'lumotlari o'zgarishi (debounced)
  useEffect(() => {
    if (!userId) return undefined;
    let debounceTimer = null;

    const scheduleRefetch = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (isMounted.current) fetchConversations();
      }, 300);
    };

    const channel = supabase
      .channel(`my-conversations-updates-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const msg = payload.new;
        if (!msg) return;
        // Optimistik: agar bu suhbat ro'yxatda bo'lsa, darhol last_message_at ni yangilaymiz
        scheduleRefetch();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'groups' }, (payload) => {
        if (isMounted.current && payload.new) {
          dispatch(upsertGroup({ ...payload.new }));
        }
      })
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channel);
    };
  }, [userId, dispatch, fetchConversations]);

  return useMemo(
    () => ({
      conversations,
      refetch: fetchConversations,
      isEmpty: conversations.length === 0,
    }),
    [conversations, fetchConversations]
  );
};

export default useConversations;