import React, { useState, useEffect, useRef, useCallback } from 'react';
import { m } from 'framer-motion';
import { useSelector } from 'react-redux';
import { RotateCcw, Users, X as XIcon, Circle } from 'lucide-react';
import { supabase } from '../../config/supabaseClient';
import { selectUser } from '../../redux/authSlice';
import { triggerHaptic } from '../../utils/notificationManager';

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const checkWinner = (board) => {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  if (board.every((c) => c)) return 'draw';
  return null;
};

/**
 * Guruh a'zolari o'rtasida real-vaqtli X-O. Ma'lumotlar bazasiga
 * saqlanmaydi (vaqtinchalik xona) — Supabase Realtime broadcast orqali
 * ikkala tomon ham bir xil holatni ko'radi. Birinchi bo'lib kirgan X,
 * ikkinchisi O bo'ladi; qolganlar tomosha qiladi.
 */
const TicTacToeOnline = ({ groupId }) => {
  const currentUser = useSelector(selectUser);
  const [board, setBoard] = useState(Array(9).fill(null));
  const [turn, setTurn] = useState('X');
  const [players, setPlayers] = useState({});
  const [mySymbol, setMySymbol] = useState(null);
  const [winner, setWinner] = useState(null);
  const channelRef = useRef(null);

  const broadcastState = useCallback((newBoard, newTurn, newWinner) => {
    channelRef.current?.send({
      type: 'broadcast',
      event: 'state',
      payload: { board: newBoard, turn: newTurn, winner: newWinner },
    });
  }, []);

  useEffect(() => {
    if (!groupId || !currentUser?.id) return undefined;

    const channel = supabase.channel(`tictactoe-${groupId}`, {
      config: { presence: { key: currentUser.id }, broadcast: { self: false } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const entries = Object.entries(state)
          .map(([uid, arr]) => ({ uid, ...arr[0] }))
          .sort((a, b) => (a.joined_at > b.joined_at ? 1 : -1));

        const roles = {};
        if (entries[0]) roles[entries[0].uid] = 'X';
        if (entries[1]) roles[entries[1].uid] = 'O';
        setPlayers(roles);
        setMySymbol(roles[currentUser.id] || null);
      })
      .on('broadcast', { event: 'state' }, ({ payload }) => {
        setBoard(payload.board);
        setTurn(payload.turn);
        setWinner(payload.winner);
      })
      .on('broadcast', { event: 'reset' }, () => {
        setBoard(Array(9).fill(null));
        setTurn('X');
        setWinner(null);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ joined_at: new Date().toISOString(), name: currentUser.first_name });
        }
      });

    channelRef.current = channel;
    return () => { supabase.removeChannel(channel); };
  }, [groupId, currentUser?.id, currentUser?.first_name]);

  const handleCellClick = (i) => {
    if (board[i] || winner || !mySymbol || turn !== mySymbol) return;
    triggerHaptic('light');
    const newBoard = [...board];
    newBoard[i] = mySymbol;
    const w = checkWinner(newBoard);
    const nextTurn = mySymbol === 'X' ? 'O' : 'X';

    setBoard(newBoard);
    setWinner(w);
    setTurn(nextTurn);
    broadcastState(newBoard, nextTurn, w);
  };

  const handleReset = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
    setWinner(null);
    channelRef.current?.send({ type: 'broadcast', event: 'reset', payload: {} });
  };

  const playerCount = Object.keys(players).length;

  return (
    <div className="flex flex-col items-center select-none">
      <div className="flex items-center gap-2 mb-3 bg-neutral-100 dark:bg-white/10 rounded-full px-3 py-1.5">
        <Users size={13} className="text-neutral-500 dark:text-white/50" />
        <span className="text-[12px] font-semibold text-neutral-600 dark:text-white/70">{playerCount}/2 o'yinchi</span>
      </div>

      {!mySymbol ? (
        <div className="py-10 text-center px-6">
          <p className="text-[14px] text-neutral-500 dark:text-white/50">O'yin xonasi to'lgan yoki hali yuklanmoqda. Tomosha qilishingiz mumkin.</p>
        </div>
      ) : (
        <p className="text-[13px] font-semibold text-neutral-600 dark:text-white/70 mb-3">
          Siz: <span className={mySymbol === 'X' ? 'text-[var(--accent)]' : 'text-red-500'}>{mySymbol}</span>
          {!winner && <span className="ml-2">{turn === mySymbol ? '· Sizning navbatingiz' : "· Kutmoqda..."}</span>}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 w-[240px] aspect-square">
        {board.map((cell, i) => (
          <button
            key={i}
            onClick={() => handleCellClick(i)}
            disabled={!!cell || !!winner || turn !== mySymbol}
            className="bg-neutral-100 dark:bg-white/10 rounded-2xl flex items-center justify-center active:scale-95 transition-transform disabled:active:scale-100"
          >
            {cell && (
              <m.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400 }}>
                {cell === 'X' ? <XIcon size={38} strokeWidth={3} className="text-[var(--accent)]" /> : <Circle size={34} strokeWidth={3} className="text-red-500" />}
              </m.div>
            )}
          </button>
        ))}
      </div>

      {winner && (
        <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 text-center">
          <p className="text-[16px] font-bold text-neutral-900 dark:text-white mb-2">
            {winner === 'draw' ? "Durrang!" : `${winner} g'alaba qozondi!`}
          </p>
          <button onClick={handleReset} className="flex items-center gap-1.5 bg-[var(--accent)] text-white px-4 py-2 rounded-xl font-semibold text-[13px] mx-auto">
            <RotateCcw size={14} /> Qayta o'ynash
          </button>
        </m.div>
      )}
    </div>
  );
};

export default TicTacToeOnline;
