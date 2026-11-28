import { mulberry32 } from './util.js';

/** Screen-space snowfall drawn over the 3D view; purely a function of time. */
export class Snow {
  constructor(canvas) {
    this.g = canvas.getContext('2d');
    const rnd = mulberry32(4242);
    this.flakes = [];
    for (let i = 0; i < 70; i++) {
      const big = rnd() < 0.16;
      this.flakes.push({
        x: rnd() * 720, y: rnd() * 900, r: big ? 3.2 + rnd() * 3.5 : 1 + rnd() * 1.6,
        vx: -8 - rnd() * 16, vy: 26 + rnd() * 44, a: big ? 0.3 + rnd() * 0.25 : 0.55 + rnd() * 0.4, ph: rnd() * 6.28, big,
      });
    }
  }

  draw(t, end) {
    const g = this.g;
    g.clearRect(0, 0, 720, 900);
    if (end) return;
    for (const f of this.flakes) {
      const x = (((f.x + f.vx * t + Math.sin(t * 1.3 + f.ph) * 6) % 760) + 760) % 760 - 20;
      const y = ((f.y + f.vy * t) % 940) - 20;
      g.globalAlpha = f.a;
      g.fillStyle = '#fff';
      if (f.big) {
        const gr = g.createRadialGradient(x, y, 0, x, y, f.r);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
      }
      g.beginPath(); g.arc(x, y, f.r, 0, 6.2832); g.fill();
    }
    g.globalAlpha = 1;
  }
}
