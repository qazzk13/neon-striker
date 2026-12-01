// enemies.js — the four enemy kinds and the wave formations that send
// them. Every kind is one rule a player learns in seconds: drones fall,
// weavers swing, spinners shoot, carriers soak up fire and drop loot.

export class EnemyBullet {
  constructor(x, y, vx, vy) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.dead = false;
    this.grazed = false;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y > 736 || this.y < -16 || this.x < -16 || this.x > 976) this.dead = true;
  }

  draw(ctx) {
    ctx.fillStyle = '#ff6b81';
    ctx.shadowColor = '#ff3355';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

const KINDS = {
  drone: { hp: 1, radius: 15, score: 100, color: '#ffb84d' },
  weaver: { hp: 2, radius: 16, score: 150, color: '#c792ff' },
  spinner: { hp: 3, radius: 17, score: 250, color: '#ff6b81' },
  carrier: { hp: 16, radius: 30, score: 500, color: '#5df2c8' },
};

export class Enemy {
  constructor(kind, x, wave) {
    const base = KINDS[kind];
    this.kind = kind;
    this.x = x;
    this.y = -40;
    this.hp = base.hp + Math.floor(wave / 4); // later waves are tougher
    this.radius = base.radius;
    this.score = base.score;
    this.color = base.color;
    this.t = Math.random() * Math.PI * 2;
    this.homeX = x;
    this.speed = 62 + wave * 5 + Math.random() * 22;
    this.fireCool = 1 + Math.random() * 1.6;
    this.dead = false;
    this.left = false; // flew off the bottom: no score, no drop
  }

  update(dt, game) {
    this.t += dt;
    const dive = 1 + game.wave * 0.03;
    if (this.kind === 'drone') {
      this.y += this.speed * dive * dt;
      this.x = this.homeX + Math.sin(this.t * 2.1) * 26;
    } else if (this.kind === 'weaver') {
      this.y += this.speed * 0.92 * dive * dt;
      this.x = this.homeX + Math.sin(this.t * 1.6) * 120;
    } else if (this.kind === 'spinner') {
      this.y += this.speed * 0.66 * dive * dt;
      this.x = this.homeX + Math.sin(this.t * 1.1) * 54;
      this.fireCool -= dt;
      if (this.fireCool <= 0 && this.y > 30 && this.y < 430) {
        this.fireCool = Math.max(0.85, 1.7 - game.wave * 0.07);
        this.#aimedShot(game, 175 + game.wave * 6);
      }
    } else if (this.kind === 'carrier') {
      this.y += 26 * dt;
      this.x = this.homeX + Math.sin(this.t * 0.6) * 36;
      this.fireCool -= dt;
      if (this.fireCool <= 0 && this.y > 40) {
        this.fireCool = 1.15;
        this.#aimedShot(game, 150);
        if (Math.random() < 0.4) game.spawnDrone(this.x + (Math.random() < 0.5 ? -34 : 34));
      }
    }
    if (this.y > 752) {
      this.dead = true;
      this.left = true;
    }
  }

  #aimedShot(game, speed) {
    const dx = game.player.x - this.x;
    const dy = game.player.y - this.y;
    const len = Math.hypot(dx, dy) || 1;
    game.enemyBullets.push(new EnemyBullet(this.x, this.y + 10, (dx / len) * speed, (dy / len) * speed));
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = this.color;
    ctx.fillStyle = 'rgba(10, 16, 34, 0.92)';
    ctx.lineWidth = 2;
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 8;
    if (this.kind === 'drone') {
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(13, -8);
      ctx.lineTo(4, -4);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-13, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (this.kind === 'weaver') {
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -3, 7, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.kind === 'spinner') {
      const rot = this.t * 2.4;
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(rot + (i * Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(17, -5);
        ctx.lineTo(20, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Carrier: a wide hull with two pods and a glowing core.
      ctx.beginPath();
      ctx.moveTo(-30, -8);
      ctx.lineTo(-12, -16);
      ctx.lineTo(12, -16);
      ctx.lineTo(30, -8);
      ctx.lineTo(24, 12);
      ctx.lineTo(-24, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-19, 2, 6, 0, Math.PI * 2);
      ctx.arc(19, 2, 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(0, -2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (this.kind === 'carrier' && this.hp < 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(this.x - 30, this.y - 44, 60, 5);
      ctx.fillStyle = '#5df2c8';
      ctx.fillRect(this.x - 30, this.y - 44, 60 * Math.max(0, this.hp / 18), 5);
    }
  }
}

/**
 * The spawn queue for a wave: a list of {delay, kind, x}, delays in
 * seconds from the wave's start. Patterns escalate — wave 1 is a gentle
 * drone line, later waves mix weavers and spinners in crosses and fans,
 * and every third wave brings a carrier with an escort.
 */
export function waveFormation(wave) {
  const q = [];
  const lane = (i, n) => 110 + (i * 740) / Math.max(1, n - 1);
  const add = (delay, kind, x) => q.push({ delay, kind, x });

  const drones = 5 + Math.min(9, wave * 2);
  for (let i = 0; i < drones; i++) add(0.5 + i * 0.85, 'drone', lane(i, drones));

  if (wave >= 2) {
    const weavers = 2 + Math.min(6, wave);
    for (let i = 0; i < weavers; i++) add(4 + i * 1.5, 'weaver', lane(weavers - 1 - i, weavers));
  }
  if (wave >= 3) {
    const spinners = Math.min(5, wave - 1);
    for (let i = 0; i < spinners; i++) add(8 + i * 2.4, 'spinner', 190 + i * 145);
  }
  if (wave % 3 === 0) {
    add(13, 'carrier', 480);
    add(13.8, 'drone', 330);
    add(13.8, 'drone', 630);
    add(15.5, 'weaver', 240);
    add(15.5, 'weaver', 720);
  }
  if (wave >= 5) {
    // A late fan of drones sweeping in from both edges.
    for (let i = 0; i < 6; i++) {
      add(19 + i * 0.7, 'drone', 80 + i * 40);
      add(19 + i * 0.7, 'drone', 880 - i * 40);
    }
  }
  return q.sort((a, b) => a.delay - b.delay);
}
