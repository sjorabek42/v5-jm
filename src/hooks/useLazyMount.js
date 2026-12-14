import { useState, useEffect } from 'react';

/**
 * Ko'p og'ir modal/sheet komponentlari (masalan EmojiStickerPicker,
 * AttachmentSheet, GroupSidebar) doim mount qilingan holda turadi va faqat
 * `isOpen` prop orqali ko'rinish/yopilish animatsiyasini o'zi boshqaradi —
 * shu sababli ota komponent ularni shartli ravishda mount qila olmaydi
 * (aks holda yopilish animatsiyasi ishlamay qoladi).
 *
 * Bu hook: React.lazy() bilan birga ishlatilganda, komponentning KOD
 * BO'LAGINI faqat BIRINCHI marta ochilgandan keyin yuklaydi (asosiy chat
 * bundle'ini yengil saqlaydi), lekin shundan keyin har doim mount holatida
 * qoldiradi — yopilish animatsiyasi hech qachon buzilmaydi.
 */
export function useLazyMount(isOpen) {
  const [everOpened, setEverOpened] = useState(false);
  useEffect(() => {
    if (isOpen) setEverOpened(true);
  }, [isOpen]);
  return everOpened;
}

export default useLazyMount;
