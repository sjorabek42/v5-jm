import { useMemo, useCallback } from 'react';
import { useSelector } from 'react-redux';
import {
  selectMembership,
  selectIsOwner,
  selectIsAdmin,
  selectUserRole,
} from '../redux/authSlice';

// Har bir renderda ob'ekt qayta yaratilishining oldini olish uchun hukdan tashqarida e'lon qilinadi
const HIERARCHY = { owner: 3, admin: 2, user: 1 };

export const usePermissions = (groupSettings = null) => {
  const membership = useSelector(selectMembership);
  const isOwner = useSelector(selectIsOwner);
  const isAdmin = useSelector(selectIsAdmin);
  const role = useSelector(selectUserRole);

  const isHigherThan = useCallback(
    (otherRole) => (HIERARCHY[role] ?? 0) > (HIERARCHY[otherRole] ?? 0),
    [role]
  );

  return useMemo(() => {
    if (!membership) {
      return {
        role: null,
        isOwner: false,
        isAdmin: false,

        canSendMessages: false,
        canSendMedia: false,
        canSendAudio: false,
        canSendVideo: false,
        canSendVoiceNotes: false,
        canSendVideoNotes: false,
        canReact: false,
        canSeeViewers: false,

        canDeleteOthersMessages: false,
        canEditGroupInfo: false,
        canManageSettings: false,
        canBlockUsers: false,
        canPinMessages: false,
        canDeleteMessage: () => false,
        isHigherThan: () => false,
      };
    }

    const isPrivileged = isOwner || isAdmin;

    const globalAllowMessages = groupSettings ? groupSettings.allow_messages : true;
    const globalAllowFiles = groupSettings ? groupSettings.allow_files : true;
    const globalAllowAudio = groupSettings ? groupSettings.allow_audio : true;
    const globalAllowVideo = groupSettings ? groupSettings.allow_video : true;
    const globalAllowVoice = groupSettings ? groupSettings.allow_voice_notes : true;
    const globalAllowVideoNote = groupSettings ? groupSettings.allow_video_notes : true;
    const globalAllowReactions = groupSettings ? groupSettings.allow_reactions : true;
    const globalAllowPinning = groupSettings ? groupSettings.allow_pinning !== false : true;

    const canDeleteOthersMessages = !!membership.can_delete_others_messages;

    return {
      role,
      isOwner,
      isAdmin,

      canSendMessages: isPrivileged
        ? !!membership.can_send_messages
        : globalAllowMessages && !!membership.can_send_messages,

      canSendMedia: isPrivileged
        ? !!membership.can_send_media
        : globalAllowFiles && !!membership.can_send_media,

      canSendAudio: isPrivileged
        ? !!membership.can_send_media
        : globalAllowAudio && !!membership.can_send_media,

      canSendVideo: isPrivileged
        ? !!membership.can_send_media
        : globalAllowVideo && !!membership.can_send_media,

      canSendVoiceNotes: isPrivileged
        ? !!membership.can_send_voice_video_notes
        : globalAllowVoice && !!membership.can_send_voice_video_notes,

      canSendVideoNotes: isPrivileged
        ? !!membership.can_send_voice_video_notes
        : globalAllowVideoNote && !!membership.can_send_voice_video_notes,

      canReact: isPrivileged
        ? !!membership.can_react
        : globalAllowReactions && !!membership.can_react,

      canSeeViewers: !!membership.can_see_viewers,

      canDeleteOthersMessages,
      canEditGroupInfo: !!membership.can_edit_group_info,
      canManageSettings: !!membership.can_manage_group_settings,
      canBlockUsers: !!membership.can_block_users,
      canPinMessages: isPrivileged && globalAllowPinning,

      canDeleteMessage: (messageUserId, currentUserId) => {
        if (messageUserId === currentUserId) return true;
        return canDeleteOthersMessages;
      },
      isHigherThan,
    };
  }, [membership, isOwner, isAdmin, role, groupSettings, isHigherThan]);
};

export default usePermissions;
