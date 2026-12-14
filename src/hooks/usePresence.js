import { useEffect, useCallback, useState, useRef, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { supabase } from '../config/supabaseClient';
import { selectUser } from '../redux/authSlice';

const TYPING_TIMEOUT_MS = 3000;

let globalChannel = null;
let currentChannelGroupId = null;
let onlineUsersGlobal = {};
let typingUsersGlobal = [];
const subscribers = new Set();

let typingTimer = null;
let isTypingGlobal = false;

const notifySubscribers = () => {
  subscribers.forEach((setState) => {
    setState({
      onlineUsers: { ...onlineUsersGlobal },
      typingUsers: [...typingUsersGlobal],
    });
  });
};

const teardownChannel = () => {
  if (globalChannel) {
    supabase.removeChannel(globalChannel);
    globalChannel = null;
  }
  currentChannelGroupId = null;
  onlineUsersGlobal = {};
  typingUsersGlobal = [];
  notifySubscribers();
};

export const usePresence = (groupId) => {
  const currentUser = useSelector(selectUser);
  const userRef = useRef(currentUser);

  // User ma'lumotlarini me'yorda ushlab turish (sendTyping va eventlar uchun)
  useEffect(() => {
    userRef.current = currentUser;
  }, [currentUser]);

  const [state, setState] = useState({
    onlineUsers: onlineUsersGlobal,
    typingUsers: typingUsersGlobal,
  });

  useEffect(() => {
    if (!currentUser?.id || !groupId) return undefined;

    subscribers.add(setState);

    if (currentChannelGroupId && currentChannelGroupId !== groupId) {
      teardownChannel();
    }

    if (!globalChannel) {
      const channelName = `presence-${groupId}`;
      currentChannelGroupId = groupId;

      const existingChannels = supabase.getChannels();
      existingChannels.forEach((c) => {
        if (c.topic === `realtime:${channelName}`) {
          supabase.removeChannel(c);
        }
      });

      globalChannel = supabase.channel(channelName, {
        config: { presence: { key: currentUser.id } },
      });

      globalChannel
        .on('presence', { event: 'sync' }, () => {
          const pState = globalChannel.presenceState();
          const formatted = {};
          Object.entries(pState).forEach(([key, presences]) => {
            if (presences.length > 0) formatted[key] = presences[0];
          });
          onlineUsersGlobal = formatted;
          notifySubscribers();
        })
        .on('presence', { event: 'join' }, ({ newPresences }) => {
          newPresences.forEach((p) => {
            onlineUsersGlobal[p.user_id] = p;
          });
          notifySubscribers();
        })
        .on('presence', { event: 'leave' }, ({ leftPresences }) => {
          leftPresences.forEach((p) => {
            delete onlineUsersGlobal[p.user_id];
          });
          notifySubscribers();
        })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload.user_id === userRef.current?.id) return;

          if (payload.isTyping) {
            if (!typingUsersGlobal.some((u) => u.user_id === payload.user_id)) {
              typingUsersGlobal.push(payload);
              notifySubscribers();
            }
          } else {
            typingUsersGlobal = typingUsersGlobal.filter((u) => u.user_id !== payload.user_id);
            notifySubscribers();
          }
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED' && userRef.current) {
            await globalChannel.track({
              user_id: userRef.current.id,
              first_name: userRef.current.first_name,
              last_name: userRef.current.last_name,
              avatar_url: userRef.current.avatar_url,
              online_at: new Date().toISOString(),
            });
          }
        });
    }

    return () => {
      subscribers.delete(setState);
    };
  }, [currentUser?.id, groupId]);

  // Stable callback: currentUser o'zgarsa ham sendTyping havolasi qayta yaratilmaydi
  const sendTyping = useCallback(async () => {
    const user = userRef.current;
    if (!globalChannel || !user) return;

    if (!isTypingGlobal) {
      isTypingGlobal = true;
      try {
        await globalChannel.send({
          type: 'broadcast',
          event: 'typing',
          payload: {
            user_id: user.id,
            first_name: user.first_name,
            last_name: user.last_name,
            isTyping: true,
          },
        });
      } catch (err) {}
    }

    clearTimeout(typingTimer);
    typingTimer = setTimeout(async () => {
      isTypingGlobal = false;
      const currUser = userRef.current;
      if (!currUser) return;
      try {
        await globalChannel?.send({
          type: 'broadcast',
          event: 'typing',
          payload: {
            user_id: currUser.id,
            first_name: currUser.first_name,
            last_name: currUser.last_name,
            isTyping: false,
          },
        });
      } catch (err) {}
    }, TYPING_TIMEOUT_MS);
  }, []);

  const stopTyping = useCallback(async () => {
    const user = userRef.current;
    if (!globalChannel || !user || !isTypingGlobal) return;

    clearTimeout(typingTimer);
    isTypingGlobal = false;

    try {
      await globalChannel.send({
        type: 'broadcast',
        event: 'typing',
        payload: {
          user_id: user.id,
          first_name: user.first_name,
          last_name: user.last_name,
          isTyping: false,
        },
      });
    } catch (err) {}
  }, []);

  const isUserOnline = useCallback(
    (userId) => !!state.onlineUsers[userId],
    [state.onlineUsers]
  );

  // Faqat onlineUsers o'zgargandagina qayta hisoblanadi
  const onlineCount = useMemo(
    () => Object.keys(state.onlineUsers).length,
    [state.onlineUsers]
  );

  // Faqat typingUsers o'zgargandagina matn formatlanadi
  const typingText = useMemo(() => {
    const tu = state.typingUsers;
    if (tu.length === 0) return null;
    if (tu.length === 1) return `${tu[0].first_name} yozmoqda...`;
    if (tu.length === 2) return `${tu[0].first_name} va ${tu[1].first_name} yozmoqda...`;
    return `${tu.length} kishi yozmoqda...`;
  }, [state.typingUsers]);

  // Hukdan qaytadigan ob'ekt havolasini qotirish
  return useMemo(
    () => ({
      onlineUsers: state.onlineUsers,
      onlineCount,
      typingUsers: state.typingUsers,
      typingText,
      isUserOnline,
      sendTyping,
      stopTyping,
    }),
    [
      state.onlineUsers,
      onlineCount,
      state.typingUsers,
      typingText,
      isUserOnline,
      sendTyping,
      stopTyping,
    ]
  );
};

export default usePresence;
