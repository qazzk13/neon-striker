// fx.js — the dressing: a scrolling starfield, particle bursts, floating
// score text, and the WebAudio synth that makes every sound in the game
// from oscillators (no audio files, nothing loads over the network).

export class Starfield {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    // Three layers of stars, far ones slow and dim, near ones fast.
    this.layers = [
      { speed: 22, stars: this.#scatter(70, 1) },
      { speed: 55, stars: this.#scatter(50, 2) },
      { speed: 120, stars: this.#scatter(30, 2) },
    ];
  }

  #scatter(count, size) {
    const stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({ x: Math.random() * this.width, y: Math.random() * this.height, size });
    }
    return stars;
  }

  update(dt) {
    for (const layer of this.layers) {
      for (const s of layer.stars) {
        s.y += layer.speed * dt;
        if (s.y > this.height) {
          s.y = -2;
          s.x = Math.random() * this.width;
        }
      }
    }
  }

  draw(ctx) {
    const shades = ['#3d4a6b', '#6f81ad', '#c9d6ff'];
    this.layers.forEach((layer, i) => {
      ctx.fillStyle = shades[i];
      for (const s of layer.stars) ctx.fillRect(s.x, s.y, s.size, s.size);
    });
  }
}

export class Particles {
  constructor() {
    this.bits = [];
    this.texts = [];
  }

  burst(x, y, color, count = 14, speed = 190) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.7) * speed;
      this.bits.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.45 + Math.random() * 0.4,
        age: 0,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  floatText(x, y, text, color = '#ffe066') {
    this.texts.push({ x, y, text, color, age: 0, life: 0.9 });
  }

  update(dt) {
    for (const b of this.bits) {
      b.age += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.92;
      b.vy *= 0.92;
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    for (const t of this.texts) {
      t.age += dt;
      t.y -= 42 * dt;
    }
    this.texts = this.texts.filter((t) => t.age < t.life);
  }

  draw(ctx) {
    for (const b of this.bits) {
      ctx.globalAlpha = 1 - b.age / b.life;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.globalAlpha = 1 - t.age / t.life;
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}

// One shared AudioContext, created on the first user gesture (browsers
// refuse sound before one). Every effect is a short oscillator sweep.
class Synth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      this.ctx = null;
    }
  }

  #tone(freqFrom, freqTo, seconds, type = 'square', volume = 0.05) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }

  shoot() { this.#tone(880, 320, 0.08, 'square', 0.025); }
  boom() { this.#tone(220, 40, 0.28, 'sawtooth', 0.09); }
  bigBoom() { this.#tone(160, 28, 0.55, 'sawtooth', 0.14); }
  hurt() { this.#tone(300, 60, 0.35, 'triangle', 0.12); }
  power() { this.#tone(520, 1180, 0.16, 'square', 0.06); }
  graze() { this.#tone(1500, 1900, 0.05, 'sine', 0.03); }
  wave() { this.#tone(392, 784, 0.22, 'square', 0.06); }
}

export const sound = new Synth();
