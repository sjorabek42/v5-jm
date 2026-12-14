import React, { useState, useEffect, useCallback, useRef } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { triggerHaptic } from '../../utils/notificationManager';

const SIZE = 4;
const TILE_COLORS = {
  2: 'bg-[#eee4da] text-[#776e65]',
  4: 'bg-[#ede0c8] text-[#776e65]',
  8: 'bg-[#f2b179] text-white',
  16: 'bg-[#f59563] text-white',
  32: 'bg-[#f67c5f] text-white',
  64: 'bg-[#f65e3b] text-white',
  128: 'bg-[#edcf72] text-white',
  256: 'bg-[#edcc61] text-white',
  512: 'bg-[#edc850] text-white',
  1024: 'bg-[#edc53f] text-white',
  2048: 'bg-[#edc22e] text-white',
};

const emptyBoard = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

const addRandomTile = (board) => {
  const empty = [];
  board.forEach((row, r) => row.forEach((v, c) => { if (v === 0) empty.push([r, c]); }));
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const newBoard = board.map((row) => [...row]);
  newBoard[r][c] = Math.random() < 0.9 ? 2 : 4;
  return newBoard;
};

const slideRow = (row) => {
  const filtered = row.filter((v) => v !== 0);
  let score = 0;
  for (let i = 0; i < filtered.length - 1; i++) {
    if (filtered[i] === filtered[i + 1]) {
      filtered[i] *= 2;
      score += filtered[i];
      filtered.splice(i + 1, 1);
    }
  }
  while (filtered.length < SIZE) filtered.push(0);
  return { row: filtered, score };
};

const rotateBoard = (board) => board[0].map((_, c) => board.map((row) => row[c]).reverse());

const move = (board, direction) => {
  let rotated = board;
  let rotations = { up: 1, right: 2, down: 3, left: 0 }[direction];
  for (let i = 0; i < rotations; i++) rotated = rotateBoard(rotated);

  let totalScore = 0;
  const moved = rotated.map((row) => {
    const { row: newRow, score } = slideRow(row);
    totalScore += score;
    return newRow;
  });

  let result = moved;
  for (let i = 0; i < (4 - rotations) % 4; i++) result = rotateBoard(result);

  const changed = JSON.stringify(board) !== JSON.stringify(result);
  return { board: result, score: totalScore, changed };
};

const canMove = (board) => {
  for (const dir of ['up', 'down', 'left', 'right']) {
    if (move(board, dir).changed) return true;
  }
  return false;
};

const Game2048 = () => {
  const [board, setBoard] = useState(() => addRandomTile(addRandomTile(emptyBoard())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem('jora_2048_best') || 0));
  const [gameOver, setGameOver] = useState(false);
  const touchStart = useRef({ x: 0, y: 0 });

  const handleMove = useCallback((direction) => {
    if (gameOver) return;
    setBoard((prevBoard) => {
      const { board: newBoard, score: gained, changed } = move(prevBoard, direction);
      if (!changed) return prevBoard;
      triggerHaptic('light');
      const withNewTile = addRandomTile(newBoard);
      setScore((s) => {
        const next = s + gained;
        setBest((b) => {
          const nb = Math.max(b, next);
          localStorage.setItem('jora_2048_best', String(nb));
          return nb;
        });
        return next;
      });
      if (!canMove(withNewTile)) setGameOver(true);
      return withNewTile;
    });
  }, [gameOver]);

  useEffect(() => {
    const handleKey = (e) => {
      const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (map[e.key]) { e.preventDefault(); handleMove(map[e.key]); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleMove]);

  const onTouchStart = (e) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e) => {
    const dx = e.changedTouches[0].clientX - touchStart.current.x;
    const dy = e.changedTouches[0].clientY - touchStart.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 25) return;
    if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? 'right' : 'left');
    else handleMove(dy > 0 ? 'down' : 'up');
  };

  const reset = () => {
    setBoard(addRandomTile(addRandomTile(emptyBoard())));
    setScore(0);
    setGameOver(false);
  };

  return (
    <div className="flex flex-col items-center select-none">
      <div className="flex items-center justify-between w-full max-w-[320px] mb-3">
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
        <button onClick={reset} className="p-2.5 bg-[var(--accent)] text-white rounded-xl active:scale-90 transition-transform">
          <RotateCcw size={16} />
        </button>
      </div>

      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="relative grid grid-cols-4 gap-2 bg-[#bbada0] p-2 rounded-2xl w-full max-w-[320px] aspect-square touch-none"
      >
        {board.flatMap((row, r) => row.map((v, c) => (
          <div key={`${r}-${c}`} className="relative aspect-square rounded-lg bg-[#cdc1b4]/40">
            <AnimatePresence>
              {v !== 0 && (
                <m.div
                  key={`${r}-${c}-${v}`}
                  initial={{ scale: 0.3, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                  className={`absolute inset-0 rounded-lg flex items-center justify-center font-bold shadow-sm ${TILE_COLORS[v] || 'bg-[#3c3a32] text-white'} ${v > 999 ? 'text-lg' : v > 99 ? 'text-xl' : 'text-2xl'}`}
                >
                  {v}
                </m.div>
              )}
            </AnimatePresence>
          </div>
        )))}

        {gameOver && (
          <m.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="absolute inset-0 bg-white/80 dark:bg-black/80 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center gap-3"
          >
            <p className="text-[20px] font-bold text-neutral-900 dark:text-white">O'yin tugadi!</p>
            <button onClick={reset} className="bg-[var(--accent)] text-white px-5 py-2.5 rounded-xl font-bold">Qayta boshlash</button>
          </m.div>
        )}
      </div>

      <p className="text-[11.5px] text-neutral-400 dark:text-white/40 mt-3 text-center">
        Suring yoki klaviaturadagi strelkalarni bosing
      </p>
    </div>
  );
};

export default Game2048;
