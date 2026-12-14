import React, { useState, useEffect, useRef } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Play, RotateCcw, Music, Maximize, X, Volume2, Award, BookOpen } from 'lucide-react';

// 2 ta oktava uchun notalar chastotasi va nomlari
const PIANO_KEYS = [
  { note: 'C4', label: 'Do', isBlack: false, freq: 261.63 },
  { note: 'C#4', label: 'Do#', isBlack: true, freq: 277.18, leftPos: '6%' },
  { note: 'D4', label: 'Re', isBlack: false, freq: 293.66 },
  { note: 'D#4', label: 'Re#', isBlack: true, freq: 311.13, leftPos: '13%' },
  { note: 'E4', label: 'Mi', isBlack: false, freq: 329.63 },
  { note: 'F4', label: 'Fa', isBlack: false, freq: 349.23 },
  { note: 'F#4', label: 'Fa#', isBlack: true, freq: 369.99, leftPos: '34%' },
  { note: 'G4', label: 'Sol', isBlack: false, freq: 392.00 },
  { note: 'G#4', label: 'Sol#', isBlack: true, freq: 415.30, leftPos: '41%' },
  { note: 'A4', label: 'Lya', isBlack: false, freq: 440.00 },
  { note: 'A#4', label: 'Lya#', isBlack: true, freq: 466.16, leftPos: '49%' },
  { note: 'B4', label: 'Si', isBlack: false, freq: 493.88 },
  
  { note: 'C5', label: 'Do', isBlack: false, freq: 523.25 },
  { note: 'C#5', label: 'Do#', isBlack: true, freq: 554.37, leftPos: '63%' },
  { note: 'D5', label: 'Re', isBlack: false, freq: 587.33 },
  { note: 'D#5', label: 'Re#', isBlack: true, freq: 622.25, leftPos: '70%' },
  { note: 'E5', label: 'Mi', isBlack: false, freq: 659.25 },
  { note: 'F5', label: 'Fa', isBlack: false, freq: 698.46 },
  { note: 'F#5', label: 'Fa#', isBlack: true, freq: 739.99, leftPos: '85%' },
  { note: 'G5', label: 'Sol', isBlack: false, freq: 783.99 },
  { note: 'G#5', label: 'Sol#', isBlack: true, freq: 830.61, leftPos: '91%' },
  { note: 'A5', label: 'Lya', isBlack: false, freq: 880.00 },
  { note: 'A#5', label: 'Lya#', isBlack: true, freq: 932.33, leftPos: '97%' },
  { note: 'B5', label: 'Si', isBlack: false, freq: 987.77 }
];

// O'rganish rejimi uchun tayyor qo'shiqlar kutubxonasi
const SONGS = [
  {
    id: 'twinkle',
    title: 'Twinkle Twinkle Little Star',
    difficulty: 'Oson',
    notes: ['C4', 'C4', 'G4', 'G4', 'A4', 'A4', 'G4', 'F4', 'F4', 'E4', 'E4', 'D4', 'D4', 'C4']
  },
  {
    id: 'happy_birthday',
    title: 'Happy Birthday to You',
    difficulty: "O'rta",
    notes: ['C4', 'C4', 'D4', 'C4', 'F4', 'E4', 'C4', 'C4', 'D4', 'C4', 'G4', 'F4']
  },
  {
    id: 'fur_elise',
    title: 'Für Elise (Beethoven)',
    difficulty: 'Qiyin',
    notes: ['E5', 'D#5', 'E5', 'D#5', 'E5', 'B4', 'D5', 'C5', 'A4', 'C4', 'E4', 'A4', 'B4']
  }
];

const PianoGame = ({ onClose }) => {
  const [mode, setMode] = useState('menu'); // menu, free, learn
  const [selectedSong, setSelectedSong] = useState(null);
  const [currentNoteIndex, setCurrentNoteIndex] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [activeNotes, setActiveNotes] = useState({});
  const [score, setScore] = useState(0);
  const [isMobile, setIsMobile] = useState(false);

  const audioCtxRef = useRef(null);

  useEffect(() => {
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      setIsMobile(true);
    }
    // Audio kontekst brauzer xavfsizligi tufayli birinchi bosishda yaratiladi
    return () => {
      if (audioCtxRef.current) audioCtxRef.current.close();
    };
  }, []);

  const initAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
    }
  };

  // WEB AUDIO API: Haqiqiy pianino tovushini sintez qilish (ADSR)
  const playPianoSound = (freq) => {
    initAudio();
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator(); // Garmonika uchun ikkinchi to'lqin (tovushni boyitadi)
    const gainNode = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    // Asosiy ohang - uchburchak to'lqin (Pianinoga yaqin yumshoqlik beradi)
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    // Ikkinchi garmonika (Pianino torlarining vibratsiyasi effekti)
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, ctx.currentTime);

    // Filtr yordamida ortiqcha exolarni kesish
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(300, ctx.currentTime + 1.2);

    // ADSR konverti: Tez ochilish (Attack), sekin pasayish (Decay/Release)
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 0.01); // Attack
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.5); // Sustain & Release

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start();
    osc2.start();
    osc.stop(ctx.currentTime + 1.5);
    osc2.stop(ctx.currentTime + 1.5);
  };

  const handleKeyPress = (keyObj) => {
    playPianoSound(keyObj.freq);
    
    // Tugma bosilganda vizual effekt berish
    setActiveNotes(prev => ({ ...prev, [keyObj.note]: true }));
    setTimeout(() => {
      setActiveNotes(prev => ({ ...prev, [keyObj.note]: false }));
    }, 2000);

    // Agar o'rganish rejimida bo'lsa, notani tekshirish
    if (mode === 'learn' && selectedSong) {
      const targetNote = selectedSong.notes[currentNoteIndex];
      if (keyObj.note === targetNote) {
        setScore(prev => prev + 10);
        if (currentNoteIndex < selectedSong.notes.length - 1) {
          setCurrentNoteIndex(prev => prev + 1);
        } else {
          // Qo'shiq muvaffaqiyatli tugadi
          setMode('victory');
        }
      }
    }
  };

  const startLearning = (song) => {
    setSelectedSong(song);
    setCurrentNoteIndex(0);
    setScore(0);
    setMode('learn');
  };

  const lockLandscape = async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) await el.requestFullscreen();
      if (window.screen?.orientation?.lock) {
        await window.screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (e) { console.log(e); }
  };

  // Faqat oq va qora tugmalarni ajratib olish
  const whiteKeys = PIANO_KEYS.filter(k => !k.isBlack);
  const blackKeys = PIANO_KEYS.filter(k => k.isBlack);

  return (
    <div className="fixed inset-0 z-[99999] bg-gradient-to-b from-neutral-900 via-neutral-950 to-black text-white font-sans overflow-hidden select-none flex flex-col justify-between">
      
      {/* SHAXSIY NAVBAR / PANEL */}
      <div className="w-full bg-black/60 backdrop-blur border-b border-white/10 p-3 flex justify-between items-center z-20">
        <div className="flex items-center gap-3">
          <Music className="text-emerald-400 animate-pulse" size={24} />
          <h1 className="text-xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">PIANO ACADEMY</h1>
        </div>

        <div className="flex items-center gap-2">
          {mode !== 'menu' && (
            <button 
              onClick={() => setMode('menu')}
              className="px-4 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-bold transition flex items-center gap-1"
            >
              <RotateCcw size={14} /> Menyuga qaytish
            </button>
          )}
          <button 
            onClick={() => setShowLabels(!showLabels)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${showLabels ? 'bg-emerald-600' : 'bg-neutral-700'}`}
          >
            Notalar: {showLabels ? 'Yoniq' :"O'chiq"}
          </button>
          {isMobile && (
            <button onClick={lockLandscape} className="p-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-white transition">
              <Maximize size={16} />
            </button>
          )}
          <button onClick={onClose} className="p-2 bg-red-500/80 hover:bg-red-500 rounded-lg text-white transition">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* ASOSIY OYNA CONTENTI */}
      <div className="flex-1 flex items-center justify-center relative w-full p-4">
        
        {/* 1. ASOSIY MENYU */}
        {mode === 'menu' && (
          <m.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl w-full">
            <div 
              onClick={() => setMode('free')}
              className="bg-gradient-to-br from-neutral-800 to-neutral-900 border border-white/5 p-6 rounded-2xl cursor-pointer hover:scale-[1.02] transition shadow-2xl flex flex-col justify-between group"
            >
              <div>
                <div className="p-3 bg-emerald-500/10 rounded-xl w-fit text-emerald-400 group-hover:bg-emerald-500 group-hover:text-black transition duration-300">
                  <Volume2 size={32} />
                </div>
                <h2 className="text-2xl font-bold mt-4">Erkin ijro (Free Play)</h2>
                <p className="text-white/60 text-sm mt-1">Hech qanday cheklovlarsiz, shunchaki xohlagan musiqangizni chaling va tajriba orttiring.</p>
              </div>
              <div className="mt-6 text-emerald-400 text-xs font-bold flex items-center gap-1">Hoziroq boshlash &rarr;</div>
            </div>

            <div className="bg-gradient-to-br from-neutral-800 to-neutral-900 border border-white/5 p-6 rounded-2xl shadow-2xl">
              <div className="flex items-center gap-2 text-yellow-400 mb-4">
                <BookOpen size={24} />
                <h3 className="text-xl font-bold">O'rganish akademiyasi</h3>
              </div>
              <div className="flex flex-col gap-3">
                {SONGS.map(song => (
                  <div 
                    key={song.id}
                    className="p-3 bg-black/40 hover:bg-black/70 border border-white/5 rounded-xl flex justify-between items-center transition"
                  >
                    <div>
                      <p className="font-bold text-sm text-white/90">{song.title}</p>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        song.difficulty === 'Oson' ? 'bg-green-500/20 text-green-400' :
                        song.difficulty === "O'rta" ? 'bg-yellow-500/20 text-yellow-400' : 'bg-red-500/20 text-red-400'
                      }`}>{song.difficulty}</span>
                    </div>
                    <button 
                      onClick={() => startLearning(song)}
                      className="px-3 py-1.5 bg-yellow-500 hover:bg-yellow-400 text-black rounded-lg text-xs font-bold flex items-center gap-1 shadow-lg transition"
                    >
                      <Play size={12} fill="black" /> O'rganish
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </m.div>
        )}

        {/* 2. O'RGANISH REJIMI TEPADAGI SUFLYOR PANEL */}
        {mode === 'learn' && selectedSong && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-black/80 border border-yellow-500/30 px-6 py-2 rounded-full flex items-center gap-4 shadow-xl backdrop-blur-md">
            <div className="text-xs text-white/60">
              Qo'shiq: <span className="text-white font-bold">{selectedSong.title}</span>
            </div>
            <div className="h-4 w-px bg-white/20" />
            <div className="text-xs text-yellow-400 font-bold flex items-center gap-2">
              Keyingi nota: 
              <span className="bg-yellow-500 text-black px-2.5 py-0.5 rounded-md text-sm font-black animate-bounce inline-block">
                {PIANO_KEYS.find(k => k.note === selectedSong.notes[currentNoteIndex])?.label} ({selectedSong.notes[currentNoteIndex]})
              </span>
            </div>
            <div className="h-4 w-px bg-white/20" />
            <div className="text-xs text-emerald-400 font-bold">
              Progress: {currentNoteIndex + 1} / {selectedSong.notes.length}
            </div>
          </div>
        )}

        {/* 3. G'ALABA EKRANI */}
        {mode === 'victory' && (
          <m.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-gradient-to-b from-yellow-600 to-yellow-800 p-8 rounded-2xl text-center max-w-sm shadow-2xl border border-yellow-400/40">
            <Award size={64} className="mx-auto text-white animate-bounce mb-2" />
            <h2 className="text-3xl font-black italic">MUKAMMAL!</h2>
            <p className="text-sm text-white/90 mt-2">Siz "{selectedSong?.title}" kuyini xatosiz va to'liq chalishni muvaffaqiyatli o'rgandingiz!</p>
            <div className="mt-6 flex gap-3 justify-center">
              <button onClick={() => startLearning(selectedSong)} className="px-4 py-2 bg-black text-white text-xs font-bold rounded-xl hover:bg-neutral-900 transition">Qayta chalish</button>
              <button onClick={() => setMode('menu')} className="px-4 py-2 bg-white text-black text-xs font-bold rounded-xl hover:bg-neutral-100 transition">Kutubxona</button>
            </div>
          </m.div>
        )}

        {/* PIANINO APPARATI (KLAVIATURA) */}
        {mode !== 'menu' && mode !== 'victory' && (
          <div className="relative w-full h-[65vh] max-w-5xl mx-auto flex bg-neutral-950 p-2 rounded-2xl border-4 border-neutral-800 shadow-[0_0_50px_rgba(0,0,0,0.8)] overflow-hidden">
            
            {/* OQ TUGMALAR (WHITE KEYS) */}
            {whiteKeys.map((keyObj) => {
              // O'rganish rejimida aynan shu tugma chalinishi kerak bo'lsa effekt berish
              const isTarget = mode === 'learn' && selectedSong && selectedSong.notes[currentNoteIndex] === keyObj.note;
              const isActive = activeNotes[keyObj.note];

              return (
                <button
                  key={keyObj.note}
                  onTouchStart={(e) => { e.preventDefault(); handleKeyPress(keyObj); }}
                  onMouseDown={() => handleKeyPress(keyObj)}
                  className={`relative flex-1 h-full rounded-b-lg border-r border-neutral-300 flex flex-col justify-end items-center pb-6 transition-all duration-75 select-none ${
                    isActive ? 'bg-neutral-300 pt-4 shadow-inner' :
                    isTarget ? 'bg-gradient-to-t from-yellow-300 via-yellow-100 to-white animate-pulse border-yellow-400' : 'bg-white'
                  }`}
                  style={{ zIndex: 1 }}
                >
                  {/* Bosilganda yuqoridan chiroq tushishi */}
                  {isActive && <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-emerald-400/40 to-transparent" />}
                  {isTarget && <div className="absolute inset-x-0 bottom-0 h-4 bg-yellow-500 animate-ping rounded-full" />}
                  
                  {showLabels && (
                    <span className={`text-xs font-black tracking-tighter ${isTarget ? 'text-yellow-800 scale-110 font-black' : 'text-neutral-500'}`}>
                      {keyObj.label}
                      <span className="block text-[9px] opacity-60 font-normal">{keyObj.note}</span>
                    </span>
                  )}
                </button>
              );
            })}

            {/* QORA TUGMALAR (BLACK KEYS) */}
            {blackKeys.map((keyObj) => {
              const isTarget = mode === 'learn' && selectedSong && selectedSong.notes[currentNoteIndex] === keyObj.note;
              const isActive = activeNotes[keyObj.note];

              return (
                <button
                  key={keyObj.note}
                  onTouchStart={(e) => { e.preventDefault(); handleKeyPress(keyObj); }}
                  onMouseDown={() => handleKeyPress(keyObj)}
                  className={`absolute h-[60%] w-[5.5%] rounded-b-md shadow-lg transition-all duration-75 select-none ${
                    isActive ? 'bg-neutral-800 border-t-4 border-neutral-950' :
                    isTarget ? 'bg-gradient-to-b from-yellow-500 via-yellow-400 to-yellow-600 border-2 border-yellow-300 animate-pulse' : 'bg-gradient-to-b from-neutral-900 to-black border-t border-neutral-700'
                  }`}
                  style={{ left: keyObj.leftPos, zIndex: 10 }}
                >
                  {showLabels && (
                    <div className="absolute bottom-3 left-0 w-full text-center">
                      <span className={`text-[9px] font-bold block ${isTarget ? 'text-black' : 'text-neutral-400'}`}>
                        {keyObj.label}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}

          </div>
        )}

      </div>

      {/* PASTEGI STATUS BAR */}
      {mode !== 'menu' && (
        <div className="w-full bg-neutral-950/90 text-center py-2 text-xs text-white/40 border-t border-white/5 font-mono">
          {mode === 'learn' ? `O'rganish jarayoni: Olayotgan balingiz: ${score} ball` : "Erkin ijro rejimi — Xohlagan kuyni chaling"}
        </div>
      )}

    </div>
  );
};

export default PianoGame;
