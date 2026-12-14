import React, { useEffect, useRef, useState } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Maximize, X, Crosshair, Wifi, RefreshCw } from 'lucide-react';

const MAP_SIZE = 3000;
const TILE_SIZE = 100;

const CS16Game = ({ onClose }) => {
  const canvasRef = useRef(null);
  
  // React faqat UI (menyu va yozuvlar) uchun javob beradi
  const [gameState, setGameState] = useState('loading'); 
  const [uiState, setUiState] = useState({ hp: 100, ammo: 30, kills: 0, ping: 25 });
  const [killfeed, setKillfeed] = useState([]);
  const [isMobileUI, setIsMobileUI] = useState(false);

  // O'YIN XOTIRASI: Loop ichida xato bermasligi uchun hamma narsa shu yerda saqlanadi
  const gameRef = useRef({
    state: 'loading',
    isMobile: false,
    initialized: false,
    camera: { x: 0, y: 0 },
    player: { x: 1500, y: 1500, angle: 0, hp: 100, isShooting: false, reloadTimer: 0, ammo: 30 },
    keys: {},
    mouse: { x: 0, y: 0, down: false },
    touch: {
      left: { active: false, id: null, baseX: 0, baseY: 0, x: 0, y: 0, dx: 0, dy: 0 },
      right: { active: false, id: null, baseX: 0, baseY: 0, x: 0, y: 0, angle: 0, distance: 0 }
    },
    bullets: [],
    particles: [],
    bots: [],
    walls: [],
    lastTime: 0,
    kills: 0,
    deathTimer: 0,
    screenShake: 0,
  });

  const lastUiRef = useRef({ hp: 100, ammo: 30, kills: 0 }); // Ekranni qotirmaslik uchun optimizatsiya

  const generateMap = () => {
    const walls = [];
    walls.push({ x: 0, y: 0, w: MAP_SIZE, h: 50, color: '#222' });
    walls.push({ x: 0, y: MAP_SIZE-50, w: MAP_SIZE, h: 50, color: '#222' });
    walls.push({ x: 0, y: 0, w: 50, h: MAP_SIZE, color: '#222' });
    walls.push({ x: MAP_SIZE-50, y: 0, w: 50, h: MAP_SIZE, color: '#222' });

    for (let i = 0; i < 45; i++) {
      walls.push({
        x: Math.random() * (MAP_SIZE - 200) + 100,
        y: Math.random() * (MAP_SIZE - 200) + 100,
        w: Math.random() > 0.5 ? 200 : 80,
        h: Math.random() > 0.5 ? 80 : 200,
        color: Math.random() > 0.5 ? '#8b5a2b' : '#555' 
      });
    }
    return walls;
  };

  const spawnBot = () => {
    const names = ["S1mple", "NiKo", "Jora", "Tox1c", "Ghost", "Viper", "Sniper", "Zeus"];
    return {
      id: Math.random(),
      name: names[Math.floor(Math.random() * names.length)],
      x: Math.random() * (MAP_SIZE - 200) + 100,
      y: Math.random() * (MAP_SIZE - 200) + 100,
      angle: 0, hp: 100, state: 'wander', lastShot: 0, color: '#ff3b30' 
    };
  };

  const initGame = () => {
    const game = gameRef.current;
    if (game.initialized) return; // Ikki marta ishga tushib ketishni oldini olish
    game.initialized = true;

    game.walls = generateMap();
    for(let i=0; i<12; i++) game.bots.push(spawnBot());
    
    // Kamerani darhol o'yinchiga to'g'irlash
    const w = window.innerWidth || 800;
    const h = window.innerHeight || 600;
    game.camera.x = game.player.x - w / 2;
    game.camera.y = game.player.y - h / 2;

    game.state = 'playing';
    setGameState('playing');
    requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    const game = gameRef.current;
    const isMob = ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    game.isMobile = isMob;
    setIsMobileUI(isMob);

    const initTimer = setTimeout(() => initGame(), 2000);

    const handleKeyDown = (e) => game.keys[e.key.toLowerCase()] = true;
    const handleKeyUp = (e) => game.keys[e.key.toLowerCase()] = false;
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      clearTimeout(initTimer);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      game.state = 'unmounted'; // O'yin yopilganda tsiklni to'xtatish
    };
  }, []);

  const handleMouseMove = (e) => {
    const game = gameRef.current;
    if (game.isMobile || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    game.mouse.x = e.clientX - rect.left;
    game.mouse.y = e.clientY - rect.top;
  };
  const handleMouseDown = () => { if (!gameRef.current.isMobile) gameRef.current.mouse.down = true; };
  const handleMouseUp = () => { if (!gameRef.current.isMobile) gameRef.current.mouse.down = false; };

  const handleTouchStart = (e) => {
    const game = gameRef.current;
    const halfWidth = window.innerWidth / 2;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX < halfWidth && !game.touch.left.active) {
        game.touch.left = { active: true, id: t.identifier, baseX: t.clientX, baseY: t.clientY, x: t.clientX, y: t.clientY, dx: 0, dy: 0 };
      } else if (t.clientX >= halfWidth && !game.touch.right.active) {
        game.touch.right = { active: true, id: t.identifier, baseX: t.clientX, baseY: t.clientY, x: t.clientX, y: t.clientY, angle: 0, distance: 0 };
      }
    }
  };

  const handleTouchMove = (e) => {
    const game = gameRef.current;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const maxRadius = 50;

      if (game.touch.left.active && t.identifier === game.touch.left.id) {
        let dx = t.clientX - game.touch.left.baseX;
        let dy = t.clientY - game.touch.left.baseY;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) { dx = (dx/dist)*maxRadius; dy = (dy/dist)*maxRadius; }
        game.touch.left.x = game.touch.left.baseX + dx; game.touch.left.y = game.touch.left.baseY + dy;
        game.touch.left.dx = dx / maxRadius; game.touch.left.dy = dy / maxRadius;
      }
      
      if (game.touch.right.active && t.identifier === game.touch.right.id) {
        let dx = t.clientX - game.touch.right.baseX;
        let dy = t.clientY - game.touch.right.baseY;
        const dist = Math.hypot(dx, dy);
        if (dist > maxRadius) { dx = (dx/dist)*maxRadius; dy = (dy/dist)*maxRadius; }
        game.touch.right.x = game.touch.right.baseX + dx; game.touch.right.y = game.touch.right.baseY + dy;
        game.touch.right.angle = Math.atan2(dy, dx);
        game.touch.right.distance = dist;
      }
    }
  };

  const handleTouchEnd = (e) => {
    const game = gameRef.current;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (game.touch.left.id === t.identifier) game.touch.left.active = false;
      if (game.touch.right.id === t.identifier) game.touch.right.active = false;
    }
  };

  const reloadGun = () => {
    if (gameRef.current.player.ammo < 30 && gameRef.current.player.reloadTimer <= 0) {
      gameRef.current.player.reloadTimer = 1500;
    }
  };

  const addKillfeed = (killer, victim) => {
    const id = Date.now();
    setKillfeed(prev => [...prev.slice(-3), { id, killer, victim }]);
    setTimeout(() => setKillfeed(prev => prev.filter(k => k.id !== id)), 4000);
  };

  const checkLineOfSight = (p1, p2, walls) => {
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = dist / 25;
    for (let i = 0; i <= steps; i++) {
      let cx = p1.x + (p2.x - p1.x) * (i / steps);
      let cy = p1.y + (p2.y - p1.y) * (i / steps);
      for (let w of walls) {
        if (cx > w.x && cx < w.x + w.w && cy > w.y && cy < w.y + w.h) return false;
      }
    }
    return true;
  };

  // --- ASOSIY O'YIN SIKLI ---
  const gameLoop = (time) => {
    const game = gameRef.current;
    if (game.state === 'unmounted') return; // Chiqib ketilganda siklni o'chirish

    const canvas = canvasRef.current;
    if (!canvas) { requestAnimationFrame(gameLoop); return; }
    
    const ctx = canvas.getContext('2d');
    const dt = time - game.lastTime || 16;
    game.lastTime = time;

    // Ekranni aniq o'lchash
    canvas.width = window.innerWidth || document.documentElement.clientWidth || 800;
    canvas.height = window.innerHeight || document.documentElement.clientHeight || 600;

    if (game.state === 'dead') {
      game.deathTimer -= dt;
      if (game.deathTimer <= 0) {
        game.player.hp = 100; game.player.ammo = 30; game.player.x = 1500; game.player.y = 1500;
        game.state = 'playing'; setGameState('playing');
      }
    }

    const speed = 4;
    let dx = 0, dy = 0;
    
    if (game.state === 'playing') {
      if (game.keys['w']) dy -= speed;
      if (game.keys['s']) dy += speed;
      if (game.keys['a']) dx -= speed;
      if (game.keys['d']) dx += speed;
      
      if (game.isMobile && game.touch.left.active) {
        dx += game.touch.left.dx * speed;
        dy += game.touch.left.dy * speed;
      }
      
      if (game.keys['r'] && game.player.ammo < 30) game.player.reloadTimer = 1500;
      if (game.player.reloadTimer > 0) {
        game.player.reloadTimer -= dt;
        if (game.player.reloadTimer <= 0) game.player.ammo = 30;
      }
    }

    let newX = game.player.x + dx; let newY = game.player.y + dy;
    let hitX = false, hitY = false;

    for (let w of game.walls) {
      if (newX + 15 > w.x && newX - 15 < w.x + w.w && game.player.y + 15 > w.y && game.player.y - 15 < w.y + w.h) hitX = true;
      if (game.player.x + 15 > w.x && game.player.x - 15 < w.x + w.w && newY + 15 > w.y && newY - 15 < w.y + w.h) hitY = true;
    }
    if (!hitX) game.player.x = newX;
    if (!hitY) game.player.y = newY;

    // Kamera qahramonga ergashadi
    game.camera.x += (game.player.x - canvas.width / 2 - game.camera.x) * 0.1;
    game.camera.y += (game.player.y - canvas.height / 2 - game.camera.y) * 0.1;

    let isFiring = false;
    if (game.state === 'playing') {
      if (game.isMobile && game.touch.right.active) {
        game.player.angle = game.touch.right.angle;
        if (game.touch.right.distance > 20) isFiring = true;
      } else if (!game.isMobile) {
        game.player.angle = Math.atan2((game.mouse.y + game.camera.y) - game.player.y, (game.mouse.x + game.camera.x) - game.player.x);
        if (game.mouse.down) isFiring = true;
      }
    }

    if (isFiring && game.player.ammo > 0 && game.player.reloadTimer <= 0 && game.state === 'playing') {
      if (!game.player.isShooting) {
        game.bullets.push({
          x: game.player.x + Math.cos(game.player.angle) * 30,
          y: game.player.y + Math.sin(game.player.angle) * 30,
          vx: Math.cos(game.player.angle + (Math.random()-0.5)*0.1) * 22,
          vy: Math.sin(game.player.angle + (Math.random()-0.5)*0.1) * 22,
          owner: 'player'
        });
        game.player.ammo--;
        game.player.isShooting = true;
        game.screenShake = 6; 
        game.particles.push({ x: game.player.x + Math.cos(game.player.angle)*35, y: game.player.y + Math.sin(game.player.angle)*35, life: 1, type: 'flash' });
        game.particles.push({ x: game.player.x, y: game.player.y, vx: Math.cos(game.player.angle - Math.PI/2)*4, vy: Math.sin(game.player.angle - Math.PI/2)*4, life: 1, type: 'shell' });
      }
    } else {
      game.player.isShooting = false;
    }

    game.bots.forEach(bot => {
      const distToPlayer = Math.hypot(game.player.x - bot.x, game.player.y - bot.y);
      const hasSight = checkLineOfSight(bot, game.player, game.walls);

      if (distToPlayer < 700 && hasSight && game.state === 'playing') {
        bot.state = 'shoot';
        bot.angle = Math.atan2(game.player.y - bot.y, game.player.x - bot.x);
        
        if (time - bot.lastShot > 400) {
          game.bullets.push({
            x: bot.x + Math.cos(bot.angle) * 30,
            y: bot.y + Math.sin(bot.angle) * 30,
            vx: Math.cos(bot.angle + (Math.random()-0.5)*0.15) * 16,
            vy: Math.sin(bot.angle + (Math.random()-0.5)*0.15) * 16,
            owner: bot.id
          });
          bot.lastShot = time;
          game.particles.push({ x: bot.x + Math.cos(bot.angle)*35, y: bot.y + Math.sin(bot.angle)*35, life: 1, type: 'flash' });
        }
      } else {
        bot.state = 'wander';
        bot.x += Math.cos(bot.angle) * 1.5; bot.y += Math.sin(bot.angle) * 1.5;
        if (Math.random() < 0.02) bot.angle += (Math.random() - 0.5) * Math.PI;

        for(let w of game.walls) {
          if(bot.x > w.x && bot.x < w.x+w.w && bot.y > w.y && bot.y < w.y+w.h) {
            bot.angle += Math.PI; bot.x += Math.cos(bot.angle)*10; bot.y += Math.sin(bot.angle)*10;
          }
        }
      }
    });

    for (let i = game.bullets.length - 1; i >= 0; i--) {
      let b = game.bullets[i];
      b.x += b.vx; b.y += b.vy;

      let hit = false;
      for (let w of game.walls) {
        if (b.x > w.x && b.x < w.x + w.w && b.y > w.y && b.y < w.y + w.h) {
          hit = true;
          for(let p=0; p<4; p++) game.particles.push({ x: b.x, y: b.y, vx: (Math.random()-0.5)*6, vy: (Math.random()-0.5)*6, life: 1, type: 'spark' });
          break;
        }
      }

      if (!hit && b.owner === 'player') {
        game.bots.forEach((bot, bIdx) => {
          if (Math.hypot(bot.x - b.x, bot.y - b.y) < 22) {
            bot.hp -= 35; hit = true;
            for(let p=0; p<6; p++) game.particles.push({ x: b.x, y: b.y, vx: (Math.random()-0.5)*10, vy: (Math.random()-0.5)*10, life: 1, type: 'blood' });
            
            if (bot.hp <= 0) {
              game.kills++; addKillfeed("Sen", bot.name); game.bots.splice(bIdx, 1);
              setTimeout(() => game.bots.push(spawnBot()), 3000); 
            }
          }
        });
      }

      if (!hit && b.owner !== 'player' && game.state === 'playing') {
        if (Math.hypot(game.player.x - b.x, game.player.y - b.y) < 20) {
          game.player.hp -= 15; hit = true; game.screenShake = 10;
          for(let p=0; p<6; p++) game.particles.push({ x: b.x, y: b.y, vx: (Math.random()-0.5)*10, vy: (Math.random()-0.5)*10, life: 1, type: 'blood' });
          
          if (game.player.hp <= 0) {
            game.state = 'dead'; setGameState('dead'); game.deathTimer = 3000;
            let killer = game.bots.find(bot => bot.id === b.owner);
            addKillfeed(killer ? killer.name : "Bot", "Sen");
          }
        }
      }

      if (hit || b.x < 0 || b.y < 0 || b.x > MAP_SIZE || b.y > MAP_SIZE) game.bullets.splice(i, 1);
    }

    // --- RENDER (CHIZISH) ---
    ctx.fillStyle = '#1e1f26'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    
    let currentShakeX = 0, currentShakeY = 0;
    if (game.screenShake > 0.1) {
      currentShakeX = (Math.random() - 0.5) * game.screenShake;
      currentShakeY = (Math.random() - 0.5) * game.screenShake;
      game.screenShake *= 0.8;
    }
    ctx.translate(-game.camera.x + currentShakeX, -game.camera.y + currentShakeY);

    ctx.fillStyle = '#bfa58a'; ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 2;
    for(let x=0; x<MAP_SIZE; x+=TILE_SIZE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, MAP_SIZE); ctx.stroke(); }
    for(let y=0; y<MAP_SIZE; y+=TILE_SIZE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(MAP_SIZE, y); ctx.stroke(); }

    // Xato keltirib chiqarmaydigan Zarrachalar logikasi
    for (let i = game.particles.length - 1; i >= 0; i--) {
      let p = game.particles[i];
      p.x += p.vx || 0; p.y += p.vy || 0;
      if(p.type !== 'flash') { p.vx *= 0.9; p.vy *= 0.9; }
      p.life -= (p.type === 'flash' ? 0.2 : 0.05);
      
      if (p.life <= 0) { game.particles.splice(i, 1); continue; } // Crashni oldini oladi
      
      ctx.globalAlpha = Math.max(0, p.life);
      if(p.type === 'blood') { ctx.fillStyle = '#8a0303'; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI*2); ctx.fill(); }
      if(p.type === 'shell') { ctx.fillStyle = '#ffd700'; ctx.fillRect(p.x, p.y, 2, 4); }
      if(p.type === 'spark') { ctx.fillStyle = '#fff'; ctx.fillRect(p.x, p.y, 2, 2); }
      if(p.type === 'flash') {
        ctx.fillStyle = '#ffaa00';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.1, 15 * p.life), 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.1, 8 * p.life), 0, Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    game.walls.forEach(w => {
      ctx.fillStyle = w.color;
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 20; ctx.shadowOffsetX = 10; ctx.shadowOffsetY = 10;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(w.x, w.y, w.w, w.h);
    });

    ctx.lineWidth = 2;
    game.bullets.forEach(b => {
      ctx.strokeStyle = b.owner === 'player' ? '#ffffaa' : '#ff5500';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - (b.vx*1.5), b.y - (b.vy*1.5)); ctx.stroke();
    });

    const drawCharacter = (x, y, angle, color, name, hp) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.fillStyle = '#222'; ctx.fillRect(10, 5, 28, 7);
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#e0ac69'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(12, -9, 5.5, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(16, 8, 5.5, 0, Math.PI*2); ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'white'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(name, x, y - 25);
      ctx.fillStyle = '#000'; ctx.fillRect(x - 16, y - 21, 32, 6);
      ctx.fillStyle = hp > 50 ? '#00ff00' : hp > 20 ? '#ffff00' : '#ff0000';
      ctx.fillRect(x - 15, y - 20, Math.max(0, (hp/100)*30), 4);
    };

    game.bots.forEach(bot => drawCharacter(bot.x, bot.y, bot.angle, bot.color, bot.name, bot.hp));
    
    // Qahramonni chizish (Endi xatosiz ko'rinadi)
    if (game.state === 'playing') {
      drawCharacter(game.player.x, game.player.y, game.player.angle, '#0055ff', 'Sen (CT)', game.player.hp);
    }

    ctx.restore();

    // MOBIL JOYSTIKLAR
    if (game.isMobile) {
      const drawJoystick = (joystick, color) => {
        if (!joystick.active) return;
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, 50, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.arc(joystick.x, joystick.y, 25, 0, Math.PI*2); ctx.fill();
        ctx.restore();
      };
      drawJoystick(game.touch.left, '#ffffff');
      drawJoystick(game.touch.right, '#ff3300');
    }

    // UI'ni qotirib qo'ymaslik uchun shartli yangilash (Optimizatsiya)
    if (game.player.hp !== lastUiRef.current.hp || game.player.ammo !== lastUiRef.current.ammo || game.kills !== lastUiRef.current.kills) {
      lastUiRef.current = { hp: game.player.hp, ammo: game.player.ammo, kills: game.kills };
      setUiState({ hp: game.player.hp, ammo: game.player.ammo, kills: game.kills, ping: Math.floor(Math.random() * 8) + 22 });
    }

    requestAnimationFrame(gameLoop);
  };

  const goFullscreenAndRotate = async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen) await el.requestFullscreen();
      if (window.screen && window.screen.orientation && window.screen.orientation.lock) {
        await window.screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (e) { console.log(e); }
  };

  return (
    <div className="fixed inset-0 z-[99999] bg-black text-white font-mono overflow-hidden select-none">
      
      <AnimatePresence>
        {gameState === 'loading' && (
          <m.div exit={{ opacity: 0 }} className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#1a1c23]">
            <Crosshair size={64} className="text-orange-500 animate-spin mb-4" />
            <h1 className="text-4xl font-black italic text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-yellow-500 mb-2">CS 2D: DUST</h1>
            <p className="text-white/60 animate-pulse mb-6">Onlayn serverlarga ulanmoqda...</p>
            
            {isMobileUI && (
              <button onClick={goFullscreenAndRotate} className="bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg animate-bounce">
                <Maximize size={20} /> Ekranni burish va To'liq ekran
              </button>
            )}
            
            <div className="mt-8 text-xs text-neutral-400 max-w-sm text-center">
              {isMobileUI ? "Boshqaruv: Chap joystik (Yurish) | O'ng joystik (Otish)" : "Boshqaruv: W, A, S, D (Yurish) | SICHQONCHA (Otish) | R (O'qlash)"}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <canvas 
        ref={canvasRef}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className="block w-full h-full cursor-crosshair touch-none"
      />

      {gameState !== 'loading' && (
        <div className="absolute top-0 left-0 w-full p-4 flex justify-between items-start pointer-events-none">
          <div className="flex flex-col gap-2">
            <div className="bg-black/50 backdrop-blur border border-white/10 px-3 py-1.5 rounded text-green-400 text-sm font-bold flex items-center gap-2">
              <Wifi size={14} className={uiState.ping < 50 ? 'text-green-400' : 'text-yellow-400'} /> Ping: {uiState.ping}
            </div>
            <div className="bg-black/50 backdrop-blur border border-white/10 px-3 py-1.5 rounded text-white text-sm font-bold">
              Kills: <span className="text-orange-500">{uiState.kills}</span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <AnimatePresence>
              {killfeed.map(k => (
                <m.div key={k.id} initial={{ x: 50, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }} 
                  className="bg-black/40 px-3 py-1 text-xs rounded flex items-center gap-2">
                  <span className={k.killer === 'Sen' ? 'text-blue-400' : 'text-red-400'}>{k.killer}</span>
                  <Crosshair size={10} className="text-white" />
                  <span className={k.victim === 'Sen' ? 'text-blue-400' : 'text-red-400'}>{k.victim}</span>
                </m.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {gameState !== 'loading' && (
        <div className="absolute bottom-4 left-4 right-4 flex justify-between items-end pointer-events-none">
          <div className="bg-black/60 backdrop-blur border-l-4 border-green-500 px-4 py-2 rounded-xl flex items-center gap-3">
            <div>
              <p className="text-white/50 text-[10px] font-bold">HP</p>
              <p className="text-2xl font-black text-green-400 leading-none">{Math.max(0, uiState.hp)}</p>
            </div>
          </div>

          <div className="flex items-end gap-4 pointer-events-auto">
            {isMobileUI && uiState.ammo < 30 && (
              <button onClick={reloadGun} className="bg-yellow-600/80 p-4 rounded-full active:scale-90 transition shadow-lg backdrop-blur">
                <RefreshCw size={24} className="text-white" />
              </button>
            )}

            <div className="bg-black/60 backdrop-blur border-r-4 border-yellow-500 px-4 py-2 rounded-xl text-right pointer-events-none">
              <p className="text-white/50 text-[10px] font-bold">AMMO</p>
              <p className="text-2xl font-black text-yellow-400 leading-none">{uiState.ammo} <span className="text-sm text-white/30">/90</span></p>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {gameState === 'dead' && (
          <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-red-900/60 backdrop-blur-sm flex flex-col items-center justify-center z-[100]">
            <h2 className="text-6xl font-black text-red-500 mb-4 drop-shadow-[0_0_15px_rgba(255,0,0,0.8)]">O'LDINGIZ</h2>
            <p className="text-xl text-white">Qayta ulanmoqda...</p>
          </m.div>
        )}
      </AnimatePresence>

      <div className="absolute top-4 right-4 flex gap-2 z-50">
        {!isMobileUI && (
          <button onClick={goFullscreenAndRotate} className="p-2 bg-white/10 hover:bg-white/20 rounded text-white backdrop-blur transition"><Maximize size={20}/></button>
        )}
        <button onClick={onClose} className="p-2 bg-red-500/80 hover:bg-red-500 rounded text-white backdrop-blur transition"><X size={20}/></button>
      </div>
    </div>
  );
};

export default CS16Game;
