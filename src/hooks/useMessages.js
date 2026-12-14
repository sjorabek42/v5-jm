import { useEffect, useCallback, useRef, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { supabase } from '../config/supabaseClient';
import { fetchLinkMetadata, getFirstUrl } from '../utils/linkParser';
import {
  setMessages,
  addMessage,
  updateMessage,
  deleteMessage,
  prependMessages,
  updateMessageReactions,
  setLoading,
  setLoadingMore,
  setHasMoreMessages,
  setError,
  setShouldScrollToBottom,
  clearReplyTo,
  clearEditingMessage,
  selectMessages,
  selectReplyTo,
  selectEditingMessage,
  selectHasMoreMessages,
  selectIsLoadingMore,
} from '../redux/chatSlice';
import { selectUser } from '../redux/authSlice';

const PAGE_SIZE = 40;
const messagesCache = new Map();

const MESSAGE_QUERY = `
  *,
  profiles:user_id (*),
  reply_message:reply_to_id (
    id, content, message_type, file_name,
    profiles:user_id ( first_name, last_name )
  ),
  reactions:message_reactions (
    reaction, user_id,
    profiles:user_id ( first_name, last_name, avatar_url )
  ),
  reads:message_reads (
    user_id, read_at,
    profiles:user_id ( first_name, last_name, avatar_url )
  )
`;

export const useMessages = (groupId) => {
  const dispatch = useDispatch();

  const messages = useSelector(selectMessages);
  const replyTo = useSelector(selectReplyTo);
  const editingMessage = useSelector(selectEditingMessage);
  const hasMoreMessages = useSelector(selectHasMoreMessages);
  const isLoadingMore = useSelector(selectIsLoadingMore);
  const currentUser = useSelector(selectUser);

  const channelRef = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const isMountedRef = useRef(true);
  const pendingReactionRef = useRef(new Set());
  const readMessagesSetRef = useRef(new Set());

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchMessages = useCallback(async () => {
    if (!groupId) return;
    try {
      if (!messagesCache.has(groupId)) {
        dispatch(setLoading(true));
      }
      const { data, error } = await supabase
        .from('messages')
        .select(MESSAGE_QUERY)
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (error) throw error;

      if (isMountedRef.current) {
        const ordered = (data || []).reverse();
        messagesCache.set(groupId, ordered);
        dispatch(setMessages(ordered));
        dispatch(setHasMoreMessages((data || []).length === PAGE_SIZE));
      }
    } catch (err) {
      if (isMountedRef.current) {
        dispatch(setError(err.message));
      }
    }
  }, [dispatch, groupId]);

  const fetchMoreMessages = useCallback(async () => {
    if (isLoadingMore || !hasMoreMessages || messages.length === 0 || !groupId) return;
    try {
      dispatch(setLoadingMore(true));
      const oldestMessage = messages[0];

      const { data, error } = await supabase
        .from('messages')
        .select(MESSAGE_QUERY)
        .eq('group_id', groupId)
        .lt('created_at', oldestMessage.created_at)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (error) throw error;

      if (isMountedRef.current) {
        dispatch(prependMessages((data || []).reverse()));
        dispatch(setHasMoreMessages((data || []).length === PAGE_SIZE));
      }
    } catch (err) {
      if (isMountedRef.current) {
        dispatch(setError(err.message));
        dispatch(setLoadingMore(false));
      }
    }
  }, [dispatch, messages, isLoadingMore, hasMoreMessages, groupId]);

  const sendMessage = useCallback(async ({ content, file, user_id, messageType, extra = {}, onUploadProgress }) => {
    if (!currentUser || !groupId) return { success: false };

    try {
      let fileData = {};
      let finalType = messageType || 'text';
      let linkMetadata = null;

      if (file) {
        const fileExt = file.name?.split('.').pop() || 'bin';
        const filePath = `messages/${groupId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

        const { uploadFileWithProgress } = await import('../utils/uploadWithProgress');
        await uploadFileWithProgress(filePath, file, onUploadProgress);

        const { data: urlData } = supabase.storage.from('media').getPublicUrl(filePath);

        fileData = {
          file_url: urlData.publicUrl,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type,
        };
      }

      if (finalType === 'text' && content) {
        const firstUrl = getFirstUrl(content);
        if (firstUrl) {
          finalType = 'link';
          linkMetadata = await fetchLinkMetadata(firstUrl);
        }
      }

      const { data, error } = await supabase
        .from('messages')
        .insert({
          group_id: groupId,
          user_id: user_id || currentUser.id,
          content: content || null,
          message_type: finalType,
          reply_to_id: replyTo?.id || null,
          link_metadata: linkMetadata,
          ...fileData,
          ...extra,
        })
        .select(MESSAGE_QUERY)
        .single();

      if (error) throw error;

      if (isMountedRef.current) {
        dispatch(clearReplyTo());
        dispatch(setShouldScrollToBottom(true));
      }

      return { success: true, message: data };
    } catch (err) {
      if (isMountedRef.current) {
        dispatch(setError(err.message));
      }
      return { success: false, error: err.message };
    }
  }, [dispatch, currentUser, replyTo, groupId]);

  // OPTIMISTIC EDIT - UI darhol yangilanadi
  const editMessage = useCallback(async (messageId, newContent) => {
    const originalMsg = messagesRef.current.find((m) => m.id === messageId);
    dispatch(updateMessage({ id: messageId, content: newContent, is_edited: true }));
    dispatch(clearEditingMessage());

    try {
      const { error } = await supabase
        .from('messages')
        .update({ content: newContent, is_edited: true })
        .eq('id', messageId)
        .eq('user_id', currentUser.id);

      if (error) throw error;
      return { success: true };
    } catch (err) {
      if (originalMsg) dispatch(updateMessage(originalMsg));
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    }
  }, [dispatch, currentUser]);

  // OPTIMISTIC DELETE - UI darhol yangilanadi
  const deleteMessageById = useCallback(async (messageId) => {
    const originalMsg = messagesRef.current.find((m) => m.id === messageId);
    dispatch(deleteMessage({ id: messageId, is_deleted_for_all: true, deleted_by: currentUser.id }));

    try {
      const { error } = await supabase
        .from('messages')
        .update({
          is_deleted_for_all: true,
          deleted_by: currentUser.id,
          deleted_at: new Date().toISOString(),
        })
        .eq('id', messageId);

      if (error) throw error;
      return { success: true };
    } catch (err) {
      if (originalMsg) dispatch(updateMessage(originalMsg));
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    }
  }, [dispatch, currentUser]);

  // OPTIMISTIC PIN - UI darhol yangilanadi
  const togglePinMessage = useCallback(async (messageId, shouldPin) => {
    const originalMsg = messagesRef.current.find((m) => m.id === messageId);
    dispatch(updateMessage({
      id: messageId,
      is_pinned: shouldPin,
      pinned_by: shouldPin ? currentUser.id : null,
      pinned_at: shouldPin ? new Date().toISOString() : null,
    }));

    try {
      const { error } = await supabase
        .from('messages')
        .update({
          is_pinned: shouldPin,
          pinned_by: shouldPin ? currentUser.id : null,
          pinned_at: shouldPin ? new Date().toISOString() : null,
        })
        .eq('id', messageId);

      if (error) throw error;
      return { success: true };
    } catch (err) {
      if (originalMsg) dispatch(updateMessage(originalMsg));
      dispatch(setError(err.message));
      return { success: false, error: err.message };
    }
  }, [dispatch, currentUser]);

  // DEDUPLICATED READ - Bitta xabar uchun qayta-qayta tarmoq so'rovi yuborilmaydi
  const markAsRead = useCallback(async (messageId) => {
    if (!currentUser?.id || readMessagesSetRef.current.has(messageId)) return;
    readMessagesSetRef.current.add(messageId);

    try {
      await supabase.from('message_reads').upsert(
        { message_id: messageId, user_id: currentUser.id, read_at: new Date().toISOString() },
        { onConflict: 'message_id,user_id' }
      );
    } catch (error) {
      readMessagesSetRef.current.delete(messageId);
      console.error("O'qildi qilishda xato:", error);
    }
  }, [currentUser]);

  const toggleReaction = useCallback(async (messageId, reaction) => {
    if (!currentUser) return;
    if (pendingReactionRef.current.has(messageId)) return;
    pendingReactionRef.current.add(messageId);

    const msg = messagesRef.current.find((m) => m.id === messageId);
    if (msg) {
      const others = (msg.reactions || []).filter((r) => r.user_id !== currentUser.id);
      const mine = (msg.reactions || []).find((r) => r.user_id === currentUser.id);
      const optimistic = (mine && mine.reaction === reaction)
        ? others
        : [...others, {
            reaction,
            user_id: currentUser.id,
            profiles: { first_name: currentUser.first_name, last_name: currentUser.last_name, avatar_url: currentUser.avatar_url },
          }];
      dispatch(updateMessageReactions({ messageId, reactions: optimistic }));
    }

    try {
      const { error } = await supabase.rpc('toggle_message_reaction', {
        p_message_id: messageId,
        p_reaction: reaction,
      });
      if (error) throw error;
    } catch (err) {
      console.error('Reaksiya xatosi:', err);
      if (err.message?.includes('function') || err.code === '42883') {
        const { data: existing } = await supabase
          .from('message_reactions')
          .select('reaction')
          .eq('message_id', messageId)
          .eq('user_id', currentUser.id)
          .maybeSingle();

        if (existing?.reaction === reaction) {
          await supabase.from('message_reactions').delete().eq('message_id', messageId).eq('user_id', currentUser.id);
        } else if (existing) {
          await supabase.from('message_reactions').update({ reaction }).eq('message_id', messageId).eq('user_id', currentUser.id);
        } else {
          await supabase.from('message_reactions').insert({ message_id: messageId, user_id: currentUser.id, reaction });
        }
      }
    } finally {
      pendingReactionRef.current.delete(messageId);
    }
  }, [currentUser, dispatch]);

  useEffect(() => {
    if (!groupId) {
      dispatch(setMessages([]));
      return undefined;
    }
    readMessagesSetRef.current.clear();
    dispatch(setMessages(messagesCache.get(groupId) || []));
    fetchMessages();

    const channel = supabase
      .channel(`group-chat-${groupId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        async (payload) => {
          const { data } = await supabase.from('messages').select(MESSAGE_QUERY).eq('id', payload.new.id).single();
          if (data && isMountedRef.current) dispatch(addMessage(data));
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `group_id=eq.${groupId}` },
        async (payload) => {
          if (!isMountedRef.current) return;
          if (payload.new.is_deleted_for_all) {
            dispatch(deleteMessage(payload.new));
          } else {
            const { data } = await supabase.from('messages').select(MESSAGE_QUERY).eq('id', payload.new.id).single();
            if (data && isMountedRef.current) dispatch(updateMessage(data));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_reactions' },
        async (payload) => {
          const messageId = payload.new?.message_id || payload.old?.message_id;
          if (!messageId || !isMountedRef.current) return;
          if (!messagesRef.current.some((m) => m.id === messageId)) return;

          const { data } = await supabase
            .from('message_reactions')
            .select('reaction, user_id, profiles:user_id(first_name, last_name, avatar_url)')
            .eq('message_id', messageId);

          if (isMountedRef.current) {
            dispatch(updateMessageReactions({ messageId, reactions: data || [] }));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reads' },
        async (payload) => {
          const messageId = payload.new.message_id;
          if (!messageId || !isMountedRef.current) return;
          if (!messagesRef.current.some((m) => m.id === messageId)) return;

          const { data } = await supabase
            .from('message_reads')
            .select('user_id, read_at, profiles:user_id(first_name, last_name, avatar_url)')
            .eq('message_id', messageId);

          if (isMountedRef.current) {
            dispatch(updateMessage({ id: messageId, reads: data || [] }));
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'message_reads' },
        async (payload) => {
          const messageId = payload.new.message_id;
          if (!messageId || !isMountedRef.current) return;
          if (!messagesRef.current.some((m) => m.id === messageId)) return;

          const { data } = await supabase
            .from('message_reads')
            .select('user_id, read_at, profiles:user_id(first_name, last_name, avatar_url)')
            .eq('message_id', messageId);

          if (isMountedRef.current) {
            dispatch(updateMessage({ id: messageId, reads: data || [] }));
          }
        }
      )
      .subscribe();

    channelRef.current = channel;

    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [dispatch, fetchMessages, groupId]);

  return useMemo(
    () => ({
      messages,
      replyTo,
      editingMessage,
      hasMoreMessages,
      isLoadingMore,

      fetchMoreMessages,
      sendMessage,
      editMessage,
      deleteMessage: deleteMessageById,
      markAsRead,
      toggleReaction,
      togglePinMessage,
    }),
    [
      messages,
      replyTo,
      editingMessage,
      hasMoreMessages,
      isLoadingMore,
      fetchMoreMessages,
      sendMessage,
      editMessage,
      deleteMessageById,
      markAsRead,
      toggleReaction,
      togglePinMessage,
    ]
  );
};

export default useMessages;
