// ==========================================
// 1. FAYL VA MEDIA SOZLAMALARI
// ==========================================

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const MAX_FILE_SIZE = {
  IMAGE: MAX_FILE_SIZE_BYTES,
  VIDEO: MAX_FILE_SIZE_BYTES,
  AUDIO: MAX_FILE_SIZE_BYTES,
  DOCUMENT: MAX_FILE_SIZE_BYTES,
  VOICE_NOTE: MAX_FILE_SIZE_BYTES,
  VIDEO_NOTE: MAX_FILE_SIZE_BYTES,
  APK: MAX_FILE_SIZE_BYTES,
  ANY: MAX_FILE_SIZE_BYTES,
};

// Ruxsat etilgan fayl formatlari (MIME types va kengaytmalar)
export const ALLOWED_FORMATS = {
  IMAGE: [
    'image/jpeg', 
    'image/png', 
    'image/gif', 
    'image/webp', 
    'image/heic', 
    'image/svg+xml', 
    'image/bmp', 
    'image/tiff'
  ],
  VIDEO: [
    'video/mp4', 
    'video/webm', 
    'video/quicktime', 
    'video/x-msvideo', // AVI
    'video/x-matroska', // MKV
    'video/3gpp', 
    'video/x-flv'
  ],
  AUDIO: [
    'audio/mpeg',     // MP3
    'audio/wav',      // WAV
    'audio/ogg',      // OGG
    'audio/m4a',      // M4A
    'audio/aac',      // AAC
    'audio/flac',     // FLAC
    'audio/x-ms-wma', // WMA
    'audio/opus',     // OPUS
    'audio/amr',      // AMR
    'audio/aiff',     // AIFF
    'audio/midi',     // MIDI
    'audio/*'         // Barcha turdagi audio formatlar uchun umumiy
  ],
  APK: [
    'application/vnd.android.package-archive'
  ],
  DOCUMENT: [
    'application/pdf', 
    'application/msword', 
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // DOCX
    'application/vnd.ms-excel', 
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // XLSX
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation', // PPTX
    'text/plain',
    'text/html',
    'text/css',
    'text/javascript',
    'application/json',
    'application/xml',
    'text/csv',
    'application/zip',
    'application/x-rar-compressed',
    'application/x-tar',
    'application/x-7z-compressed',
    'application/vnd.android.package-archive', // APK
    'application/octet-stream' // Barcha turdagi ikkilik fayllar uchun
  ]
};

// ==========================================
// 2. FOYDALANUVCHI ROLLARI VA RUXSATLARI
// ==========================================

export const USER_ROLES = {
  OWNER: 'owner',     // Guruh egasi (Hamma narsaga ruxsati bor)
  ADMIN: 'admin',     // Yordamchi (O'chirish, tahrirlash kabi huquqlari bor)
  USER: 'user',       // Oddiy sinfdosh
};

// ==========================================
// 3. XABAR TURLARI
// ==========================================

export const MESSAGE_TYPES = {
  TEXT: 'text',
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio',
  VOICE_NOTE: 'voice_note', // Ovozli xabar
  VIDEO_NOTE: 'video_note', // Yumaloq videoxabar
  FILE: 'file',
  APK: 'apk',
  LINK: 'link',
  POLL: 'poll',
  LOCATION: 'location',
  STICKER: 'sticker',
  GIF: 'gif',
  SYSTEM: 'system',
};

// ==========================================
// 4. EMOJI REAKSIYALARI
// ==========================================
// Foydalanuvchilar xabarlarga bosa oladigan reaksiyalar ro'yxati
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👏'];

// ==========================================
// 5. THEME (MAVZU) SOZLAMALARI
// ==========================================
export const THEMES = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system'
};