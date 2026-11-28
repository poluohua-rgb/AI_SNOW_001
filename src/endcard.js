import { mulberry32, clamp, lerp, smooth, outCubic, outBack, prog, TAU } from './util.js';
import { drawLogo } from './hud.js';

const W = 720, H = 900;
const TEXT = 'Whiteout Survival';

/*
 * The end card is the reference video's own footage: a stream copy of its last 4.5 s
 * (it has to start on a keyframe, one second before the cut), of which the 105 frames
 * after the cut are shown. The painted card below is only a fallback for a clip that
 * fails to load.
 */
const CLIP_URL = 'assets/original-endcard.mp4';
const CLIP_LEAD = 1.0, CLIP_FPS = 30, CLIP_FRAMES = 105;

const rgb = (a, b, k) => `rgb(${Math.round(lerp(a[0], b[0], k))},${Math.round(lerp(a[1], b[1], k))},${Math.round(lerp(a[2], b[2], k))})`;

function offscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* ---------- sky ---------- */

const SKY_PAD = 420;
function paintSky() {
  const c = offscreen(W + SKY_PAD * 2, H + SKY_PAD * 2);
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, 'rgb(52,88,140)');
  gr.addColorStop(0.3, 'rgb(66,104,156)');
  gr.addColorStop(0.55, 'rgb(90,122,164)');
  gr.addColorStop(0.75, 'rgb(112,138,168)');
  gr.addColorStop(1, 'rgb(168,188,212)');
  g.fillStyle = gr;
  g.fillRect(0, 0, c.width, c.height);
  const rnd = mulberry32(77);
  g.filter = 'blur(30px)';
  for (let i = 0; i < 64; i++) {
    const k = rnd();
    const x = rnd() * c.width, y = SKY_PAD * 0.4 + k * (H + SKY_PAD * 0.4);
    const light = rnd() < 0.62;
    g.fillStyle = light ? `rgba(${150 + k * 50},${180 + k * 36},${210 + k * 20},${0.2 + rnd() * 0.26})` : `rgba(44,74,120,${0.22 + rnd() * 0.26})`;
    g.save();
    g.translate(x, y);
    g.rotate(0.38 + (rnd() - 0.5) * 0.3);
    g.beginPath();
    g.ellipse(0, 0, 130 + rnd() * 240, 40 + rnd() * 80, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  g.filter = 'none';
  return c;
}

/* ---------- tower ---------- */

const TX = 385;

function paintTower(hot) {
  const c = offscreen(W, H);
  const g = c.getContext('2d');
  const lit = hot ? [218, 180, 146] : [182, 186, 200];
  const mid = hot ? [160, 116, 96] : [150, 152, 168];
  const dark = hot ? [104, 72, 70] : [104, 112, 138];
  const snow = [238, 243, 250];
  const col = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
  const rnd = mulberry32(5);

  const cap = (x, y, w) => {
    if (hot) { g.fillStyle = 'rgb(92,90,112)'; g.fillRect(x - 4, y - 9, w + 8, 14); g.fillStyle = 'rgb(126,128,152)'; g.fillRect(x - 4, y - 9, w * 0.6, 4); return; }
    g.fillStyle = col(snow);
    g.beginPath();
    g.moveTo(x - 5, y + 7);
    g.quadraticCurveTo(x - 4, y - 8, x + w / 2, y - 9);
    g.quadraticCurveTo(x + w + 4, y - 8, x + w + 5, y + 7);
    g.quadraticCurveTo(x + w / 2, y + 13, x - 5, y + 7);
    g.fill();
  };
  const block = (x, y, w, h, face = lit, capped = true) => {
    g.fillStyle = col(face);
    g.fillRect(x, y, w, h);
    g.fillStyle = col(dark);
    g.fillRect(x + w * 0.7, y, w * 0.3, h);
    g.fillStyle = col(mid);
    g.fillRect(x, y, w * 0.12, h);
    if (capped) cap(x, y, w);
  };
  const tier = (hw, y0, y1) => {
    g.fillStyle = col(mid);
    g.fillRect(TX - hw, y0, hw * 2, y1 - y0);
    g.fillStyle = col(lit);
    g.fillRect(TX - hw + 6, y0, hw * 1.25, y1 - y0);
    g.fillStyle = col(dark);
    g.fillRect(TX + hw * 0.62, y0, hw * 0.38, y1 - y0);
    g.fillStyle = hot ? 'rgba(80,52,52,0.5)' : 'rgba(96,108,136,0.5)';
    for (let y = y0 + 22; y < y1 - 6; y += 26) g.fillRect(TX - hw, y, hw * 2, 3);
    cap(TX - hw, y0, hw * 2);
  };
  const pillars = (list) => {
    for (const [dx, top, w, bottom] of list) {
      block(TX - dx - w / 2, top, w, bottom - top);
      block(TX + dx - w / 2, top, w, bottom - top);
    }
  };

  tier(152, 664, 746);
  pillars([[146, 596, 30, 746], [108, 626, 24, 746]]);
  tier(104, 548, 664);
  pillars([[96, 486, 30, 664], [64, 520, 22, 600]]);
  tier(66, 428, 548);
  pillars([[58, 388, 26, 548]]);
  tier(40, 338, 428);

  /* arch */
  const arch = (hw, top, bottom) => {
    g.beginPath();
    g.moveTo(TX - hw, bottom);
    g.lineTo(TX - hw, top + hw * 1.6);
    g.quadraticCurveTo(TX - hw, top + hw * 0.3, TX, top);
    g.quadraticCurveTo(TX + hw, top + hw * 0.3, TX + hw, top + hw * 1.6);
    g.lineTo(TX + hw, bottom);
    g.closePath();
  };
  arch(30, 446, 722);
  g.fillStyle = hot ? 'rgb(120,62,48)' : 'rgb(92,104,132)';
  g.fill();
  arch(19, 470, 722);
  if (hot) {
    const ag = g.createLinearGradient(0, 470, 0, 722);
    ag.addColorStop(0, 'rgb(150,82,64)'); ag.addColorStop(0.5, 'rgb(232,140,84)'); ag.addColorStop(1, 'rgb(255,232,176)');
    g.fillStyle = ag;
  } else {
    g.fillStyle = 'rgb(70,82,110)';
  }
  g.fill();
  if (!hot) {
    g.strokeStyle = 'rgba(232,240,250,0.85)'; g.lineWidth = 4;
    arch(30, 446, 722); g.stroke();
  }
  /* windows */
  for (const [dx, y, w, h] of [[84, 580, 12, 60], [128, 682, 10, 40], [50, 452, 9, 44]]) {
    for (const sgn of [-1, 1]) {
      g.fillStyle = hot ? 'rgb(255,186,92)' : 'rgb(92,104,132)';
      rr(g, TX + sgn * dx - w / 2, y, w, h, w / 2); g.fill();
    }
  }
  /* collar and lantern */
  block(TX - 50, 326, 100, 16, mid);
  g.fillStyle = hot ? 'rgb(255,146,72)' : 'rgb(124,136,160)';
  g.fillRect(TX - 22, 290, 44, 38);
  g.fillStyle = col(hot ? [96, 44, 42] : dark);
  for (const dx of [-27, -11, 7, 23]) g.fillRect(TX + dx - 1, 284, 7, 44);
  g.fillRect(TX - 36, 284, 72, 9);
  g.fillRect(TX - 32, 318, 64, 9);
  for (const dx of [-33, -17, 0, 17, 33]) {
    g.beginPath(); g.moveTo(TX + dx - 5, 285); g.lineTo(TX + dx, 266); g.lineTo(TX + dx + 5, 285); g.fill();
  }
  if (!hot) {
    g.fillStyle = col(snow);
    for (const dx of [-33, -17, 0, 17, 33]) { g.beginPath(); g.arc(TX + dx, 268, 4.5, 0, TAU); g.fill(); }
    g.fillRect(TX - 36, 281, 72, 5);
    /* icicles and frost */
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(238,244,252,0.8)';
    for (let i = 0; i < 90; i++) {
      const x = 232 + rnd() * 306, y = 340 + rnd() * 390;
      const w = 3 + rnd() * 5, h = 10 + rnd() * 30;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w / 2, y + h); g.fill();
    }
    g.fillStyle = 'rgba(240,246,252,0.4)';
    for (let i = 0; i < 26; i++) g.fillRect(232 + rnd() * 306, 340 + rnd() * 380, 6 + rnd() * 12, 20 + rnd() * 46);
    g.fillStyle = 'rgba(150,124,110,0.3)';
    for (let i = 0; i < 34; i++) g.fillRect(232 + rnd() * 306, 360 + rnd() * 370, 10 + rnd() * 22, 14 + rnd() * 30);
    g.globalCompositeOperation = 'source-over';
  } else {
    const wg = g.createRadialGradient(TX, 650, 10, TX, 650, 230);
    wg.addColorStop(0, 'rgba(255,222,170,0.34)'); wg.addColorStop(1, 'rgba(120,70,60,0.12)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = wg; g.fillRect(200, 380, 380, 380);
    g.globalCompositeOperation = 'source-over';
  }
  return c;
}

/* ---------- village ---------- */

function paintVillage() {
  const c = offscreen(W, H);
  const g = c.getContext('2d');
  /* snow field */
  const sg = g.createLinearGradient(0, 700, 0, 900);
  sg.addColorStop(0, 'rgb(214,226,240)'); sg.addColorStop(1, 'rgb(240,245,251)');
  g.fillStyle = sg;
  g.beginPath();
  g.moveTo(0, 742);
  g.bezierCurveTo(160, 722, 300, 738, 420, 730);
  g.bezierCurveTo(540, 724, 640, 740, 720, 728);
  g.lineTo(720, 900); g.lineTo(0, 900); g.closePath(); g.fill();

  const house = (x, y, w, h, roofH) => {
    g.fillStyle = 'rgb(92,62,56)';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgb(66,44,44)';
    for (let yy = y + 10; yy < y + h; yy += 16) g.fillRect(x, yy, w, 3);
    g.fillStyle = 'rgb(58,40,42)';
    g.fillRect(x + w * 0.7, y, w * 0.3, h);
    g.fillStyle = 'rgb(255,196,110)';
    g.fillRect(x + w * 0.2, y + h * 0.3, w * 0.2, h * 0.22);
    g.fillStyle = 'rgb(238,243,250)';
    g.beginPath();
    g.moveTo(x - 14, y + 6);
    g.lineTo(x + w * 0.45, y - roofH);
    g.lineTo(x + w + 14, y + 6);
    g.quadraticCurveTo(x + w * 0.5, y + 22, x - 14, y + 6);
    g.fill();
    g.fillStyle = 'rgb(198,212,232)';
    g.beginPath();
    g.moveTo(x + w * 0.45, y - roofH); g.lineTo(x + w + 14, y + 6); g.lineTo(x + w * 0.7, y + 10); g.fill();
  };
  house(618, 706, 130, 200, 46);
  house(560, 760, 70, 150, 30);
  house(-70, 700, 100, 200, 40);
  /* fence posts */
  g.fillStyle = 'rgb(80,56,54)';
  for (let x = 210; x < 560; x += 46) { g.fillRect(x, 716, 9, 30); }
  g.fillStyle = 'rgb(238,243,250)';
  for (let x = 210; x < 560; x += 46) { g.beginPath(); g.ellipse(x + 4.5, 716, 8, 5, 0, 0, TAU); g.fill(); }
  /* villagers */
  const person = (x, y, s, coat) => {
    g.fillStyle = 'rgba(120,140,170,0.35)';
    g.beginPath(); g.ellipse(x, y + 20 * s, 13 * s, 4 * s, 0, 0, TAU); g.fill();
    g.fillStyle = coat;
    rr(g, x - 9 * s, y - 6 * s, 18 * s, 26 * s, 6 * s); g.fill();
    g.fillStyle = 'rgb(236,226,214)';
    g.beginPath(); g.arc(x, y - 12 * s, 8 * s, 0, TAU); g.fill();
    g.fillStyle = coat;
    g.beginPath(); g.arc(x, y - 14 * s, 8 * s, Math.PI, 0); g.fill();
  };
  person(302, 800, 1.2, 'rgb(170,52,60)');
  person(574, 836, 1.25, 'rgb(64,132,150)');
  person(452, 772, 0.8, 'rgb(70,96,150)');
  return c;
}

/* ---------- archer ---------- */

function drawArcher(g, pose, t) {
  /* pose: 0 aiming, 1 cheering */
  const k = smooth(pose);
  const bx = lerp(100, 186, k), by = lerp(650, 640, k) + Math.sin(t * 2.2) * 2;
  const tan = 'rgb(158,120,96)', tanD = 'rgb(110,78,68)', fur = 'rgb(232,224,210)', furD = 'rgb(196,186,172)';

  const arm = (x0, y0, x1, y1, w) => {
    g.strokeStyle = tanD; g.lineWidth = w + 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = tan; g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  };

  /* bow hand: aims up-right, then swings overhead */
  const hx = lerp(222, 96, k), hy = lerp(514, 452, k);
  const sx = lerp(bx + 74, bx - 62, k), sy = by - 8;
  const bowAng = lerp(-0.1, 1.32, k) + lerp(0, 0.5, smooth(prog(pose, 0, 0.35))) * (1 - k);

  /* legs, coat, belt and fur hem */
  const hw = lerp(104, 140, k);
  g.fillStyle = 'rgb(84,62,60)';
  g.fillRect(bx - hw * 0.72, by + 150, hw * 0.62, 280);
  g.fillRect(bx + hw * 0.1, by + 150, hw * 0.62, 280);
  const coat = g.createLinearGradient(bx - hw, 0, bx + hw, 0);
  coat.addColorStop(0, 'rgb(148,114,96)'); coat.addColorStop(0.3, 'rgb(178,142,118)'); coat.addColorStop(0.62, 'rgb(146,108,86)'); coat.addColorStop(1, 'rgb(98,70,64)');
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(bx - hw * 0.78, by - 30);
  g.quadraticCurveTo(bx, by - 62, bx + hw * 0.8, by - 26);
  g.bezierCurveTo(bx + hw * 1.02, by + 30, bx + hw * 0.92, by + 110, bx + hw, by + 176);
  g.quadraticCurveTo(bx, by + 200, bx - hw, by + 176);
  g.bezierCurveTo(bx - hw * 0.94, by + 110, bx - hw * 1.04, by + 30, bx - hw * 0.78, by - 30);
  g.fill();
  g.strokeStyle = 'rgba(70,48,46,0.28)'; g.lineWidth = 6; g.lineCap = 'round';
  for (const dx of [-0.5, -0.1, 0.34]) {
    g.beginPath(); g.moveTo(bx + hw * dx, by + 108); g.quadraticCurveTo(bx + hw * (dx - 0.04), by + 140, bx + hw * (dx + 0.02), by + 170); g.stroke();
  }
  g.strokeStyle = 'rgb(96,66,50)'; g.lineWidth = 15;
  g.beginPath(); g.moveTo(bx - hw * 0.5, by - 14); g.lineTo(bx + hw * 0.34, by + 88); g.stroke();
  g.beginPath(); g.moveTo(bx + hw * 0.54, by - 10); g.lineTo(bx - hw * 0.3, by + 88); g.stroke();
  g.strokeStyle = 'rgb(82,56,50)'; g.lineWidth = 20; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(bx - hw * 0.97, by + 82); g.quadraticCurveTo(bx, by + 104, bx + hw * 0.97, by + 82); g.stroke();
  g.fillStyle = 'rgb(110,78,58)';
  rr(g, bx + hw * 0.3, by + 76, 58, 62, 12); g.fill();
  g.lineCap = 'round';
  g.strokeStyle = furD; g.lineWidth = 34;
  g.beginPath(); g.moveTo(bx - hw * 0.96, by + 184); g.quadraticCurveTo(bx, by + 210, bx + hw * 0.96, by + 184); g.stroke();
  g.strokeStyle = fur; g.lineWidth = 26;
  g.beginPath(); g.moveTo(bx - hw * 0.96, by + 180); g.quadraticCurveTo(bx, by + 206, bx + hw * 0.96, by + 180); g.stroke();
  /* far arm */
  arm(lerp(bx - 70, bx + 86, k), by + 18, lerp(bx - 96, bx + 118, k), by + 150, 50);
  /* bow */
  g.save();
  g.translate(hx, hy);
  g.rotate(bowAng);
  g.strokeStyle = 'rgb(28,22,26)'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-18, -168);
  g.quadraticCurveTo(26, -90, 6, 0);
  g.quadraticCurveTo(26, 70, -8, 120);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(-18, -168); g.quadraticCurveTo(-34, -176, -30, -160); g.stroke();
  g.restore();
  /* bow arm */
  arm(sx, sy, hx, hy + 26, 54);
  g.fillStyle = fur;
  g.beginPath(); g.ellipse(hx, hy + 30, 32, 17, lerp(-0.5, 0.2, k), 0, TAU); g.fill();
  g.fillStyle = 'rgb(140,108,82)';
  g.beginPath(); g.arc(hx, hy + 2, 23, 0, TAU); g.fill();
  /* hood */
  const hxx = bx + lerp(4, 8, k), hyy = by - 126;
  g.fillStyle = tanD;
  g.beginPath(); g.arc(hxx, hyy, 50, 0, TAU); g.fill();
  g.fillStyle = tan;
  g.beginPath(); g.arc(hxx - 4, hyy - 2, 46, 0, TAU); g.fill();
  g.strokeStyle = furD; g.lineWidth = 26; g.lineCap = 'round';
  g.beginPath(); g.arc(hxx, hyy + 4, 44, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  g.strokeStyle = fur; g.lineWidth = 20;
  g.beginPath(); g.arc(hxx, hyy + 2, 46, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  /* fur collar */
  g.strokeStyle = furD; g.lineWidth = 34;
  g.beginPath(); g.moveTo(bx - 84, by - 44); g.quadraticCurveTo(bx, by - 86, bx + 88, by - 40); g.stroke();
  g.strokeStyle = fur; g.lineWidth = 26;
  g.beginPath(); g.moveTo(bx - 84, by - 48); g.quadraticCurveTo(bx, by - 90, bx + 88, by - 44); g.stroke();
  /* snow dusting */
  const rnd = mulberry32(31);
  g.fillStyle = 'rgba(245,248,252,0.8)';
  for (let i = 0; i < 46; i++) {
    const a = rnd() * TAU, r = rnd() * 105;
    g.beginPath(); g.arc(bx - 8 + Math.cos(a) * r, by + 60 + Math.sin(a) * r * 0.95, 1.5 + rnd() * 3.5, 0, TAU); g.fill();
  }
  return { hx, hy };
}

function glow(g, x, y, r, c0, c1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

function flame(g, x, y, w, h, t, seed) {
  for (let i = 0; i < 3; i++) {
    const k = i / 2;
    const ww = w * (1 - k * 0.42), hh = h * (1 - k * 0.3) * (0.9 + 0.14 * Math.sin(t * 17 + seed + i * 2.1));
    const sway = Math.sin(t * 9 + seed + i) * w * 0.14;
    g.fillStyle = ['rgba(255,104,112,0.7)', 'rgba(255,150,84,0.85)', 'rgba(255,226,150,0.95)'][i];
    g.beginPath();
    g.moveTo(x - ww / 2, y);
    g.bezierCurveTo(x - ww * 0.62, y - hh * 0.45, x - ww * 0.1 + sway, y - hh * 0.6, x + sway, y - hh);
    g.bezierCurveTo(x + ww * 0.2 + sway, y - hh * 0.6, x + ww * 0.62, y - hh * 0.42, x + ww / 2, y);
    g.closePath(); g.fill();
  }
}

export class EndCard {
  constructor(renderer, root) {
    this.root = root;
    root.innerHTML = `
      <video class="footage" muted playsinline preload="auto"></video>
      <canvas class="scene" width="${W}" height="${H}"></canvas>
      <canvas class="title" width="1000" height="380"></canvas>
      <div class="cta">PLAY FREE NOW</div>
      <div class="search"><span></span>
        <svg viewBox="0 0 20 20"><circle cx="8.3" cy="8.3" r="5.6" fill="none" stroke="#a9b0d6" stroke-width="2.2"/><path d="M12.6 12.6 L17.6 17.6" stroke="#a9b0d6" stroke-width="2.4" stroke-linecap="round"/></svg>
      </div>
      <div class="badge apple">
        <svg viewBox="0 0 26 30"><path fill="#fff" d="M18.7 15.9c0-3 2.5-4.5 2.6-4.6-1.4-2.1-3.6-2.4-4.4-2.4-1.9-.2-3.7 1.1-4.6 1.1-1 0-2.4-1.1-4-1-2 0-3.900 1.200-5 3-2.100 3.700-.5 9.200 1.500 12.200 1 1.500 2.200 3.100 3.800 3.100 1.500-.1 2.100-1 3.900-1 1.800 0 2.400 1 4 1 1.600 0 2.700-1.500 3.700-3 1.200-1.700 1.600-3.300 1.700-3.400-.1 0-3.200-1.200-3.200-5zM15.700 6.900c.8-1 1.400-2.400 1.200-3.900-1.200.1-2.700.8-3.600 1.900-.8.9-1.500 2.400-1.300 3.800 1.400.1 2.800-.7 3.700-1.800z"/></svg>
        <div class="small">Download on the</div><div class="big">App Store</div>
      </div>
      <div class="badge google">
        <svg viewBox="0 0 26 30"><path fill="#00d2ff" d="M2 2.200v25.600L15 15z"/><path fill="#00f076" d="M2 2.200 15 15l4.200-4.200z"/><path fill="#ff3a44" d="M2 27.800 15 15l4.200 4.200z"/><path fill="#ffd500" d="M19.200 10.800 15 15l4.200 4.200 5-2.900c1.100-.7 1.100-1.900 0-2.600z"/></svg>
        <div class="small">GET IT ON</div><div class="big">Google Play</div>
      </div>`;
    this.video = root.querySelector('.footage');
    this.video.muted = true;
    this.footage = false;
    fetch(CLIP_URL)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((buf) => new Promise((ok, bad) => {
        /* A blob URL can be seeked on any host, with or without range requests. */
        this.video.src = URL.createObjectURL(new Blob([buf], { type: 'video/mp4' }));
        this.video.addEventListener('canplaythrough', ok, { once: true });
        this.video.addEventListener('error', bad, { once: true });
        this.video.load();
      }))
      .then(() => { this.footage = true; root.classList.add('footage'); this.cue(0); })
      .catch(() => {});
    this.cv = root.querySelector('.scene');
    this.g = this.cv.getContext('2d');
    this.title = root.querySelector('.title');
    this.tg = this.title.getContext('2d');
    this.cta = root.querySelector('.cta');
    this.search = root.querySelector('.search');
    this.searchText = root.querySelector('.search span');
    this.apple = root.querySelector('.badge.apple');
    this.google = root.querySelector('.badge.google');
    this.sky = paintSky();
    this.cold = paintTower(false);
    this.hot = paintTower(true);
    this.village = paintVillage();
    this.rowTop = offscreen(1000, 380);
    this.rowBot = offscreen(1000, 380);
    this.logoReady = false;
    const rnd = mulberry32(99);
    this.sparks = [];
    for (let i = 0; i < 26; i++) this.sparks.push({ a: rnd() * TAU, v: 20 + rnd() * 60, ph: rnd(), s: 1 + rnd() * 2.2 });
    this.flakes = [];
    for (let i = 0; i < 170; i++) {
      const big = rnd() < 0.14;
      this.flakes.push({
        x: rnd() * 800, y: rnd() * 940, r: big ? 4 + rnd() * 6 : 1.2 + rnd() * 2.4,
        vx: -36 - rnd() * 40, vy: 60 + rnd() * 90, a: big ? 0.3 + rnd() * 0.3 : 0.6 + rnd() * 0.4, ph: rnd() * TAU, big,
      });
    }
    this.lastText = null;
  }

  drawSnow(g, e) {
    const streak = 1 - smooth(prog(e, 0.05, 0.5));
    for (const f of this.flakes) {
      const x = (((f.x + f.vx * e + Math.sin(e * 1.3 + f.ph) * 8) % 800) + 800) % 800 - 40;
      const y = ((f.y + f.vy * e) % 940) - 20;
      g.globalAlpha = f.a;
      if (streak > 0.05) {
        g.strokeStyle = '#fff'; g.lineWidth = f.r * 1.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 * streak, y - 46 * streak); g.stroke();
        continue;
      }
      if (f.big) {
        const gr = g.createRadialGradient(x, y, 0, x, y, f.r);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
      } else g.fillStyle = '#fff';
      g.beginPath(); g.arc(x, y, f.r, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  prepareLogo() {
    for (const [cv, part] of [[this.rowTop, 1], [this.rowBot, 2]]) {
      const g = cv.getContext('2d');
      g.clearRect(0, 0, 1000, 380);
      g.shadowColor = 'rgba(10,24,60,0.55)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
      drawLogo(g, 502, 200, 748, part);
    }
    this.logoReady = true;
  }

  reset() { this.lastText = null; if (this.footage) this.cue(0); }

  setVisible(v) { this.root.style.opacity = v ? 1 : 0; }

  /* white-out that covers the hard cut of the painted card; the footage cuts hard like the reference */
  flash(e) { return e < 0 || this.footage ? 0 : 0.7 * (1 - smooth(prog(e, 0.0, 0.2))); }

  /** Hold the clip, paused, on frame f after the cut. */
  cue(f) {
    const v = this.video, at = CLIP_LEAD + (f + 0.5) / CLIP_FPS;
    if (!v.paused) v.pause();
    if (Math.abs(v.currentTime - at) > 1e-3) v.currentTime = at;
  }

  /** Resolves once the clip shows the frame it was last asked for (frame capture waits on this). */
  async settled() {
    const v = this.video;
    if (!this.footage || this.root.style.opacity === '0') return;
    if (v.seeking) await new Promise((ok) => v.addEventListener('seeked', ok, { once: true }));
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  }

  /** Show the footage for e seconds after the cut. Running live it plays; otherwise it is stepped frame by frame. */
  renderFootage(e, live) {
    const v = this.video;
    const f = clamp(Math.floor(e * CLIP_FPS + 1e-4), 0, CLIP_FRAMES - 1);
    if (!live || f >= CLIP_FRAMES - 1) { this.cue(f); return; }
    if (v.paused) {
      this.cue(f);
      v.playbackRate = 1;
      v.play().catch(() => {});
      return;
    }
    if (v.seeking) return;
    /* Keep the clip on the timeline by nudging its speed; seek only when it is far off. */
    const off = v.currentTime - (CLIP_LEAD + e);
    if (Math.abs(off) > 0.4) v.currentTime = CLIP_LEAD + e;
    else v.playbackRate = clamp(1 - off * 2.5, 0.75, 1.3);
  }

  render(e, live = false) {
    if (this.footage) { this.renderFootage(e, live); return; }
    if (!this.logoReady) this.prepareLogo();
    const g = this.g;
    const heat = smooth(prog(e, 1.5, 1.86));
    const pose = prog(e, 1.72, 2.5);

    /* camera: starts tight on the sky above the tower, tilts down and pulls back */
    const s = lerp(1.55, 1, outCubic(prog(e, 0, 0.5)));
    const topY = lerp(520, 281, outCubic(prog(e, 0, 0.46)));
    const topX = lerp(360, TX, outCubic(prog(e, 0, 0.4)));
    const blur = 14 * (1 - smooth(prog(e, 0.02, 0.4)));
    this.cv.style.filter = blur > 0.3 ? `blur(${blur.toFixed(1)}px)` : '';

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.translate(topX, topY);
    g.scale(s, s);
    g.translate(-TX, -281);

    const drift = (e * 5) % 40;
    g.drawImage(this.sky, -SKY_PAD - drift, -SKY_PAD);
    g.drawImage(this.village, 0, 0);

    /* tower */
    if (heat < 1) g.drawImage(this.cold, 0, 0);
    if (heat > 0) {
      g.globalAlpha = heat;
      g.drawImage(this.hot, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'lighter';
      const fl = 0.85 + 0.15 * Math.sin(e * 23);
      glow(g, TX, 640, 230 * heat, `rgba(255,170,70,${0.09 * heat * fl})`, 'rgba(255,120,40,0)');
      glow(g, TX, 300, 120 * heat, `rgba(255,120,80,${0.5 * heat * fl})`, 'rgba(255,90,60,0)');
      g.globalCompositeOperation = 'source-over';
      const fh = 118 * outBack(prog(e, 1.42, 1.9));
      flame(g, TX, 288, 52, fh, e, 1);
      flame(g, TX, 720, 30, 110 * heat, e, 4);
      if (e > 2.9) {
        /* drifting puff to the right of the beacon */
        const k = prog(e, 2.9, 3.6);
        g.globalAlpha = 0.6 * Math.sin(k * Math.PI);
        g.fillStyle = 'rgb(255,190,170)';
        g.beginPath(); g.ellipse(TX + 30 + k * 46, 262 - k * 10, 34 + k * 12, 13, -0.1, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }
    }

    /* archer rises into frame */
    const rise = 1 - outCubic(prog(e, 0.1, 0.5));
    const as = lerp(1.14, 1, smooth(prog(e, 0.42, 0.85)));
    g.save();
    g.translate(0, H);
    g.scale(as, as);
    g.translate(-16 * (as - 1) * 10, -H + rise * 420);
    g.translate(0, H); g.scale(0.8, 0.8); g.translate(28, -H - 95);
    const hand = drawArcher(g, pose, e);
    /* fire arrow on the string */
    if (e < 0.8) {
      const fx = hand.hx + 8, fy = hand.hy - 34;
      g.globalCompositeOperation = 'lighter';
      glow(g, fx, fy, 52, 'rgba(255,150,70,0.85)', 'rgba(255,80,40,0)');
      glow(g, fx, fy, 18, 'rgba(255,244,200,1)', 'rgba(255,200,120,0)');
      g.globalCompositeOperation = 'source-over';
      for (const sp of this.sparks) {
        const k = (e * 2.2 + sp.ph) % 1;
        g.fillStyle = `rgba(255,${120 + sp.s * 30},90,${1 - k})`;
        g.beginPath(); g.arc(fx + Math.cos(sp.a) * sp.v * k, fy + Math.sin(sp.a) * sp.v * k - 20 * k, sp.s, 0, TAU); g.fill();
      }
    }
    g.restore();

    /* arrow in flight: up over the beacon, then down into it */
    if (e >= 0.78 && e < 1.5) {
      const k = prog(e, 0.78, 1.46);
      const x = lerp(236, TX, k);
      const y = lerp(470, 286, k) - Math.sin(k * Math.PI) * 215;
      g.globalCompositeOperation = 'lighter';
      glow(g, x, y, 26, 'rgba(255,120,90,0.9)', 'rgba(255,60,60,0)');
      glow(g, x, y, 7, 'rgba(255,240,220,1)', 'rgba(255,180,140,0)');
      g.globalCompositeOperation = 'source-over';
      for (let i = 1; i < 9; i++) {
        const kk = clamp(k - i * 0.018, 0, 1);
        const px = lerp(236, TX, kk) + Math.sin(i * 12.3) * 5;
        const py = lerp(470, 286, kk) - Math.sin(kk * Math.PI) * 215 + Math.cos(i * 7.7) * 5;
        g.fillStyle = `rgba(255,120,110,${0.7 - i * 0.07})`;
        g.beginPath(); g.arc(px, py, 2.4 - i * 0.2, 0, TAU); g.fill();
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);

    /* vignette */
    const vg = g.createLinearGradient(0, 0, 0, 240);
    vg.addColorStop(0, 'rgba(30,58,108,0.35)'); vg.addColorStop(1, 'rgba(30,58,108,0)');
    g.fillStyle = vg; g.fillRect(0, 0, W, 240);

    this.drawSnow(g, e);
    this.drawTitle(e);
    this.layoutUi(e);
  }

  drawTitle(e) {
    const g = this.tg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 1000, 380);
    const rows = [
      { img: this.rowTop, t0: 0.3, t1: 0.74, s0: 1.9, cy: 140, dy: -70 },
      { img: this.rowBot, t0: 0.4, t1: 0.82, s0: 2.8, cy: 230, dy: -60 },
    ];
    for (const r of rows) {
      if (e < r.t0) continue;
      const k = prog(e, r.t0, r.t1);
      const s = lerp(r.s0, 1, outCubic(k));
      g.globalAlpha = clamp(k * 4, 0, 1);
      g.setTransform(s, 0, 0, s, 500 - 500 * s, r.cy - r.cy * s + r.dy * (1 - outCubic(k)));
      g.drawImage(r.img, 0, 0);
    }
    g.globalAlpha = 1;
  }

  layoutUi(e) {
    const pop = (el, t0, dur, from = 1.35) => {
      const k = prog(e, t0, t0 + dur);
      el.style.opacity = e < t0 ? 0 : clamp(k * 3, 0, 1);
      return lerp(from, 1, outCubic(k));
    };
    this.cta.style.transform = `scale(${pop(this.cta, 0.62, 0.16, 1.3).toFixed(3)})`;
    this.search.style.transform = `scale(${pop(this.search, 0.74, 0.1, 0.3).toFixed(3)})`;
    const drop = (el, t0) => {
      const k = prog(e, t0, t0 + 0.09);
      el.style.opacity = e < t0 ? 0 : clamp(k * 2.5, 0, 1);
      el.style.transform = `translateY(${(-44 * (1 - outCubic(k))).toFixed(1)}px)`;
    };
    drop(this.apple, 0.9);
    drop(this.google, 0.97);
    const n = clamp(Math.floor((e - 0.84) * 30), 0, TEXT.length);
    const txt = TEXT.slice(0, n);
    if (txt !== this.lastText) { this.searchText.textContent = txt; this.lastText = txt; }
  }
}
