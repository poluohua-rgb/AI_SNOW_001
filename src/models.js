import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, TAU } from './util.js';

export const C = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

export const PAL = {
  snow: C(232, 240, 248),
  ice: C(120, 208, 236),
  iceDark: C(84, 176, 214),
  wood: C(176, 98, 64),
  woodDark: C(118, 62, 48),
  woodTop: C(226, 190, 150),
  log: C(196, 122, 70),
  logEnd: C(240, 200, 120),
  trunk: C(112, 84, 84),
  pine: C(240, 246, 250),
  pineShade: C(110, 146, 160),
  stone: C(112, 104, 86),
  coal: C(34, 36, 44),
};

const lam = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts });

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ---------- canvas textures ---------- */

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function drawLogIcon(g, cx, cy, s) {
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.38);
  g.lineJoin = 'round';
  g.fillStyle = '#b4622c';
  g.strokeStyle = '#5a3018';
  g.lineWidth = s * 0.08;
  g.beginPath();
  g.ellipse(s * 0.42, 0, s * 0.2, s * 0.34, 0, -Math.PI / 2, Math.PI / 2);
  g.lineTo(-s * 0.42, s * 0.34);
  g.ellipse(-s * 0.42, 0, s * 0.2, s * 0.34, 0, Math.PI / 2, -Math.PI / 2);
  g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = '#d8823c';
  g.fillRect(-s * 0.4, -s * 0.28, s * 0.8, s * 0.16);
  g.fillStyle = '#f2cf5e';
  g.beginPath();
  g.ellipse(-s * 0.42, 0, s * 0.2, s * 0.34, 0, 0, TAU);
  g.fill(); g.stroke();
  g.strokeStyle = '#d9a83a';
  g.lineWidth = s * 0.04;
  g.beginPath();
  g.ellipse(-s * 0.42, 0, s * 0.1, s * 0.18, 0, 0, TAU);
  g.stroke();
  g.restore();
}

export function drawCoalIcon(g, cx, cy, s) {
  g.save();
  g.translate(cx, cy);
  g.lineJoin = 'round';
  g.fillStyle = '#23252f';
  g.strokeStyle = '#11121a';
  g.lineWidth = s * 0.06;
  g.beginPath();
  g.moveTo(-s * 0.5, s * 0.2); g.lineTo(-s * 0.36, -s * 0.24); g.lineTo(-s * 0.02, -s * 0.44);
  g.lineTo(s * 0.4, -s * 0.3); g.lineTo(s * 0.52, s * 0.12); g.lineTo(s * 0.26, s * 0.42);
  g.lineTo(-s * 0.3, s * 0.44); g.closePath();
  g.fill(); g.stroke();
  g.fillStyle = '#a89c84';
  g.beginPath();
  g.moveTo(-s * 0.02, -s * 0.3); g.lineTo(s * 0.34, -s * 0.2); g.lineTo(s * 0.4, s * 0.12);
  g.lineTo(s * 0.12, s * 0.3); g.lineTo(-s * 0.06, s * 0.02); g.closePath();
  g.fill();
  g.fillStyle = '#3a3d4c';
  g.beginPath();
  g.moveTo(-s * 0.36, -s * 0.2); g.lineTo(-s * 0.04, -s * 0.38); g.lineTo(-s * 0.08, 0); g.lineTo(-s * 0.4, s * 0.14);
  g.closePath(); g.fill();
  g.restore();
}

function face(g, s, base, draw) {
  const r = s * 0.46;
  g.fillStyle = base;
  g.beginPath(); g.arc(s / 2, s / 2, r, 0, TAU); g.fill();
  const grad = g.createRadialGradient(s * 0.4, s * 0.32, r * 0.1, s / 2, s / 2, r);
  grad.addColorStop(0, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(s / 2, s / 2, r, 0, TAU); g.fill();
  draw(g, s);
}

const EMOJI = {
  scream(g, s) {
    face(g, s, '#f6c63a', () => {
      g.fillStyle = '#7fc8f4';
      g.beginPath(); g.ellipse(s / 2, s * 0.3, s * 0.4, s * 0.2, 0, Math.PI, TAU); g.fill();
      g.fillStyle = '#fff';
      for (const x of [0.36, 0.64]) { g.beginPath(); g.ellipse(s * x, s * 0.4, s * 0.085, s * 0.1, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#2a1a10';
      for (const x of [0.36, 0.64]) { g.beginPath(); g.arc(s * x, s * 0.41, s * 0.035, 0, TAU); g.fill(); }
      g.fillStyle = '#5a2c12';
      g.beginPath(); g.ellipse(s / 2, s * 0.7, s * 0.1, s * 0.16, 0, 0, TAU); g.fill();
      g.fillStyle = '#f2b02c';
      for (const [x, r] of [[0.2, -0.3], [0.8, 0.3]]) {
        g.save(); g.translate(s * x, s * 0.7); g.rotate(r);
        g.beginPath(); g.ellipse(0, 0, s * 0.09, s * 0.17, 0, 0, TAU); g.fill();
        g.restore();
      }
    });
  },
  cold(g, s) {
    face(g, s, '#3fa7f2', () => {
      g.fillStyle = '#1c7fe0';
      g.beginPath(); g.ellipse(s / 2, s * 0.26, s * 0.38, s * 0.16, 0, Math.PI, TAU); g.fill();
      g.fillStyle = '#12325c';
      for (const x of [0.34, 0.66]) { g.beginPath(); g.ellipse(s * x, s * 0.42, s * 0.05, s * 0.065, 0, 0, TAU); g.fill(); }
      g.fillStyle = '#fff';
      g.strokeStyle = '#12325c';
      g.lineWidth = s * 0.03;
      const x0 = s * 0.26, y0 = s * 0.56, w = s * 0.48, h = s * 0.2;
      g.beginPath(); g.roundRect(x0, y0, w, h, s * 0.05); g.fill(); g.stroke();
      g.beginPath();
      for (let i = 1; i < 5; i++) { g.moveTo(x0 + (w * i) / 5, y0); g.lineTo(x0 + (w * i) / 5, y0 + h); }
      g.moveTo(x0, y0 + h / 2); g.lineTo(x0 + w, y0 + h / 2);
      g.stroke();
      g.fillStyle = '#d7f0ff';
      for (const x of [0.2, 0.5, 0.8]) {
        g.beginPath(); g.moveTo(s * (x - 0.05), s * 0.88); g.lineTo(s * x, s * 1.0); g.lineTo(s * (x + 0.05), s * 0.88); g.fill();
      }
    });
  },
  grin(g, s) {
    face(g, s, '#f8cb3c', () => {
      g.strokeStyle = '#4a2a10';
      g.lineWidth = s * 0.045;
      g.lineCap = 'round';
      for (const x of [0.34, 0.66]) { g.beginPath(); g.arc(s * x, s * 0.43, s * 0.075, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      g.fillStyle = '#fff';
      g.strokeStyle = '#4a2a10';
      g.lineWidth = s * 0.03;
      g.beginPath();
      g.moveTo(s * 0.22, s * 0.56);
      g.lineTo(s * 0.78, s * 0.56);
      g.quadraticCurveTo(s * 0.74, s * 0.84, s * 0.5, s * 0.84);
      g.quadraticCurveTo(s * 0.26, s * 0.84, s * 0.22, s * 0.56);
      g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(s * 0.25, s * 0.68); g.lineTo(s * 0.75, s * 0.68); g.stroke();
    });
  },
};

const texCache = {};
function cached(key, make) { return texCache[key] || (texCache[key] = make()); }

export function emojiTexture(kind) {
  return cached('emoji-' + kind, () => canvasTex(128, 140, (g) => EMOJI[kind](g, 128)));
}

export function textSprite(key, w, h, draw, scale) {
  const tex = cached(key, () => canvasTex(w, h, draw));
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, (scale * h) / w, 1);
  s.renderOrder = 20;
  return s;
}

export function makeEmoji(kind, scale = 1.0) {
  const mat = new THREE.SpriteMaterial({ map: emojiTexture(kind), transparent: true, depthTest: false, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, scale * (140 / 128), 1);
  s.renderOrder = 20;
  return s;
}

export function makeQuestionBang() {
  return textSprite('qb', 256, 200, (g) => {
    g.font = '900 170px "Russo One", "Arial Black", sans-serif';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = '#ffffff';
    g.lineWidth = 16;
    g.fillStyle = '#e8222a';
    g.save(); g.translate(72, 108); g.rotate(-0.04);
    g.textAlign = 'center';
    g.strokeText('?', 0, 0); g.fillText('?', 0, 0);
    g.restore();
    g.save(); g.translate(176, 104); g.rotate(0.3);
    g.textAlign = 'center';
    g.strokeText('!', 0, 0); g.fillText('!', 0, 0);
    g.restore();
  }, 1.5);
}

export function makeHelp() {
  return textSprite('help', 512, 300, (g) => {
    g.fillStyle = '#e02a34';
    g.beginPath(); g.moveTo(20, 150); g.lineTo(150, 20); g.lineTo(84, 124); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(20, 196); g.lineTo(150, 268); g.lineTo(170, 244); g.closePath(); g.fill();
    g.save();
    g.translate(318, 150); g.rotate(-0.07);
    g.font = '120px "Russo One", "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = '#fff'; g.lineWidth = 18;
    g.strokeText('HELP!', 0, 0);
    g.fillStyle = '#e02a34';
    g.fillText('HELP!', 0, 0);
    g.restore();
  }, 6.4);
}

export function makePlus100() {
  const grp = new THREE.Group();
  const s = textSprite('p100', 256, 96, (g) => {
    drawLogIcon(g, 44, 50, 62);
    g.font = '56px "Russo One", "Arial Black", sans-serif';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = '#0b5a1c'; g.lineWidth = 8;
    g.strokeText('+100', 92, 52);
    g.fillStyle = '#35f25a';
    g.fillText('+100', 92, 52);
  }, 1.15);
  grp.add(s);
  grp.userData.sprite = s;
  return grp;
}

/** Furnace upgrade bubble; redraws when the fill fraction changes. */
export function makeUpgradeBubble() {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 208;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(1.9, 1.9 * (208 / 192), 1);
  s.renderOrder = 21;
  let last = -1;
  s.userData.setFill = (f) => {
    const q = Math.round(f * 40) / 40;
    if (q === last) return;
    last = q;
    g.clearRect(0, 0, 192, 208);
    const path = () => {
      g.beginPath();
      g.roundRect(10, 10, 172, 160, 22);
      g.moveTo(74, 168); g.lineTo(96, 200); g.lineTo(118, 168);
    };
    path(); g.fillStyle = '#fbfbf6'; g.fill();
    g.save(); path(); g.clip();
    g.fillStyle = '#3fe05a';
    g.fillRect(10, 170 - 160 * q, 172, 160 * q + 40);
    g.restore();
    path(); g.strokeStyle = '#4a4a44'; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
    drawCoalIcon(g, 70, 72, 78);
    drawLogIcon(g, 104, 98, 88);
    g.fillStyle = '#18b53a'; g.strokeStyle = '#0a5a1c'; g.lineWidth = 5;
    g.beginPath();
    g.moveTo(142, 112); g.lineTo(170, 140); g.lineTo(156, 140); g.lineTo(156, 162);
    g.lineTo(128, 162); g.lineTo(128, 140); g.lineTo(114, 140); g.closePath();
    g.fill(); g.stroke();
    tex.needsUpdate = true;
  };
  s.userData.setFill(0);
  return s;
}

/* ---------- characters ---------- */

export const OUTFITS = {
  player: { coat: C(34, 142, 190), dark: C(22, 96, 140), trim: C(244, 246, 250), boots: C(92, 60, 46), beard: C(246, 246, 246) },
  red: { coat: C(204, 44, 66), dark: C(150, 28, 48), trim: C(248, 240, 240), boots: C(70, 44, 40), beard: null },
  pink: { coat: C(226, 110, 150), dark: C(170, 70, 110), trim: C(250, 244, 244), boots: C(70, 50, 50), beard: null },
  grey: { coat: C(150, 160, 170), dark: C(100, 110, 122), trim: C(236, 236, 230), boots: C(60, 50, 46), beard: C(220, 220, 220) },
  teal: { coat: C(70, 150, 170), dark: C(46, 104, 124), trim: C(240, 240, 236), boots: C(60, 50, 46), beard: null },
  navy: { coat: C(70, 84, 130), dark: C(44, 54, 90), trim: C(226, 226, 226), boots: C(50, 44, 44), beard: C(200, 200, 200) },
};

export function makeCharacter(outfit, scale = 1) {
  const o = OUTFITS[outfit];
  const g = new THREE.Group();
  const mats = {
    coat: lam(o.coat), dark: lam(o.dark), trim: lam(o.trim), boots: lam(o.boots),
    skin: lam(C(236, 188, 160)), mitt: lam(C(52, 50, 62)), strap: lam(C(120, 74, 48)),
    beard: lam(o.beard || C(236, 188, 160)),
  };
  const body = new THREE.Group();
  g.add(body);

  const legGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.5, 7);
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.22, 0.5, 0); legR.position.set(0.22, 0.5, 0);
  legL.add(mesh(legGeo, mats.boots, 0, -0.25, 0)); legR.add(mesh(legGeo, mats.boots, 0, -0.25, 0));
  const footGeo = new THREE.BoxGeometry(0.3, 0.16, 0.42);
  legL.add(mesh(footGeo, mats.boots, 0, -0.44, 0.06)); legR.add(mesh(footGeo, mats.boots, 0, -0.44, 0.06));
  body.add(legL, legR);

  const torso = new THREE.Group();
  torso.position.y = 0.45;
  body.add(torso);
  torso.add(mesh(new THREE.CylinderGeometry(0.46, 0.64, 0.62, 10), mats.coat, 0, 0.3, 0));
  const chest = mesh(new THREE.SphereGeometry(0.52, 10, 8), mats.coat, 0, 0.66, 0);
  chest.scale.set(1.05, 0.9, 0.95);
  torso.add(chest);
  const hem = mesh(new THREE.TorusGeometry(0.6, 0.11, 6, 12), mats.trim, 0, 0.03, 0);
  hem.rotation.x = Math.PI / 2;
  torso.add(hem);
  const belt = mesh(new THREE.TorusGeometry(0.52, 0.05, 5, 12), mats.strap, 0, 0.42, 0);
  belt.rotation.x = Math.PI / 2;
  torso.add(belt);
  for (const sx of [-1, 1]) {
    const st = mesh(new THREE.BoxGeometry(0.1, 0.72, 0.04), mats.strap, 0, 0.72, -0.5);
    st.rotation.z = sx * 0.5;
    torso.add(st);
    const sf = mesh(new THREE.BoxGeometry(0.09, 0.6, 0.04), mats.strap, sx * 0.2, 0.72, 0.49);
    sf.rotation.z = sx * -0.12;
    torso.add(sf);
  }
  const collar = mesh(new THREE.TorusGeometry(0.36, 0.11, 6, 10), mats.trim, 0, 1.02, 0.02);
  collar.rotation.x = Math.PI / 2;
  torso.add(collar);

  const head = new THREE.Group();
  head.position.set(0, 1.28, 0.02);
  torso.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.3, 10, 8), mats.skin, 0, 0, 0.04));
  const hood = mesh(new THREE.SphereGeometry(0.37, 10, 8), mats.coat, 0, 0.06, -0.05);
  head.add(hood);
  const brim = mesh(new THREE.TorusGeometry(0.3, 0.09, 6, 12), mats.trim, 0, 0.1, 0.1);
  brim.rotation.x = -0.25;
  head.add(brim);
  if (o.beard) {
    const beard = mesh(new THREE.SphereGeometry(0.2, 8, 6), mats.beard, 0, -0.2, 0.2);
    beard.scale.set(1.1, 1.15, 0.8);
    head.add(beard);
  }
  const eyeMat = lam(C(40, 30, 30));
  head.add(mesh(new THREE.SphereGeometry(0.04, 6, 4), eyeMat, -0.11, 0.02, 0.31));
  head.add(mesh(new THREE.SphereGeometry(0.04, 6, 4), eyeMat, 0.11, 0.02, 0.31));

  const mkArm = (sx) => {
    const a = new THREE.Group();
    a.position.set(sx * 0.54, 0.92, 0);
    a.add(mesh(new THREE.CapsuleGeometry(0.15, 0.36, 3, 7), mats.coat, 0, -0.26, 0));
    const cuff = mesh(new THREE.TorusGeometry(0.15, 0.06, 5, 8), mats.trim, 0, -0.5, 0);
    cuff.rotation.x = Math.PI / 2;
    a.add(cuff);
    a.add(mesh(new THREE.SphereGeometry(0.16, 7, 6), mats.mitt, 0, -0.62, 0));
    return a;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  torso.add(armL, armR);

  const axe = new THREE.Group();
  axe.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), lam(C(120, 80, 50)), 0, 0.3, 0));
  axe.add(mesh(new THREE.BoxGeometry(0.08, 0.3, 0.36), lam(C(150, 156, 170)), 0, 0.68, 0.14));
  axe.position.set(0, -0.62, 0);
  axe.rotation.x = Math.PI / 2;
  axe.visible = false;
  armR.add(axe);

  const stackAnchor = new THREE.Group();
  stackAnchor.position.set(0, 0.5, -0.62);
  torso.add(stackAnchor);

  g.scale.setScalar(scale);
  const allMats = Object.values(mats).concat([eyeMat]);
  for (const m of allMats) m.userData.base = m.color.clone();
  g.userData = { parts: { body, torso, head, armL, armR, legL, legR, axe, stackAnchor }, mats: allMats, frozen: 0 };
  return g;
}

/** k = 0 normal colours, 1 solid ice. */
export function setFrozen(ch, k) {
  const u = ch.userData;
  if (u.frozen === k) return;
  u.frozen = k;
  for (const m of u.mats) {
    m.color.lerpColors(m.userData.base, PAL.ice, k * 0.94);
    m.emissive = m.emissive || new THREE.Color();
    m.emissive.setRGB(0.05 * k, 0.16 * k, 0.22 * k);
    m.transparent = k > 0.98;
    m.opacity = k > 0.98 ? 0.86 : 1;
  }
}

export function poseCharacter(ch, anim, t, amt = 1) {
  const p = ch.userData.parts;
  const reset = () => {
    p.armL.rotation.set(0, 0, 0.12); p.armR.rotation.set(0, 0, -0.12);
    p.legL.rotation.set(0, 0, 0); p.legR.rotation.set(0, 0, 0);
    p.torso.rotation.set(0, 0, 0); p.torso.position.y = 0.45; p.head.rotation.set(0, 0, 0);
    p.body.position.y = 0;
  };
  reset();
  p.axe.visible = false;
  switch (anim) {
    case 'run': {
      const s = Math.sin(t * 15) * amt;
      p.legL.rotation.x = s * 0.9; p.legR.rotation.x = -s * 0.9;
      p.armL.rotation.x = -s * 0.9; p.armR.rotation.x = s * 0.9;
      p.torso.rotation.x = 0.16;
      p.body.position.y = Math.abs(Math.cos(t * 15)) * 0.09;
      break;
    }
    case 'carry': {
      const s = Math.sin(t * 15) * amt;
      p.legL.rotation.x = s * 0.9; p.legR.rotation.x = -s * 0.9;
      p.armL.rotation.x = -0.5 - s * 0.3; p.armR.rotation.x = -0.5 + s * 0.3;
      p.torso.rotation.x = 0.2;
      p.body.position.y = Math.abs(Math.cos(t * 15)) * 0.08;
      break;
    }
    case 'push': {
      const s = Math.sin(t * 13) * amt;
      p.legL.rotation.x = s * 0.8; p.legR.rotation.x = -s * 0.8;
      p.armL.rotation.x = -1.9; p.armR.rotation.x = -1.9;
      p.torso.rotation.x = 0.8; p.torso.position.y = 0.4;
      p.body.position.y = Math.abs(Math.cos(t * 13)) * 0.05 - 0.06;
      break;
    }
    case 'chop': {
      const ph = (t * 3.4) % 1;
      const sw = ph < 0.45 ? -2.3 * (ph / 0.45) : -2.3 + 3.3 * Math.min(1, (ph - 0.45) / 0.2);
      p.axe.visible = true;
      p.armR.rotation.x = sw; p.armL.rotation.x = sw * 0.7;
      p.armR.rotation.z = 0.3; p.armL.rotation.z = -0.3;
      p.torso.rotation.x = ph < 0.45 ? -0.12 : 0.28;
      break;
    }
    case 'cheer': {
      p.armR.rotation.z = -2.7 + Math.sin(t * 12) * 0.15;
      p.armL.rotation.z = 0.5;
      p.body.position.y = Math.abs(Math.sin(t * 9)) * 0.14;
      break;
    }
    case 'warm': {
      p.armL.rotation.x = -1.25 + Math.sin(t * 9) * 0.08; p.armR.rotation.x = -1.25 - Math.sin(t * 9) * 0.08;
      p.armL.rotation.z = -0.25; p.armR.rotation.z = 0.25;
      p.torso.rotation.x = 0.3;
      p.torso.position.y = 0.36;
      p.legL.rotation.x = -0.5; p.legR.rotation.x = -0.5;
      break;
    }
    case 'shock': {
      p.armL.rotation.z = 1.9; p.armR.rotation.z = -1.9;
      p.armL.rotation.x = -0.4; p.armR.rotation.x = -0.4;
      p.torso.rotation.x = -0.1;
      p.body.position.y = Math.abs(Math.sin(t * 20)) * 0.04;
      break;
    }
    case 'shiver': {
      p.armL.rotation.x = -0.9; p.armR.rotation.x = -0.9;
      p.armL.rotation.z = -0.6; p.armR.rotation.z = 0.6;
      p.torso.rotation.z = Math.sin(t * 40) * 0.035;
      break;
    }
    case 'wave': {
      p.armR.rotation.z = -2.5 + Math.sin(t * 6) * 0.3;
      p.armL.rotation.z = 0.9;
      p.torso.rotation.z = Math.sin(t * 3) * 0.05;
      break;
    }
    case 'frozen': {
      p.armR.rotation.z = -2.2; p.armL.rotation.z = 1.0;
      p.armL.rotation.x = -0.3;
      p.legL.rotation.x = 0.3; p.legR.rotation.x = -0.2;
      break;
    }
    default:
      p.torso.position.y = 0.45 + Math.sin(t * 3) * 0.012;
  }
}

/* ---------- props ---------- */

const logGeo = new THREE.CylinderGeometry(0.16, 0.16, 1.15, 8);
logGeo.rotateZ(Math.PI / 2);
const logCapGeo = new THREE.CircleGeometry(0.14, 8);
const logMat = lam(PAL.log);
const logCapMat = new THREE.MeshLambertMaterial({ color: PAL.logEnd });

export function makeLog() {
  const g = new THREE.Group();
  g.add(mesh(logGeo, logMat));
  const a = mesh(logCapGeo, logCapMat, 0.578, 0, 0); a.rotation.y = Math.PI / 2;
  const b = mesh(logCapGeo, logCapMat, -0.578, 0, 0); b.rotation.y = -Math.PI / 2;
  g.add(a, b);
  return g;
}

export function makeLogStack(max = 13) {
  const g = new THREE.Group();
  const rnd = mulberry32(7);
  const logs = [];
  for (let i = 0; i < max; i++) {
    const l = makeLog();
    l.position.set((rnd() - 0.5) * 0.06, 0.15 + i * 0.3, 0);
    l.rotation.y = (rnd() - 0.5) * 0.16;
    l.visible = false;
    g.add(l);
    logs.push(l);
  }
  g.userData.logs = logs;
  g.userData.setCount = (n) => { logs.forEach((l, i) => { l.visible = i < n; }); };
  return g;
}

export function makePine(seed = 1, frozen = true, h = 1) {
  const rnd = mulberry32(seed * 977 + 3);
  const g = new THREE.Group();
  const mTrunk = lam(PAL.trunk), mSnow = lam(PAL.pine), mShade = lam(PAL.pineShade);
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.17, 3.2, 6), mTrunk, 0, 1.6, 0));
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1);
    const r = 0.98 - k * 0.66 + (rnd() - 0.5) * 0.08;
    const y = 1.55 + i * 0.6;
    const seg = 6;
    const mk = (rad, hgt, mat, yy, droop) => {
      const geo = new THREE.ConeGeometry(rad, hgt, seg * 2, 1);
      const pos = geo.attributes.position;
      const jit = [];
      for (let q = 0; q <= seg * 2; q++) jit.push(1.1 + rnd() * 0.25);
      for (let v = 0; v < pos.count; v++) {
        if (pos.getY(v) < 0) {
          const ang = Math.atan2(pos.getZ(v), pos.getX(v));
          const idx = ((Math.round((ang / TAU) * seg * 2) % (seg * 2)) + seg * 2) % (seg * 2);
          const tip = idx % 2 === 0;
          const kk = tip ? jit[idx] : 0.42;
          pos.setX(v, pos.getX(v) * kk); pos.setZ(v, pos.getZ(v) * kk);
          pos.setY(v, pos.getY(v) - (tip ? droop : -0.1));
        }
      }
      geo.computeVertexNormals();
      return mesh(geo, mat, 0, yy, 0);
    };
    const rot = rnd() * TAU;
    const under = mk(r * 0.86, 0.62, mShade, y + 0.08, 0.26);
    under.rotation.y = rot;
    const top = mk(r * 1.0, 0.72, mSnow, y + 0.3, 0.2);
    top.rotation.y = rot;
    g.add(under, top);
  }
  const sc = (0.9 + rnd() * 0.2) * h;
  g.scale.setScalar(sc);
  g.rotation.y = rnd() * TAU;
  const mats = [mTrunk, mSnow, mShade];
  const iceTo = [C(140, 196, 222), C(190, 230, 244), C(120, 196, 228)];
  mats.forEach((m, i) => { m.userData.base = m.color.clone(); m.userData.ice = iceTo[i]; });
  g.userData = { mats, frozen: -1, baseScale: sc };
  setTreeFrozen(g, frozen ? 1 : 0);
  return g;
}

export function setTreeFrozen(tree, k) {
  const u = tree.userData;
  if (u.frozen === k) return;
  u.frozen = k;
  for (const m of u.mats) {
    m.color.lerpColors(m.userData.base, m.userData.ice, k);
    m.emissive.setRGB(0.0, 0.03 * k, 0.05 * k);
  }
}

export function makeStump() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 7), lam(C(120, 112, 118)), 0, 0.35, 0));
  return g;
}

export function makeCampfire() {
  const g = new THREE.Group();
  const rnd = mulberry32(11);
  const bed = mesh(new THREE.CylinderGeometry(1.08, 1.12, 0.1, 18), new THREE.MeshLambertMaterial({ color: C(164, 46, 34), emissive: C(90, 14, 6) }), 0, 0.05, 0);
  bed.castShadow = false;
  g.add(bed);
  const stoneMat = lam(PAL.stone);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU;
    const s = mesh(new THREE.DodecahedronGeometry(0.27, 0), stoneMat, Math.cos(a) * 1.18, 0.12, Math.sin(a) * 1.18);
    s.scale.set(1.15, 0.6, 0.85); s.rotation.y = -a + rnd();
    g.add(s);
  }
  const coalMat = lam(C(58, 34, 34));
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, r = rnd() * 0.75;
    const c = mesh(new THREE.BoxGeometry(0.34, 0.12, 0.16), coalMat, Math.cos(a) * r, 0.14, Math.sin(a) * r);
    c.rotation.y = rnd() * 3;
    c.castShadow = false;
    g.add(c);
  }
  const flame = makeFlame(0.75);
  flame.position.y = 0.15;
  g.add(flame);
  g.userData.flame = flame;
  return g;
}

export function makeFlame(size = 1) {
  const g = new THREE.Group();
  const mk = (r, h, col, op) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
    m.position.y = h / 2;
    return m;
  };
  const outer = mk(0.42 * size, 1.0 * size, C(255, 122, 20), 0.92);
  const mid = mk(0.3 * size, 0.78 * size, C(255, 186, 40), 0.95);
  const inner = mk(0.17 * size, 0.5 * size, C(255, 240, 150), 1);
  const side = mk(0.2 * size, 0.6 * size, C(255, 150, 30), 0.9);
  side.position.x = 0.2 * size;
  g.add(outer, mid, inner, side);
  g.userData.animate = (t) => {
    outer.scale.set(1 + Math.sin(t * 17) * 0.12, 1 + Math.sin(t * 23) * 0.2, 1 + Math.cos(t * 19) * 0.12);
    mid.scale.set(1 + Math.cos(t * 21) * 0.12, 1 + Math.sin(t * 29 + 1) * 0.22, 1);
    inner.scale.y = 1 + Math.sin(t * 31 + 2) * 0.25;
    side.scale.y = 1 + Math.sin(t * 26 + 3) * 0.3;
    side.position.x = (0.2 + Math.sin(t * 9) * 0.06) * size;
    outer.rotation.z = Math.sin(t * 11) * 0.12;
  };
  return g;
}

export function makeFurnace1() {
  const g = new THREE.Group();
  const baseMat = lam(C(124, 62, 60)), ringMat = lam(C(92, 70, 74)), stoneMat = lam(C(176, 160, 170)), darkMat = lam(C(104, 86, 96));
  g.add(mesh(new THREE.CylinderGeometry(1.7, 1.95, 0.85, 14), baseMat, 0, 0.42, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.86, 1.86, 0.2, 14), ringMat, 0, 0.92, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.0, 1.45, 3.6, 12, 1, true), stoneMat, 0, 2.8, 0));
  const inner = mesh(new THREE.CylinderGeometry(0.96, 1.35, 3.6, 12, 1, true), new THREE.MeshLambertMaterial({ color: C(120, 70, 50), side: THREE.BackSide, emissive: C(160, 70, 10) }), 0, 2.8, 0);
  inner.castShadow = false;
  g.add(inner);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.98, 14), new THREE.MeshBasicMaterial({ color: C(255, 196, 46) }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 4.2;
  g.add(glow);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const c = mesh(new THREE.BoxGeometry(0.42, 0.34, 0.16), stoneMat, Math.cos(a) * 1.0, 4.72, Math.sin(a) * 1.0);
    c.rotation.y = -a + Math.PI / 2;
    g.add(c);
    const st = mesh(new THREE.BoxGeometry(0.1, 0.22, 0.3), darkMat, Math.cos(a + 0.39) * 1.16, 4.0, Math.sin(a + 0.39) * 1.16);
    st.rotation.y = -(a + 0.39);
    g.add(st);
  }
  const slitMat = new THREE.MeshBasicMaterial({ color: C(255, 176, 30) });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.08), slitMat);
    s.position.set(Math.cos(a) * 1.2, 2.9, Math.sin(a) * 1.2);
    s.rotation.y = -a + Math.PI / 2;
    s.rotation.order = 'YXZ';
    g.add(s);
  }
  const clothMat = new THREE.MeshLambertMaterial({ color: C(206, 176, 146), side: THREE.DoubleSide, flatShading: true });
  for (const [a, s] of [[1.2, 0.95], [0.2, 0.8]]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.5 * s, 0, -0.75 * s, 0, 1.25 * s, 0.75 * s, 0, 1.25 * s], 3));
    geo.computeVertexNormals();
    const c = mesh(geo, clothMat, Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75);
    c.rotation.y = -a + Math.PI / 2;
    g.add(c);
    const stick = mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 4), lam(C(150, 100, 60)), Math.cos(a + 0.4) * 2.6, 0.12, Math.sin(a + 0.4) * 2.6);
    stick.rotation.set(Math.PI / 2, 0, a);
    g.add(stick);
  }
  const flame = makeFlame(1.6);
  flame.position.y = 4.1;
  g.add(flame);
  g.userData.flame = flame;
  return g;
}

export function makeFurnaceBase(dark = false) {
  const g = new THREE.Group();
  if (!dark) {
    const m = lam(C(96, 76, 82)), rim = lam(C(120, 124, 140));
    g.add(mesh(new THREE.CylinderGeometry(1.55, 1.8, 0.95, 14), m, 0, 0.47, 0));
    g.add(mesh(new THREE.TorusGeometry(1.7, 0.1, 5, 14).rotateX(Math.PI / 2), rim, 0, 0.1, 0));
    g.add(mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.06, 14), lam(C(76, 58, 64)), 0, 0.96, 0));
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.5, 0.4), m, -1.75, 0.3, 0.4));
    return g;
  }
  const m = lam(C(44, 46, 58)), m2 = lam(C(66, 68, 84)), m3 = lam(C(28, 28, 38));
  g.add(mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.45, 16), m2, 0, 0.22, 0));
  g.add(mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.4, 16), m, 0, 0.6, 0));
  const red = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 0.16, 16), new THREE.MeshBasicMaterial({ color: C(226, 40, 36) }));
  red.position.y = 0.86;
  g.add(red);
  g.add(mesh(new THREE.CylinderGeometry(1.75, 1.9, 1.3, 12), m, 0, 1.55, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.3, 1.75, 0.3, 12), m2, 0, 2.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.14, 12), m3, 0, 2.42, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    const b = mesh(new THREE.BoxGeometry(0.55, 0.9, 1.0), m2, Math.cos(a) * 2.45, 0.7, Math.sin(a) * 2.45);
    b.rotation.y = -a + Math.PI / 2;
    g.add(b);
    const c = mesh(new THREE.BoxGeometry(0.4, 0.5, 0.5), m, Math.cos(a) * 1.55, 2.35, Math.sin(a) * 1.55);
    c.rotation.y = -a + Math.PI / 2;
    g.add(c);
  }
  return g;
}

export function makeFurnace3() {
  const g = makeFurnaceBase(true);
  const m = lam(C(52, 52, 66)), m2 = lam(C(80, 78, 96)), brass = lam(C(150, 112, 70));
  g.add(mesh(new THREE.CylinderGeometry(1.25, 1.55, 2.2, 12), m, 0, 3.3, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.3, 12), brass, 0, 4.5, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.5, 1.6, 1.6, 12), m, 0, 5.4, 0));
  g.add(mesh(new THREE.CylinderGeometry(1.0, 1.5, 0.7, 12), m2, 0, 6.5, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.6, 10), m, 0, 7.1, 0));
  const glowMat = new THREE.MeshBasicMaterial({ color: C(255, 190, 60) });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.1), glowMat);
    w.position.set(Math.cos(a) * 1.56, 5.4, Math.sin(a) * 1.56);
    w.rotation.y = -a + Math.PI / 2;
    g.add(w);
    const p = mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.6, 5), m2, Math.cos(a + 0.39) * 1.75, 3.6, Math.sin(a + 0.39) * 1.75);
    g.add(p);
  }
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.22, 12), glowMat);
  ring.position.y = 2.25;
  g.add(ring);
  return g;
}

export function makeFenceRoll() {
  const g = new THREE.Group();
  const m = lam(PAL.wood);
  const core = mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.2, 14), m, 0, 0.6, 0);
  g.add(core);
  const top = cached('rolltop', () => canvasTex(128, 128, (c) => {
    c.fillStyle = '#b98a62'; c.fillRect(0, 0, 128, 128);
    const rnd = mulberry32(5);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, r = Math.sqrt(rnd()) * 56;
      c.fillStyle = '#ecd0a8'; c.strokeStyle = '#9a6a48'; c.lineWidth = 2;
      c.beginPath(); c.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 9, 0, TAU); c.fill(); c.stroke();
    }
  }));
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.78, 16), new THREE.MeshLambertMaterial({ map: top }));
  cap.rotation.x = -Math.PI / 2; cap.position.y = 1.23;
  g.add(cap);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU;
    g.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.22, 6), m, Math.cos(a) * 0.66, 0.61, Math.sin(a) * 0.66));
  }
  return g;
}

export function makePad() {
  const g = new THREE.Group();
  const tex = cached('pad', () => canvasTex(256, 160, (c) => {
    c.fillStyle = '#4f78d0';
    c.beginPath(); c.roundRect(4, 4, 248, 152, 18); c.fill();
    c.strokeStyle = '#e8f0ff'; c.lineWidth = 6;
    for (const [x, y, sx, sy] of [[10, 10, 1, 1], [246, 10, -1, 1], [10, 150, 1, -1], [246, 150, -1, -1]]) {
      c.beginPath(); c.moveTo(x, y + sy * 30); c.lineTo(x, y + sy * 12); c.quadraticCurveTo(x, y, x + sx * 12, y); c.lineTo(x + sx * 30, y); c.stroke();
    }
    c.save(); c.translate(128, 80); c.rotate(-0.25);
    c.fillStyle = 'rgba(232,240,255,0.92)';
    c.beginPath(); c.roundRect(-52, -26, 104, 52, 22); c.fill();
    c.strokeStyle = '#4f78d0'; c.lineWidth = 4;
    c.beginPath(); c.ellipse(-36, 0, 12, 22, 0, 0, TAU); c.stroke();
    c.beginPath(); c.moveTo(-10, -10); c.lineTo(34, -10); c.moveTo(0, 8); c.lineTo(30, 8); c.stroke();
    c.restore();
  }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.9), new THREE.MeshLambertMaterial({ map: tex, transparent: true }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  m.receiveShadow = true;
  g.add(m);
  return g;
}

export function makePallet(layers = 6) {
  const g = new THREE.Group();
  const m = lam(C(206, 124, 62)), m2 = lam(C(170, 96, 50));
  for (let i = 0; i < layers; i++) {
    const b = mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), i % 2 ? m : m2, 0, 0.09 + i * 0.16, 0);
    g.add(b);
  }
  g.userData.setLayers = (n) => g.children.forEach((c, i) => { c.visible = i < n; });
  return g;
}

function snowBlob(w, h, d, x, y, z, mat) {
  const m = mesh(new THREE.BoxGeometry(w, h, d, 2, 1, 2), mat, x, y, z);
  const p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.86); p.setZ(i, p.getZ(i) * 0.86); }
  }
  m.geometry.computeVertexNormals();
  return m;
}

export function makeCabinSnowy() {
  const g = new THREE.Group();
  const snow = lam(C(236, 242, 250)), dark = lam(C(70, 62, 70)), wood = lam(C(120, 96, 92));
  g.add(snowBlob(3.2, 1.7, 2.6, 0.6, 0.85, 0, snow));
  g.add(snowBlob(2.6, 1.0, 1.5, -1.9, 0.5, 0.5, snow));
  g.add(snowBlob(2.4, 0.8, 1.2, -1.6, 0.4, -1.1, snow));
  g.add(snowBlob(1.6, 0.6, 1.0, 0.6, 0.3, 1.8, snow));
  g.add(mesh(new THREE.BoxGeometry(1.5, 0.12, 0.3), dark, -1.6, 0.9, -0.5));
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.9, 0.2), dark, 0.2, 0.5, 1.32));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.5, 0.2), dark, 1.3, 0.45, 1.32));
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.5, 0.7), wood, -0.4, 0.3, 2.0));
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 8), dark, 1.2, 2.1, -0.6));
  g.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 8), snow, 1.2, 2.7, -0.6));
  return g;
}

export function makeSawmill() {
  const g = new THREE.Group();
  const wood = lam(C(120, 76, 60)), roof = lam(C(150, 78, 74)), snow = lam(C(236, 240, 246)), dark = lam(C(60, 50, 54)), teal = lam(C(60, 130, 130));
  g.add(mesh(new THREE.BoxGeometry(3.0, 1.5, 2.2), wood, 0.6, 0.75, 0));
  const r1 = mesh(new THREE.BoxGeometry(3.4, 0.16, 1.5), roof, 0.6, 1.75, -0.55); r1.rotation.x = -0.45;
  const r2 = mesh(new THREE.BoxGeometry(3.4, 0.16, 1.5), roof, 0.6, 1.75, 0.55); r2.rotation.x = 0.45;
  g.add(r1, r2);
  const s1 = mesh(new THREE.BoxGeometry(1.2, 0.1, 0.7), snow, 0.1, 1.98, -0.5); s1.rotation.x = -0.45;
  const s2 = mesh(new THREE.BoxGeometry(1.0, 0.1, 0.5), snow, 1.4, 1.86, 0.62); s2.rotation.x = 0.45;
  g.add(s1, s2);
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.14, 1.4), roof, -1.7, 1.1, 0.8));
  for (const [x, z] of [[-2.5, 0.2], [-0.9, 0.2], [-2.5, 1.4], [-0.9, 1.4]]) g.add(mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), wood, x, 0.55, z));
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.5, 0.9), teal, 1.5, 0.3, 1.5));
  g.add(mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.6, 8), dark, 1.7, 2.3, -0.5));
  const logM = lam(C(110, 70, 56)), endM = lam(C(196, 150, 110));
  for (let i = 0; i < 5; i++) {
    const l = mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.4, 7), i % 2 ? logM : endM, -2.6, 0.22 + Math.floor(i / 3) * 0.4, 2.3 + (i % 3) * 0.45 - (i > 2 ? -0.2 : 0));
    l.rotation.z = Math.PI / 2;
    g.add(l);
  }
  for (let i = 0; i < 4; i++) {
    const l = mesh(new THREE.BoxGeometry(1.6, 0.3, 1.0), i % 2 ? logM : wood, -2.4, 0.15 + i * 0.3, -1.0);
    g.add(l);
  }
  return g;
}

export function makeMine(active = false) {
  const g = new THREE.Group();
  const rnd = mulberry32(21);
  const rock = lam(C(120, 140, 160)), snow = lam(C(236, 242, 250)), coal = lam(PAL.coal), frame = lam(C(70, 56, 60)), metal = lam(C(50, 54, 66));
  g.add(mesh(new THREE.BoxGeometry(2.2, 1.8, 2.0), rock, -0.6, 0.9, 0.6));
  g.add(mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), rock, 0.9, 0.6, 1.3));
  if (!active) {
    g.add(snowBlob(2.4, 0.5, 2.2, -0.6, 2.0, 0.6, snow));
    g.add(snowBlob(2.6, 0.9, 1.6, -2.3, 0.45, 1.6, snow));
    g.add(snowBlob(1.8, 0.4, 1.8, 0.9, 1.4, 1.3, snow));
    g.add(snowBlob(1.6, 0.7, 1.2, -1.6, 0.35, 2.9, snow));
  } else {
    const lit = new THREE.MeshBasicMaterial({ color: C(255, 170, 50) });
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), lit); a.position.set(-0.6, 0.8, 1.62); g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.1), lit); b.position.set(0.9, 0.6, 2.12); g.add(b);
    g.add(mesh(new THREE.BoxGeometry(1.4, 0.7, 1.0), lam(C(60, 120, 170)), -2.2, 0.35, 1.6));
    g.add(mesh(new THREE.BoxGeometry(1.2, 0.6, 0.9), lam(C(200, 70, 50)), 1.0, 0.3, 2.9));
  }
  for (const sx of [-1, 1]) {
    const leg = mesh(new THREE.BoxGeometry(0.16, 3.4, 0.16), frame, -0.6 + sx * 0.5, 1.9, -0.2);
    leg.rotation.x = -0.25;
    g.add(leg);
  }
  for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(1.0, 0.08, 0.1), frame, -0.6, 0.6 + i * 0.5, 0.18 - i * 0.13));
  const wheel = mesh(new THREE.TorusGeometry(0.6, 0.12, 6, 14), metal, -0.6, 3.5, -0.6);
  wheel.rotation.y = Math.PI / 2;
  g.add(wheel);
  g.userData.wheel = wheel;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * TAU, r = 1.6 + rnd() * 2.2;
    const s = 0.3 + rnd() * 0.6;
    const c = mesh(new THREE.DodecahedronGeometry(s, 0), coal, Math.cos(a) * r * 0.9 + 0.4, s * 0.45, Math.sin(a) * r * 0.75 + 0.2);
    c.scale.y = 0.7; c.rotation.set(rnd() * 3, rnd() * 3, 0);
    g.add(c);
  }
  return g;
}

export function makeCart() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.5, 0.7), lam(C(64, 64, 76)), 0, 0.42, 0));
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.14, 0.5), lam(PAL.coal), 0, 0.7, 0));
  return g;
}

/** Small house for the final settlement. */
export function makeHouse(seed) {
  const rnd = mulberry32(seed * 131 + 9);
  const g = new THREE.Group();
  const walls = [C(150, 100, 80), C(170, 120, 96), C(130, 92, 86), C(160, 110, 100)][Math.floor(rnd() * 4)];
  const roofs = [C(170, 70, 64), C(120, 80, 90), C(196, 150, 90), C(100, 110, 140)][Math.floor(rnd() * 4)];
  const w = 2.4 + rnd() * 1.4, d = 2.0 + rnd() * 1.0, h = 1.3 + rnd() * 0.5;
  g.add(mesh(new THREE.BoxGeometry(w, h, d), lam(walls), 0, h / 2, 0));
  const rm = lam(roofs), sm = lam(C(238, 242, 248));
  for (const s of [-1, 1]) {
    const r = mesh(new THREE.BoxGeometry(w + 0.4, 0.16, d * 0.72), rm, 0, h + 0.36, s * d * 0.27);
    r.rotation.x = s * 0.62;
    g.add(r);
    if (rnd() > 0.35) {
      const sn = mesh(new THREE.BoxGeometry(w * 0.6, 0.12, d * 0.4), sm, (rnd() - 0.5) * 0.5, h + 0.5, s * d * 0.24);
      sn.rotation.x = s * 0.62;
      g.add(sn);
    }
  }
  const lit = new THREE.MeshBasicMaterial({ color: C(255, 200, 90) });
  for (let i = 0; i < 2; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.06), lit);
    win.position.set(-w * 0.22 + i * w * 0.44, h * 0.55, d / 2 + 0.02);
    g.add(win);
  }
  if (rnd() > 0.5) g.add(mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.9, 6), lam(C(70, 60, 64)), w * 0.25, h + 0.8, 0));
  g.rotation.y = (rnd() - 0.5) * 1.2;
  return g;
}

export function makeCliff(seed, w, h, d) {
  const rnd = mulberry32(seed * 71 + 5);
  const g = new THREE.Group();
  const rock = lam(C(126, 142, 176)), rock2 = lam(C(104, 120, 160)), snow = lam(C(232, 238, 246));
  const n = Math.max(2, Math.round(w / 7));
  for (let i = 0; i < n; i++) {
    const bw = (w / n) * (0.9 + rnd() * 0.5), bh = h * (0.6 + rnd() * 0.6), bd = d * (0.7 + rnd() * 0.5);
    const x = -w / 2 + (i + 0.5) * (w / n) + (rnd() - 0.5) * 2, z = (rnd() - 0.5) * d * 0.5;
    g.add(mesh(new THREE.BoxGeometry(bw, bh, bd), i % 2 ? rock : rock2, x, bh / 2, z));
    g.add(mesh(new THREE.BoxGeometry(bw * 1.04, 0.9, bd * 1.04), snow, x, bh + 0.4, z));
  }
  return g;
}
