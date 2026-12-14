import React, { useEffect, useRef, useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Play, RotateCcw, X, Maximize, Crosshair } from 'lucide-react';
import { triggerHaptic } from '../../utils/notificationManager';

const NeonWar = ({ onClose }) => {
  const canvasRef = useRef(null);
  const [gameState, setGameState] = useState('start'); // start, playing, gameover
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => Number(localStorage.getItem('jora_neon_best') || 0));

  // O'yin dvigateli uchun ref'lar
  const gameRef = useRef({
    player: { x: 0, y: 0, radius: 15, color: '#00f3ff', hp: 100, maxHp: 100 },
    bullets: [],
    enemies: [],
    particles: [],
    lastShootTime: 0,
    shootInterval: 300, // o'q otish tezligi
    enemySpawnRate: 1500,
    lastEnemySpawn: 0,
    score: 0,
    animationId: null,
    touchStart: { x: 0, y: 0 },
    isDragging: false,
  });

  const goFullscreen = async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) await el.requestFullscreen();
      if (window.screen?.orientation?.lock) {
        await window.screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (e) {
      console.log("Fullscreen qo'llab-quvvatlanmaydi", e);
    }
  };

  const startGame = () => {
    goFullscreen();
    const canvas = canvasRef.current;
    if (!canvas) return;

    gameRef.current = {
      player: { x: canvas.width / 2, y: canvas.height / 2, radius: 14, color: '#00f3ff', hp: 100, maxHp: 100 },
      bullets: [],
      enemies: [],
      particles: [],
      lastShootTime: performance.now(),
      shootInterval: 400,
      enemySpawnRate: 1500,
      lastEnemySpawn: performance.now(),
      score: 0,
      animationId: null,
      touchStart: { x: 0, y: 0 },
      isDragging: false,
    };
    
    setScore(0);
    setGameState('playing');
    triggerHaptic('medium');
    loop(performance.now());
  };

  const createParticles = (x, y, color, count) => {
    for (let i = 0; i < count; i++) {
      gameRef.current.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8,
        life: 1,
        color,
        radius: Math.random() * 3 + 1
      });
    }
  };

  const loop = (time) => {
    if (gameState === 'gameover') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const game = gameRef.current;

    // Ekranni tozalash (Motion blur effekti uchun qora rang)
    ctx.fillStyle = 'rgba(10, 10, 15, 0.25)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Qiyinchilikni oshirish
    game.shootInterval = Math.max(100, 400 - Math.floor(game.score / 50) * 30);
    game.enemySpawnRate = Math.max(300, 1500 - Math.floor(game.score / 20) * 100);

    // Dushman yaratish
    if (time - game.lastEnemySpawn > game.enemySpawnRate) {
      const radius = Math.random() * 10 + 10;
      let x, y;
      if (Math.random() < 0.5) {
        x = Math.random() < 0.5 ? 0 - radius : canvas.width + radius;
        y = Math.random() * canvas.height;
      } else {
        x = Math.random() * canvas.width;
        y = Math.random() < 0.5 ? 0 - radius : canvas.height + radius;
      }
      
      const isBoss = Math.random() < 0.05 && game.score > 100;
      game.enemies.push({
        x, y,
        radius: isBoss ? 25 : radius,
        color: isBoss ? '#ff00ff' : '#ff2a2a',
        hp: isBoss ? 5 : 1,
        speed: (Math.random() * 1 + 1) * (isBoss ? 0.5 : 1) + (game.score / 500)
      });
      game.lastEnemySpawn = time;
    }

    // O'q otish (Avtomatik eng yaqin dushmanga)
    if (time - game.lastShootTime > game.shootInterval && game.enemies.length > 0) {
      let closestEnemy = null;
      let minDistance = Infinity;

      game.enemies.forEach(enemy => {
        const dist = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
        if (dist < minDistance) {
          minDistance = dist;
          closestEnemy = enemy;
        }
      });

      if (closestEnemy) {
        const angle = Math.atan2(closestEnemy.y - game.player.y, closestEnemy.x - game.player.x);
        game.bullets.push({
          x: game.player.x, y: game.player.y,
          vx: Math.cos(angle) * 12,
          vy: Math.sin(angle) * 12,
          radius: 4,
          color: '#ffff00'
        });
        triggerHaptic('light');
        game.lastShootTime = time;
      }
    }

    // O'qlarni harakatlantirish va chizish
    game.bullets.forEach((bullet, bIndex) => {
      bullet.x += bullet.vx;
      bullet.y += bullet.vy;
      
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      ctx.fillStyle = bullet.color;
      ctx.shadowBlur = 10;
      ctx.shadowColor = bullet.color;
      ctx.fill();

      // Dushman bilan to'qnashuv
      game.enemies.forEach((enemy, eIndex) => {
        const dist = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y);
        if (dist - enemy.radius - bullet.radius < 0) {
          enemy.hp -= 1;
          game.bullets.splice(bIndex, 1);
          createParticles(bullet.x, bullet.y, bullet.color, 3);
          
          if (enemy.hp <= 0) {
            createParticles(enemy.x, enemy.y, enemy.color, 15);
            game.enemies.splice(eIndex, 1);
            game.score += enemy.radius > 20 ? 50 : 10;
            if (game.score % 100 === 0) triggerHaptic('heavy');
          }
        }
      });

      // Ekranga sig'masa o'chirish
      if (bullet.x < 0 || bullet.x > canvas.width || bullet.y < 0 || bullet.y > canvas.height) {
        game.bullets.splice(bIndex, 1);
      }
    });

    // Dushmanlarni harakatlantirish va chizish
    game.enemies.forEach((enemy, index) => {
      const angle = Math.atan2(game.player.y - enemy.y, game.player.x - enemy.x);
      enemy.x += Math.cos(angle) * enemy.speed;
      enemy.y += Math.sin(angle) * enemy.speed;

      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      ctx.fillStyle = enemy.color;
      ctx.shadowBlur = 15;
      ctx.shadowColor = enemy.color;
      ctx.fill();

      // O'yinchi bilan to'qnashuv
      const dist = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
      if (dist - enemy.radius - game.player.radius < 0) {
        game.player.hp -= 20;
        createParticles(game.player.x, game.player.y, game.player.color, 10);
        game.enemies.splice(index, 1);
        triggerHaptic('heavy');

        if (game.player.hp <= 0) {
          setGameState('gameover');
          setScore(game.score);
          if (game.score > highScore) {
            setHighScore(game.score);
            localStorage.setItem('jora_neon_best', String(game.score));
          }
        }
      }
    });

    // Zarrachalarni harakatlantirish
    game.particles.forEach((p, index) => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.02;
      
      if (p.life <= 0) {
        game.particles.splice(index, 1);
      } else {
        ctx.globalAlpha = p.life;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    });

    // O'yinchini chizish
    ctx.beginPath();
    ctx.arc(game.player.x, game.player.y, game.player.radius, 0, Math.PI * 2);
    ctx.fillStyle = game.player.color;
    ctx.shadowBlur = 20;
    ctx.shadowColor = game.player.color;
    ctx.fill();

    // Jon qatorini chizish
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(game.player.x - 15, game.player.y + 25, 30, 4);
    ctx.fillStyle = game.player.hp > 30 ? '#00ff00' : '#ff0000';
    ctx.fillRect(game.player.x - 15, game.player.y + 25, (game.player.hp / game.player.maxHp) * 30, 4);

    setScore(game.score);
    
    if (gameState !== 'gameover') {
      game.animationId = requestAnimationFrame(loop);
    }
  };

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (gameRef.current.animationId) cancelAnimationFrame(gameRef.current.animationId);
    };
  }, []);

  const handleTouchStart = (e) => {
    gameRef.current.isDragging = true;
    gameRef.current.touchStart = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      playerX: gameRef.current.player.x,
      playerY: gameRef.current.player.y
    };
  };

  const handleTouchMove = (e) => {
    if (!gameRef.current.isDragging) return;
    const dx = e.touches[0].clientX - gameRef.current.touchStart.x;
    const dy = e.touches[0].clientY - gameRef.current.touchStart.y;
    
    let newX = gameRef.current.touchStart.playerX + (dx * 1.5);
    let newY = gameRef.current.touchStart.playerY + (dy * 1.5);

    // Ekrandan chiqib ketmaslik
    if (canvasRef.current) {
      newX = Math.max(15, Math.min(canvasRef.current.width - 15, newX));
      newY = Math.max(15, Math.min(canvasRef.current.height - 15, newY));
    }

    gameRef.current.player.x = newX;
    gameRef.current.player.y = newY;
  };

  const handleTouchEnd = () => {
    gameRef.current.isDragging = false;
  };

  const handleExit = () => {
    if (document.exitFullscreen) document.exitFullscreen().catch(()=>{});
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[99999] bg-[#0a0a0f] text-white flex flex-col font-sans select-none overflow-hidden touch-none">
      
      {/* O'yin maydoni */}
      <canvas
        ref={canvasRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="absolute inset-0 w-full h-full block"
      />

      {/* Tepki menyu (O'yin vaqtida) */}
      {gameState === 'playing' && (
        <div className="absolute top-0 left-0 w-full p-6 flex justify-between items-center pointer-events-none z-10">
          <div className="flex gap-4">
            <div className="bg-white/10 backdrop-blur-md rounded-xl px-4 py-2 pointer-events-auto">
              <p className="text-[10px] text-white/50 uppercase font-bold">Ball</p>
              <p className="text-xl font-black text-[#00f3ff] leading-none">{score}</p>
            </div>
          </div>
          <button onClick={handleExit} className="p-3 bg-red-500/20 text-red-500 rounded-full backdrop-blur-md pointer-events-auto active:scale-90">
            <X size={24} />
          </button>
        </div>
      )}

      {/* Boshlanish Ekrani */}
      <AnimatePresence>
        {gameState === 'start' && (
          <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm p-6">
            <Crosshair size={64} className="text-[#00f3ff] mb-6 drop-shadow-[0_0_15px_rgba(0,243,255,0.8)]" />
            <h1 className="text-5xl font-black mb-2 text-transparent bg-clip-text bg-gradient-to-r from-[#00f3ff] to-[#ff00ff]">NEON WAR</h1>
            <p className="text-white/60 mb-8 text-center max-w-sm">Ekranda barmoqni surib harakatlaning. O'q otish avtomatik bajariladi. Tirik qoling!</p>
            
            <button onClick={startGame} className="flex items-center gap-2 bg-[#00f3ff] text-black px-8 py-4 rounded-full font-black text-lg active:scale-95 transition-transform hover:shadow-[0_0_30px_rgba(0,243,255,0.6)]">
              <Maximize size={20} /> TO'LIQ EKRANDA O'YNA
            </button>
            <button onClick={handleExit} className="mt-6 text-white/50 hover:text-white font-medium">Chiqish</button>
          </m.div>
        )}
      </AnimatePresence>

      {/* O'yin Tugashi Ekrani */}
      <AnimatePresence>
        {gameState === 'gameover' && (
          <m.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-red-950/90 backdrop-blur-md p-6">
            <h2 className="text-5xl font-black text-red-500 mb-2 drop-shadow-[0_0_15px_rgba(255,0,0,0.8)]">O'LDINGIZ</h2>
            
            <div className="bg-black/50 p-6 rounded-3xl mt-6 mb-8 text-center min-w-[200px]">
              <p className="text-white/50 text-sm font-bold uppercase mb-1">To'plagan balingiz</p>
              <p className="text-4xl font-black text-white">{score}</p>
              <div className="w-full h-[1px] bg-white/10 my-4"></div>
              <p className="text-white/50 text-xs font-bold uppercase mb-1">Rekord</p>
              <p className="text-2xl font-bold text-[#00f3ff]">{highScore}</p>
            </div>

            <div className="flex gap-4">
              <button onClick={startGame} className="flex flex-col items-center justify-center gap-2 bg-white text-black w-20 h-20 rounded-2xl font-bold active:scale-90 transition-transform">
                <RotateCcw size={28} />
              </button>
              <button onClick={handleExit} className="flex flex-col items-center justify-center gap-2 bg-white/10 text-white w-20 h-20 rounded-2xl font-bold active:scale-90 transition-transform">
                <X size={28} />
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>

    </div>
  );
};

export default NeonWar;
