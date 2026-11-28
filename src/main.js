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
const sound = new Sound();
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
    if (game.time < GAME_END) {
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
  const inEnd = mode === 'replay' ? t >= GAME_END : control.finished;
  const endT = mode === 'replay' ? t - GAME_END : control.endTime;
  if (inEnd) {
    end.render(endT);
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

let last = 0, acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!playing) return;
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 6) {
    if (mode === 'play' || game.time < TOTAL) { stepOnce(); sound.sync(game, mode); }
    acc -= STEP; n++;
  }
  if (n === 6) acc = 0;
  draw();
}

function restart() {
  build();
  sound.restart();
  acc = 0;
  draw();
}

/* deterministic seek, used for frame-by-frame comparison against the reference */
window.__seek = (t) => {
  if (!game || t < game.time - 1e-6) build();
  while (game.time < t - 1e-6) stepOnce();
  draw();
  return game.time;
};
window.__state = () => ({ game, control, mode });
window.__ready = (async () => {
  await Promise.all([document.fonts.load('30px "Russo One"'), document.fonts.load('30px "Lilita One"')]);
  fit();
  build();
  fit();
  hud.redrawLogos();
  draw();
  if (params.has('t')) { playing = false; window.__seek(parseFloat(params.get('t'))); }
  requestAnimationFrame((n) => { last = n; loop(n); });
  return true;
})();

document.getElementById('btn-replay').onclick = restart;
const bs = document.getElementById('btn-sound');
bs.onclick = () => { bs.textContent = '声音：' + (sound.toggle(game ? game.time : 0) ? '开' : '关'); };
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
