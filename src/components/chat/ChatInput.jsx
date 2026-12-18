import React, { useState, useRef, useEffect, memo, useMemo, useCallback, lazy, Suspense } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Send, Mic, Video, X, Smile, Paperclip, Ban, Check, Lock, UserPlus, Unlock,
  Sparkles, Languages, Wand2, Maximize2, Minimize2, Loader2, RotateCcw, Copy
} from 'lucide-react';

import {
  selectReplyTo,
  selectEditingMessage,
  clearReplyTo,
  clearEditingMessage
} from '../../redux/chatSlice';
import { selectUser } from '../../redux/authSlice';
import { formatDuration } from '../../utils/formatters';
import { showToast, formatBytes, triggerHaptic, createUploadProgress, playSendSound } from '../../utils/notificationManager';
import { MAX_FILE_SIZE_BYTES, ALLOWED_FORMATS } from '../../config/constants';
import { useLazyMount } from '../../hooks/useLazyMount';
import { applyLiquidGlass } from '../../utils/liquidGlass';
import { supabase } from '../../config/supabaseClient';
import { useTranslation } from '../../i18n';

const EmojiStickerPicker = lazy(() => import('./EmojiStickerPicker'));
const AttachmentSheet = lazy(() => import('./AttachmentSheet'));
const LocationShareModal = lazy(() => import('./LocationShareModal'));
const PollCreateModal = lazy(() => import('./PollCreateModal'));

// ===========================================================================
// LIQUID GLASS KONFIGURATSIYALARI VA WRAPPER (ChatHeader bilan bir xil)
// ===========================================================================

const INPUT_PILL_CONFIG = {
  glassThickness: 82,
  bezelWidth: 24,
  ior: 1.58,
  scaleRatio: 1.24,
  blur: 0,
  saturate: 1.44,
  chromatic: true,
  dispersion: 0.16,
  specularOpacity: 0.92,
  balancedSpecular: false,
};

const INPUT_CIRCLE_CONFIG = {
  glassThickness: 54,
  bezelWidth: 18,
  ior: 1.6,
  scaleRatio: 1.22,
  blur: 0,
  saturate: 1.45,
  chromatic: true,
  dispersion: 0.18,
  specularOpacity: 0.95,
  balancedSpecular: true,
};

const INPUT_CARD_CONFIG = {
  glassThickness: 72,
  bezelWidth: 22,
  ior: 1.56,
  scaleRatio: 1.2,
  blur: 0,
  saturate: 1.38,
  chromatic: true,
  dispersion: 0.14,
  specularOpacity: 0.88,
  balancedSpecular: false,
};

const springTransition = {
  type: 'spring',
  stiffness: 420,
  damping: 30,
};

const LiquidCapsule = ({
  as: Component = 'div',
  config = INPUT_PILL_CONFIG,
  radius = 999,
  className = '',
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  children,
  ...props
}) => {
  const hostRef = useRef(null);
  const glowRef = useRef(null);
  const rectRef = useRef({ left: 0, top: 0, scaleX: 1, scaleY: 1 });
  const rafRef = useRef(null);
  const ptRef = useRef(null);

  useEffect(() => {
    const inst = applyLiquidGlass(hostRef.current, config);
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      inst?.destroy();
    };
  }, [config]);

  const handlePointerEnter = useCallback((e) => {
    onPointerEnter?.(e);
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      scaleX: rect.width > 0 ? el.clientWidth / rect.width : 1,
      scaleY: rect.height > 0 ? el.clientHeight / rect.height : 1,
    };
  }, [onPointerEnter]);

  const handlePointerMove = useCallback((e) => {
    onPointerMove?.(e);
    ptRef.current = { x: e.clientX, y: e.clientY };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const pt = ptRef.current;
        const glow = glowRef.current;
        if (!pt || !glow) return;
        const { left, top, scaleX, scaleY } = rectRef.current;
        const lx = (pt.x - left) * scaleX;
        const ly = (pt.y - top) * scaleY;
        glow.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
        glow.style.opacity = '1';
      });
    }
  }, [onPointerMove]);

  const handlePointerLeave = useCallback((e) => {
    onPointerLeave?.(e);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    ptRef.current = null;
    if (glowRef.current) glowRef.current.style.opacity = '0';
  }, [onPointerLeave]);

  return (
    <Component
      {...props}
      ref={hostRef}
      data-radius={radius}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lg-chat-capsule pointer-events-auto ${className}`}
    >
      <span className="lg-chat-glow-clip" aria-hidden="true">
        <span ref={glowRef} className="lg-chat-glow" />
      </span>
      <span className="lg-chat-tint" aria-hidden="true" />
      {children}
    </Component>
  );
};

// ===========================================================================
// JORA BRIDGE (FLUTTER NATIVE <-> BROWSER GİBRID QATLAMI)
// ===========================================================================

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  aac: 'audio/aac',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  zip: 'application/zip',
};

const inferMimeType = (fileName = '', explicitMime = '') => {
  if (explicitMime && explicitMime.includes('/')) return explicitMime;
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  return MIME_BY_EXT[ext] || 'application/octet-stream';
};

const base64ToFile = (base64Data, fileName = 'file.bin', mimeType = '') => {
  const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const byteCharacters = atob(cleanBase64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const resolvedMime = inferMimeType(fileName, mimeType);
  const blob = new Blob([new Uint8Array(byteNumbers)], { type: resolvedMime });
  return new File([blob], fileName, { type: resolvedMime, lastModified: Date.now() });
};

const initJoraBridge = () => {
  if (typeof window === 'undefined') return null;
  if (window.JoraNative) return window.JoraNative;

  const pendingRequests = new Map();
  const eventListeners = new Set();

  const prevResponseHandler = window.__onJoraBridgeResponse;
  window.__onJoraBridgeResponse = (response) => {
    const { id, success, data, error } = response || {};
    const handler = pendingRequests.get(id);
    if (handler) {
      pendingRequests.delete(id);
      if (success) handler.resolve(data);
      else handler.reject(new Error(error || "Noma'lum bridge xatoligi"));
      return;
    }
    if (typeof prevResponseHandler === 'function') {
      prevResponseHandler(response);
    }
  };

  const prevEventHandler = window.__onJoraBridgeEvent;
  window.__onJoraBridgeEvent = (eventPayload) => {
    eventListeners.forEach((fn) => {
      try {
        fn(eventPayload);
      } catch (e) {
        console.error('JoraBridge event listener error:', e);
      }
    });
    if (typeof prevEventHandler === 'function') {
      prevEventHandler(eventPayload);
    }
  };

  const callNative = (action, payload = {}, timeoutMs = 20000) => {
    return new Promise((resolve, reject) => {
      if (!window.JoraBridge) {
        reject(new Error('JoraBridge mavjud emas'));
        return;
      }

      const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      pendingRequests.set(id, { resolve, reject });

      try {
        window.JoraBridge.postMessage(JSON.stringify({ id, action, payload }));
      } catch (err) {
        pendingRequests.delete(id);
        reject(err);
        return;
      }

      if (timeoutMs > 0) {
        setTimeout(() => {
          if (pendingRequests.has(id)) {
            pendingRequests.delete(id);
            reject(new Error(`So'rov vaqti tugadi: ${action}`));
          }
        }, timeoutMs);
      }
    });
  };

  const nativeApi = {
    isApp: () => Boolean(window.JoraBridge),
    call: callNative,
    onEvent: (listener) => {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    ping: () => callNative('PING', {}, 5000),
    showNotification: (title, body, data = null) =>
      callNative('SHOW_NOTIFICATION', { title, body, data }, 10000),
    getLocation: () => callNative('GET_LOCATION', {}, 15000),
    pickFile: (options = {}) => callNative('PICK_FILE', options, 0),
    saveFile: (fileName, base64) => callNative('SAVE_FILE', { fileName, base64 }, 30000),
    startVoiceRecording: () => callNative('START_VOICE_RECORDING', {}, 10000),
    startVideoRecording: () => callNative('START_VIDEO_RECORDING', {}, 10000),
    stopRecording: () => callNative('STOP_RECORDING', {}, 30000),
    cancelRecording: () => callNative('CANCEL_RECORDING', {}, 10000),
    vibrate: (pattern = 50) => {
      if (window.JoraBridge) {
        callNative('VIBRATE', { pattern }, 3000).catch(() => { });
      }
    },
  };

  if (window.JoraBridge && navigator.geolocation && !navigator.geolocation.__joraPatched) {
    const origGetCurrentPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (successCallback, errorCallback, options) => {
      if (!window.JoraBridge) {
        return origGetCurrentPosition(successCallback, errorCallback, options);
      }
      nativeApi
        .getLocation()
        .then((loc) => {
          successCallback?.({
            coords: {
              latitude: loc.latitude,
              longitude: loc.longitude,
              accuracy: loc.accuracy ?? 10,
              altitude: loc.altitude ?? null,
              altitudeAccuracy: null,
              heading: null,
              speed: loc.speed ?? null,
            },
            timestamp: loc.timestamp ? new Date(loc.timestamp).getTime() : Date.now(),
          });
        })
        .catch(() => {
          origGetCurrentPosition(successCallback, errorCallback, options);
        });
    };
    navigator.geolocation.__joraPatched = true;
  }

  window.JoraNative = nativeApi;
  return nativeApi;
};

const JoraNative = initJoraBridge();

const triggerSmartVibrate = (pattern) => {
  if (JoraNative?.isApp()) {
    JoraNative.vibrate(pattern);
  }
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate(pattern);
  }
};

// ===========================================================================
// GEMINI API VA YORDAMCHI FUNKSIYALAR
// ===========================================================================

const GEMINI_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY;
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

const JORAAI_SYSTEM_PROMPT = `Siz JoraAI deb nomlangan aqlli va yordamchi sun'iy intellekt assistentisiz. 
Foydalanuvchi bilan do'stona va samimiy muloqot qilasiz. O'zingizni har doim faqat va faqat JoraAI deb tanishtirasiz. 
Sizga yuborilgan barcha fayllar, rasmlar, audio, video, stiker va matnlarni tahlil qila olasiz.`;

const TRANSLATE_LANGUAGES = [
  { code: 'uz_latn', label: "O'zbek", promptName: "O'zbek tili (lotin yozuvi, zamonaviy va tabiiy imlo)" },
  { code: 'uz_cyrl', label: 'Ўзбек', promptName: "O'zbek tili (kirill yozuvi, to'g'ri imlo)" },
  { code: 'ru', label: 'Русский', promptName: 'Rus tili' },
  { code: 'en', label: 'English', promptName: 'Ingliz tili' },
  { code: 'tr', label: 'Türkçe', promptName: 'Turk tili' },
  { code: 'ar', label: 'العربية', promptName: 'Arab tili' },
  { code: 'kk', label: 'Қазақша', promptName: 'Qozoq tili' },
  { code: 'ko', label: '한국어', promptName: 'Koreys tili' },
  { code: 'de', label: 'Deutsch', promptName: 'Nemis tili' },
  { code: 'fr', label: 'Français', promptName: 'Fransuz tili' },
  { code: 'es', label: 'Español', promptName: 'Ispan tili' },
];

const FIX_MODES = [
  {
    id: 'strict',
    label: 'Aniq tuzatish',
    instruction: "Matnni O'SHA TILDA qoldiring (tarjima qilmang!). Barcha imlo xatolarini, grammatik xatolarni, noto'g'ri yozilgan so'zlarni, bosh/kichik harflarni, tutuq belgilarini (o', g') va barcha tinish belgilarini (nuqta, vergul, so'roq, undov, ikki nuqta, tire, qo'shtirnoq) qoidaga muvofiq aniq tuzating. Asl ma'no va ohangni saqlang.",
  },
  {
    id: 'formal',
    label: 'Rasmiy',
    instruction: "Matnni O'SHA TILDA qoldiring (tarjima qilmang!). Barcha imlo, grammatika va tinish belgilarini aniq tuzating hamda ohangni muloyim, rasmiy va hurmatli ko'rinishga keltiring (o'zbek tilida 'siz' shaklida).",
  },
  {
    id: 'friendly',
    label: 'Samimiy',
    instruction: "Matnni O'SHA TILDA qoldiring (tarjima qilmang!). Barcha imlo, grammatika va tinish belgilarini aniq tuzating hamda gaplarni ravon, tushunarli va samimiy ko'rinishga keltiring.",
  },
];

const getExpandedMaxHeight = () => {
  if (typeof window === 'undefined') return 360;
  return Math.max(220, Math.min(Math.round(window.innerHeight * 0.52), 420));
};

const fileToBase64 = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = (error) => reject(error);
  });
};

const fetchUrlToBase64 = async (url) => {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onload = () => resolve({ base64Data: reader.result.split(',')[1], mimeType: blob.type || 'image/png' });
      reader.onerror = (error) => reject(error);
    });
  } catch (e) {
    console.error("URL yuklashda xatolik:", e);
    return null;
  }
};

const sendContentToGemini = async ({ content, messageType, file, extra }) => {
  if (!GEMINI_API_KEY) {
    console.warn("Gemini API Key sozlanmagan!");
    return "JoraAI bilan bog'lanish uchun API Key o'rnatilmagan.";
  }

  try {
    const parts = [];

    if (content) parts.push({ text: content });

    if (file) {
      const base64Data = await fileToBase64(file);
      parts.push({
        inlineData: {
          mimeType: file.type || 'application/octet-stream',
          data: base64Data
        }
      });
    }

    if (extra?.sticker_url || extra?.gif_url) {
      const mediaUrl = extra.sticker_url || extra.gif_url;
      const mediaData = await fetchUrlToBase64(mediaUrl);
      if (mediaData) {
        parts.push({
          inlineData: {
            mimeType: mediaData.mimeType,
            data: mediaData.base64Data
          }
        });
      }
      parts.push({ text: `[Foydalanuvchi ${messageType.toUpperCase()} yubordi]` });
    }

    if (messageType === 'location' && extra?.location) {
      parts.push({
        text: `[Foydalanuvchi o'z joylashuvini yubordi: Lat ${extra.location.latitude}, Lng ${extra.location.longitude}]`
      });
    }

    if (parts.length === 0) parts.push({ text: "Salom" });

    const payload = {
      systemInstruction: { parts: [{ text: JORAAI_SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts }]
    };

    const response = await fetch(
      `${GEMINI_ENDPOINT}?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }
    );

    const data = await response.json();
    if (data.error) {
      console.error("Gemini API Error Response:", data.error);
      return "JoraAI javob bera olmadi. Qayta urinib ko'ring.";
    }

    return data?.candidates?.[0]?.content?.parts?.[0]?.text || "JoraAI sizni tushunmadi.";
  } catch (error) {
    console.error("Gemini API bilan ulanishda xatolik:", error);
    return "JoraAI tarmoq xatoligi sababli javob bera olmadi.";
  }
};

const runAiTextAction = async ({ mode, text, targetLangCode, fixModeId, signal }) => {
  if (!GEMINI_API_KEY) {
    throw new Error("Gemini API Key o'rnatilmagan.");
  }

  const rawText = (text || '').trim();
  if (!rawText) {
    throw new Error('Avval xabar matnini yozing.');
  }

  let systemText = '';
  let userPrompt = '';

  if (mode === 'translate') {
    const lang = TRANSLATE_LANGUAGES.find((l) => l.code === targetLangCode) || TRANSLATE_LANGUAGES[0];
    systemText =
      "Siz professional tarjimonsiz. Matnni berilgan tilga tabiiy, aniq va kontekstga mos tarjima qiling. " +
      "Qator tashlashlarini, emojilarni, @mention, #hashtag, URL havolalarni va raqamlarni o'zgartirmasdan saqlang. " +
      "Javobda FAQAT tarjima qilingan matnni qaytaring — hech qanday izoh, kirish so'zi, prefiks yoki qo'shimcha qo'shtirnoq qo'shmang.";
    userPrompt = `Quyidagi matnni "${lang.promptName}" tiliga tarjima qiling:\n\n${rawText}`;
  } else {
    const fixMode = FIX_MODES.find((fm) => fm.id === fixModeId) || FIX_MODES[0];
    systemText =
      "Siz professional muharrir va korrektorsiz. " +
      fixMode.instruction + " " +
      "Matnning qator tashlashlarini, emojilarini, @mention, #hashtag, URL havolalarini va raqamlarini o'zgartirmasdan saqlang. " +
      "Javobda FAQAT tuzatilgan matnning o'zini qaytaring — hech qanday izoh, tushuntirish, prefiks yoki qo'shimcha qo'shtirnoq qo'shmang.";
    userPrompt = rawText;
  }

  const response = await fetch(
    `${GEMINI_ENDPOINT}?key=${GEMINI_API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: mode === 'fix' ? 0.15 : 0.3,
        },
      }),
    }
  );

  const data = await response.json();
  if (!response.ok || data?.error) {
    console.error('Gemini Text Action Error:', data?.error || response.statusText);
    throw new Error("AI javob bera olmadi. Qayta urinib ko'ring.");
  }

  const result = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!result) {
    throw new Error("Matnni qayta ishlab bo'lmadi.");
  }
  return result;
};

// ===========================================================================
// GİBRID RECORDER (BRAUZERDA ASLICHA, FLUTTER ILOVADA NATIVE BRIDGE ORQALI)
// ===========================================================================

const useHybridRecorder = (browserRecorder, onNativeAutoFinish) => {
  const [nativeRecording, setNativeRecording] = useState(false);
  const [nativeDuration, setNativeDuration] = useState(0);
  const [nativeAudioLevel, setNativeAudioLevel] = useState(0);
  const nativeModeRef = useRef('voice');
  const timerRef = useRef(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    setNativeDuration(0);
    timerRef.current = setInterval(() => {
      setNativeDuration((prev) => prev + 1);
    }, 1000);
  }, [stopTimer]);

  useEffect(() => {
    if (!JoraNative) return;
    return JoraNative.onEvent((evt) => {
      if (!evt || !evt.event) return;
      if (evt.event === 'AUDIO_LEVEL') {
        setNativeAudioLevel(Number(evt.payload?.level) || 0);
      } else if (evt.event === 'RECORDING_FINISHED' && evt.payload?.base64) {
        stopTimer();
        setNativeRecording(false);
        setNativeAudioLevel(0);
        const p = evt.payload;
        const msgType = p.messageType || (nativeModeRef.current === 'video' ? 'video' : 'voice');
        const defaultName = msgType === 'video' ? `video_${Date.now()}.mp4` : `voice_${Date.now()}.m4a`;
        const file = base64ToFile(p.base64, p.fileName || defaultName, p.mimeType);
        onNativeAutoFinish?.({ file, messageType: msgType });
      } else if (evt.event === 'RECORDING_CANCELED') {
        stopTimer();
        setNativeRecording(false);
        setNativeAudioLevel(0);
      }
    });
  }, [stopTimer, onNativeAutoFinish]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  const startVoiceRecording = useCallback(async () => {
    if (JoraNative?.isApp()) {
      try {
        await JoraNative.startVoiceRecording();
        nativeModeRef.current = 'voice';
        setNativeRecording(true);
        startTimer();
        return;
      } catch (err) {
        console.warn('Native voice fallback to browser:', err?.message);
      }
    }
    return browserRecorder.startVoiceRecording();
  }, [browserRecorder, startTimer]);

  const startVideoRecording = useCallback(async () => {
    if (JoraNative?.isApp()) {
      try {
        await JoraNative.startVideoRecording();
        nativeModeRef.current = 'video';
        setNativeRecording(true);
        startTimer();
        return;
      } catch (err) {
        console.warn('Native video fallback to browser:', err?.message);
      }
    }
    return browserRecorder.startVideoRecording();
  }, [browserRecorder, startTimer]);

  const stopRecording = useCallback(async () => {
    if (nativeRecording && JoraNative?.isApp()) {
      stopTimer();
      setNativeRecording(false);
      setNativeAudioLevel(0);
      const res = await JoraNative.stopRecording();
      if (res && res.base64) {
        const msgType = res.messageType || (nativeModeRef.current === 'video' ? 'video' : 'voice');
        const defaultName = msgType === 'video' ? `video_${Date.now()}.mp4` : `voice_${Date.now()}.m4a`;
        const file = base64ToFile(res.base64, res.fileName || defaultName, res.mimeType);
        return { file, messageType: msgType };
      }
      return null;
    }
    return browserRecorder.stopRecording();
  }, [nativeRecording, browserRecorder, stopTimer]);

  const cancelRecording = useCallback(() => {
    if (nativeRecording && JoraNative?.isApp()) {
      stopTimer();
      setNativeRecording(false);
      setNativeAudioLevel(0);
      JoraNative.cancelRecording().catch(() => { });
      return;
    }
    return browserRecorder.cancelRecording();
  }, [nativeRecording, browserRecorder, stopTimer]);

  if (!JoraNative?.isApp()) {
    return browserRecorder;
  }

  return {
    isRecording: nativeRecording || browserRecorder.isRecording,
    duration: nativeRecording ? nativeDuration : browserRecorder.duration,
    audioLevel: nativeRecording ? nativeAudioLevel : browserRecorder.audioLevel,
    startVoiceRecording,
    startVideoRecording,
    stopRecording,
    cancelRecording,
  };
};

// ===========================================================================
// CRYSTAL LIQUID GLASS FLOATING CHAT INPUT
// ===========================================================================

const ChatInput = ({
  onSend,
  recorder,
  onTyping,
  groupSettings,
  groupId,
  chatType = 'private',
  isJoraAI = true,
  isBlocked = false,
  isBlockedByBuddy = false,
  isMember = true,
  onJoin,
  onUnblock,
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const replyTo = useSelector(selectReplyTo);
  const editingMessage = useSelector(selectEditingMessage);
  const currentUser = useSelector(selectUser);
  const membership = useSelector((state) => state.auth.membership);

  const [text, setText] = useState(() => {
    if (!groupId) return '';
    try {
      return localStorage.getItem(`chat_draft_${groupId}`) || '';
    } catch {
      return '';
    }
  });

  const [file, setFile] = useState(null);
  const [mediaMode, setMediaMode] = useState('voice');
  const [cancelOffset, setCancelOffset] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);

  // Kattalashtiriladigan input holatlari
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTallText, setIsTallText] = useState(false);
  const [viewportMaxHeight, setViewportMaxHeight] = useState(getExpandedMaxHeight);

  // AI yozish yordamchisi (Tarjima / Tuzatish) holatlari
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiMode, setAiMode] = useState('fix');
  const [aiTargetLang, setAiTargetLang] = useState('en');
  const [aiFixMode, setAiFixMode] = useState('strict');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiUndoText, setAiUndoText] = useState(null);

  const pickerEverOpened = useLazyMount(pickerOpen);
  const attachSheetEverOpened = useLazyMount(attachSheetOpen);
  const locationModalEverOpened = useLazyMount(locationModalOpen);
  const pollModalEverOpened = useLazyMount(pollModalOpen);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const pressTimer = useRef(null);
  const startX = useRef(0);
  const isProcessingRef = useRef(false);
  const prevGroupIdRef = useRef(groupId);
  const wasEditingRef = useRef(false);
  const aiAbortRef = useRef(null);
  const aiUndoTimerRef = useRef(null);

  const abortAiRequest = useCallback(() => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    setAiLoading(false);
  }, []);

  const clearAiUndo = useCallback(() => {
    if (aiUndoTimerRef.current) {
      clearTimeout(aiUndoTimerRef.current);
      aiUndoTimerRef.current = null;
    }
    setAiUndoText(null);
  }, []);

  // Ekran o'lchami o'zgarganda kengaytirilgan input maksimumini yangilash
  useEffect(() => {
    const onResize = () => setViewportMaxHeight(getExpandedMaxHeight());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Chat almashganda qoralamani (draft) yuklash va vaqtincha holatlarni tozalash
  useEffect(() => {
    if (prevGroupIdRef.current === groupId) return;
    prevGroupIdRef.current = groupId;
    setIsExpanded(false);
    setAiPanelOpen(false);
    setAiResult('');
    setAiError('');
    abortAiRequest();
    clearAiUndo();
    if (!groupId || editingMessage) return;
    try {
      setText(localStorage.getItem(`chat_draft_${groupId}`) || '');
    } catch {
      setText('');
    }
  }, [groupId, editingMessage, abortAiRequest, clearAiUndo]);

  // Qoralamani avtomatik saqlash
  useEffect(() => {
    if (!groupId || editingMessage) return;
    try {
      if (text) localStorage.setItem(`chat_draft_${groupId}`, text);
      else localStorage.removeItem(`chat_draft_${groupId}`);
    } catch {
      /* ignore */
    }
  }, [text, groupId, editingMessage]);

  const myRole = membership?.role;
  const isBlockedInGroup = membership?.is_blocked;
  const myPermissions = membership?.permissions || {};

  const isChannel = chatType === 'channel';
  const isGroup = chatType === 'group';
  const isPrivate = chatType === 'private';
  const isAiChat = isJoraAI || chatType === 'joraai';

  const isPrivileged = myRole === 'owner' || myRole === 'admin';
  const isGlobalBlocked = currentUser?.is_blocked;

  const fundamentalBlock = useMemo(() => {
    if (isGlobalBlocked) return "Akkauntingiz tizim tomonidan bloklangan.";
    if (!isMember && (isGroup || isChannel)) return "join_required";
    if (isBlockedInGroup) return "Siz ushbu guruhda xabar yuborishdan mahrum qilingansiz.";
    if ((isPrivate || isAiChat) && isBlocked) return "Siz ushbu foydalanuvchini bloklagansiz. Xabar yuborish uchun blokdan chiqaring.";
    if ((isPrivate || isAiChat) && isBlockedByBuddy) return "Ushbu foydalanuvchi sizni bloklagan. Xabar yubora olmaysiz.";
    return null;
  }, [isGlobalBlocked, isMember, isGroup, isChannel, isBlockedInGroup, isPrivate, isBlocked, isBlockedByBuddy, isAiChat]);

  const canSendAnything =
    fundamentalBlock === null &&
    (isPrivileged || isAiChat || (groupSettings?.allow_messages !== false && myPermissions.can_send_messages !== false));
  const isOnlyReading = isChannel && !isPrivileged;

  const showTextInputs = canSendAnything && !isOnlyReading;
  const showAttachmentInput =
    showTextInputs &&
    (isPrivileged || isAiChat || (groupSettings?.allow_files !== false && myPermissions.can_send_media !== false));
  const showVoiceVideoInput =
    showTextInputs &&
    (isPrivileged || isAiChat || (groupSettings?.allow_voice_notes !== false && myPermissions.can_send_voice_video_notes !== false));
  const canSendLocation =
    showTextInputs &&
    (isPrivileged || isAiChat || (groupSettings?.allow_location !== false && myPermissions.can_send_location !== false));
  const canSendPolls =
    showTextInputs &&
    isGroup &&
    (isPrivileged || (groupSettings?.allow_polls !== false && myPermissions.can_send_polls !== false));

  useEffect(() => {
    return () => {
      if (pressTimer.current) clearTimeout(pressTimer.current);
      if (aiAbortRef.current) aiAbortRef.current.abort();
      if (aiUndoTimerRef.current) clearTimeout(aiUndoTimerRef.current);
    };
  }, []);

  // Tahrirlash rejimiga kirish/chiqish (boshlang'ich draftni o'chirib yubormaydi)
  useEffect(() => {
    if (editingMessage) {
      wasEditingRef.current = true;
      setText(editingMessage.content || '');
      if (showTextInputs) textareaRef.current?.focus();
    } else if (wasEditingRef.current) {
      wasEditingRef.current = false;
      setText('');
    }
  }, [editingMessage, showTextInputs]);

  useEffect(() => {
    if (!showTextInputs) {
      setPickerOpen(false);
      setAttachSheetOpen(false);
      setAiPanelOpen(false);
      setIsExpanded(false);
      abortAiRequest();
    }
  }, [showTextInputs, abortAiRequest]);

  const validateFile = useCallback((f) => {
    if (f.size > MAX_FILE_SIZE_BYTES) {
      showToast(`Fayl juda katta (${formatBytes(f.size)}). Maksimal hajm: 15 MB`, 'error');
      return false;
    }
    return true;
  }, []);

  const dispatchMessage = useCallback(async (msgPayload) => {
    const progress = msgPayload.file ? createUploadProgress(msgPayload.file.name) : null;
    if (progress) progress.start();
    else playSendSound();

    try {
      await onSend({
        ...msgPayload,
        user_id: currentUser?.id,
        isAiResponse: false,
        onUploadProgress: progress ? (loaded, total) => progress.update(loaded, total) : undefined,
      });
      progress?.success();
      if (msgPayload.file) triggerHaptic('success');
    } catch (err) {
      progress?.error(err?.message);
      return;
    }

    if (isAiChat && !msgPayload.isEdit) {
      setIsAiThinking(true);
      try {
        const aiResponseText = await sendContentToGemini({
          content: msgPayload.content,
          messageType: msgPayload.messageType,
          file: msgPayload.file,
          extra: msgPayload.extra
        });

        const { data: joraAiProfile, error: profileErr } = await supabase
          .from('profiles')
          .select('id')
          .eq('username', 'joraai')
          .maybeSingle();

        if (profileErr) console.error("JoraAI profilini topishda xatolik:", profileErr);

        await onSend({
          content: aiResponseText,
          messageType: 'text',
          user_id: joraAiProfile?.id,
          role: 'assistant',
          isAiResponse: true,
          isIncoming: true
        });
      } catch (err) {
        console.error("JoraAI javob qaytarishda xatolik:", err);
      } finally {
        setIsAiThinking(false);
      }
    }
  }, [onSend, currentUser?.id, isAiChat]);

  const handleNativeAutoFinish = useCallback((result) => {
    if (result?.file) {
      triggerSmartVibrate([30, 50]);
      dispatchMessage({
        content: null,
        messageType: result.messageType,
        file: result.file,
        isEdit: false
      });
    }
  }, [dispatchMessage]);

  const activeRecorder = useHybridRecorder(recorder, handleNativeAutoFinish);

  const {
    isRecording,
    duration,
    audioLevel,
    startVoiceRecording,
    startVideoRecording,
    stopRecording,
    cancelRecording
  } = activeRecorder;

  // Textarea balandligini matnga va kengaytirilgan rejimga qarab silliq moslashtirish
  const currentMaxHeight = isExpanded ? viewportMaxHeight : 180;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || isRecording) return;
    el.style.height = 'auto';
    const rawScrollHeight = el.scrollHeight;
    const minHeight = isExpanded ? 220 : 48;
    const nextHeight = Math.min(Math.max(rawScrollHeight, minHeight), currentMaxHeight);
    el.style.height = `${nextHeight}px`;

    const shouldBeTall = rawScrollHeight > 96;
    setIsTallText((prev) => (prev === shouldBeTall ? prev : shouldBeTall));
  }, [text, isRecording, isExpanded, currentMaxHeight]);

  // Matn tozalansa kengaytirilgan holatni yopish
  useEffect(() => {
    if (!text.trim() && isExpanded) {
      setIsExpanded(false);
    }
  }, [text, isExpanded]);

  useEffect(() => {
    if (!isRecording) {
      setCancelOffset(0);
    } else {
      setAiPanelOpen(false);
      abortAiRequest();
    }
  }, [isRecording, abortAiRequest]);

  const canShowExpandBtn = useMemo(() => {
    if (isExpanded) return true;
    if (isTallText) return true;
    if (text.length > 90) return true;
    const lineBreaks = (text.match(/\n/g) || []).length;
    return lineBreaks >= 2;
  }, [isExpanded, isTallText, text]);

  const handleToggleExpand = useCallback(() => {
    triggerHaptic('light');
    setIsExpanded((prev) => !prev);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, []);

  // AI yozish rejimini boshqarish
  const handleToggleAiPanel = useCallback(() => {
    if (!showTextInputs) return;
    triggerHaptic('light');
    setAiPanelOpen((prev) => {
      const next = !prev;
      if (!next) {
        abortAiRequest();
        setAiError('');
      }
      return next;
    });
  }, [showTextInputs, abortAiRequest]);

  const handleRunAi = useCallback(async (overrideOptions = {}) => {
    const mode = overrideOptions.mode || aiMode;
    const targetLangCode = overrideOptions.targetLangCode || aiTargetLang;
    const fixModeId = overrideOptions.fixModeId || aiFixMode;

    if (!text.trim()) {
      setAiError('Avval xabar matnini yozing.');
      setAiResult('');
      return;
    }

    abortAiRequest();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setAiLoading(true);
    setAiError('');
    setAiResult('');
    triggerHaptic('light');

    try {
      const output = await runAiTextAction({
        mode,
        text,
        targetLangCode,
        fixModeId,
        signal: controller.signal,
      });
      if (aiAbortRef.current !== controller) return;
      setAiResult(output);
      triggerHaptic('success');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (aiAbortRef.current !== controller) return;
      setAiError(err?.message || "Xatolik yuz berdi. Qayta urinib ko'ring.");
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
        setAiLoading(false);
      }
    }
  }, [aiMode, aiTargetLang, aiFixMode, text, abortAiRequest]);

  const handleApplyAiResult = useCallback(() => {
    if (!aiResult) return;
    const previousText = text;
    setText(aiResult);
    onTyping?.();
    setAiResult('');
    setAiError('');
    setAiPanelOpen(false);
    triggerHaptic('success');

    clearAiUndo();
    setAiUndoText(previousText);
    aiUndoTimerRef.current = setTimeout(() => {
      setAiUndoText(null);
      aiUndoTimerRef.current = null;
    }, 8000);

    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [aiResult, text, onTyping, clearAiUndo]);

  const handleUndoAi = useCallback(() => {
    if (aiUndoText === null) return;
    setText(aiUndoText);
    onTyping?.();
    clearAiUndo();
    triggerHaptic('light');
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [aiUndoText, onTyping, clearAiUndo]);

  const handleCopyAiResult = useCallback(() => {
    if (!aiResult) return;
    navigator.clipboard?.writeText(aiResult).then(() => {
      showToast('Nusxalandi', 'success');
      triggerHaptic('light');
    }).catch(() => {
      showToast('Nusxalab bo‘lmadi', 'error');
    });
  }, [aiResult]);

  const handleSend = useCallback(() => {
    if (fundamentalBlock || isOnlyReading || !canSendAnything || !currentUser) return;
    if (!text.trim() && !file) return;

    let msgType = 'text';
    if (file) {
      if (file.type.startsWith('image/')) msgType = 'image';
      else if (file.type.startsWith('video/')) msgType = 'video';
      else if (file.type.startsWith('audio/')) msgType = 'audio';
      else msgType = 'file';
    }

    const payload = {
      content: text.trim() || null,
      messageType: msgType,
      file: file,
      isEdit: !!editingMessage,
      msgId: editingMessage?.id,
    };

    setText('');
    setFile(null);
    setIsExpanded(false);
    setAiPanelOpen(false);
    setAiResult('');
    setAiError('');
    abortAiRequest();
    clearAiUndo();
    dispatch(clearReplyTo());
    dispatch(clearEditingMessage());

    dispatchMessage(payload);
  }, [fundamentalBlock, isOnlyReading, canSendAnything, currentUser, text, file, editingMessage, dispatch, dispatchMessage, abortAiRequest, clearAiUndo]);

  const handleSendSticker = useCallback((stickerUrl) => {
    if (!showTextInputs) return;
    setPickerOpen(false);
    triggerHaptic('light');
    dispatchMessage({
      content: null,
      messageType: 'sticker',
      extra: { sticker_url: stickerUrl }
    });
  }, [showTextInputs, dispatchMessage]);

  const handleSendGif = useCallback((gifUrl) => {
    if (!showTextInputs) return;
    setPickerOpen(false);
    triggerHaptic('light');
    dispatchMessage({
      content: null,
      messageType: 'gif',
      extra: { gif_url: gifUrl }
    });
  }, [showTextInputs, dispatchMessage]);

  const handleInsertEmoji = useCallback((emoji) => {
    setText((prev) => prev + emoji);
    textareaRef.current?.focus();
  }, []);

  const handleOpenPicker = useCallback(() => {
    if (!showTextInputs) return;
    textareaRef.current?.blur();
    setTimeout(() => setPickerOpen(true), 60);
  }, [showTextInputs]);

  const handleNativeFilePick = useCallback(async (kind) => {
    try {
      let pickOptions = { allowMultiple: false, includeBase64: true };

      if (kind === 'media') {
        pickOptions.type = 'media';
      } else if (kind === 'document') {
        const cleanExts = (ALLOWED_FORMATS?.DOCUMENT || [])
          .filter((item) => typeof item === 'string' && !item.includes('/'))
          .map((ext) => ext.replace(/^\./, '').toLowerCase())
          .filter(Boolean);

        if (cleanExts.length > 0) {
          pickOptions.type = 'custom';
          pickOptions.allowedExtensions = cleanExts;
        } else {
          pickOptions.type = 'any';
        }
      }

      const res = await JoraNative.pickFile(pickOptions);
      if (!res || res.canceled || !Array.isArray(res.files) || res.files.length === 0) {
        return;
      }

      const picked = res.files[0];
      if (!picked?.base64) {
        showToast("Fayl ma'lumotini o'qib bo'lmadi", 'error');
        return;
      }

      const fileObj = base64ToFile(picked.base64, picked.name || 'file', picked.mimeType);
      if (!validateFile(fileObj)) return;

      setFile(fileObj);
      triggerHaptic('light');
      triggerSmartVibrate(20);
    } catch (err) {
      console.error('JoraBridge pickFile error:', err);
      showToast(err?.message || "Fayl tanlashda xatolik yuz berdi", 'error');
    }
  }, [validateFile]);

  const handleAttachmentSelect = useCallback((kind) => {
    if (!showAttachmentInput) return;
    setAttachSheetOpen(false);

    if (kind === 'media' || kind === 'document') {
      if (JoraNative?.isApp()) {
        handleNativeFilePick(kind);
        return;
      }

      if (!fileInputRef.current) return;
      if (kind === 'media') {
        fileInputRef.current.accept = 'image/*,video/*';
        fileInputRef.current.click();
      } else if (kind === 'document') {
        fileInputRef.current.accept = ALLOWED_FORMATS.DOCUMENT.join(',');
        fileInputRef.current.click();
      }
    } else if (kind === 'location' && canSendLocation) {
      setLocationModalOpen(true);
    } else if (kind === 'poll' && canSendPolls) {
      setPollModalOpen(true);
    }
  }, [showAttachmentInput, canSendLocation, canSendPolls, handleNativeFilePick]);

  const handleShareLocation = useCallback((loc) => {
    if (!canSendLocation) return;
    dispatchMessage({
      content: null,
      messageType: 'location',
      extra: { location: loc }
    });
  }, [canSendLocation, dispatchMessage]);

  const handleCreatePoll = useCallback(async ({ question, options, allowsMultiple, isAnonymous }) => {
    if (!canSendPolls) return;
    const result = await onSend({ content: question, messageType: 'poll' });
    const newMessageId = result?.message?.id;
    if (!newMessageId) return;

    try {
      const { data: pollRow, error: pollErr } = await supabase
        .from('polls')
        .insert({ message_id: newMessageId, question, allows_multiple: allowsMultiple, is_anonymous: isAnonymous })
        .select()
        .single();
      if (pollErr || !pollRow) throw pollErr;

      await supabase.from('poll_options').insert(
        options.map((opt, i) => ({ poll_id: pollRow.id, option_text: opt, position: i }))
      );
    } catch (e) {
      console.error("Poll creation error:", e);
      showToast("So'rovnoma tafsilotlarini saqlashda xatolik", 'error');
    }
  }, [canSendPolls, onSend]);

  const onMediaPointerDown = (e) => {
    if (fundamentalBlock || !showVoiceVideoInput) return;
    if (text.trim() || editingMessage || file) return;

    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }

    triggerSmartVibrate(50);
    startX.current = e.clientX;
    isProcessingRef.current = false;
    setCancelOffset(0);

    pressTimer.current = setTimeout(() => {
      if (mediaMode === 'voice') startVoiceRecording();
      else startVideoRecording();
    }, 250);
  };

  const onMediaPointerMove = (e) => {
    if (!isRecording) return;
    const diff = Math.max(0, startX.current - e.clientX);
    setCancelOffset(Math.min(diff, 110));
  };

  const finishRecording = async () => {
    if (isProcessingRef.current || !showVoiceVideoInput) return;
    try {
      isProcessingRef.current = true;
      setCancelOffset(0);
      const result = await stopRecording();
      if (result && result.file) {
        triggerSmartVibrate([30, 50]);
        dispatchMessage({
          content: null,
          messageType: result.messageType,
          file: result.file,
          isEdit: false
        });
      }
    } catch (err) {
      console.error("Recording stop error:", err);
      cancelRecording();
    } finally {
      setTimeout(() => { isProcessingRef.current = false; }, 500);
    }
  };

  const onMediaPointerUp = async (e) => {
    if (fundamentalBlock || !showVoiceVideoInput) return;
    if (pressTimer.current) clearTimeout(pressTimer.current);

    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }

    const diff = startX.current - e.clientX;
    setCancelOffset(0);

    if (!isRecording) {
      if (!isProcessingRef.current) {
        setMediaMode((prev) => (prev === 'voice' ? 'video' : 'voice'));
        triggerSmartVibrate(15);
      }
      return;
    }

    if (isProcessingRef.current) return;

    if (diff > 80) {
      isProcessingRef.current = true;
      cancelRecording();
      triggerHaptic('notification');
      setTimeout(() => { isProcessingRef.current = false; }, 500);
      return;
    }

    await finishRecording();
  };

  const audioScale = isRecording && audioLevel > 0 ? 1 + Math.min(audioLevel, 90) / 220 : 1;
  const cancelReady = cancelOffset > 80;
  const hasContent = Boolean(text.trim() || file);

  const shellClass =
    'relative w-full flex flex-col gap-2 pointer-events-auto select-none bg-transparent';

  // 1. Bloklangan yoki qo'shilish talab qilinadigan holat
  if (fundamentalBlock) {
    return (
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 12 }}
        transition={springTransition}
        className={`${shellClass} items-center`}
      >
        {fundamentalBlock === 'join_required' ? (
          <LiquidCapsule
            as={m.button}
            type="button"
            config={INPUT_PILL_CONFIG}
            radius={999}
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            transition={springTransition}
            onClick={onJoin}
            className="lg-chat-accent relative w-full max-w-md h-12 sm:h-[52px] rounded-full flex items-center justify-center gap-2.5 text-[var(--accent)] font-bold font-semibold border-0 outline-none cursor-pointer"
          >
            <span className="relative z-10 flex items-center gap-2.5">
              <UserPlus size={20} strokeWidth={2.4} />
              <span className="text-[15px] sm:text-[16px]">
                {isChannel ? "Kanalga qo'shilish" : "Guruhga qo'shilish"}
              </span>
            </span>
          </LiquidCapsule>
        ) : (
          <LiquidCapsule
            config={INPUT_CARD_CONFIG}
            radius={26}
            className="relative w-full max-w-2xl px-4 py-3 rounded-[26px] flex items-center justify-between gap-3"
          >
            <div className="relative z-10 flex items-center gap-3 min-w-0 text-neutral-900 dark:text-white/90">
              <div className="w-8 h-8 rounded-full bg-red-500/15 flex items-center justify-center shrink-0">
                <Ban size={18} className="text-red-500" strokeWidth={2.3} />
              </div>
              <span className="text-[13.5px] sm:text-[14px] font-medium leading-snug">
                {fundamentalBlock}
              </span>
            </div>
            {isPrivate && isBlocked && onUnblock && (
              <m.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onUnblock}
                className="relative z-10 shrink-0 text-[12.5px] font-bold text-[var(--accent)] bg-[var(--accent)]/15 hover:bg-[var(--accent)]/22 px-3.5 py-2 rounded-full transition-colors flex items-center gap-1.5 border border-[var(--accent)]/30 cursor-pointer"
              >
                <Unlock size={14} strokeWidth={2.5} />
                Ochish
              </m.button>
            )}
          </LiquidCapsule>
        )}
      </m.div>
    );
  }

  // 2. Faqat o'qish rejimi (Kanal)
  if (isOnlyReading) {
    return (
      <m.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springTransition}
        className={`${shellClass} items-center`}
      >
        <LiquidCapsule
          config={INPUT_PILL_CONFIG}
          radius={999}
          className="relative px-5 sm:px-6 h-12 sm:h-[52px] rounded-full flex items-center justify-center max-w-full"
        >
          <div className="relative z-10 flex items-center gap-2.5 text-neutral-700 dark:text-white/80 min-w-0">
            <Lock size={17} strokeWidth={2.2} className="shrink-0 opacity-85" />
            <span className="text-[13.5px] sm:text-[14.5px] font-medium truncate">
              Kanalda faqat administratorlar yoza oladi
            </span>
          </div>
        </LiquidCapsule>
      </m.div>
    );
  }

  // 3. Asosiy Liquid Glass Floating Input
  return (
    <>
      {/* MUHIM: layout / backdrop-filter / transform-gpu qo'yilmaydi —
          aks holda ichki kapsulalar orqadagi chat xabarlarini ko'rmay qoladi */}
      <div className={shellClass}>
        {/* JoraAI javob holati */}
        <AnimatePresence>
          {isAiThinking && (
            <m.div
              initial={{ opacity: 0, y: 8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              transition={springTransition}
              className="self-center"
            >
              <LiquidCapsule
                config={INPUT_CIRCLE_CONFIG}
                radius={999}
                className="relative px-4 py-1.5 rounded-full"
              >
                <div className="relative z-10 flex items-center gap-2 text-[var(--accent)] text-[12px] sm:text-[12.5px] font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-ping shrink-0" />
                  <span>JoraAI javob tayyorlamoqda...</span>
                </div>
              </LiquidCapsule>
            </m.div>
          )}
        </AnimatePresence>

        {/* AI qo'llangandan keyingi Undo (Qaytarish) kapsulasi */}
        <AnimatePresence>
          {aiUndoText !== null && !aiPanelOpen && (
            <m.div
              initial={{ opacity: 0, y: 8, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.94 }}
              transition={springTransition}
              className="self-center"
            >
              <LiquidCapsule
                config={INPUT_CIRCLE_CONFIG}
                radius={999}
                className="relative px-3.5 py-1.5 rounded-full flex items-center gap-2.5"
              >
                <span className="relative z-10 text-[12px] font-medium text-neutral-800 dark:text-white/85">
                  Matn yangilandi
                </span>
                <button
                  type="button"
                  onClick={handleUndoAi}
                  className="relative z-10 flex items-center gap-1 text-[12px] font-bold text-[var(--accent)] hover:opacity-80 bg-transparent border-0 p-0 cursor-pointer"
                >
                  <RotateCcw size={13} strokeWidth={2.5} />
                  Qaytarish
                </button>
              </LiquidCapsule>
            </m.div>
          )}
        </AnimatePresence>

        {/* Gemini AI rejimi paneli: Tarjima va Tuzatish */}
        <AnimatePresence>
          {aiPanelOpen && showTextInputs && !isRecording && (
            <m.div
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={springTransition}
              className="w-full"
            >
              <LiquidCapsule
                config={INPUT_CARD_CONFIG}
                radius={22}
                className="relative w-full px-3.5 sm:px-4 py-3 rounded-[22px] flex flex-col gap-2.5"
              >
                {/* Yuqori qator: bo'limlar va yopish */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAiMode('fix');
                        setAiResult('');
                        setAiError('');
                        abortAiRequest();
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors border-0 cursor-pointer shrink-0 ${
                        aiMode === 'fix'
                          ? 'bg-[var(--accent)] text-white shadow-sm'
                          : 'bg-white/40 dark:bg-white/10 text-neutral-800 dark:text-white/80 hover:bg-white/60 dark:hover:bg-white/15'
                      }`}
                    >
                      <Wand2 size={14} strokeWidth={2.3} />
                      <span>Tuzatish</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAiMode('translate');
                        setAiResult('');
                        setAiError('');
                        abortAiRequest();
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors border-0 cursor-pointer shrink-0 ${
                        aiMode === 'translate'
                          ? 'bg-[var(--accent)] text-white shadow-sm'
                          : 'bg-white/40 dark:bg-white/10 text-neutral-800 dark:text-white/80 hover:bg-white/60 dark:hover:bg-white/15'
                      }`}
                    >
                      <Languages size={14} strokeWidth={2.3} />
                      <span>Tarjima</span>
                    </button>
                  </div>

                  <m.button
                    type="button"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.88 }}
                    onClick={() => {
                      setAiPanelOpen(false);
                      abortAiRequest();
                    }}
                    aria-label="AI panelini yopish"
                    className="p-1.5 rounded-full text-neutral-600 dark:text-white/70 hover:bg-white/30 dark:hover:bg-white/12 transition-colors shrink-0 bg-transparent border-0 cursor-pointer"
                  >
                    <X size={17} strokeWidth={2.4} />
                  </m.button>
                </div>

                {/* Parametrlar: tillar yoki tuzatish uslubi */}
                {aiMode === 'translate' ? (
                  <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    {TRANSLATE_LANGUAGES.map((lang) => {
                      const active = aiTargetLang === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            setAiTargetLang(lang.code);
                            setAiResult('');
                            setAiError('');
                          }}
                          className={`px-2.5 py-1 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                            active
                              ? 'bg-[var(--accent)]/18 text-[var(--accent)] border-[var(--accent)]/45 font-semibold'
                              : 'bg-white/35 dark:bg-white/8 text-neutral-800 dark:text-white/80 border-black/5 dark:border-white/10 hover:bg-white/55 dark:hover:bg-white/14'
                          }`}
                        >
                          {lang.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    {FIX_MODES.map((fm) => {
                      const active = aiFixMode === fm.id;
                      return (
                        <button
                          key={fm.id}
                          type="button"
                          onClick={() => {
                            setAiFixMode(fm.id);
                            setAiResult('');
                            setAiError('');
                          }}
                          className={`px-2.5 py-1 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                            active
                              ? 'bg-[var(--accent)]/18 text-[var(--accent)] border-[var(--accent)]/45 font-semibold'
                              : 'bg-white/35 dark:bg-white/8 text-neutral-800 dark:text-white/80 border-black/5 dark:border-white/10 hover:bg-white/55 dark:hover:bg-white/14'
                          }`}
                        >
                          {fm.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Xatolik */}
                {aiError && (
                  <p className="relative z-10 text-[12.5px] font-medium text-red-600 dark:text-red-400">
                    {aiError}
                  </p>
                )}

                {/* AI natijasi */}
                {aiResult && !aiLoading && (
                  <div className="relative z-10 rounded-2xl bg-white/55 dark:bg-black/25 border border-black/8 dark:border-white/12 px-3 py-2.5">
                    <p className="text-[13.5px] sm:text-[14px] leading-relaxed text-neutral-900 dark:text-white whitespace-pre-wrap break-words max-h-[160px] overflow-y-auto custom-scrollbar">
                      {aiResult}
                    </p>
                    <div className="flex items-center justify-end gap-1.5 mt-2 pt-2 border-t border-black/8 dark:border-white/10">
                      <button
                        type="button"
                        onClick={handleCopyAiResult}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[12px] font-medium text-neutral-700 dark:text-white/80 bg-white/50 dark:bg-white/10 hover:bg-white/75 dark:hover:bg-white/16 border-0 cursor-pointer transition-colors"
                      >
                        <Copy size={13} strokeWidth={2.2} />
                        <span>Nusxa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRunAi()}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[12px] font-medium text-neutral-700 dark:text-white/80 bg-white/50 dark:bg-white/10 hover:bg-white/75 dark:hover:bg-white/16 border-0 cursor-pointer transition-colors"
                      >
                        <RotateCcw size={13} strokeWidth={2.2} />
                        <span>Qayta</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyAiResult}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-bold text-white bg-[var(--accent)] hover:opacity-90 border-0 cursor-pointer transition-opacity"
                      >
                        <Check size={14} strokeWidth={2.6} />
                        <span>Qo&apos;llash</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Ishga tushirish tugmasi (natija yo'q paytda yoki yuklanayotganda) */}
                {(!aiResult || aiLoading) && (
                  <div className="relative z-10 flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11.5px] font-medium text-neutral-600 dark:text-white/60 truncate">
                      {!text.trim()
                        ? 'Avval xabar matnini yozing'
                        : aiMode === 'translate'
                          ? `${TRANSLATE_LANGUAGES.find((l) => l.code === aiTargetLang)?.label || ''} tiliga tarjima`
                          : "O'z tilida imlo va tinish belgilarini tuzatish"}
                    </span>
                    <m.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      disabled={aiLoading || !text.trim()}
                      onClick={() => handleRunAi()}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold text-white bg-[var(--accent)] border-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 transition-opacity"
                    >
                      {aiLoading ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Tayyorlanmoqda...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={14} strokeWidth={2.3} />
                          <span>{aiMode === 'translate' ? 'Tarjima qilish' : 'Tuzatish'}</span>
                        </>
                      )}
                    </m.button>
                  </div>
                )}
              </LiquidCapsule>
            </m.div>
          )}
        </AnimatePresence>

        {/* Reply / Edit / Biriktirilgan fayl kapsulasi */}
        <AnimatePresence>
          {(replyTo || editingMessage || file) && (
            <m.div
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.97 }}
              transition={springTransition}
              className="w-full"
            >
              <LiquidCapsule
                config={INPUT_CARD_CONFIG}
                radius={22}
                className="relative w-full px-3.5 sm:px-4 py-2.5 rounded-[22px] flex items-center gap-3"
              >
                <div
                  className={`relative z-10 w-1 h-9 rounded-full shrink-0 ${
                    editingMessage ? 'bg-amber-400' : 'bg-[var(--accent)]'
                  }`}
                />
                <div className="relative z-10 flex-1 min-w-0">
                  <p
                    className={`text-[11px] font-bold uppercase tracking-wider leading-none ${
                      editingMessage ? 'text-amber-500' : 'text-[var(--accent)]'
                    }`}
                  >
                    {editingMessage
                      ? 'Tahrirlash'
                      : file
                        ? `Fayl biriktirildi · ${formatBytes(file.size)}`
                        : 'Javob'}
                  </p>
                  <p className="text-[13.5px] sm:text-[14px] font-medium text-neutral-900 dark:text-white/90 truncate mt-1 drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)] dark:drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
                    {editingMessage?.content ||
                      file?.name ||
                      replyTo?.content ||
                      (replyTo?.message_type === 'image'
                        ? '📷 Rasm'
                        : replyTo?.message_type === 'video'
                          ? '📹 Video'
                          : 'Media')}
                  </p>
                </div>
                <m.button
                  type="button"
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.88 }}
                  onClick={() => {
                    setFile(null);
                    dispatch(clearReplyTo());
                    dispatch(clearEditingMessage());
                    if (editingMessage) setText('');
                  }}
                  aria-label="Bekor qilish"
                  className="relative z-10 p-1.5 rounded-full text-neutral-600 dark:text-white/70 hover:bg-white/30 dark:hover:bg-white/12 transition-colors shrink-0 bg-transparent border-0 cursor-pointer"
                >
                  <X size={18} strokeWidth={2.4} />
                </m.button>
              </LiquidCapsule>
            </m.div>
          )}
        </AnimatePresence>

        {/* Asosiy kiritish qatori: Paperclip | Input kapsula | Send/Mic/Video */}
        <div className="flex items-end justify-between w-full gap-1.5 sm:gap-2.5 pointer-events-none">
          {/* 1. Fayl biriktirish dumaloq tugmasi */}
          <AnimatePresence>
            {showAttachmentInput && !isRecording && (
              <m.div
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={springTransition}
                className="shrink-0"
              >
                <LiquidCapsule
                  as={m.button}
                  type="button"
                  config={INPUT_CIRCLE_CONFIG}
                  radius={999}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.92 }}
                  transition={springTransition}
                  onClick={() => setAttachSheetOpen(true)}
                  aria-label="Fayl biriktirish"
                  className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center text-[var(--accent)] border-0 outline-none cursor-pointer"
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                >
                  <Paperclip size={21} strokeWidth={2.25} className="relative z-10 -rotate-45" />
                </LiquidCapsule>
              </m.div>
            )}
          </AnimatePresence>

          {/* 2. Asosiy Input / Recording Liquid kapsulasi */}
          <LiquidCapsule
            config={INPUT_PILL_CONFIG}
            radius={26}
            className={`lg-chat-input-pill relative flex-1 min-w-0 min-h-[48px] sm:min-h-[52px] rounded-[26px] flex items-end transition-shadow duration-200 ${
              isRecording ? 'lg-chat-recording' : ''
            }`}
          >
            {isRecording ? (
              <div className="relative z-10 flex items-center w-full h-12 sm:h-[52px] px-3.5 sm:px-4 gap-2.5 sm:gap-3 overflow-hidden">
                <m.span
                  animate={{ scale: [1, 1.3, 1], opacity: [1, 0.55, 1] }}
                  transition={{ repeat: Infinity, duration: 1 }}
                  className="w-3 h-3 bg-red-500 rounded-full shadow-[0_0_12px_rgba(239,68,68,0.9)] shrink-0"
                />
                <span className="font-mono text-red-600 dark:text-red-400 text-[15.5px] sm:text-[16.5px] tracking-wide font-semibold shrink-0">
                  {formatDuration(duration)}
                </span>
                <div
                  className={`ml-auto text-[12.5px] sm:text-[13px] font-semibold flex items-center gap-1.5 transition-colors ${
                    cancelReady
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-neutral-700/80 dark:text-white/70'
                  }`}
                  style={{
                    transform: `translate3d(${(-cancelOffset * 0.45).toFixed(1)}px, 0, 0)`,
                  }}
                >
                  <span className="text-[14px]">←</span>
                  <span className="truncate">
                    {cancelReady ? "Qo'yib yuboring" : 'Bekor qilish'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="relative z-10 flex items-end w-full min-w-0 pl-1 pr-1.5 sm:pl-1.5 sm:pr-2">
                <m.button
                  type="button"
                  whileHover={showTextInputs ? { scale: 1.08 } : undefined}
                  whileTap={showTextInputs ? { scale: 0.9 } : undefined}
                  onClick={handleOpenPicker}
                  disabled={!showTextInputs}
                  aria-label="Emoji va stikerlar"
                  className={`w-11 h-11 sm:w-12 sm:h-12 mb-0.5 flex items-center justify-center rounded-full shrink-0 bg-transparent border-0 transition-colors ${
                    showTextInputs
                      ? 'text-neutral-600 dark:text-white/70 hover:text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/10 cursor-pointer'
                      : 'text-neutral-400/50 dark:text-white/20 cursor-not-allowed'
                  }`}
                >
                  <Smile size={23} strokeWidth={2.1} />
                </m.button>

                <textarea
                  ref={textareaRef}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    onTyping?.();
                  }}
                  disabled={!showTextInputs}
                  placeholder={
                    !canSendAnything ? t('common.error') : t('chat.type_message')
                  }
                  rows={1}
                  style={{ maxHeight: `${currentMaxHeight}px` }}
                  className={`flex-1 min-w-0 w-full py-[13px] sm:py-[15px] px-1.5 sm:px-2 bg-transparent text-neutral-900 dark:text-white outline-none border-0 resize-none text-[16px] sm:text-[15.5px] font-medium leading-[22px] min-h-[48px] sm:min-h-[52px] custom-scrollbar placeholder:text-neutral-600/75 dark:placeholder:text-white/50 ${
                    !showTextInputs ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 768) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />

                {/* Ixcham o'ng tugmalar: uzun matnda Expand + AI rejimi */}
                {showTextInputs && (
                  <div className="flex flex-col items-center justify-end gap-0.5 mb-2 sm:mb-2.5 shrink-0">
                    <AnimatePresence>
                      {canShowExpandBtn && (
                        <m.button
                          key="expand-btn"
                          type="button"
                          initial={{ opacity: 0, scale: 0.6 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.6 }}
                          whileTap={{ scale: 0.88 }}
                          onClick={handleToggleExpand}
                          aria-label={isExpanded ? 'Inputni kichraytirish' : 'Inputni kattalashtirish'}
                          title={isExpanded ? 'Kichraytirish' : 'Kattalashtirish'}
                          className={`w-8 h-8 flex items-center justify-center rounded-full bg-transparent border-0 transition-colors cursor-pointer ${
                            isExpanded
                              ? 'text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/10'
                              : 'text-neutral-600 dark:text-white/65 hover:text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/10'
                          }`}
                        >
                          {isExpanded ? (
                            <Minimize2 size={17} strokeWidth={2.2} />
                          ) : (
                            <Maximize2 size={17} strokeWidth={2.2} />
                          )}
                        </m.button>
                      )}
                    </AnimatePresence>

                    <m.button
                      type="button"
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={handleToggleAiPanel}
                      aria-label="AI yozish yordamchisi"
                      title="AI rejimi: Tuzatish va Tarjima"
                      className={`w-8 h-8 flex items-center justify-center rounded-full bg-transparent border-0 transition-colors cursor-pointer ${
                        aiPanelOpen
                          ? 'text-[var(--accent)] bg-[var(--accent)]/15'
                          : 'text-neutral-600 dark:text-white/65 hover:text-[var(--accent)] hover:bg-white/25 dark:hover:bg-white/10'
                      }`}
                    >
                      <Sparkles size={18} strokeWidth={2.2} />
                    </m.button>
                  </div>
                )}
              </div>
            )}
          </LiquidCapsule>

          {/* 3. O'ng dumaloq tugma: Finish Recording / Send / Mic-Video */}
          {(isRecording || hasContent || showVoiceVideoInput) && (
            <div className="shrink-0 w-12 h-12 sm:w-[52px] sm:h-[52px] relative flex items-center justify-center">
              <AnimatePresence mode="wait">
                {isRecording ? (
                  <LiquidCapsule
                    key="finish-recording"
                    as={m.button}
                    type="button"
                    config={INPUT_CIRCLE_CONFIG}
                    radius={999}
                    initial={{ scale: 0.55, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.55, opacity: 0 }}
                    whileTap={{ scale: 0.9 }}
                    transition={springTransition}
                    onClick={finishRecording}
                    aria-label="Yozishni tugatish va yuborish"
                    className="lg-chat-accent relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center text-white border-0 outline-none cursor-pointer"
                  >
                    <Check size={23} strokeWidth={2.8} className="relative z-10" />
                  </LiquidCapsule>
                ) : hasContent ? (
                  <LiquidCapsule
                    key="send"
                    as={m.button}
                    type="button"
                    config={INPUT_CIRCLE_CONFIG}
                    radius={999}
                    initial={{ scale: 0.55, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.55, opacity: 0 }}
                    whileHover={!fundamentalBlock && canSendAnything ? { scale: 1.06 } : undefined}
                    whileTap={!fundamentalBlock && canSendAnything ? { scale: 0.9 } : undefined}
                    transition={springTransition}
                    onClick={handleSend}
                    disabled={Boolean(fundamentalBlock) || !canSendAnything}
                    aria-label={editingMessage ? 'Saqlash' : 'Yuborish'}
                    className={`relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center text-[var(--accent)] font-bold border-0 outline-none ${
                      editingMessage ? 'lg-chat-amber' : 'lg-chat-accent'
                    } ${
                      !canSendAnything || fundamentalBlock
                        ? 'opacity-40 cursor-not-allowed'
                        : 'cursor-pointer'
                    }`}
                  >
                    <span className="relative z-10 flex items-center justify-center">
                      {fundamentalBlock || !canSendAnything ? (
                        <Ban size={21} strokeWidth={2.4} />
                      ) : editingMessage ? (
                        <Check size={23} strokeWidth={2.8} />
                      ) : (
                        <Send size={20} strokeWidth={2.2} className="translate-x-[1px] -translate-y-[0.5px]" />
                      )}
                    </span>
                  </LiquidCapsule>
                ) : showVoiceVideoInput ? (
                  <LiquidCapsule
                    key={`media-${mediaMode}`}
                    as={m.button}
                    type="button"
                    config={INPUT_CIRCLE_CONFIG}
                    radius={999}
                    initial={{ scale: 0.65, opacity: 0 }}
                    animate={{ scale: audioScale, opacity: 1 }}
                    exit={{ scale: 0.65, opacity: 0 }}
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.92 }}
                    transition={{ duration: 0.16 }}
                    style={{ touchAction: 'none', WebkitTapHighlightColor: 'transparent' }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={onMediaPointerDown}
                    onPointerMove={onMediaPointerMove}
                    onPointerUp={onMediaPointerUp}
                    onPointerCancel={onMediaPointerUp}
                    aria-label={mediaMode === 'voice' ? 'Ovozli xabar' : 'Video xabar'}
                    className={`relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center border-0 outline-none cursor-pointer ${
                      mediaMode === 'video'
                        ? 'lg-chat-accent-soft text-[var(--accent)]'
                        : 'text-[var(--accent)]'
                    }`}
                  >
                    <span className="relative z-10 flex items-center justify-center">
                      {mediaMode === 'voice' ? (
                        <Mic size={22} strokeWidth={2.2} />
                      ) : (
                        <Video size={22} strokeWidth={2.2} />
                      )}
                    </span>
                  </LiquidCapsule>
                ) : null}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      {/* Yashirin file input */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f || !validateFile(f)) return;
          setFile(f);
          triggerHaptic('light');
        }}
      />

      {/* Lazy panellar va modallar */}
      <div className="pointer-events-auto">
        {pickerEverOpened && (
          <Suspense fallback={null}>
            <EmojiStickerPicker
              isOpen={pickerOpen}
              onClose={() => setPickerOpen(false)}
              onSelectEmoji={handleInsertEmoji}
              onSelectSticker={handleSendSticker}
              onSelectGif={handleSendGif}
              isChannel={isChannel}
            />
          </Suspense>
        )}
        {attachSheetEverOpened && (
          <Suspense fallback={null}>
            <AttachmentSheet
              isOpen={attachSheetOpen}
              onClose={() => setAttachSheetOpen(false)}
              onSelect={handleAttachmentSelect}
              allowLocation={canSendLocation}
              allowPolls={canSendPolls}
            />
          </Suspense>
        )}
        {locationModalEverOpened && (
          <Suspense fallback={null}>
            <LocationShareModal
              isOpen={locationModalOpen}
              onClose={() => setLocationModalOpen(false)}
              onShare={handleShareLocation}
            />
          </Suspense>
        )}
        {pollModalEverOpened && (
          <Suspense fallback={null}>
            <PollCreateModal
              isOpen={pollModalOpen}
              onClose={() => setPollModalOpen(false)}
              onCreate={handleCreatePoll}
            />
          </Suspense>
        )}
      </div>
    </>
  );
};

export default memo(ChatInput);