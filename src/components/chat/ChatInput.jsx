import React, { useState, useRef, useEffect, memo, useMemo, useCallback } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import {
  Send, Mic, Video, X, Smile, Paperclip, Ban, Check, Lock, UserPlus, Unlock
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
import { lazy, Suspense } from 'react';
const EmojiStickerPicker = lazy(() => import('./EmojiStickerPicker'));
const AttachmentSheet = lazy(() => import('./AttachmentSheet'));
const LocationShareModal = lazy(() => import('./LocationShareModal'));
const PollCreateModal = lazy(() => import('./PollCreateModal'));
import { supabase } from '../../config/supabaseClient';
import { useTranslation } from '../../i18n';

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

  // LocationShareModal va boshqa joylardagi navigator.geolocation chaqiruvlarini
  // ilova ichida avtomatik Flutter GPS ga yo'naltirish (brauzerga xalaqit bermaydi)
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

const GEMINI_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY;;

const JORAAI_SYSTEM_PROMPT = `Siz JoraAI deb nomlangan aqlli va yordamchi sun'iy intellekt assistentisiz. 
Foydalanuvchi bilan do'stona va samimiy muloqot qilasiz. O'zingizni har doim faqat va faqat JoraAI deb tanishtirasiz. 
Sizga yuborilgan barcha fayllar, rasmlar, audio, video, stiker va matnlarni tahlil qila olasiz.`;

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
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_API_KEY}`,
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
        // Flutter tomonda hali qo'shilmagan bo'lsa, avtomatik brauzer recorderiga o'tadi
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
        // Flutter tomonda hali qo'shilmagan bo'lsa, avtomatik brauzer recorderiga o'tadi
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
// LIQUID GLASS TELEGRAM STYLED INPUT KOMPONENTI (MUALLAQ FLOATING REJIM)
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

  // Chat almashganda qoralamani (draft) yuklash
  useEffect(() => {
    if (!groupId || editingMessage) return;
    try {
      setText(localStorage.getItem(`chat_draft_${groupId}`) || '');
    } catch {
      setText('');
    }
  }, [groupId, editingMessage]);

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
  const [file, setFile] = useState(null);
  const [mediaMode, setMediaMode] = useState('voice');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);

  // PERFORMANCE: bu 4 ta panel/modal kodi faqat FOYDALANUVCHI ularni birinchi
  // marta ochganda yuklanadi (lazy chunk) — asosiy chat ekrani ular bilan
  // og'irlashmaydi, chunki aksariyat xabar yozish seansida ular umuman
  // ochilmasligi mumkin.
  const pickerEverOpened = useLazyMount(pickerOpen);
  const attachSheetEverOpened = useLazyMount(attachSheetOpen);
  const locationModalEverOpened = useLazyMount(locationModalOpen);
  const pollModalEverOpened = useLazyMount(pollModalOpen);
  const [isAiThinking, setIsAiThinking] = useState(false);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const pressTimer = useRef(null);
  const startX = useRef(0);
  const isProcessingRef = useRef(false);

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

  const canSendAnything = fundamentalBlock === null && (isPrivileged || isAiChat || (groupSettings?.allow_messages !== false && myPermissions.can_send_messages !== false));
  const isOnlyReading = isChannel && !isPrivileged;

  const showTextInputs = canSendAnything && !isOnlyReading;
  const showAttachmentInput = showTextInputs && (isPrivileged || isAiChat || (groupSettings?.allow_files !== false && myPermissions.can_send_media !== false));
  const showVoiceVideoInput = showTextInputs && (isPrivileged || isAiChat || (groupSettings?.allow_voice_notes !== false && myPermissions.can_send_voice_video_notes !== false));
  const canSendLocation = showTextInputs && (isPrivileged || isAiChat || (groupSettings?.allow_location !== false && myPermissions.can_send_location !== false));
  const canSendPolls = showTextInputs && isGroup && (isPrivileged || (groupSettings?.allow_polls !== false && myPermissions.can_send_polls !== false));

  useEffect(() => {
    return () => {
      if (pressTimer.current) clearTimeout(pressTimer.current);
    };
  }, []);

  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.content || '');
      if (showTextInputs) textareaRef.current?.focus();
    } else {
      setText('');
    }
  }, [editingMessage, showTextInputs]);

  useEffect(() => {
    if (!showTextInputs) {
      setPickerOpen(false);
      setAttachSheetOpen(false);
    }
  }, [showTextInputs]);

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
    dispatch(clearReplyTo());
    dispatch(clearEditingMessage());
    if (textareaRef.current) textareaRef.current.style.height = '44px';

    dispatchMessage(payload);
  }, [fundamentalBlock, isOnlyReading, canSendAnything, currentUser, text, file, editingMessage, dispatch, dispatchMessage]);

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
    setText((t) => t + emoji);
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
      // Flutter ilova ichida bo'lsa Native File Picker ishlaydi, brauzerda oddiy <input type="file">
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

    triggerSmartVibrate(50);
    startX.current = e.clientX;
    isProcessingRef.current = false;

    pressTimer.current = setTimeout(() => {
      if (mediaMode === 'voice') startVoiceRecording();
      else startVideoRecording();
    }, 250);
  };

  const finishRecording = async () => {
    if (isProcessingRef.current || !showVoiceVideoInput) return;
    try {
      isProcessingRef.current = true;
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

    if (!isRecording) {
      if (!isProcessingRef.current) {
        setMediaMode((prev) => (prev === 'voice' ? 'video' : 'voice'));
        triggerSmartVibrate(15);
      }
      return;
    }

    if (isProcessingRef.current) return;

    const diff = startX.current - e.clientX;
    if (diff > 80) {
      isProcessingRef.current = true;
      cancelRecording();
      triggerHaptic('notification');
      setTimeout(() => { isProcessingRef.current = false; }, 500);
      return;
    }

    await finishRecording();
  };

  const audioScale = isRecording && audioLevel > 0 ? 1 + audioLevel / 200 : 1;

  const glassStyle = "bg-white/60 dark:bg-neutral-900/60 backdrop-blur-2xl backdrop-saturate-150 border border-white/40 dark:border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.12),inset_0_1px_1px_0_rgba(255,255,255,0.4)] dark:shadow-[0_8px_32px_0_rgba(0,0,0,0.37),inset_0_1px_1px_0_rgba(255,255,255,0.05)]";

  if (fundamentalBlock) {
    return (
      <m.div
        initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 15 }}
        className="absolute bottom-0 left-0 right-0 w-full pb-safe z-40 p-3 flex items-center justify-center pointer-events-none transition-all duration-300"
      >
        {fundamentalBlock === 'join_required' ? (
          <button
            onClick={onJoin}
            className={`pointer-events-auto w-full max-w-md h-[52px] ${glassStyle} bg-blue-500/80 hover:bg-blue-600/90 text-[var(--accent)] font-semibold rounded-2xl flex items-center justify-center gap-2.5 transition-all active:scale-[0.98]`}
          >
            <UserPlus size={22} strokeWidth={2.5} />
            <span className="text-[16px]">{isChannel ? "Kanalga qo'shilish" : "Guruhga qo'shilish"}</span>
          </button>
        ) : (
          <div className={`pointer-events-auto flex items-center justify-between w-full max-w-2xl px-4 py-3 rounded-2xl gap-3 ${glassStyle}`}>
            <div className="flex items-center gap-3 text-neutral-800 dark:text-neutral-200">
              <Ban size={22} className="text-red-500 shrink-0" />
              <span className="text-[14px] font-medium leading-tight">{fundamentalBlock}</span>
            </div>
            {isPrivate && isBlocked && onUnblock && (
              <button
                onClick={onUnblock}
                className="text-xs font-bold text-[var(--accent)] hover:underline bg-[var(--accent)]/15 backdrop-blur-md px-3.5 py-2 rounded-xl transition-all active:scale-95 shrink-0 flex items-center gap-1.5 border border-[var(--accent)]/30"
              >
                <Unlock size={14} strokeWidth={2.5} />
                Ochish
              </button>
            )}
          </div>
        )}
      </m.div>
    );
  }

  if (isOnlyReading) {
    return (
      <m.div
        initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}
        className="absolute bottom-0 left-0 right-0 w-full pb-safe z-40 p-3 flex items-center justify-center pointer-events-none"
      >
        <div className={`pointer-events-auto flex items-center justify-center gap-2.5 text-neutral-600 dark:text-white/70 px-6 py-3 rounded-2xl ${glassStyle}`}>
          <Lock size={18} />
          <span className="text-[15px] font-medium">Kanalda faqat administratorlar yoza oladi</span>
        </div>
      </m.div>
    );
  }

  return (
    <m.div
      layout
      className="absolute bottom-5 left-0 right-0 w-full pb-safe z-40 px-3 py-2 flex flex-col gap-2 pointer-events-none bg-transparent"
    >
      <AnimatePresence>
        {isAiThinking && (
          <m.div
            initial={{ opacity: 0, y: 5, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 5, scale: 0.95 }}
            className={`pointer-events-auto self-center px-4 py-1.5 rounded-full text-[var(--accent)] text-xs font-semibold flex items-center gap-2 justify-center ${glassStyle}`}
          >
            <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-ping" />
            JoraAI javob tayyorlamoqda...
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {(replyTo || editingMessage || file) && (
          <m.div
            initial={{ height: 0, opacity: 0, y: 10 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: 10 }}
            className={`pointer-events-auto bottom-5 w-full px-4 py-2.5 rounded-2xl flex items-center gap-3.5 overflow-hidden transition-all ${glassStyle}`}
          >
            <div className={`w-1 h-9 rounded-full shrink-0 ${editingMessage ? 'bg-amber-400' : 'bg-[var(--accent)]'}`} />
            <div className="flex-1 min-w-0">
              <p className={`text-[11px] font-bold uppercase tracking-wider ${editingMessage ? 'text-amber-500' : 'text-[var(--accent)]'}`}>
                {editingMessage ? 'Tahrirlash' : file ? `Fayl biriktirildi · ${formatBytes(file.size)}` : 'Javob'}
              </p>
              <p className="text-sm text-neutral-800 dark:text-white/90 truncate mt-0.5">
                {editingMessage?.content || file?.name || replyTo?.content || (replyTo?.message_type === 'image' ? '📷 Rasm' : replyTo?.message_type === 'video' ? '📹 Video' : 'Media')}
              </p>
            </div>
            <button
              onClick={() => { setFile(null); dispatch(clearReplyTo()); dispatch(clearEditingMessage()); if (editingMessage) setText(''); }}
              className="p-1.5 hover:bg-black/5 dark:hover:bg-white/10 rounded-full transition-colors active:scale-90 shrink-0"
            >
              <X size={18} className="text-neutral-500 dark:text-white/50" />
            </button>
          </m.div>
        )}
      </AnimatePresence>

      <div className="flex items-end justify-between w-full gap-2.5 pointer-events-none">
        <AnimatePresence>
          {showAttachmentInput && !isRecording && (
            <m.button
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              onClick={() => setAttachSheetOpen(true)}
              className={`pointer-events-auto bottom-5 w-[48px] h-[48px] rounded-full flex items-center justify-center shrink-0 text-[var(--accent)] hover:scale-105 active:scale-95 transition-all ${glassStyle}`}
            >
              <Paperclip size={22} strokeWidth={2.2} className="-rotate-45" />
            </m.button>
          )}
        </AnimatePresence>

        <m.div
          layout
          className={`pointer-events-auto flex-1 min-h-[48px] rounded-[26px] flex items-end transition-all duration-300 relative ${glassStyle} ${isRecording
              ? 'border-red-500/40 shadow-[0_0_25px_rgba(239,68,68,0.25)]'
              : 'focus-within:border-[var(--accent)]/50'
            }`}
        >
          {isRecording ? (
            <div className="flex items-center w-full px-4 h-[48px] gap-3">
              <m.span
                animate={{ scale: [1, 1.3, 1], opacity: [1, 0.6, 1] }}
                transition={{ repeat: Infinity, duration: 1 }}
                className="w-3.5 h-3.5 bg-red-500 rounded-full shadow-[0_0_12px_rgba(239,68,68,0.9)] shrink-0"
              />
              <span className="flex-1 font-mono text-red-500 dark:text-red-400 text-[17px] tracking-wide font-semibold">{formatDuration(duration)}</span>
              <m.div
                animate={{ x: [0, -6, 0] }}
                transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
                className="text-[13px] text-red-500/80 dark:text-white/60 font-semibold uppercase tracking-tight flex items-center gap-1.5"
              >
                <span>←</span> Bekor qilish
              </m.div>
            </div>
          ) : (
            <>
              <button
                onClick={handleOpenPicker}
                disabled={!showTextInputs}
                className={`p-3 shrink-0 transition-all ${showTextInputs ? 'text-neutral-500 dark:text-white/50 hover:text-neutral-800 dark:hover:text-white active:scale-90' : 'text-neutral-300 dark:text-white/10 cursor-not-allowed'}`}
              >
                <Smile size={24} />
              </button>

              <textarea
                ref={textareaRef}
                value={text}
                onChange={(e) => { setText(e.target.value); onTyping?.(); }}
                disabled={!showTextInputs}
                placeholder={
                  !canSendAnything ? t('common.error') :
                    file ? t('chat.type_message') :
                      t('chat.type_message')
                }
                className={`flex-1 w-[100px] py-3 bg-transparent text-neutral-900 dark:text-white outline-none resize-none text-[16px] min-h-[44px] max-h-[160px] custom-scrollbar leading-[1.3] placeholder:text-neutral-400 dark:placeholder:text-white/40 transition-opacity duration-300 ${!showTextInputs ? 'opacity-50 cursor-not-allowed' : ''}`}
                rows={1}
                onInput={(e) => {
                  e.target.style.height = 'auto';
                  e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 768) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
              />
            </>
          )}
        </m.div>

        <div className="pointer-events-auto shrink-0 h-[48px] w-[48px] relative flex items-center justify-center">
          <AnimatePresence mode="wait">
            {isRecording ? (
              <m.button
                key="finish-recording"
                initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}
                onClick={finishRecording}
                className={`w-[48px]  h-[48px] rounded-full flex items-center justify-center text-white bg-[var(--accent)] hover:opacity-95 active:scale-95 transition-all shadow-[0_4px_20px_rgba(59,130,246,0.4)] ${glassStyle}`}
              >
                <Check size={24} strokeWidth={3} />
              </m.button>
            ) : (text.trim() || file) ? (
              <m.button
                key="send"
                initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}
                onClick={handleSend}
                disabled={fundamentalBlock || !canSendAnything}
                className={`w-[48px] h-[48px] rounded-full flex items-center justify-center text-white active:scale-95 transition-all ${glassStyle} ${editingMessage ? 'bg-amber-500 hover:bg-amber-600 shadow-[0_4px_20px_rgba(245,158,11,0.4)]' : 'bg-[var(--accent)] hover:opacity-95 shadow-[0_4px_20px_rgba(59,130,246,0.4)]'
                  } ${(!canSendAnything || fundamentalBlock) ? 'opacity-40 cursor-not-allowed' : ''}`}
              >
                {fundamentalBlock || !canSendAnything ? (
                  <Ban size={22} />
                ) : (
                  <Send size={20} fill="var(--accent)" className="ml-0.5 text-[var(--accent)] " />
                )}
              </m.button>
            ) : showVoiceVideoInput ? (
              <m.button
                key="media"
                initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: audioScale, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}
                transition={{ duration: 0.15 }}
                style={{ touchAction: 'none' }}
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={onMediaPointerDown}
                onPointerUp={onMediaPointerUp}
                onPointerCancel={onMediaPointerUp}
                onPointerLeave={(e) => { if (isRecording) onMediaPointerUp(e); }}
                className={`w-[48px] h-[48px] rounded-full flex items-center justify-center active:scale-95 transition-all ${glassStyle} ${mediaMode === 'voice'
                    ? 'text-neutral-700 dark:text-white/80 hover:text-neutral-900 dark:hover:text-white'
                    : 'text-[var(--accent)] bg-[var(--accent)]/15 border-[var(--accent)]/40 shadow-[0_4px_20px_rgba(59,130,246,0.2)]'
                  }`}
              >
                {mediaMode === 'voice' ? <Mic size={24} /> : <Video size={24} />}
              </m.button>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files[0];
          e.target.value = '';
          if (!f || !validateFile(f)) return;
          setFile(f);
          triggerHaptic('light');
        }}
      />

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
    </m.div>
  );
};

export default memo(ChatInput);
