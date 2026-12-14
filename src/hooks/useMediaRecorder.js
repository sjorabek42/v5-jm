import { useState, useRef, useCallback, useMemo, useEffect } from 'react';

export const useMediaRecorder = () => {
  const [recordingState, setRecordingState] = useState('idle');
  const [recordingType, setRecordingType] = useState(null);
  const [duration, setDuration] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [previewStream, setPreviewStream] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const durationRef = useRef(0);
  const analyserRef = useRef(null);
  const audioContextRef = useRef(null);
  const animationRef = useRef(null);
  const streamRef = useRef(null);
  const facingModeRef = useRef('user');
  const recordingTypeRef = useRef(null);

  // TAYMER BOSHQARUVI
  const startTimer = useCallback(() => {
    setDuration(0);
    durationRef.current = 0;
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setDuration((prev) => {
        const next = prev + 1;
        durationRef.current = next;
        return next;
      });
    }, 1000);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // AUDIO TO'LQINLAR VA XOTIRANI TOZALASH (AudioContext leak fix)
  const stopAudioAnalyser = useCallback(() => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    if (audioContextRef.current) {
      if (audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  const startAudioAnalyser = useCallback((stream) => {
    try {
      stopAudioAnalyser();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      const audioContext = new AudioCtx();
      audioContextRef.current = audioContext;

      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animationRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      console.error("Audio analyser error:", e);
    }
  }, [stopAudioAnalyser]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setPreviewStream(null);
  }, []);

  // OVOZ YOZISH (Safari / iOS moslashuvchanligi bilan)
  const startVoiceRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      }

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.start();
      recordingTypeRef.current = 'voice';
      setRecordingState('recording');
      setRecordingType('voice');
      startTimer();
      startAudioAnalyser(stream);
    } catch (err) {
      console.error("Mic error:", err);
    }
  }, [startTimer, startAudioAnalyser]);

  // VIDEO YOZISH
  const startVideoRecording = useCallback(async (isFlip = false) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: facingModeRef.current,
          width: { ideal: 400 },
          height: { ideal: 400 },
          aspectRatio: 1,
        },
      });

      streamRef.current = stream;
      setPreviewStream(stream);

      let mimeType = 'video/webm';
      if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')) {
        mimeType = 'video/webm;codecs=vp9,opus';
      } else if (MediaRecorder.isTypeSupported('video/mp4')) {
        mimeType = 'video/mp4';
      }

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      if (!isFlip) chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.start();
      recordingTypeRef.current = 'video';
      setRecordingState('recording');
      setRecordingType('video');

      if (!isFlip) startTimer();
      startAudioAnalyser(stream);
    } catch (err) {
      console.error("Video error:", err);
    }
  }, [startTimer, startAudioAnalyser]);

  const flipCamera = useCallback(async () => {
    if (recordingState !== 'recording' || recordingTypeRef.current !== 'video') return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    facingModeRef.current = facingModeRef.current === 'user' ? 'environment' : 'user';
    stopStream();
    await startVideoRecording(true);
  }, [recordingState, startVideoRecording, stopStream]);

  // TO'XTATISH VA YUBORISH
  const stopRecording = useCallback(() => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      let isResolved = false;

      const currentType = recordingTypeRef.current;

      const cleanup = () => {
        stopTimer();
        stopAudioAnalyser();
        stopStream();
        recordingTypeRef.current = null;
        setRecordingState('idle');
        setRecordingType(null);
        setDuration(0);
        durationRef.current = 0;
        chunksRef.current = [];
      };

      const finalize = () => {
        if (isResolved) return;
        isResolved = true;

        try {
          const defaultMime = currentType === 'video' ? 'video/webm' : 'audio/webm';
          const blobMime = chunksRef.current[0]?.type || defaultMime;
          const blob = new Blob(chunksRef.current, { type: blobMime });
          const ext = blobMime.includes('mp4') ? 'mp4' : 'webm';
          const file = new File([blob], `${currentType || 'media'}_${Date.now()}.${ext}`, { type: blobMime });

          const result = {
            file,
            duration: durationRef.current,
            type: currentType,
            messageType: currentType === 'video' ? 'video_note' : 'voice_note',
          };

          cleanup();
          resolve(result);
        } catch (e) {
          console.error("Fayl yaratishda xato:", e);
          cleanup();
          resolve(null);
        }
      };

      if (!recorder || recorder.state === 'inactive') {
        finalize();
        return;
      }

      recorder.onstop = finalize;

      try {
        if (recorder.state === 'recording') {
          recorder.requestData();
        }
        recorder.stop();
      } catch (err) {
        console.error("Recorder stop xatosi:", err);
        finalize();
      }

      setTimeout(() => {
        if (!isResolved) {
          console.warn("MediaRecorder osilib qoldi, majburiy jo'natilmoqda...");
          finalize();
        }
      }, 1000);
    });
  }, [stopTimer, stopAudioAnalyser, stopStream]);

  const cancelRecording = useCallback(() => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.onstop = null;
      if (mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    }
    stopTimer();
    stopAudioAnalyser();
    stopStream();
    recordingTypeRef.current = null;
    chunksRef.current = [];
    setRecordingState('idle');
    setRecordingType(null);
    setDuration(0);
    durationRef.current = 0;
  }, [stopTimer, stopAudioAnalyser, stopStream]);

  // Unmount bo'lganda barcha ochiq resurslarni tozalash
  useEffect(() => {
    return () => {
      cancelRecording();
    };
  }, [cancelRecording]);

  return useMemo(
    () => ({
      isRecording: recordingState === 'recording',
      recordingState,
      recordingType,
      duration,
      audioLevel,
      stream: previewStream,
      flipCamera,
      startVoiceRecording,
      startVideoRecording,
      stopRecording,
      cancelRecording,
    }),
    [
      recordingState,
      recordingType,
      duration,
      audioLevel,
      previewStream,
      flipCamera,
      startVoiceRecording,
      startVideoRecording,
      stopRecording,
      cancelRecording,
    ]
  );
};

export default useMediaRecorder;
