import { drawLogIcon, drawCoalIcon } from './models.js';
import { clamp, lerp, TAU } from './util.js';

const LOGO_FONT = '"Lilita One", "Arial Black", sans-serif';

/**
 * Draws the title lock-up into a canvas context: a tall W and T bracket the
 * shorter "HITEOU" (the O is a snowflake tile) with the yellow second line
 * tucked underneath. (cx, cy) is the centre of the top line's baseline and
 * `w` the overall width. part: 0 both lines, 1 white line only, 2 yellow only.
 */
export function drawLogo(g, cx, cy, w, part = 0) {
  g.save();
  g.translate(cx, cy);
  const s = w / 380;
  g.scale(s, s);
  g.translate(0, -62);
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  const CAP = 0.7;
  const fit = (str, x0, x1, top, capH, color, lw = 3.5) => {
    g.font = `${capH / CAP}px ${LOGO_FONT}`;
    const mw = g.measureText(str).width;
    g.save();
    g.translate(x0, top + capH);
    g.scale((x1 - x0) / mw, 1);
    g.fillStyle = color; g.strokeStyle = color; g.lineWidth = lw;
    g.strokeText(str, 0, 0); g.fillText(str, 0, 0);
    g.restore();
  };

  if (part !== 2) {
    const white = '#ffffff';
    fit('W', -189, -108, 1, 69, white);
    fit('HITE', -103, 32, 1, 45, white);
    g.fillStyle = white;
    g.beginPath(); g.roundRect(35, -1, 41, 49, 13); g.fill();
    fit('U', 79, 117, 1, 45, white);
    fit('T', 119, 189, 1, 66, white);
    const ox = 55.5, oy = 23.5;
    g.fillStyle = '#2f4d86';
    for (let i = 0; i < 6; i++) {
      g.save(); g.translate(ox, oy); g.rotate((i / 6) * TAU);
      g.beginPath(); g.moveTo(0, -2.5); g.lineTo(5.6, -10.5); g.lineTo(0, -17.5); g.lineTo(-5.6, -10.5); g.closePath(); g.fill();
      g.restore();
    }
  }
  if (part !== 1) {
    const yellow = '#f8d348';
    fit('SURV', -104, 37, 55, 41, yellow, 3);
    fit('VAL', 60, 153, 55, 41, yellow, 3);
    const ix = 48.5;
    g.fillStyle = yellow;
    g.beginPath(); g.roundRect(ix - 5, 53, 10, 36, 5); g.fill();
    g.beginPath(); g.arc(ix, 89, 9, 0, TAU); g.fill();
    g.strokeStyle = '#a87a12'; g.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(ix - 0.5, 60 + i * 6); g.lineTo(ix + 4.5, 60 + i * 6); g.stroke(); }
  }
  g.restore();
}

export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="res" id="res-wood"><canvas width="140" height="140"></canvas><span>0</span></div>
      <div class="res" id="res-coal"><canvas width="140" height="140"></canvas><span>0</span></div>
      <canvas id="thermo" width="200" height="840"></canvas>
      <canvas class="corner-logo" id="logo-a" width="360" height="110"></canvas>
      <canvas class="corner-logo" id="logo-b" width="360" height="110"></canvas>`;
    this.wood = root.querySelector('#res-wood span');
    this.coal = root.querySelector('#res-coal span');
    drawLogIcon(root.querySelector('#res-wood canvas').getContext('2d'), 70, 72, 118);
    drawCoalIcon(root.querySelector('#res-coal canvas').getContext('2d'), 70, 72, 112);
    this.thermo = root.querySelector('#thermo').getContext('2d');
    this.logos = [root.querySelector('#logo-a'), root.querySelector('#logo-b')];
    for (const c of this.logos) drawLogo(c.getContext('2d'), 180, 52, 300, 0);
    this.last = {};
    this.corners = [
      { left: 20, top: 838 },
      { left: 552, top: 838 },
      { left: 546, top: 10 },
    ];
  }

  redrawLogos() {
    for (const c of this.logos) { const g = c.getContext('2d'); g.clearRect(0, 0, 360, 110); drawLogo(g, 180, 52, 300, 0); }
  }

  update(state) {
    const L = this.last;
    if (L.wood !== state.wood) { this.wood.textContent = state.wood; L.wood = state.wood; }
    if (L.coal !== state.coal) { this.coal.textContent = state.coal; L.coal = state.coal; }
    const key = state.temp + '|' + state.tempWarm.toFixed(2);
    if (L.temp !== key) { L.temp = key; this.drawThermo(state.temp, state.tempWarm); }
    if (L.logo !== state.logo) {
      L.logo = state.logo;
      const i = Math.min(2, Math.floor(state.logo)), f = state.logo - i;
      const a = this.corners[i], b = this.corners[Math.min(2, i + 1)];
      this.logos[0].style.left = a.left + 'px'; this.logos[0].style.top = a.top + 'px'; this.logos[0].style.opacity = 0.82 * (1 - f);
      this.logos[1].style.left = b.left + 'px'; this.logos[1].style.top = b.top + 'px'; this.logos[1].style.opacity = 0.82 * f;
    }
  }

  drawThermo(temp, warm) {
    const g = this.thermo;
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, 100, 420);
    const cx = 52, top = 18, bulbY = 347, r = 30;
    const level = clamp(287 - (temp + 85) * 1.86, 30, 300);
    // tube
    g.fillStyle = 'rgba(140,146,154,0.82)';
    g.beginPath(); g.roundRect(cx - 6, top, 12, bulbY - top, 6); g.fill();
    // ticks
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 27; i++) {
      const y = 38 + i * 9.6;
      g.beginPath(); g.moveTo(cx + 13, y); g.lineTo(cx + (i % 5 === 0 ? 25 : 20), y); g.stroke();
    }
    // mercury
    const c1 = warm > 0.5 ? '#35b4ff' : '#1557e8', c2 = warm > 0.5 ? '#1c8ef0' : '#1a49d8';
    const grad = g.createLinearGradient(0, level, 0, bulbY);
    grad.addColorStop(0, c1); grad.addColorStop(1, c2);
    g.fillStyle = grad;
    g.fillRect(cx - 4.5, level, 9, bulbY - level);
    // bulb
    const bg = g.createRadialGradient(cx - 8, bulbY - 10, 3, cx, bulbY, r);
    bg.addColorStop(0, warm > 0.5 ? '#58c8ff' : '#3a8cff');
    bg.addColorStop(1, warm > 0.5 ? '#1787ee' : '#0f4be0');
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.beginPath(); g.arc(cx, bulbY, r + 2.5, 0, TAU); g.fill();
    g.fillStyle = bg;
    g.beginPath(); g.arc(cx, bulbY, r, 0, TAU); g.fill();
    // frost under the bulb
    g.fillStyle = 'rgba(236,246,255,0.95)';
    g.beginPath();
    g.moveTo(cx - 29, bulbY + 12);
    for (let i = 0; i <= 8; i++) g.lineTo(cx - 29 + i * 7.25, bulbY + 21 + (i % 2 ? 9 : 3) - Math.abs(i - 4) * 1.6);
    g.lineTo(cx + 29, bulbY + 12);
    g.arc(cx, bulbY, r + 1, 0.41, Math.PI - 0.41);
    g.fill();
    // snowflake at the level
    g.strokeStyle = warm > 0.5 ? '#eaffff' : '#bff2ff'; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      g.beginPath(); g.moveTo(cx - Math.cos(a) * 8, level - Math.sin(a) * 8); g.lineTo(cx + Math.cos(a) * 8, level + Math.sin(a) * 8); g.stroke();
    }
    // reading
    g.fillStyle = '#fff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '23px "Russo One", sans-serif';
    g.fillText(String(temp), cx - 4, bulbY + 1);
    g.font = '9px "Russo One", sans-serif';
    g.fillText('°F', cx + 23, bulbY + 3);
  }
}
