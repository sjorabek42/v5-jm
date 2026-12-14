import React from 'react';
import { m } from 'framer-motion';

/**
 * Eslatma: haqiqiy sticker-rasm to'plami (Telegram kabi) tashqi fayllar
 * yoki bir zichlikdagi sprite-to'plamni talab qiladi. Hozircha katta
 * hajmdagi emoji "stiker" sifatida ishlatiladi — bu hech qanday tashqi
 * fayl yoki API kalitisiz darhol ishlaydi. Keyinchalik public/stickers/
 * papkasiga haqiqiy PNG/WEBP sticker fayllari qo'shilsa, shu komponent
 * message.sticker_id orqali ularni ham ko'rsatishga moslashtirilishi mumkin.
 */
const StickerBubble = (props) => {
  const { message, isOwn } = props;

  return (
    <div className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
      <m.div
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 15 }}
        className="text-[86px] leading-none px-2 py-1 select-none"
        style={{ WebkitUserSelect: 'none', userSelect: 'none' }}
      >
        {message.sticker_id || message.content || '🙂'}
      </m.div>
    </div>
  );
};

export default StickerBubble;
