/**
 * Berilgan ID'dagi xabarga skroll qilib, bir zumga yoritib ko'rsatadi.
 * MessageList (javob bosilganda), PinnedMessageBar va MiniPlayerBar
 * kabi turli joylardan bir xil tarzda chaqiriladi.
 *
 * Eslatma: MessageList endi virtualizatsiyalangan (@tanstack/react-virtual) —
 * ya'ni ekrandan yiroq xabarlar DOM'da UMUMAN mavjud bo'lmasligi mumkin.
 * Agar element topilmasa, MessageList'ga "meni virtualizer orqali ko'rinadigan
 * joyga olib kel" deb signal beramiz (u buni scrollToIndex bilan bajaradi),
 * shundan keyin bu funksiya yana chaqirilib, yakuniy markazlashtirish +
 * yorqin ta'kidlash (flash) effektini bajaradi.
 */
export const scrollToMessageById = (msgId) => {
  if (!msgId) return;
  const element = document.getElementById(`msg-${msgId}`);
  if (!element) {
    window.dispatchEvent(new CustomEvent('jora-scroll-to-message', { detail: { msgId } }));
    return;
  }

  element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  element.classList.add('bg-[var(--accent)]/20', 'scale-[1.02]', 'rounded-2xl', 'transition-all', 'duration-300', 'z-50', 'relative');
  setTimeout(() => {
    element.classList.remove('bg-[var(--accent)]/20', 'scale-[1.02]');
    setTimeout(() => element.classList.remove('transition-all', 'duration-300', 'z-50', 'relative', 'rounded-2xl'), 300);
  }, 1200);
};

export default scrollToMessageById;
