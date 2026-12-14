import React, { useState } from 'react';
import { m } from 'framer-motion';
import { Gamepad2, Play } from 'lucide-react';
import GamesModal from '../../games/GamesModal';
import { triggerHaptic } from '../../../utils/notificationManager';
import { useTranslation } from '../../../i18n';

/**
 * Dedicated Game Invite Bubble (message_type === 'game_invite')
 * Displayed in the center of group chats so any member can join the X-O match.
 */
const GameInviteBubble = ({ message }) => {
  const { t } = useTranslation();
  const [openGame, setOpenGame] = useState(false);

  const senderName = message?.profiles
    ? `${message.profiles.first_name || ''} ${message.profiles.last_name || ''}`.trim() ||
      message.profiles.username ||
      'User'
    : 'User';

  return (
    <div className="w-full flex justify-center my-2 px-4">
      <m.div
        initial={{ opacity: 0, scale: 0.94, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-w-xs w-full rounded-[22px] glass-liquid-card border border-[var(--accent)]/25 px-4 py-3 flex items-center justify-between gap-3 shadow-sm"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
            <Gamepad2 size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-[12.5px] font-bold text-neutral-900 dark:text-white truncate">
              {senderName}
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-white/60 truncate">
              X-O · {message?.content || 'Taklif'}
            </p>
          </div>
        </div>

        <m.button
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            triggerHaptic('light');
            setOpenGame(true);
          }}
          className="px-3 py-1.5 rounded-full bg-[var(--accent)] text-white text-xs font-semibold flex items-center gap-1 shrink-0 shadow-md shadow-[var(--accent)]/25"
        >
          <Play size={12} fill="currentColor" />
          <span>X-O</span>
        </m.button>
      </m.div>

      <GamesModal
        isOpen={openGame}
        onClose={() => setOpenGame(false)}
        groupId={message?.group_id}
        initialGame="tictactoe"
      />
    </div>
  );
};

export default GameInviteBubble;
