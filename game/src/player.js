// player.js — the striker ship: movement (keyboard or mouse), the cannon
// and its three power levels, the shield, and the player's own bullets.

export const SHIP_RADIUS = 13;

export class Bullet {
  constructor(x, y, vx, vy) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.dead = false;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y < -16 || this.x < -16 || this.x > 976) this.dead = true;
  }

  draw(ctx) {
    ctx.fillStyle = '#aefcff';
    ctx.shadowColor = '#39d5ff';
    ctx.shadowBlur = 8;
    ctx.fillRect(this.x - 2, this.y - 9, 4, 14);
    ctx.shadowBlur = 0;
  }
}

export class Player {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.reset();
  }

  reset() {
    this.x = this.width / 2;
    this.y = this.height - 90;
    this.cool = 0; // seconds until the cannon can fire again
    this.weapon = 1; // 1 single, 2 twin, 3 triple
    this.weaponTime = 0;
    this.shield = false;
    this.invuln = 0; // spawn protection, seconds
    this.alive = true;
  }

  respawn() {
    this.reset();
    this.invuln = 2.5;
  }

  /** Move and fire. `input` is {keys:Set, mouse:{x,y,active}} from main. */
  update(dt, input, bullets, onShoot) {
    if (!this.alive) return;
    const speed = 430;
    let dx = 0;
    let dy = 0;
    if (input.keys.has('arrowleft') || input.keys.has('a')) dx -= 1;
    if (input.keys.has('arrowright') || input.keys.has('d')) dx += 1;
    if (input.keys.has('arrowup') || input.keys.has('w')) dy -= 1;
    if (input.keys.has('arrowdown') || input.keys.has('s')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.x += (dx / len) * speed * dt;
      this.y += (dy / len) * speed * dt;
      input.mouse.active = false;
    } else if (input.mouse.active) {
      // Glide toward the pointer, fast enough to feel like a magnet.
      const mx = input.mouse.x - this.x;
      const my = input.mouse.y - this.y;
      const dist = Math.hypot(mx, my);
      const step = Math.min(dist, 900 * dt);
      if (dist > 1) {
        this.x += (mx / dist) * step;
        this.y += (my / dist) * step;
      }
    }
    this.x = Math.max(20, Math.min(this.width - 20, this.x));
    this.y = Math.max(120, Math.min(this.height - 24, this.y));

    if (this.invuln > 0) this.invuln -= dt;
    if (this.weaponTime > 0) {
      this.weaponTime -= dt;
      if (this.weaponTime <= 0) this.weapon = 1;
    }

    // The cannon fires itself; the flying is the game.
    this.cool -= dt;
    if (this.cool <= 0) {
      this.cool = 0.16;
      const vy = -640;
      if (this.weapon === 1) {
        bullets.push(new Bullet(this.x, this.y - 16, 0, vy));
      } else if (this.weapon === 2) {
        bullets.push(new Bullet(this.x - 9, this.y - 12, 0, vy));
        bullets.push(new Bullet(this.x + 9, this.y - 12, 0, vy));
      } else {
        bullets.push(new Bullet(this.x, this.y - 16, 0, vy));
        bullets.push(new Bullet(this.x - 11, this.y - 10, -70, vy));
        bullets.push(new Bullet(this.x + 11, this.y - 10, 70, vy));
      }
      onShoot();
    }
  }

  powerUp(kind) {
    if (kind === 'weapon') {
      this.weapon = Math.min(3, this.weapon + 1);
      this.weaponTime = 22;
    } else if (kind === 'shield') {
      this.shield = true;
    }
  }

  draw(ctx) {
    if (!this.alive) return;
    if (this.invuln > 0 && Math.floor(this.invuln * 9) % 2 === 0) return; // blink
    ctx.save();
    ctx.translate(this.x, this.y);
    // Engine flame.
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(-5, 14);
    ctx.lineTo(0, 22 + Math.random() * 7);
    ctx.lineTo(5, 14);
    ctx.closePath();
    ctx.fill();
    // Hull: a neon arrow.
    ctx.fillStyle = '#123a5c';
    ctx.strokeStyle = '#4de3ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#39d5ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(6, -2);
    ctx.lineTo(17, 12);
    ctx.lineTo(6, 9);
    ctx.lineTo(3, 14);
    ctx.lineTo(-3, 14);
    ctx.lineTo(-6, 9);
    ctx.lineTo(-17, 12);
    ctx.lineTo(-6, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#dff9ff';
    ctx.beginPath();
    ctx.arc(0, -4, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (this.shield) {
      ctx.strokeStyle = 'rgba(120, 255, 190, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/** A falling pickup: 'weapon' (P), 'shield' (S) or 'bonus' (star). */
export class PowerUp {
  constructor(x, y, kind) {
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.t = 0;
    this.dead = false;
  }

  update(dt) {
    this.t += dt;
    this.y += 95 * dt;
    this.x += Math.sin(this.t * 3) * 18 * dt;
    if (this.y > 740) this.dead = true;
  }

  draw(ctx) {
    const colors = { weapon: '#ff5da2', shield: '#7dffbe', bonus: '#ffe066' };
    const labels = { weapon: 'P', shield: 'S', bonus: '★' };
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.strokeStyle = colors[this.kind];
    ctx.fillStyle = 'rgba(8, 14, 30, 0.9)';
    ctx.lineWidth = 2;
    ctx.shadowColor = colors[this.kind];
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = colors[this.kind];
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[this.kind], 0, 1);
    ctx.restore();
  }
}
