import React from 'react';
import { m } from 'framer-motion';
import { UserPlus, UserMinus, UserX, Image as ImageIcon, Type, FileText, PhoneCall, PhoneOff, ShieldPlus, ShieldMinus, Pin } from 'lucide-react';

const EVENT_ICONS = {
  member_joined: UserPlus,
  member_left: UserMinus,
  member_kicked: UserX,
  group_renamed: Type,
  group_photo_changed: ImageIcon,
  group_description_changed: FileText,
  call_started: PhoneCall,
  call_ended: PhoneOff,
  member_promoted: ShieldPlus,
  member_demoted: ShieldMinus,
  message_pinned: Pin,
};

/**
 * Guruhdagi voqealar (a'zo qo'shildi/chiqdi, guruh nomi/rasmi o'zgardi,
 * qo'ng'iroq boshlandi/tugadi) — Telegram'dagi kabi suhbat ichida markazda
 * ko'rinadigan neytral xabar sifatida chiqadi.
 */
const SystemMessage = ({ message }) => {
  const Icon = EVENT_ICONS[message.system_event_type] || Type;

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center justify-center py-1.5 my-1 w-full select-none clear-both"
    >
      <div className="flex items-center gap-1.5 bg-neutral-100 dark:bg-white/[0.06] text-neutral-500 dark:text-white/50 text-[11.5px] font-medium px-3 py-1.5 rounded-full max-w-[85%] text-center">
        <Icon size={12} className="shrink-0" />
        <span className="truncate">{message.content}</span>
      </div>
    </m.div>
  );
};

export default SystemMessage;
