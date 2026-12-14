import toast from 'react-hot-toast';

// ==========================================
// HAPTIC FEEDBACK (mobil vibratsiya)
// ==========================================
export const triggerHaptic = (type = 'light') => {
  try {
    if (localStorage.getItem('app_notif_vibrate') === 'false') return;
  } catch { /* ignore */ }
  if (!navigator.vibrate) return;
  const patterns = {
    light: 10,
    medium: 18,
    heavy: 28,
    success: [10, 40, 10],
    error: [25, 60, 25, 60, 25],
  };
  try {
    navigator.vibrate(patterns[type] ?? 10);
  } catch {
    /* ba'zi brauzerlarda ishlamasligi mumkin */
  }
};

// ==========================================
// OVOZ EFFEKTLARI (jo'natish / qabul qilish)
// ==========================================
const soundCache = {};
const missingSounds = new Set();

const playFile = (name, volume) => {
  try {
    if (!soundCache[name]) {
      soundCache[name] = new Audio(`/sounds/${name}.mp3`);
    }
    const audio = soundCache[name].cloneNode();
    audio.volume = volume;
    audio.play().catch(() => {
      missingSounds.add(name);
    });
  } catch {
    missingSounds.add(name);
  }
};

// public/sounds/ ichida fayl topilmasa (masalan send.mp3 hali qo'shilmagan
// bo'lsa), Web Audio API orqali qisqa "chiq" ohangi sintez qilamiz — hech
// qanday tashqi faylga muhtoj emas, va siz keyinroq public/sounds/send.mp3
// qo'yib qo'ysangiz, avtomatik o'sha haqiqiy fayl ishlatila boshlaydi.
let audioCtx = null;
const synthTone = (freqStart, freqEnd, durationMs, volume = 0.25) => {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, audioCtx.currentTime + durationMs / 1000);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + durationMs / 1000);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + durationMs / 1000);
  } catch {
    /* Web Audio qo'llab-quvvatlanmasa jim o'tamiz */
  }
};

export const playSendSound = () => {
  try {
    if (localStorage.getItem('app_notif_sound') === 'false') return;
  } catch { /* ignore */ }
  if (missingSounds.has('send')) {
    synthTone(700, 1000, 90, 0.18);
    return;
  }
  playFile('send', 0.4);
};

export const playReceiveSound = () => {
  try {
    if (localStorage.getItem('app_notif_sound') === 'false') return;
  } catch { /* ignore */ }
  if (missingSounds.has('receive')) {
    synthTone(500, 350, 110, 0.2);
    return;
  }
  playFile('receive', 0.45);
};

// ==========================================
// TOAST (DynamicIslandToaster orqali chiqadi)
// ==========================================
export const showToast = (message, type = 'success', options = {}) => {
  const common = { duration: options.duration ?? (type === 'error' ? 3500 : 2200), ...options };
  if (type === 'success') {
    triggerHaptic('success');
    return toast.success(message, common);
  }
  if (type === 'error') {
    triggerHaptic('error');
    return toast.error(message, common);
  }
  if (type === 'loading') return toast.loading(message, common);
  return toast(message, common);
};

// ==========================================
// FAYL HAJMINI O'QILADIGAN FORMATGA O'GIRISH
// ==========================================
export const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/**
 * Fayl yuklash/yuborish progressi uchun.
 * start() -> update(loaded, total) -> success() / error()
 */
export const createUploadProgress = (filename) => {
  const toastId = `upload-${Date.now()}`;
  return {
    id: toastId,
    start: () => {
      toast.loading(`${filename} — 0%`, { id: toastId });
    },
    update: (loaded, total) => {
      const percent = total ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      toast.loading(
        `${filename} — ${percent}% (${formatBytes(loaded)} / ${formatBytes(total)})`,
        { id: toastId }
      );
    },
    success: () => {
      triggerHaptic('success');
      toast.success(`${filename} jo'natildi`, { id: toastId, duration: 1800 });
    },
    error: (err) => {
      triggerHaptic('error');
      toast.error(`${filename} jo'natilmadi${err ? ': ' + err : ''}`, { id: toastId, duration: 3000 });
    },
    cancel: () => {
      toast.dismiss(toastId);
    },
  };
};

export default {
  triggerHaptic,
  playSendSound,
  playReceiveSound,
  showToast,
  formatBytes,
  createUploadProgress,
};
