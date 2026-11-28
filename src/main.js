import * as THREE from '../vendor/three.module.min.js';
import { Game } from './game.js';
import { Replay, GAME_END, TOTAL } from './timeline.js';
import { Hud } from './hud.js';
import { EndCard } from './endcard.js';
import { Snow } from './snow.js';
import { Sound } from './audio.js';
import { PlayerControl } from './input.js';

const params = new URLSearchParams(location.search);
const capture = params.has('capture');
if (capture || params.has('clean')) document.body.classList.add('clean');

const STEP = 1 / 60;
const stage = document.getElementById('stage');
const frame = document.getElementById('frame');
const canvas = document.getElementById('gl');
const flash = document.getElementById('flash');
const hudRoot = document.getElementById('hud');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

let scale = 1;
function fit() {
  const bar = document.getElementById('bar');
  const barH = document.body.classList.contains('clean') ? 0 : bar.offsetHeight;
  scale = Math.min(innerWidth / 720, (innerHeight - barH) / 900);
  frame.style.width = 720 * scale + 'px';
  frame.style.height = 900 * scale + 'px';
  stage.style.transform = `scale(${scale})`;
  renderer.setPixelRatio(capture ? 1 : Math.min(2.5, Math.max(1, (window.devicePixelRatio || 1) * scale)));
  renderer.setSize(720, 900, false);
}
addEventListener('resize', fit);

let game, replay, hud, end, snow, control;
const sound = new Sound(() => (game ? game.time : 0), capture);
let mode = params.get('play') ? 'play' : 'replay';
let playing = !capture;

function build() {
  if (game) game.dispose && game.dispose();
  game = new Game(renderer);
  replay = new Replay();
  control = new PlayerControl(game, stage);
  PlayerControl.active = mode === 'play';
  document.body.classList.toggle('play', mode === 'play');
  game.sfx = (name) => sound.play(name);
  if (!hud) hud = new Hud(hudRoot);
  if (!end) end = new EndCard(renderer, document.getElementById('end'));
  if (!snow) snow = new Snow(document.getElementById('snow'));
  end.reset();
  if (mode === 'replay') { replay.update(game, 0); game.step(0); }
}

function stepOnce() {
  if (mode === 'replay') {
    game.time += STEP;
    if (game.time < GAME_END - 1e-6) {
      replay.update(game, STEP);
      game.step(STEP);
    }
  } else {
    game.time += STEP;
    control.update(STEP);
    game.step(STEP);
  }
}

function draw() {
  const t = game.time;
  const inEnd = mode === 'replay' ? t >= GAME_END - 1e-6 : control.finished;
  const endT = mode === 'replay' ? Math.max(0, t - GAME_END) : control.endTime;
  if (inEnd) {
    end.render(endT, playing);
  } else {
    game.render();
  }
  end.setVisible(inEnd, endT);
  hudRoot.style.display = inEnd ? 'none' : '';
  if (!inEnd) hud.update({ wood: game.res.wood, coal: game.res.coal, temp: game.temp, tempWarm: game.hud.tempWarm, logo: game.hud.logo });
  flash.style.opacity = inEnd ? end.flash(endT) : game.hud.flash;
  canvas.style.filter = !inEnd && game.hud.blur > 0.05 ? `blur(${game.hud.blur.toFixed(1)}px)` : '';
  snow.draw(t, inEnd);
}

let last = 0, acc = 0, away = false, idle = false;
function loop(now) {
  requestAnimationFrame(loop);
  if (!playing) return;
  /* Replay keeps real time on a slow machine by dropping frames; play mode slows down instead, so control stays fine-grained.
     A pause (hidden tab) is never caught up. */
  const maxSteps = mode === 'replay' ? 90 : 6;
  const dt = away ? 0 : Math.min(maxSteps * STEP, (now - last) / 1000 || 0);
  away = false;
  last = now;
  const clock = sound.clock();
  if (clock !== null) {
    /* The original sound track is running: the picture follows its clock. */
    const target = Math.min(clock, TOTAL);
    let n = 0;
    while (game.time + STEP <= target + 1e-6 && n < 300) { stepOnce(); n++; }
    acc = 0;
    const lead = target - game.time;
    if (clock < TOTAL && (lead > 0.25 || lead < -0.08)) sound.resync(game.time);
  } else {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < maxSteps) {
      if (mode === 'play' || game.time < TOTAL) { stepOnce(); sound.sync(game, mode); }
      acc -= STEP; n++;
    }
    if (n === maxSteps) acc = 0;
  }
  if (mode === 'play' && control.finished) sound.endCard(control.endTime);
  /* The replay holds its last frame: draw it once, then leave the page idle. */
  const held = mode === 'replay' && game.time >= TOTAL - 1e-6;
  if (held && idle) return;
  idle = held;
  draw();
}

function restart() {
  idle = false;
  build();
  sound.begin(mode);
  acc = 0;
  draw();
}

/* deterministic seek, used for frame-by-frame comparison against the reference */
window.__seek = async (t) => {
  if (!game || t < game.time - 1e-6) build();
  while (game.time < t - 1e-6) stepOnce();
  draw();
  await end.settled();
  return game.time;
};
window.__state = () => ({ game, control, mode, sound, end });
window.__ready = (async () => {
  await Promise.all([document.fonts.load('30px "Russo One"'), document.fonts.load('30px "Lilita One"')]);
  fit();
  build();
  fit();
  hud.redrawLogos();
  draw();
  if (params.has('t')) { playing = false; window.__seek(parseFloat(params.get('t'))); }
  if (playing) sound.begin(mode);
  requestAnimationFrame((n) => { last = n; loop(n); });
  return true;
})();

document.getElementById('btn-replay').onclick = restart;
const bs = document.getElementById('btn-sound');
const soundTip = document.getElementById('sound-tip');
sound.onchange = () => {
  const held = sound.want && sound.held;
  bs.textContent = '声音：' + (!sound.want ? '关' : held ? '待开启' : '开');
  soundTip.style.display = held && playing ? '' : 'none';
};
sound.onchange();
bs.onclick = () => { if (sound.want && sound.held) sound.gesture(); else sound.toggle(); };
/* Browsers that hold back sound until the page is touched: the first tap or key starts it, at the current position. */
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) {
  addEventListener(ev, (e) => { if (playing && e.target !== bs) sound.gesture(); }, { capture: true });
}
document.addEventListener('visibilitychange', () => { away = true; sound.visible(!document.hidden); });
const tabs = { replay: document.getElementById('mode-replay'), play: document.getElementById('mode-play') };
const tip = document.getElementById('tip');
const TIPS = {
  replay: '正在按参考视频自动回放。点“自己操作”可以亲自控制角色。',
  play: '移动：WASD / 方向键，或按住画面拖动。停在树旁自动砍树，按画面里的提示建围栏、升级。',
};
function setMode(m, force = false) {
  if (m === mode && !force) return;
  mode = m;
  for (const k in tabs) { tabs[k].classList.toggle('on', k === mode); tabs[k].setAttribute('aria-selected', k === mode); }
  tip.textContent = TIPS[mode];
  if (game) { fit(); restart(); }
}
tabs.replay.onclick = () => setMode('replay');
tabs.play.onclick = () => setMode('play');
setMode(mode, true);
window.__setMode = setMode;
