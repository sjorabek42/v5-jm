import React, { useRef, useEffect, useState, useCallback } from 'react';
import { RotateCcw, ArrowUp, ArrowDown, ArrowLeft, ArrowRight } from 'lucide-react';
import { triggerHaptic } from '../../utils/notificationManager';

const GRID = 16;
const CELL = 18;
const SPEED_MS = 130;

const SnakeGame = () => {
  const canvasRef = useRef(null);
  const dirRef = useRef({ x: 1, y: 0 });
  const nextDirRef = useRef({ x: 1, y: 0 });
  const snakeRef = useRef([{ x: 8, y: 8 }]);
  const foodRef = useRef({ x: 12, y: 8 });
  const loopRef = useRef(null);

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('jora_snake_best') || 0));
  const [isOver, setIsOver] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  const placeFood = useCallback(() => {
    let pos;
    do {
      pos = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    } while (snakeRef.current.some((s) => s.x === pos.x && s.y === pos.y));
    foodRef.current = pos;
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const isDark = document.documentElement.classList.contains('dark');

    ctx.fillStyle = isDark ? '#1c1c1e' : '#f0f0f0';
    ctx.fillRect(0, 0, GRID * CELL, GRID * CELL);

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(foodRef.current.x * CELL + CELL / 2, foodRef.current.y * CELL + CELL / 2, CELL / 2.6, 0, Math.PI * 2);
    ctx.fill();

    snakeRef.current.forEach((seg, i) => {
      ctx.fillStyle = i === 0 ? 'var(--accent)' : '#34c759';
      ctx.beginPath();
      ctx.roundRect(seg.x * CELL + 1.5, seg.y * CELL + 1.5, CELL - 3, CELL - 3, 5);
      ctx.fill();
    });
  }, []);

  const tick = useCallback(() => {
    dirRef.current = nextDirRef.current;
    const head = { x: snakeRef.current[0].x + dirRef.current.x, y: snakeRef.current[0].y + dirRef.current.y };

    if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID || snakeRef.current.some((s) => s.x === head.x && s.y === head.y)) {
      setIsOver(true);
      setIsRunning(false);
      triggerHaptic('error');
      clearInterval(loopRef.current);
      return;
    }

    const newSnake = [head, ...snakeRef.current];
    if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
      setScore((s) => {
        const next = s + 10;
        setBest((b) => {
          const nb = Math.max(b, next);
          localStorage.setItem('jora_snake_best', String(nb));
          return nb;
        });
        return next;
      });
      triggerHaptic('light');
      placeFood();
    } else {
      newSnake.pop();
    }
    snakeRef.current = newSnake;
    draw();
  }, [draw, placeFood]);

  const start = useCallback(() => {
    snakeRef.current = [{ x: 8, y: 8 }];
    dirRef.current = { x: 1, y: 0 };
    nextDirRef.current = { x: 1, y: 0 };
    setScore(0);
    setIsOver(false);
    setIsRunning(true);
    placeFood();
    draw();
    clearInterval(loopRef.current);
    loopRef.current = setInterval(tick, SPEED_MS);
  }, [tick, draw, placeFood]);

  useEffect(() => {
    draw();
    return () => clearInterval(loopRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDirection = (x, y) => {
    if (dirRef.current.x === -x && dirRef.current.y === -y) return; // teskariga yurmaydi
    nextDirRef.current = { x, y };
  };

  useEffect(() => {
    const handleKey = (e) => {
      const map = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (map[e.key]) { e.preventDefault(); setDirection(...map[e.key]); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <div className="flex flex-col items-center select-none">
      <div className="flex items-center justify-between w-full max-w-[290px] mb-3">
        <div className="flex gap-2">
          <div className="bg-neutral-100 dark:bg-white/10 rounded-xl px-3 py-1.5 text-center">
            <p className="text-[9px] font-bold text-neutral-400 dark:text-white/40 uppercase">Ball</p>
            <p className="text-[16px] font-bold text-neutral-900 dark:text-white tabular-nums">{score}</p>
          </div>
          <div className="bg-neutral-100 dark:bg-white/10 rounded-xl px-3 py-1.5 text-center">
            <p className="text-[9px] font-bold text-neutral-400 dark:text-white/40 uppercase">Rekord</p>
            <p className="text-[16px] font-bold text-neutral-900 dark:text-white tabular-nums">{best}</p>
          </div>
        </div>
        <button onClick={start} className="p-2.5 bg-[var(--accent)] text-white rounded-xl active:scale-90 transition-transform">
          <RotateCcw size={16} />
        </button>
      </div>

      <div className="relative rounded-2xl overflow-hidden shadow-lg">
        <canvas ref={canvasRef} width={GRID * CELL} height={GRID * CELL} className="block" />
        {!isRunning && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
            <p className="text-white font-bold text-[16px]">{isOver ? "O'yin tugadi!" : 'Ilon o\'yini'}</p>
            <button onClick={start} className="bg-[var(--accent)] text-white px-5 py-2.5 rounded-xl font-bold text-[14px]">
              {isOver ? 'Qayta boshlash' : 'Boshlash'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 mt-4 w-[150px]">
        <div />
        <button onClick={() => setDirection(0, -1)} className="p-3 bg-neutral-100 dark:bg-white/10 rounded-xl active:scale-90 transition-transform flex items-center justify-center"><ArrowUp size={18} className="text-neutral-700 dark:text-white" /></button>
        <div />
        <button onClick={() => setDirection(-1, 0)} className="p-3 bg-neutral-100 dark:bg-white/10 rounded-xl active:scale-90 transition-transform flex items-center justify-center"><ArrowLeft size={18} className="text-neutral-700 dark:text-white" /></button>
        <button onClick={() => setDirection(0, 1)} className="p-3 bg-neutral-100 dark:bg-white/10 rounded-xl active:scale-90 transition-transform flex items-center justify-center"><ArrowDown size={18} className="text-neutral-700 dark:text-white" /></button>
        <button onClick={() => setDirection(1, 0)} className="p-3 bg-neutral-100 dark:bg-white/10 rounded-xl active:scale-90 transition-transform flex items-center justify-center"><ArrowRight size={18} className="text-neutral-700 dark:text-white" /></button>
      </div>
    </div>
  );
};

export default SnakeGame;
