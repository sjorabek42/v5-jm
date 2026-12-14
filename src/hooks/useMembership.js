import { useEffect, useCallback, useRef, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { supabase } from '../config/supabaseClient';
import { setMembership } from '../redux/authSlice';

export const useMembership = (groupId, userId) => {
  const dispatch = useDispatch();
  const isMounted = useRef(true);

  const fetchMembership = useCallback(async () => {
    if (!groupId || !userId) return;
    try {
      const { data, error } = await supabase
        .from('group_members')
        .select('*')
        .eq('group_id', groupId)
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();

      if (error) throw error;
      if (isMounted.current) {
        dispatch(setMembership(data || null));
      }
    } catch (err) {
      console.error('A\'zolik ma\'lumotlarini yuklashda xato:', err);
      if (isMounted.current) {
        dispatch(setMembership(null));
      }
    }
  }, [groupId, userId, dispatch]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!groupId || !userId) {
      dispatch(setMembership(null));
      return undefined;
    }

    fetchMembership();

    const channel = supabase
      .channel(`my-membership-${groupId}-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'group_members',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (!isMounted.current) return;

          // A'zolik o'chirib tashlangan bo'lsa
          if (payload.eventType === 'DELETE') {
            if (payload.old?.group_id === groupId) {
              dispatch(setMembership(null));
            }
            return;
          }

          // A'zolik ma'lumotlari yangilanganda (UPDATE / INSERT)
          if (payload.new?.group_id === groupId) {
            if (payload.new?.status === 'active') {
              dispatch(setMembership(payload.new));
            } else {
              dispatch(setMembership(null));
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, userId, dispatch, fetchMembership]);

  return useMemo(
    () => ({
      refetchMembership: fetchMembership,
    }),
    [fetchMembership]
  );
};

export default useMembership;
