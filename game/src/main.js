// main.js — Neon Striker's game brain: the screens (title, playing, game
// over), the HUD (score at the top, lives in the corner, the wave
// number), wave flow, collisions, and the scoring system — chains of
// quick kills build a combo multiplier, and grazing enemy fire pays a
// risk bonus, so the score rewards flying close to danger.

import { Player, PowerUp, SHIP_RADIUS } from './player.js';
import { Enemy, waveFormation } from './enemies.js';
import { Starfield, Particles, sound } from './fx.js';

const W = 960;
const H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const input = { keys: new Set(), mouse: { x: W / 2, y: H - 90, active: false } };

const game = {
  state: 'title', // 'title' | 'playing' | 'gameover'
  score: 0,
  hiScore: readHiScore(),
  lives: 3,
  wave: 0,
  combo: 0,
  comboTime: 0,
  player: new Player(W, H),
  playerBullets: [],
  enemyBullets: [],
  enemies: [],
  powerUps: [],
  spawnQueue: [],
  waveTime: 0,
  bannerTime: 0, // the "WAVE N" card, seconds left
  overTime: 0,
  shake: 0,
  stars: new Starfield(W, H),
  fx: new Particles(),
};

function readHiScore() {
  try {
    return Number(localStorage.getItem('neon-striker-hi')) || 0;
  } catch {
    return 0;
  }
}

function saveHiScore() {
  try {
    localStorage.setItem('neon-striker-hi', String(game.hiScore));
  } catch {
    /* private mode: the score just lives for the session */
  }
}

function startRun() {
  game.score = 0;
  game.lives = 3;
  game.combo = 0;
  game.comboTime = 0;
  game.playerBullets = [];
  game.enemyBullets = [];
  game.enemies = [];
  game.powerUps = [];
  game.player.reset();
  game.state = 'playing';
  nextWave();
}

function nextWave() {
  game.wave += 1;
  game.spawnQueue = waveFormation(game.wave);
  game.waveTime = 0;
  game.bannerTime = 2.2;
  sound.wave();
}

game.spawnDrone = (x) => {
  game.enemies.push(new Enemy('drone', x, game.wave));
};

function addScore(base, x, y) {
  const mult = 1 + Math.min(2, game.combo * 0.1);
  const gained = Math.round(base * mult);
  game.score += gained;
  if (game.score > game.hiScore) {
    game.hiScore = game.score;
    saveHiScore();
  }
  game.fx.floatText(x, y, `+${gained}`, game.combo >= 8 ? '#ff5da2' : '#ffe066');
}

function killEnemy(e) {
  sound.boom();
  game.fx.burst(e.x, e.y, e.color, e.kind === 'carrier' ? 30 : 13);
  game.combo += 1;
  game.comboTime = 2.5;
  addScore(e.score, e.x, e.y);
  if (e.kind === 'carrier') {
    sound.bigBoom();
    game.shake = 0.35;
    game.powerUps.push(new PowerUp(e.x, e.y, Math.random() < 0.5 ? 'weapon' : 'shield'));
  } else if (e.kind === 'spinner' && Math.random() < 0.1) {
    game.powerUps.push(new PowerUp(e.x, e.y, 'bonus'));
  }
}

function hurtPlayer() {
  const p = game.player;
  if (!p.alive || p.invuln > 0) return;
  if (p.shield) {
    p.shield = false;
    p.invuln = 1.2;
    sound.power();
    game.fx.burst(p.x, p.y, '#7dffbe', 12);
    return;
  }
  sound.hurt();
  game.fx.burst(p.x, p.y, '#4de3ff', 26);
  game.shake = 0.4;
  game.lives -= 1;
  game.combo = 0;
  game.enemyBullets = [];
  if (game.lives <= 0) {
    p.alive = false;
    game.state = 'gameover';
    game.overTime = 0;
    sound.bigBoom();
  } else {
    p.respawn();
  }
}

function update(dt) {
  game.stars.update(dt);
  game.fx.update(dt);
  if (game.shake > 0) game.shake -= dt;
  if (game.state !== 'playing') {
    if (game.state === 'gameover') game.overTime += dt;
    return;
  }
  const p = game.player;

  // Spawning: walk the wave's queue by its clock.
  game.waveTime += dt;
  while (game.spawnQueue.length > 0 && game.spawnQueue[0].delay <= game.waveTime) {
    const s = game.spawnQueue.shift();
    game.enemies.push(new Enemy(s.kind, s.x, game.wave));
  }
  if (game.bannerTime > 0) game.bannerTime -= dt;

  p.update(dt, input, game.playerBullets, () => sound.shoot());
  for (const b of game.playerBullets) b.update(dt);
  for (const b of game.enemyBullets) b.update(dt);
  for (const e of game.enemies) e.update(dt, game);
  for (const u of game.powerUps) u.update(dt);

  // Player bullets vs enemies.
  for (const b of game.playerBullets) {
    if (b.dead) continue;
    for (const e of game.enemies) {
      if (e.dead) continue;
      if (Math.abs(b.x - e.x) < e.radius + 3 && Math.abs(b.y - e.y) < e.radius + 6) {
        b.dead = true;
        e.hp -= 1;
        if (e.hp <= 0) {
          e.dead = true;
          killEnemy(e);
        } else {
          game.fx.burst(b.x, b.y, '#ffffff', 3, 90);
        }
        break;
      }
    }
  }

  // Enemies and their fire vs the player: contact, a hit, or a graze.
  if (p.alive) {
    for (const e of game.enemies) {
      if (e.dead || e.left) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < e.radius + SHIP_RADIUS - 3) {
        e.dead = true;
        game.fx.burst(e.x, e.y, e.color, 13);
        hurtPlayer();
        break;
      }
    }
    if (p.alive && p.invuln <= 0) {
      for (const b of game.enemyBullets) {
        if (b.dead) continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < SHIP_RADIUS - 2) {
          b.dead = true;
          hurtPlayer();
          break;
        }
        if (!b.grazed && d < 30) {
          b.grazed = true;
          game.combo += 1;
          game.comboTime = 2.5;
          game.score += 5;
          if (game.score > game.hiScore) {
            game.hiScore = game.score;
            saveHiScore();
          }
          sound.graze();
          game.fx.floatText(p.x, p.y - 26, 'GRAZE +5', '#aefcff');
        }
      }
    }
    for (const u of game.powerUps) {
      if (u.dead) continue;
      if (Math.hypot(u.x - p.x, u.y - p.y) < 30) {
        u.dead = true;
        sound.power();
        if (u.kind === 'bonus') addScore(500, u.x, u.y);
        else p.powerUp(u.kind);
      }
    }
  }

  if (game.comboTime > 0) {
    game.comboTime -= dt;
    if (game.comboTime <= 0) game.combo = 0;
  }

  game.playerBullets = game.playerBullets.filter((b) => !b.dead);
  game.enemyBullets = game.enemyBullets.filter((b) => !b.dead);
  game.enemies = game.enemies.filter((e) => !e.dead);
  game.powerUps = game.powerUps.filter((u) => !u.dead);

  // Wave cleared: everything spawned and gone. Bonus, then the next one.
  if (game.spawnQueue.length === 0 && game.enemies.length === 0 && game.state === 'playing') {
    const bonus = 250 * game.wave;
    game.score += bonus;
    game.fx.floatText(W / 2, H / 2 - 60, `WAVE ${game.wave} CLEAR  +${bonus}`, '#5df2c8');
    nextWave();
  }
}

// ---------- drawing ----------

function drawShipIcon(x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#123a5c';
  ctx.strokeStyle = '#4de3ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(10, 9);
  ctx.lineTo(0, 4);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHud() {
  ctx.textBaseline = 'alphabetic';
  // Lives, top-left corner.
  for (let i = 0; i < game.lives; i++) drawShipIcon(34 + i * 30, 34, 0.9);
  ctx.fillStyle = '#8fa8d8';
  ctx.font = '12px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('LIVES', 16, 62);
  // Score, top centre, with the high score under it.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.fillText(String(game.score).padStart(8, '0'), W / 2, 40);
  ctx.fillStyle = '#8fa8d8';
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText(`HI  ${String(game.hiScore).padStart(8, '0')}`, W / 2, 62);
  if (game.combo >= 2) {
    ctx.fillStyle = game.combo >= 8 ? '#ff5da2' : '#ffe066';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText(`COMBO ×${(1 + Math.min(2, game.combo * 0.1)).toFixed(1)}  (${game.combo})`, W / 2, 84);
  }
  // Wave, top-right corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(`WAVE ${game.wave}`, W - 18, 38);
  ctx.fillStyle = '#8fa8d8';
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(`ENEMIES ${game.enemies.length + game.spawnQueue.length}`, W - 18, 60);
}

function drawTitle() {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#4de3ff';
  ctx.shadowColor = '#39d5ff';
  ctx.shadowBlur = 26;
  ctx.font = 'bold 84px "Courier New", monospace';
  ctx.fillText('NEON', W / 2, 218);
  ctx.fillStyle = '#ff5da2';
  ctx.shadowColor = '#ff5da2';
  ctx.fillText('STRIKER', W / 2, 302);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '19px "Courier New", monospace';
  ctx.fillText('Blast the swarm. Graze their fire. Chain the combo.', W / 2, 356);
  drawShipIcon(W / 2, 420, 2.1);
  ctx.fillStyle = '#8fa8d8';
  ctx.font = '16px "Courier New", monospace';
  ctx.fillText('MOVE  ← ↑ ↓ →  /  WASD  /  MOUSE        CANNON  AUTO-FIRE', W / 2, 500);
  ctx.fillText('PICK UP  P = TWIN & TRIPLE CANNON      S = SHIELD      ★ = 500', W / 2, 528);
  if (Math.floor(performance.now() / 480) % 2 === 0) {
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 22px "Courier New", monospace';
    ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', W / 2, 592);
  }
  ctx.fillStyle = '#8fa8d8';
  ctx.font = '14px "Courier New", monospace';
  ctx.fillText(`HI-SCORE  ${String(game.hiScore).padStart(8, '0')}`, W / 2, 648);
}

function drawGameOver() {
  ctx.fillStyle = 'rgba(4, 6, 16, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b81';
  ctx.shadowColor = '#ff3355';
  ctx.shadowBlur = 22;
  ctx.font = 'bold 64px "Courier New", monospace';
  ctx.fillText('GAME OVER', W / 2, 268);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Courier New", monospace';
  ctx.fillText(`FINAL SCORE  ${String(game.score).padStart(8, '0')}`, W / 2, 348);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '20px "Courier New", monospace';
  ctx.fillText(`YOU REACHED WAVE ${game.wave}`, W / 2, 392);
  ctx.fillText(`HI-SCORE  ${String(game.hiScore).padStart(8, '0')}`, W / 2, 424);
  if (game.overTime > 0.8 && Math.floor(performance.now() / 480) % 2 === 0) {
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText('PRESS ENTER OR CLICK TO FLY AGAIN', W / 2, 492);
  }
}

function draw() {
  ctx.fillStyle = '#050914';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake * 22, (Math.random() - 0.5) * game.shake * 22);
  }
  game.stars.draw(ctx);
  for (const u of game.powerUps) u.draw(ctx);
  for (const e of game.enemies) e.draw(ctx);
  for (const b of game.enemyBullets) b.draw(ctx);
  for (const b of game.playerBullets) b.draw(ctx);
  if (game.state !== 'title') game.player.draw(ctx);
  game.fx.draw(ctx);
  ctx.restore();

  if (game.state === 'title') {
    drawTitle();
    return;
  }
  drawHud();
  if (game.state === 'playing' && game.bannerTime > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#39d5ff';
    ctx.shadowBlur = 18;
    ctx.font = 'bold 52px "Courier New", monospace';
    ctx.fillText(`WAVE ${game.wave}`, W / 2, H / 2 - 40);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#8fa8d8';
    ctx.font = '17px "Courier New", monospace';
    ctx.fillText(game.wave === 1 ? 'THE SWARM IS COMING — GOOD HUNTING' : 'THEY ARE GETTING FASTER', W / 2, H / 2);
  }
  if (game.state === 'gameover') drawGameOver();
}

// ---------- wiring ----------

window.addEventListener('keydown', (ev) => {
  const key = ev.key.toLowerCase();
  input.keys.add(key);
  if (key.startsWith('arrow')) ev.preventDefault();
  sound.unlock();
  if (key === 'enter') {
    if (game.state === 'title') startRun();
    else if (game.state === 'gameover' && game.overTime > 0.8) startRun();
  }
  if (key === 'm' && sound.ctx) sound.muted = !sound.muted;
});
window.addEventListener('keyup', (ev) => input.keys.delete(ev.key.toLowerCase()));
canvas.addEventListener('mousemove', (ev) => {
  const rect = canvas.getBoundingClientRect();
  input.mouse.x = ((ev.clientX - rect.left) / rect.width) * W;
  input.mouse.y = ((ev.clientY - rect.top) / rect.height) * H;
  input.mouse.active = true;
});
canvas.addEventListener('mousedown', () => {
  sound.unlock();
  if (game.state === 'title') startRun();
  else if (game.state === 'gameover' && game.overTime > 0.8) startRun();
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
