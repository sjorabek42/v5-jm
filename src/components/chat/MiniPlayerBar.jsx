import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { m, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { 
  Play, Pause, X, Mic, Music, Video as VideoIcon, 
  SkipBack, SkipForward, ChevronDown, ListMusic,
  Shuffle, Repeat, Repeat1, Heart,
  Volume2, Volume1, VolumeX, MoreHorizontal, MessageSquare, Cast, MapPin,
} from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { 
  selectAudio, 
  setTrack, 
  setIsPlaying, 
  updateProgress, 
  stopAudio 
} from '../../redux/audioSlice';
import { useIsDesktop } from '../../hooks/useIsDesktop';

const TYPE_ICON = { voice_note: Mic, voice: Mic, audio: Music, music: Music, video_note: VideoIcon };
const DEFAULT_COVER = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRFeEIuXJ6R__zh9_luOSQt0D-Jl-wbUobHI0YihyYyHw&s=10';

const formatTime = (seconds) => {
  if (!seconds || isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const getAudioUrl = (msg) => {
  if (!msg) return null;
  return msg.file_url || msg.audioUrl || msg.mediaUrl || msg.url || msg.audio_url || msg.extra?.file_url || msg.payload?.file_url || null;
};

const isAudioMessage = (msg) => {
  if (!msg) return false;
  const type = (msg.type || msg.media_type || msg.message_type || '').toLowerCase();
  const fileType = (msg.file_type || msg.mime_type || msg.mimeType || '').toLowerCase();
  const url = getAudioUrl(msg) || '';

  const isTypeAudio = ['audio', 'music', 'voice', 'voice_note'].includes(type);
  const isMimeAudio = fileType.includes('audio');
  const isUrlAudio = /\.(mp3|wav|m4a|aac|ogg|flac|webm)($|\?)/i.test(url);

  return isTypeAudio || isMimeAudio || isUrlAudio;
};

// Kreativ Logika: Rasm ichidan dominant rangni hisoblab oluvchi tekin, tez va oflayn xizmat!
const getDominantColor = (imageUrl) => {
  return new Promise((resolve, reject) => {
    if (!imageUrl) return reject('No image');
    const img = new Image();
    img.crossOrigin = 'Anonymous'; // CORS ni chetlab o'tish uchun
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 50;
        canvas.height = 50;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 50, 50);
        const data = ctx.getImageData(0, 0, 50, 50).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
        const count = data.length / 4;
        let finalR = Math.round(r / count);
        let finalG = Math.round(g / count);
        let finalB = Math.round(b / count);
        
        // Agar rasm judayam qora bo'lsa, uni biroz ochroq qilamizki, player chiroyli tursin
        if (finalR < 40 && finalG < 40 && finalB < 40) {
          finalR += 40; finalG += 40; finalB += 40;
        }
        
        resolve([finalR, finalG, finalB]);
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = reject;
    img.src = imageUrl;
  });
};

const MiniPlayerBar = ({ groupId: propGroupId, messages = [], onJumpToMessage }) => {
  const dispatch = useDispatch();
  const { currentTrack, isPlaying } = useSelector(selectAudio);
  const audioRef = useRef(null);
  const location = useLocation();
  const isDesktop = useIsDesktop();
  const isSettings = (!location.pathname.startsWith('/settings') || isDesktop);
  const activeGroupId = currentTrack?.groupId;

  const [isExpanded, setIsExpanded] = useState(false);
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [isLiked, setIsLiked] = useState(false);
  const [dbAudioMessages, setDbAudioMessages] = useState([]);
  
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); 

  // Dinamik ranglar uchun state
  const [themeColors, setThemeColors] = useState({
    light: 'rgb(158, 27, 50)', // Default qizil rang
    dark: 'rgb(43, 3, 9)',     // To'q qizil
    bg: 'rgb(29, 5, 8)'        // Asosiy orqa fon qora-qizil
  });

  // Qo'shiq o'zgarganda rangni ajratib olish (yoki else variantga o'tish)
  useEffect(() => {
    if (!currentTrack) return;
    const coverUrl = currentTrack?.coverUrl || DEFAULT_COVER;

    const extractColors = async () => {
      try {
        const [r, g, b] = await getDominantColor(coverUrl);
        setThemeColors({
          light: `rgb(${r}, ${g}, ${b})`,
          dark: `rgb(${Math.floor(r * 0.35)}, ${Math.floor(g * 0.35)}, ${Math.floor(b * 0.35)})`,
          bg: `rgb(${Math.floor(r * 0.15)}, ${Math.floor(g * 0.15)}, ${Math.floor(b * 0.15)})`,
        });
      } catch (error) {
        // ELSE VARIANT: Agar server/API ishlamasa yoki cors bo'lsa default ajoyib qizil rang ishlaydi
        setThemeColors({
          light: 'rgb(158, 27, 50)',
          dark: 'rgb(43, 3, 9)',
          bg: 'rgb(29, 5, 8)'
        });
      }
    };
    extractColors();
  }, [currentTrack?.coverUrl, currentTrack?.id]);

  useEffect(() => {
    if (!activeGroupId) return;
    let isMounted = true;

    const fetchAllGroupAudios = async () => {
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .eq('group_id', activeGroupId)
          .or('message_type.eq.audio,message_type.eq.voice,message_type.eq.music,mime_type.ilike.%audio%')
          .order('created_at', { ascending: true });

        if (!error && data && isMounted) setDbAudioMessages(data);
      } catch (err) {
        console.error("Audio yuklashda xatolik:", err);
      }
    };

    fetchAllGroupAudios();
    return () => { isMounted = false; };
  }, [activeGroupId]);

  const audioPlaylist = useMemo(() => {
    const map = new Map();
    const addMessageToMap = (msg) => {
      if (isAudioMessage(msg)) {
        const id = msg.id || msg._id;
        if (id && !map.has(String(id))) map.set(String(id), msg);
      }
    };

    dbAudioMessages.forEach(addMessageToMap);
    if (Array.isArray(messages)) messages.forEach(addMessageToMap);

    return Array.from(map.values()).sort((a, b) => {
      return new Date(a.created_at || Date.now()).getTime() - new Date(b.created_at || Date.now()).getTime();
    });
  }, [dbAudioMessages, messages]);

  const currentIndex = useMemo(() => {
    if (!currentTrack || !audioPlaylist.length) return -1;
    return audioPlaylist.findIndex((m) => String(m.id || m._id) === String(currentTrack.id));
  }, [currentTrack, audioPlaylist]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack?.url) {
      audio.pause();
      audio.src = '';
      return;
    }

    if (audio.src !== currentTrack.url) {
      audio.src = currentTrack.url;
      audio.currentTime = 0;
      if (isPlaying) audio.play().catch(e => console.log("Audio play error:", e));
    } else {
      if (isPlaying && audio.paused) audio.play().catch(e => console.log("Audio play error:", e));
      else if (!isPlaying && !audio.paused) audio.pause();
    }
  }, [currentTrack?.url, isPlaying]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      dispatch(updateProgress(audioRef.current.currentTime));
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
      audioRef.current.volume = volume;
    }
  };

  const togglePlay = (e) => {
    if (e) e.stopPropagation();
    dispatch(setIsPlaying(!isPlaying));
  };

  const handleSeek = (e) => {
    const newTime = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
      dispatch(updateProgress(newTime));
    }
  };

  const handleVolumeChange = (e) => {
    const newVol = parseFloat(e.target.value);
    setVolume(newVol);
    if (audioRef.current) {
      audioRef.current.volume = newVol;
      setIsMuted(newVol === 0);
    }
  };

  const toggleMute = () => {
    if (audioRef.current) {
      const nextMute = !isMuted;
      audioRef.current.muted = nextMute;
      setIsMuted(nextMute);
    }
  };

  const toggleRepeat = () => {
    if (repeatMode === 'off') setRepeatMode('all');
    else if (repeatMode === 'all') setRepeatMode('one');
    else setRepeatMode('off');
  };

  const playTrackItem = (item) => {
    if (!item) return;
    const url = getAudioUrl(item);
    if (!url) return;
    
    dispatch(setTrack({
      id: item.id || item._id,
      url,
      title: item.file_name || item.fileName || item.title || 'Audio xabar',
      senderName: item.sender_name || item.artist || 'Foydalanuvchi',
      type: item.message_type || item.type || 'audio',
      messageId: item.id || item._id,
      groupId: activeGroupId,
      coverUrl: item.coverUrl || null // Agar serverda cover bo'lsa
    }));
    dispatch(setIsPlaying(true));
  };

  const playNext = (e) => {
    if (e) e.stopPropagation();
    if (!audioPlaylist.length) return;

    let nextIdx = currentIndex + 1;

    if (isShuffle && audioPlaylist.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * audioPlaylist.length);
      } while (nextIdx === currentIndex);
    } else if (nextIdx >= audioPlaylist.length) {
      nextIdx = repeatMode === 'all' ? 0 : -1;
    }

    if (nextIdx !== -1 && audioPlaylist[nextIdx]) playTrackItem(audioPlaylist[nextIdx]);
    else dispatch(setIsPlaying(false));
  };

  const playPrev = (e) => {
    if (e) e.stopPropagation();
    if (!audioPlaylist.length) return;

    let prevIdx = currentIndex - 1;
    if (prevIdx < 0) prevIdx = repeatMode === 'all' ? audioPlaylist.length - 1 : 0;
    
    if (audioPlaylist[prevIdx]) playTrackItem(audioPlaylist[prevIdx]);
  };

  const handleAudioEnded = () => {
    if (repeatMode === 'one') {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play();
      }
    } else {
      playNext();
    }
  };

  const handleClose = (e) => {
    if (e) e.stopPropagation();
    dispatch(stopAudio());
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
    }
  };

  const handleJumpToMessageClick = (e) => {
    if (e) e.stopPropagation();
    const messageId = currentTrack?.messageId || currentTrack?.id;
    if (messageId && onJumpToMessage) {
      setIsExpanded(false);
      onJumpToMessage(messageId);
    }
  };

  if (!currentTrack) return null;

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;
  const Icon = TYPE_ICON[currentTrack.type] || Music;
  const isMusic = currentTrack.type === 'audio' || currentTrack.type === 'music';
  
  const trackTitle = currentTrack.title || (isMusic ? 'Musiqa trek' : 'Ovozli xabar');
  const artistName = currentTrack.senderName || (isMusic ? 'Ijrochi' : 'Suhbatdosh');

  // Dinamik rang o'zgaruvchilari (sekin silliq o'tish uchun CSS string tayyorlash)
  const dynamicGradient = `linear-gradient(135deg, ${themeColors.light} 0%, ${themeColors.dark} 100%)`;
  const dynamicFadeBg = `linear-gradient(180deg, rgba(0,0,0,0.2) 0%, transparent 40%, ${themeColors.bg} 100%)`;

  return (
    <>
      <audio 
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleAudioEnded}
        className="hidden"
      />

      {/* ================= MINIMIZED PLAYER BAR ================= */}
      <AnimatePresence>
        {!isExpanded && (
          <m.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            // Positsiya muammosi to'g'rilandi: max-w ishlatildi, endi ekrandan toshib ketmaydi!
            className={`${!isSettings?"hidden":"fixed"} mb-[30px] bottom-20 left-4 right-4 md:right-6 md:left-auto md:w-[380px] max-w-[calc(100vw-2rem)] z-40`}
          >
            <m.div
              onClick={() => setIsExpanded(true)}
              animate={{ backgroundColor: themeColors.bg }}
              transition={{ duration: 0.5, ease: "easeInOut" }} // Asta-sekin fon rangi o'zgarishi
              className="w-full flex items-center justify-between gap-3 backdrop-blur-2xl border border-white/10 shadow-2xl rounded-2xl p-2.5 cursor-pointer transition-shadow hover:shadow-[0_8px_30px_rgba(0,0,0,0.5)] group"
            >
              <m.div 
                animate={{ background: dynamicGradient }}
                transition={{ duration: 0.5, ease: "easeInOut" }}
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 relative overflow-hidden shadow-inner`}
              >
                <img 
                  src={currentTrack?.coverUrl || DEFAULT_COVER} 
                  alt="cover" 
                  className="absolute inset-0 w-full h-full object-cover opacity-50 group-hover:scale-110 transition-transform duration-500"
                />
                <Icon size={22} className="text-white drop-shadow-md relative z-10" />
              </m.div>

              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h4 className="text-[14px] font-semibold text-white truncate leading-snug">{trackTitle}</h4>
                <p className="text-[12px] text-white/60 truncate">{artistName}</p>
              </div>

              <div className="flex items-center gap-2 pr-1" onClick={(e) => e.stopPropagation()}>
                <button onClick={togglePlay} className="text-white p-1.5 hover:scale-110 active:scale-95 transition-transform">
                  {!isPlaying ? <Play size={22} fill="white" /> : <Pause size={22} fill="white" />}
                </button>
                <button onClick={playNext} className="text-white/70 hover:text-white p-1 hover:scale-110 transition-all">
                  <SkipForward size={22} fill="currentColor" />
                </button>
                <button onClick={handleClose} className="text-white/40 hover:text-white p-1 transition-colors ml-1">
                  <X size={18} />
                </button>
              </div>
            </m.div>

            <div className="absolute bottom-0 left-4 right-4 h-[2px] bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-white/90 transition-all duration-150" style={{ width: `${progressPercent}%` }} />
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* ================= FULLSCREEN / RESPONSIVE EXPANDED PLAYER ================= */}
      <AnimatePresence>
        {isExpanded && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center overflow-hidden font-sans bg-black/80 backdrop-blur-xl md:p-6">
            
            <m.div
              initial={{ opacity: 0, scale: 0.95, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0, backgroundColor: themeColors.bg }}
              exit={{ opacity: 0, scale: 0.95, y: 30 }}
              transition={{ duration: 0.2, ease: "easeOut", backgroundColor: { duration: 2.5, ease: "easeInOut" } }}
              className="relative w-full h-full md:max-w-4xl md:h-[620px] md:rounded-3xl border-0 md:border md:border-white/15 overflow-hidden text-white flex flex-col md:flex-row shadow-2xl"
            >
              
              {/* 📱 MOBILE VIEW (< md) */}
              <div className="md:hidden flex flex-col justify-between h-full w-full relative z-10 overflow-hidden">
                {/* Artwork Layer with Dynamic Colors */}
                <div className="absolute top-0 left-0 right-0 h-[58%] overflow-hidden pointer-events-none z-0">
                  <m.div 
                    animate={{ background: dynamicGradient }}
                    transition={{ duration: 0.5, ease: "easeInOut" }}
                    className="w-full h-full flex items-center justify-center relative"
                  >
                    <img
                      src={currentTrack?.coverUrl || DEFAULT_COVER}
                      alt={trackTitle}
                      className="w-full h-full object-cover object-center rounded-3xl opacity-80"
                    />
                    <m.div 
                      animate={{ background: dynamicGradient }}
                      transition={{ duration: 0.5 }}
                      className="absolute inset-0 blur-3xl opacity-30 scale-125" 
                    />
                  </m.div>
                  <m.div 
                    animate={{ background: dynamicFadeBg }}
                    transition={{ duration: 0.5, ease: "easeInOut" }}
                    className="absolute inset-0" 
                  />
                </div>

                {/* Top Header */}
                <div className="relative z-20 pt-10 px-6 flex items-center justify-between">
                  <button onClick={handleJumpToMessageClick} className="p-2 -ml-2 text-white/90 hover:text-white" title="Xabarga o'tish">
                    <MapPin size={24} />
                  </button>
                  <div className="w-10 h-1.5 bg-white/30 rounded-full" />
                  <button onClick={() => setIsExpanded(false)} className="p-2 -mr-2 text-white/90 hover:text-white">
                    <ChevronDown size={28} />
                  </button>
                </div>

                {/* Bottom Controls */}
                <div className="relative z-20 px-8 pb-8 pt-4 flex flex-col gap-5 mt-auto">
                  <div className="flex items-center justify-between">
                    <div className="min-w-0 flex-1 pr-3">
                      <h2 className="text-[24px] font-bold text-white tracking-tight truncate drop-shadow-md">{trackTitle}</h2>
                      <p className="text-[17px] text-white/80 font-medium truncate mt-0.5 drop-shadow-sm">{artistName}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => setIsLiked(!isLiked)} className="p-3 rounded-full bg-white/10 backdrop-blur-md">
                        <Heart size={20} fill={isLiked ? "#fff" : "none"} className={isLiked ? "text-white" : "text-white/90"} />
                      </button>
                    </div>
                  </div>

                  {/* Scrubber */}
                  <div className="space-y-2">
                    <div className="relative w-full h-1.5 bg-white/20 rounded-full cursor-pointer flex items-center">
                      <div className="absolute top-0 left-0 h-full bg-white rounded-full" style={{ width: `${progressPercent}%` }} />
                      <input
                        type="range"
                        min="0"
                        max={duration || 0}
                        step="0.1"
                        value={currentTime}
                        onChange={handleSeek}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                    <div className="flex justify-between text-[12px] font-medium text-white/70 tracking-wider">
                      <span>{formatTime(currentTime)}</span>
                      <span>-{formatTime(duration - currentTime)}</span>
                    </div>
                  </div>

                  {/* Play Buttons */}
                  <div className="flex items-center justify-around py-2">
                    <button onClick={() => setIsShuffle(!isShuffle)} className={`p-2 transition-colors ${isShuffle ? 'text-white' : 'text-white/50'}`}>
                      <Shuffle size={22} />
                    </button>
                    <button onClick={playPrev} className="text-white active:scale-90 transition-transform">
                      <SkipBack size={38} fill="currentColor" />
                    </button>
                    <button onClick={togglePlay} className="text-black p-4 rounded-full bg-white backdrop-blur-lg hover:scale-105 active:scale-95 transition-transform shadow-[0_0_20px_rgba(255,255,255,0.3)]">
                      {!isPlaying ? <Play size={36} fill="black" className="ml-1" /> : <Pause size={36} fill="black" />}
                    </button>
                    <button onClick={playNext} className="text-white active:scale-90 transition-transform">
                      <SkipForward size={38} fill="currentColor" />
                    </button>
                    <button onClick={toggleRepeat} className={`p-2 transition-colors ${repeatMode !== 'off' ? 'text-white' : 'text-white/50'}`}>
                      {repeatMode === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
                    </button>
                  </div>

                  {/* Volume Controls & Footer Actions */}
                  <div className="flex items-center gap-3 pt-2 px-1">
                    <button onClick={toggleMute} className="text-white/70 hover:text-white">
                      {isMuted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                    </button>
                    <div className="flex-1 relative h-1 bg-white/20 rounded-full flex items-center">
                      <div className="absolute top-0 left-0 h-full bg-white/90 rounded-full" style={{ width: `${isMuted ? 0 : volume * 100}%` }} />
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={isMuted ? 0 : volume}
                        onChange={handleVolumeChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-around pt-3 text-white/60">
                    <button onClick={handleClose} className="hover:text-white transition-colors p-2">
                      <X size={22} />
                    </button>
                    <button className="hover:text-white transition-colors p-2">
                      <Cast size={22} />
                    </button>
                    <button onClick={() => setShowPlaylist(!showPlaylist)} className="hover:text-white transition-colors p-2">
                      <ListMusic size={22} />
                    </button>
                  </div>
                </div>
              </div>


              {/* 🖥️ DESKTOP & TABLET VIEW (>= md) */}
              <div className="hidden md:flex w-full h-full">
                
                {/* Left Side: Big Album Artwork & Info */}
                <m.div 
                  animate={{ background: dynamicGradient }}
                  transition={{ duration: 0.5, ease: "easeInOut" }}
                  className="w-1/2 h-full relative p-8 flex flex-col justify-between overflow-hidden shadow-[inset_-10px_0_30px_rgba(0,0,0,0.3)]"
                >
                  <div className="flex items-center justify-between z-10">
                    <button onClick={handleJumpToMessageClick} className="p-2.5 rounded-full bg-black/30 backdrop-blur-md text-white/80 hover:text-white hover:bg-black/50 transition-all" title="Xabarga o'tish">
                      <MapPin size={20} />
                    </button>
                    <span className="text-[11px] uppercase tracking-[0.2em] text-white/70 font-bold">Hozir Ijro Etilmoqda</span>
                    <button onClick={() => setIsLiked(!isLiked)} className="p-2.5 rounded-full bg-black/30 backdrop-blur-md text-white/80 hover:text-white hover:bg-black/50 transition-all">
                      <Heart size={20} fill={isLiked ? "#fff" : "none"} />
                    </button>
                  </div>

                  {/* Central Visualizer / Image */}
                  <div className="my-auto flex flex-col items-center justify-center z-10">
                    <m.div 
                      animate={{ scale: isPlaying ? 1.03 : 0.98 }}
                      transition={{ type: "spring", stiffness: 200, damping: 20 }}
                      className="w-64 h-64 rounded-3xl bg-white/5 backdrop-blur-xl border border-white/20 shadow-[0_30px_60px_rgba(0,0,0,0.6)] flex items-center justify-center relative group"
                    >
                      <img
                        src={currentTrack?.coverUrl || DEFAULT_COVER}
                        alt={trackTitle}
                        className="w-full h-full object-cover object-center rounded-3xl transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </m.div>
                  </div>

                  <div className="z-10 bg-black/20 p-4 rounded-2xl backdrop-blur-sm border border-white/5">
                    <h2 className="text-2xl font-bold text-white truncate drop-shadow-md">{trackTitle}</h2>
                    <p className="text-lg text-white/70 font-medium truncate mt-1">{artistName}</p>
                  </div>

                  <m.div 
                    animate={{ background: `linear-gradient(0deg, ${themeColors.bg} 0%, transparent 100%)` }}
                    transition={{ duration: 0.5 }}
                    className="absolute inset-0 z-0 opacity-80" 
                  />
                </m.div>

                {/* Right Side: Controls & Queue */}
                <m.div 
                  animate={{ backgroundColor: themeColors.bg }}
                  transition={{ duration: 0.5, ease: "easeInOut" }}
                  className="w-1/2 h-full p-8 flex flex-col justify-between border-l border-white/10"
                >
                  <div className="flex items-center justify-end gap-3">
                    <button onClick={() => setIsExpanded(false)} className="hover:bg-white/10 p-2 rounded-full text-white/60 hover:text-white transition-all">
                      <ChevronDown size={24} />
                    </button>
                    <button onClick={handleClose} className="hover:bg-white/10 p-2 rounded-full text-white/60 hover:text-white transition-all">
                      <X size={22} />
                    </button>
                  </div>

                  {!showPlaylist ? (
                    <div className="my-auto flex flex-col gap-10">
                      <div className="z-10 text-center">
                        <h2 className="text-3xl font-bold text-white truncate">{trackTitle}</h2>
                        <p className="text-xl text-white/60 font-medium truncate mt-2">{artistName}</p>
                      </div>

                      <div className="space-y-3 px-4">
                        <div className="relative w-full h-2 bg-white/10 rounded-full cursor-pointer flex items-center group">
                          <div className="absolute top-0 left-0 h-full bg-white rounded-full group-hover:bg-[#ff4b4b] transition-colors" style={{ width: `${progressPercent}%` }} />
                          <input
                            type="range"
                            min="0"
                            max={duration || 0}
                            step="0.1"
                            value={currentTime}
                            onChange={handleSeek}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>
                        <div className="flex justify-between text-sm font-semibold text-white/40 tracking-wide">
                          <span>{formatTime(currentTime)}</span>
                          <span>-{formatTime(duration - currentTime)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-8">
                        <button onClick={() => setIsShuffle(!isShuffle)} className={`p-2 transition-all hover:scale-110 ${isShuffle ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]' : 'text-white/40'}`}>
                          <Shuffle size={22} />
                        </button>
                        <button onClick={playPrev} className="text-white/80 hover:text-white transition-transform active:scale-90">
                          <SkipBack size={36} fill="currentColor" />
                        </button>
                        <button onClick={togglePlay} className="p-5 rounded-full bg-white text-black hover:scale-105 active:scale-95 transition-all shadow-[0_10px_30px_rgba(255,255,255,0.2)]">
                          {!isPlaying ? <Play size={36} fill="black" className="ml-1.5" /> : <Pause size={36} fill="black" />}
                        </button>
                        <button onClick={playNext} className="text-white/80 hover:text-white transition-transform active:scale-90">
                          <SkipForward size={36} fill="currentColor" />
                        </button>
                        <button onClick={toggleRepeat} className={`p-2 transition-all hover:scale-110 ${repeatMode !== 'off' ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]' : 'text-white/40'}`}>
                          {repeatMode === 'one' ? <Repeat1 size={22} /> : <Repeat size={22} />}
                        </button>
                      </div>

                      <div className="flex items-center gap-4 px-6 py-4 bg-black/20 rounded-2xl border border-white/5 backdrop-blur-md">
                        <button onClick={toggleMute} className="text-white/60 hover:text-white">
                          {isMuted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                        </button>
                        <div className="flex-1 relative h-1.5 bg-white/10 rounded-full flex items-center">
                          <div className="absolute top-0 left-0 h-full bg-white/80 rounded-full" style={{ width: `${isMuted ? 0 : volume * 100}%` }} />
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={isMuted ? 0 : volume}
                            onChange={handleVolumeChange}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto my-4 pr-2 space-y-2 scrollbar-thin scrollbar-thumb-white/20 scrollbar-track-transparent">
                      <h3 className="text-sm font-bold uppercase tracking-widest text-white/50 mb-4 px-2">Kutish Navbati</h3>
                      {audioPlaylist.map((item, idx) => {
                        const isCurrent = String(item.id || item._id) === String(currentTrack.id);
                        return (
                          <div
                            key={item.id || idx}
                            onClick={() => playTrackItem(item)}
                            className={`flex items-center gap-4 p-3 rounded-xl cursor-pointer transition-all ${
                              isCurrent ? 'bg-white/15 border border-white/10 shadow-lg' : 'hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <m.div 
                              animate={isCurrent ? { background: dynamicGradient } : { background: 'rgba(255,255,255,0.1)' }}
                              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-sm font-bold text-white shadow-inner overflow-hidden relative"
                            >
                              {item.coverUrl && !isCurrent && (
                                <img src={item.coverUrl} className="absolute inset-0 w-full h-full object-cover opacity-50" alt="C"/>
                              )}
                              {isCurrent && isPlaying ? <Music size={16} className="animate-pulse text-white z-10" /> : <span className="z-10">{idx + 1}</span>}
                            </m.div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-sm font-semibold truncate ${isCurrent ? 'text-white' : 'text-white/80'}`}>{item.file_name || item.title || `Audio #${idx + 1}`}</p>
                              <p className="text-[12px] text-white/50 truncate mt-0.5">{item.sender_name || 'Suhbatdosh'}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-white/40 pt-6 border-t border-white/5 text-sm px-2">
                    <span className="hover:text-white cursor-pointer transition-colors p-2"><Cast size={22} /></span>
                    <button onClick={() => setShowPlaylist(!showPlaylist)} className={`transition-colors p-2 rounded-lg ${showPlaylist ? 'bg-white/20 text-white' : 'hover:text-white hover:bg-white/10'}`}>
                      <ListMusic size={22} />
                    </button>
                  </div>
                </m.div>
              </div>

              {/* 🎵 MOBILE PLAYLIST OVERLAY */}
              <AnimatePresence>
                {showPlaylist && (
                  <m.div
                    initial={{ opacity: 0, y: "100%" }}
                    animate={{ opacity: 1, y: 0, backgroundColor: themeColors.bg }}
                    exit={{ opacity: 0, y: "100%" }}
                    transition={{ type: "spring", damping: 25, stiffness: 200 }}
                    className="md:hidden absolute inset-0 z-50 flex flex-col p-6 pt-12 shadow-2xl"
                  >
                    <div className="flex items-center justify-between pb-6 border-b border-white/10">
                      <h3 className="text-xl font-bold text-white tracking-wide">Navbat</h3>
                      <button onClick={() => setShowPlaylist(false)} className="p-2.5 bg-white/10 rounded-full text-white active:scale-90 transition-transform">
                        <X size={24} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto py-4 space-y-3 scrollbar-hide">
                      {audioPlaylist.map((item, idx) => {
                        const isCurrent = String(item.id || item._id) === String(currentTrack.id);
                        return (
                          <div
                            key={item.id || idx}
                            onClick={() => playTrackItem(item)}
                            className={`flex items-center gap-4 p-3.5 rounded-2xl cursor-pointer transition-all ${
                              isCurrent ? 'bg-white/20 shadow-lg' : 'bg-black/20 hover:bg-white/10'
                            }`}
                          >
                            <m.div 
                              animate={isCurrent ? { background: dynamicGradient } : { background: 'rgba(255,255,255,0.1)' }}
                              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-inner overflow-hidden relative`}
                            >
                              {item.coverUrl && !isCurrent && (
                                <img src={item.coverUrl} className="absolute inset-0 w-full h-full object-cover opacity-50" alt="C"/>
                              )}
                              {isCurrent && isPlaying ? <Music size={18} className="animate-pulse text-white z-10" /> : <span className="font-bold text-white/80 z-10">{idx + 1}</span>}
                            </m.div>
                            <div className="flex-1 min-w-0">
                              <p className={`text-[16px] font-bold truncate ${isCurrent ? 'text-white' : 'text-white/80'}`}>{item.file_name || item.title || `Audio #${idx + 1}`}</p>
                              <p className="text-[13px] text-white/50 truncate mt-0.5">{item.sender_name || 'Suhbatdosh'}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>

            </m.div>
          </div>
        )}
      </AnimatePresence>

      <style jsx>{`
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
    </>
  );
};

export default React.memo(MiniPlayerBar);
