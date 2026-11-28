import * as THREE from '../vendor/three.module.min.js';
import { track, linTrack, prog, clamp, lerp, lerpAngle, outBack, outCubic, smooth, deg, TAU } from './util.js';
import { GAP } from './world.js';
import { SITES } from './game.js';

export const GAME_END = 36.0;
export const TOTAL = 39.5;
/* The keyframe tables below were timed against stills that sit 0.2 s late in the reference, so the whole script runs this much later. */
const SHIFT = 0.2;

/* Counter and thermometer values read off the reference at half-second marks. */
const WOOD = [
  [6.0, 0], [6.5, 215], [7.0, 446], [7.35, 600], [7.9, 600], [8.0, 533], [8.5, 33], [8.56, 0],
  [12.25, 0], [12.5, 109], [13.0, 368], [13.5, 641], [14.0, 900], [14.5, 1173], [14.6, 1200], [14.85, 1200],
  [15.0, 1000], [15.5, 200], [15.65, 0],
  [18.3, 0], [18.5, 200], [19.0, 775], [19.5, 1325], [19.95, 1800], [21.1, 1800], [21.5, 814], [21.62, 600],
  [24.9, 600], [25.0, 600], [25.5, 738], [26.0, 904], [26.5, 1070], [27.0, 1259], [27.5, 1440], [28.0, 1628],
  [28.5, 1809], [29.0, 1997], [29.5, 2178], [30.0, 2366], [30.5, 2540], [31.0, 2706], [31.5, 2866], [32.0, 3032],
  [32.5, 3191], [33.0, 3358], [33.5, 3503], [34.0, 3724], [34.5, 4682], [35.0, 5640], [35.5, 6597], [35.97, 6853],
];
const COAL = [
  [31.2, 0], [31.5, 256], [32.0, 677], [32.5, 1079], [33.0, 1500], [33.5, 1865], [34.0, 2243], [34.5, 3295],
  [35.0, 4347], [35.5, 5399], [35.97, 5679],
];
const TEMP = [[9.6, -85], [10.0, -84], [10.1, -80], [10.45, -49], [33.2, -49], [33.5, -33], [33.9, 14]];
const CARRY = [
  [6.2, 0], [6.5, 5], [7.0, 10], [7.3, 11], [7.9, 11], [8.5, 1], [8.56, 0],
  [12.3, 0], [12.5, 2], [13.0, 5], [13.5, 8], [14.0, 11], [14.5, 12], [14.9, 12], [15.6, 1], [15.65, 0],
  [18.35, 0], [18.5, 4], [19.0, 9], [19.5, 12], [21.1, 12], [21.6, 1], [21.65, 0],
  [26.2, 0], [26.4, 6], [27.0, 9], [27.4, 10], [28.05, 1], [28.1, 0],
];

/* Player path: [t, x, z]. Between keys the player moves in a straight line. */
const PATH = [
  [0, -7.49, -4.23], [1.25, -7.49, -4.23], [2.35, -1.15, 0.05], [5.1, -1.15, 0.05],
  [5.85, -1.3, -2.0], [7.15, -1.3, -2.0], [7.5, -3.6, -1.3], [7.9, -7.03, -1.84], [8.58, -7.03, -1.84],
  [8.97, -5.77, -5.97], [9.6, -5.77, -5.97], [10.4, -2.53, -2.02], [11.5, -2.53, -2.02],
  [12.1, -4.35, 2.4], [13.2, -4.35, 2.4], [13.4, -4.6, 3.4], [14.6, -4.6, 3.4],
  [15.0, -6.78, -5.42], [15.7, -6.78, -5.42],
  [17.5, -4.0, -8.6], [18.0, -4.84, -9.7], [18.45, -6.1, -11.8], [19.2, -6.1, -11.8], [19.45, -7.1, -12.3], [20.0, -7.1, -12.3],
  [20.25, -4.4, -9.2], [20.5, -0.82, -7.76], [21.0, 7.5, -1.0], [21.65, 7.5, -1.0],
  [23.85, -1.0, -10.6], [25.4, -1.0, -10.6], [26.0, -0.5, -6.67], [26.5, -5.87, -0.93], [26.65, -5.87, -0.93],
  [27.5, -2.9, 5.95], [28.2, -2.6, 6.05],
  [30.0, 8.6, -1.6], [30.45, 10.9, 1.5], [31.3, 10.9, 1.5], [32.0, 6.35, 1.43], [32.5, 4.4, 0.5], [36, 4.4, 0.5],
];
const ANIM = [
  [0, 'push'], [0.5, 'shock'], [1.25, 'run'], [2.35, 'warm'], [5.1, 'run'], [5.85, 'chop'], [7.15, 'carry'], [7.9, 'idle'],
  [8.58, 'push'], [8.97, 'cheer'], [9.6, 'run'], [10.4, 'idle'], [11.5, 'run'], [12.1, 'chop'], [13.2, 'carry'],
  [13.4, 'chop'], [14.6, 'carry'], [15.0, 'idle'], [15.7, 'push'], [17.5, 'run'], [18.45, 'chop'], [19.2, 'carry'],
  [19.45, 'chop'], [20.0, 'carry'], [21.0, 'idle'], [21.65, 'push'], [23.85, 'idle'], [25.4, 'run'], [26.5, 'idle'],
  [26.65, 'carry'], [27.5, 'idle'], [28.2, 'push'], [30.0, 'run'], [30.45, 'idle'], [31.3, 'run'], [32.5, 'idle'], [33.35, 'cheer'], [34.2, 'idle'],
];
/* Facing overrides while standing: [t0, t1, x, z] = look at that point. */
const FACE = [
  [0, 0.5, -6.0, -6.6], [0.5, 1.25, 10, 6], [2.35, 5.1, 0, 0], [5.85, 7.15, -2.0, -4.7], [7.9, 8.58, -7.87, -4.36],
  [8.97, 9.6, -5.77, 10], [10.4, 11.5, 0, 0], [12.1, 13.2, -3.1, 5.8], [13.4, 14.6, -6.5, 1.2], [15.0, 15.7, -7.5, -7.4],
  [18.45, 19.2, -5.2, -13.3], [19.45, 20.0, -7.2, -12.6], [21.0, 21.65, 8.85, -1.67], [23.85, 25.4, -1.0, 10],
  [26.5, 26.65, -3.5, -6.0], [27.5, 28.2, -2.5, 8.6], [30.45, 31.3, 10.9, 12], [32.5, 36, 0, 0.5],
];

/* Camera: [t, [targetX, targetZ, distance, pitchDeg, yawDeg], ease]. */
const P = 41.4;
const CAM = [
  [0, [-9.07, -5.46, 40, 21, 42]],
  [1.1, [-9.07, -5.46, 39.5, 21, 42]],
  [2.0, [-3.2, -2.1, 47.8, 21, 49.7]],
  [5.0, [-3.2, -2.1, 47.8, 21, 49.7]],
  [5.9, [-1.15, -4.0, 44.4, P, 0]],
  [7.1, [-1.15, -4.0, 44.4, P, 0]],
  [7.5, [-4.0, -2.63, 41.8, P, 0]],
  [8.0, [-7.52, -3.31, 39.5, P, 0]],
  [8.6, [-7.5, -3.5, 39.5, P, 0]],
  [9.0, [-5.41, -6.81, 39.5, P, 0]],
  [9.5, [-2.88, -4.46, 67, P, 0]],
  [10.0, [0.06, -2.3, 109, P, 0]],
  [10.5, [0.14, -2.31, 108.4, P, 0]],
  [11.5, [0.14, -2.31, 108.4, P, 0]],
  [12.0, [-2.83, 2.21, 71.8, P, 0]],
  [13.0, [-3.13, 2.61, 71.3, P, 0]],
  [13.5, [-5.5, 1.0, 70, P, 0]],
  [14.5, [-5.5, 1.0, 70, P, 0]],
  [15.0, [-6.78, -6.47, 59.8, P, 0]],
  [15.5, [-6.78, -6.47, 59.8, P, 0]],
  [16.0, [-10.81, -10.96, 59, P, 0]],
  [16.5, [-12.08, -15.61, 46.4, P, 0]],
  [17.0, [-5.5, -16.5, 56, P, 0]],
  [17.5, [-6.5, -12.0, 68, P, 0]],
  [18.0, [-5.9, -13.5, 72.8, P, 0]],
  [20.0, [-5.9, -13.5, 72.8, P, 0]],
  [20.5, [-0.41, -7.45, 58.3, P, 0]],
  [21.0, [8.0, -1.5, 66, P, 0]],
  [21.5, [8.6, -2.05, 65.75, P, 0]],
  [22.0, [14.1, -10.6, 77, P, 0]],
  [22.5, [13.8, -13.0, 51.6, P, 0]],
  [23.0, [7.2, -18.5, 57, P, 0]],
  [23.5, [2.0, -14.0, 80, P, 0]],
  [24.0, [6.5, -13.9, 88, P, 0]],
  [25.5, [6.5, -13.9, 88, P, 0]],
  [26.0, [0.7, -7.27, 56.8, P, 0]],
  [26.5, [-5.6, -2.65, 64.6, P, 0]],
  [27.0, [-5.32, -3.6, 64.7, P, 0]],
  [27.5, [-2.7, 4.3, 75.9, P, 0]],
  [28.0, [-2.5, 4.45, 76, P, 0]],
  [28.5, [4.1, 10.3, 76, P, 0]],
  [29.0, [10.0, 12.0, 62, P, 0]],
  [29.5, [15.8, 7.1, 52.6, P, 0]],
  [30.0, [9.9, 4.5, 60, P, 0]],
  [30.5, [9.0, 6.5, 116.2, P, 0]],
  [31.5, [9.0, 6.5, 116.2, P, 0]],
  [32.0, [1.13, -2.0, 107.6, P, 0]],
  [33.42, [1.13, -2.0, 107.6, P, 0]],
  [33.62, [1.04, -1.5, 150, P, 0], 'lin'],
  [33.94, [0.3, -1.35, 254, P, 0], 'out'],
  [36.0, [0.3, -1.35, 256, P, 0]],
];

const LOGO = [[0, 0], [13.75, 0], [14.0, 1], [23.75, 1], [24.0, 2], [36, 2]];

function stepTrack(keys, t) {
  let v = keys[0][1];
  for (const k of keys) { if (k[0] <= t) v = k[1]; else break; }
  return v;
}

export class Replay {
  constructor() { this.done = new Set(); }

  once(key, t, at, fn) {
    if (t >= at && !this.done.has(key)) { this.done.add(key); fn(); }
  }

  /** Fire fn(i) for every multiple of `every` seconds crossed inside [t0, t1]. */
  tick(t, dt, t0, t1, every, fn) {
    if (t < t0) return;
    const a = Math.max(0, Math.floor((t - dt - t0) / every + 1e-7) + 1), b = Math.floor((t - t0) / every + 1e-7);
    for (let i = t - dt < t0 ? 0 : a; i <= b; i++) if (t0 + i * every <= t1 + 1e-7) fn(i);
  }

  update(g, dt) {
    const t = Math.max(0, g.time - SHIFT);
    if (g.time < SHIFT) dt = 0;
    const pl = g.player;
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

    /* camera */
    const c = track(CAM, t);
    g.cam.tx = c[0]; g.cam.tz = c[1]; g.cam.dist = c[2]; g.cam.pitch = deg(c[3]); g.cam.yaw = deg(c[4]);
    g.cam.fov = 18;

    /* counters, thermometer, logo corner */
    g.res.wood = Math.round(linTrack(WOOD, t));
    g.res.coal = Math.round(linTrack(COAL, t));
    g.temp = Math.round(linTrack(TEMP, t));
    g.hud.tempWarm = prog(t, 33.4, 34.0);
    const lg = linTrack(LOGO, t);
    g.hud.logo = lg;
    g.showColdIcons = t >= 5.45;
    g.mineRuin.visible = t >= 5.4 && !g.mine.visible;

    /* player motion */
    let x = pl.x, z = pl.z, moving = false;
    {
      let i = 1;
      while (i < PATH.length - 1 && PATH[i][0] < t) i++;
      const a = PATH[i - 1], b = PATH[i];
      const k = clamp((t - a[0]) / (b[0] - a[0]));
      x = lerp(a[1], b[1], k); z = lerp(a[2], b[2], k);
      moving = Math.hypot(b[1] - a[1], b[2] - a[2]) > 0.05 && k > 0 && k < 1;
      if (moving) pl.heading = lerpAngle(pl.heading, Math.atan2(b[1] - a[1], b[2] - a[2]), 0.35);
    }
    pl.anim = stepTrack(ANIM, t);
    for (const f of FACE) {
      if (t >= f[0] && t < f[1]) pl.heading = lerpAngle(pl.heading, Math.atan2(f[2] - x, f[3] - z), 0.3);
    }
    pl.carry = Math.round(linTrack(CARRY, t));
    pl.tilt = pl.anim === 'carry' ? 0.42 : 0.06;

    /* palisade pushes: the player walks right behind the unrolling head */
    const push = (id, keys) => {
      const t0 = keys[0][0], t1 = keys[keys.length - 1][0];
      if (t < t0 || t > t1 + 0.02) return false;
      const p = linTrack(keys, t);
      const zone = g.fence.zone(id);
      if (id === 'main') g.fence.setGap(p); else { zone.prog = p; g.fence.dirty = true; }
      const span = id === 'main' ? (GAP[1] - GAP[0]) : zone.span;
      const h = g.fence.head(id, p);
      const back = g.fence.head(id, Math.max(0, p - 1.25 / (span * zone.r)));
      g.roll.visible = t < t1;
      const rs = lerp(1.1, 0.7, p);
      g.roll.scale.set(rs, 1.1, rs);
      g.roll.position.set(h.x, 0, h.z);
      g.roll.rotation.y = -h.a * 3;
      x = back.x; z = back.z;
      pl.heading = Math.atan2(h.x - back.x, h.z - back.z);
      return true;
    };
    push('main', [[8.58, 0], [8.95, 1]]);
    push('grove', [[15.7, 0], [16.0, 0.286], [16.5, 0.45], [17.0, 0.78], [17.5, 1]]);
    push('mill', [[21.65, 0], [22.0, 0.15], [22.5, 0.3], [23.0, 0.56], [23.5, 0.82], [23.85, 1]]);
    push('mine', [[28.2, 0], [28.5, 0.12], [29.0, 0.35], [29.5, 0.65], [30.0, 1]]);
    pl.x = x; pl.z = z;

    /* ---- beat 1: the cold open ---- */
    pl.frozen = t < 2.5 ? smooth(prog(t, 0.55, 1.3)) : 1 - smooth(prog(t, 2.6, 3.5));
    g.bubble('qb', pl.x, 2.75, pl.z, outBack(prog(t, 0.32, 0.5)) * (t < 1.12 ? 1 : 0), 1);
    const emo = (name, t0, t1, fade = 0.12) => g.bubble(name, pl.x, 2.6, pl.z, outBack(prog(t, t0, t0 + 0.2)), t < t1 ? 1 : 1 - prog(t, t1, t1 + fade));
    emo('scream', 1.32, 2.3, 0.1);
    emo('cold', 2.4, 3.25, 0.1);
    emo('grin', 3.35, 4.75, 0.3);
    g.groundFx.uniforms.uFire.value.w = 1 - prog(t, 9.2, 9.5);

    /* ---- beat 2: first tree, first roll, closing the gap ---- */
    const first = g.trees.first;
    this.chop(g, t, dt, first, 5.95, 6.6, [6.08, 6.2, 6.33, 6.62, 6.78, 6.93], true);
    this.rollBuild(g, t, dt, 7.92, 8.5, g.fence.head('main', 0.04), 6);

    /* ---- beat 3: the furnace ---- */
    for (const tr of g.trees.inner) tr.visible = t >= 9.2 && !tr.userData.felled;
    this.once('base', t, 9.2, () => { g.setFurnaceStage(1); g.puff(0, 0.5, 0, 14, 2.2); });
    this.tick(t, dt, 9.15, 10.05, 1 / 60, () => {
      const k = prog(t, 9.15, 10.05);
      for (let i = 0; i < 16; i++) {
        const a = g.rnd() * TAU, r = 9 + (g.rnd() - 0.5) * 0.8 + k * 0.8;
        g.particles.emit(Math.cos(a) * r, g.rnd() * 0.6, Math.sin(a) * r, { life: 0.5 + g.rnd() * 0.3, vy: 2.5 + g.rnd() * 3, s0: 0.35, s1: 0.1, a: 0.9 });
      }
    });
    this.once('f1', t, 9.8, () => { g.setFurnaceStage(2); });
    {
      const k = prog(t, 9.8, 10.25);
      g.furnace1.scale.set(1, t < 9.8 ? 0.01 : outBack(k), 1);
      this.tick(t, dt, 9.8, 10.2, 1 / 60, () => {
        for (let i = 0; i < 5; i++) {
          const a = g.rnd() * TAU;
          g.particles.emit(Math.cos(a) * 1.6, 0.3, Math.sin(a) * 1.6, { life: 0.4, vx: Math.cos(a) * 3, vy: 5 + g.rnd() * 4, vz: Math.sin(a) * 3, s0: 1.6, s1: 0.4, r: 1, g: 0.62, b: 0.12, a: 0.9 });
        }
      });
    }
    this.once('warm0', t, 10.12, () => { g.zoneWarmTarget[0] = 1; g.fence.set('main', { pillars: true }); });
    g.groundFx.uniforms.uGlow.value = smooth(prog(t, 10.05, 10.5));
    g.fireLight.intensity = 22 * smooth(prog(t, 9.9, 10.4));

    /* ---- beat 4: HELP! and the two trees inside ---- */
    const red = g.people[0];
    g.bubble('help', red.x + 4.7, 2.9, red.z, outBack(prog(t, 10.85, 11.05)), 1 - prog(t, 11.75, 12.2));
    this.chop(g, t, dt, g.trees.inner[1], 12.15, 13.05, [12.3, 12.45, 12.6, 12.75, 12.9, 13.05]);
    this.chop(g, t, dt, g.trees.inner[0], 13.5, 14.45, [13.45, 13.6, 13.8, 14.0, 14.2, 14.4]);

    /* ---- beat 5: the grove ---- */
    const j1 = g.fence.head('grove', 0);
    this.once('b1', t, 15.0, () => g.fence.begin('grove'));
    this.rollBuild(g, t, dt, 14.9, 15.62, j1, 10);
    this.once('c1', t, 17.5, () => { g.closeZone('grove'); g.roll.visible = false; });
    g.pad.visible = t >= 17.6;
    if (g.pad.visible) g.pad.scale.setScalar(outBack(prog(t, 17.6, 17.85)) * lerp(1.4, 1, smooth(prog(t, 20.1, 20.45))));
    this.chop(g, t, dt, g.trees.grove[4], 18.45, 19.15, [18.4, 18.5, 18.62, 18.74, 18.86, 18.98, 19.1]);
    this.chop(g, t, dt, g.trees.grove[2], 19.45, 20.0, [19.25, 19.4, 19.5, 19.62, 19.74, 19.86, 19.96]);
    this.redWorker(g, t, dt, red);

    /* ---- beat 6: the cabin ---- */
    const j2 = g.fence.head('mill', 0);
    this.once('b2', t, 21.0, () => g.fence.begin('mill'));
    this.rollBuild(g, t, dt, 21.05, 21.6, j2, 9);
    this.once('c2', t, 23.85, () => { g.closeZone('mill'); g.roll.visible = false; });
    this.tick(t, dt, 24.18, 24.45, 1 / 60, () => {
      for (let i = 0; i < 3; i++) {
        const q = g.rnd();
        g.particles.emit(lerp(0.6, SITES.cabin.x - 0.6, q) + (g.rnd() - 0.5) * 0.3, 0.3, lerp(-1.6, SITES.cabin.z + 1.8, q), { life: 0.2, s0: 1.0, s1: 0.8, r: 0.2, g: 0.95, b: 0.3, a: 0.95 });
      }
    });
    this.rail(g, t, dt, 0, 24.25, 24.75);
    this.once('mill', t, 24.45, () => {
      g.cabin.visible = false; g.sawmill.visible = true;
      g.puff(SITES.cabin.x, 1, SITES.cabin.z, 26, 3.2);
    });
    if (t >= 24.45) g.sawmill.scale.setScalar(outBack(prog(t, 24.45, 24.75)));
    this.workers(g, t, dt, [g.people[1], g.people[2], g.people[3]], 24.5, [[7.4, -12.3, 9.0, -11.2], [4.4, -15.2, 5.6, -14.6], [10.4, -9.6, 11.4, -10.4]], 24.6);
    this.tick(t, dt, 24.9, 36, 0.22, (i) => {
      const a = i * 2.4, r = 1.2 + (i % 4) * 0.7;
      g.floater(SITES.cabin.x + 0.6 + Math.cos(a) * r, 1.6 + (i % 3) * 0.5, SITES.cabin.z + 1 + Math.sin(a) * r * 0.8);
    });
    {
      const k = t < 32.85 ? outBack(prog(t, 24.3, 24.55)) : 0;
      g.bubble('upgrade', 0, 6.9, 0, k, 1);
      g.bubbles.upgrade.userData.setFill(prog(t, 24.6, 32.8));
    }

    /* ---- beat 7: the mine ---- */
    const j3 = g.fence.head('mine', 0);
    g.pallets[0].userData.setLayers(Math.round(linTrack([[20.4, 0], [20.6, 5], [24, 6], [26.2, 6], [26.4, 2], [28, 5], [31, 7]], t)));
    g.pallets[1].userData.setLayers(Math.round(linTrack([[23.5, 0], [24.5, 5], [26.2, 6], [26.4, 4], [28, 6], [30, 7]], t)));
    this.once('b3', t, 27.4, () => g.fence.begin('mine'));
    this.rollBuild(g, t, dt, 27.45, 28.05, j3, 9);
    this.once('c3', t, 30.0, () => { g.closeZone('mine'); g.roll.visible = false; });
    this.once('mineOn', t, 30.3, () => {
      g.mineRuin.visible = false; g.mine.visible = true;
      g.puff(SITES.mine.x, 1, SITES.mine.z, 24, 3.2);
    });
    const miners = [g.people[4], g.people[5], g.people[6]];
    this.workers(g, t, dt, miners, 30.75, [[12.3, 7.0, 13.4, 10], [10.6, 12.4, 13.0, 11], [8.2, 12.2, 11, 11]], 31.0);
    this.tick(t, dt, 30.3, 30.85, 1 / 30, () => {
      for (const m of miners) {
        const k = g.rnd();
        g.particles.emit(lerp(m.home.x, SITES.mine.x - 1.5, k), 0.25, lerp(m.home.z, SITES.mine.z - 0.6, k), { life: 0.22, s0: 0.9, s1: 0.7, r: 0.2, g: 0.95, b: 0.3, a: 0.95 });
      }
    });
    this.rail(g, t, dt, 1, 30.8, 31.3);
    this.tick(t, dt, 31.3, 36, 0.24, (i) => {
      const a = i * 1.9, r = 1.0 + (i % 3) * 0.8;
      g.floater(SITES.mine.x - 0.8 + Math.cos(a) * r, 1.4 + (i % 3) * 0.5, SITES.mine.z + 1.2 + Math.sin(a) * r * 0.7);
    });
    g.cart.visible = t >= 31.4;
    if (g.cart.visible) {
      const u = g.rails[1].userData, k = 0.5 - 0.5 * Math.cos((t - 31.4) * 1.5), kk = 0.12 + (1 - k) * 0.8;
      g.cart.position.set(lerp(u.from[0], u.to[0], kk), 0, lerp(u.from[1], u.to[1], kk));
      g.cart.rotation.y = g.rails[1].rotation.y + Math.PI / 2;
    }

    /* ---- beat 8: the big upgrade and the settlement ---- */
    this.once('f2', t, 32.85, () => { g.setFurnaceStage(3); g.puff(0, 1, 0, 26, 3.4); });
    this.once('f3', t, 33.3, () => { g.setFurnaceStage(4); });
    if (t >= 33.3) g.furnace3.scale.set(1, lerp(0.35, 1, outBack(prog(t, 33.3, 33.7))), 1);
    this.tick(t, dt, 33.25, 33.95, 1 / 60, () => {
      for (let i = 0; i < 8; i++) {
        const a = g.rnd() * TAU, r = 2.4 + g.rnd() * 1.2;
        g.particles.emit(Math.cos(a) * r, 0.3, Math.sin(a) * r, { life: 0.45, vx: Math.cos(a) * 2, vy: 7 + g.rnd() * 7, vz: Math.sin(a) * 2, s0: 2.6, s1: 0.6, r: 1, g: 0.66, b: 0.16, a: 0.9 });
      }
    });
    g.hud.flash = Math.max(0.55 * (1 - Math.abs(prog(t, 33.22, 33.5) * 2 - 1)) * (t > 33.22 && t < 33.5 ? 1 : 0), 0.5 * (1 - Math.abs(prog(t, 9.72, 9.98) * 2 - 1)) * (t > 9.72 && t < 9.98 ? 1 : 0));
    g.hud.blur = 5 * (1 - Math.abs(prog(t, 33.35, 34.05) * 2 - 1)) * (t > 33.35 && t < 34.05 ? 1 : 0);
    this.once('city', t, 33.72, () => {
      g.fence.set('city', { state: 'closed' });
      g.zoneWarmTarget[4] = 1;
      g.city.visible = true;
    });
    if (g.city.visible) {
      for (const h of g.city.children) {
        const k = outBack(prog(t, 33.75 + h.userData.delay, 34.15 + h.userData.delay));
        h.scale.setScalar(1.35 * Math.max(0.001, k));
      }
      this.tick(t, dt, 33.75, 34.45, 1 / 30, () => {
        for (let i = 0; i < 14; i++) {
          const h = g.city.children[Math.floor(g.rnd() * g.city.children.length)];
          g.particles.emit(h.position.x + (g.rnd() - 0.5) * 4, 0.5 + g.rnd() * 2, h.position.z + (g.rnd() - 0.5) * 4, { life: 0.6, vy: 2.5, s0: 2.5, s1: 5, a: 0.5 });
        }
      });
    }
    g.fireLight.distance = t > 33.6 ? 60 : 26;
    if (t > 33.3) g.fireLight.intensity = 22 + 40 * prog(t, 33.3, 34);
    g.scene.fog.near = lerp(60, 190, prog(t, 33.3, 34));
    g.scene.fog.far = lerp(190, 520, prog(t, 33.3, 34));
  }

  /** Scripted chop: shake the tree, pop +100s, fell it at t1. */
  chop(g, t, dt, tree, t0, t1, pops, stump = false) {
    if (tree.userData.felled && t > t1 + 0.4) return;
    if (t >= t0 && t < t1) tree.rotation.z = Math.sin((t - t0) * 21) * 0.05;
    for (let i = 0; i < pops.length; i++) {
      this.once('pop' + tree.id + '-' + i, t, pops[i], () => {
        const a = i * 2.2;
        g.floater(tree.position.x + Math.cos(a) * 0.7, 1.6 + (i % 3) * 0.45, tree.position.z + 0.3 + Math.sin(a) * 0.4);
      });
    }
    if (t >= t1) {
      const k = prog(t, t1, t1 + 0.28);
      tree.userData.felled = true;
      tree.visible = k < 1;
      tree.scale.setScalar(tree.userData.baseScale * (1 - k * 0.85));
      tree.rotation.z = k * 1.1;
      if (stump && k >= 0.3) { g.stump.visible = true; g.stump.position.copy(tree.position); }
    }
  }

  /** Logs fly from the stack on the player's back and assemble into a fence roll. */
  rollBuild(g, t, dt, t0, t1, at, n) {
    if (t < t0 || t > t1 + 0.1) return;
    g.roll.visible = true;
    g.roll.position.set(at.x, 0, at.z);
    const k = prog(t, t0, t1);
    g.roll.scale.set(lerp(0.4, 1.1, k), lerp(0.5, 1.1, outBack(k)), lerp(0.4, 1.1, k));
    this.tick(t, dt, t0, t1 - 0.12, (t1 - t0 - 0.12) / n, () => {
      const pl = g.player;
      g.flyLog(new THREE.Vector3(pl.x, 1.0 + pl.carry * 0.22, pl.z), new THREE.Vector3(at.x, 1.0, at.z), 0.3, 1.5);
    });
  }

  rail(g, t, dt, i, t0, t1) {
    const p = prog(t, t0, t1);
    g.setRail(i, p);
    if (p > 0 && p < 1) {
      const u = g.rails[i].userData;
      for (let k = 0; k < 6; k++) {
        const q = Math.max(0, p - g.rnd() * 0.25);
        g.particles.emit(lerp(u.from[0], u.to[0], q) + (g.rnd() - 0.5), 0.3 + g.rnd(), lerp(u.from[1], u.to[1], q) + (g.rnd() - 0.5), { life: 0.5, vy: 1.5, s0: 1.4, s1: 2.6, a: 0.6 });
      }
    }
  }

  /** Thawed people walk to a work spot and swing away. spots: [standX, standZ, lookX, lookZ]. */
  workers(g, t, dt, list, t0, spots, t1) {
    list.forEach((p, i) => {
      if (t < t0 || p.state === 'frozen') return;
      const s = spots[i], k = smooth(prog(t, t0, t1));
      p.x = lerp(p.home.x, s[0], k); p.z = lerp(p.home.z, s[1], k);
      if (k < 1) { p.anim = 'run'; p.heading = Math.atan2(s[0] - p.home.x, s[1] - p.home.z); }
      else { p.anim = 'chop'; p.heading = Math.atan2(s[2] - s[0], s[3] - s[1]); }
    });
  }

  redWorker(g, t, dt, p) {
    if (p.state === 'frozen' || t < 18.2) return;
    const tree = [-7.1, -11.3], pad = [SITES.pad.x - 1.0, SITES.pad.z - 1.6];
    const go = (a, b, k, anim) => {
      p.x = lerp(a[0], b[0], k); p.z = lerp(a[1], b[1], k);
      p.anim = anim; p.heading = Math.atan2(b[0] - a[0], b[1] - a[1]);
    };
    let carry = 0;
    if (t < 18.6) go([p.home.x, p.home.z], tree, prog(t, 18.2, 18.6), 'run');
    else if (t < 20.0) { p.x = tree[0]; p.z = tree[1]; p.anim = 'chop'; p.heading = Math.atan2(-8.0 - p.x, -11.2 - p.z); carry = Math.round(prog(t, 18.8, 20.0) * 6); }
    else {
      const ph = (t - 20.0) % 3.2;
      if (ph < 0.5) { go(tree, pad, ph / 0.5, 'carry'); carry = 6; }
      else if (ph < 1.4) { p.x = pad[0]; p.z = pad[1]; p.anim = 'idle'; p.heading = 0.6; carry = Math.round(6 * (1 - prog(ph, 0.5, 0.9))); }
      else if (ph < 1.9) go(pad, tree, (ph - 1.4) / 0.5, 'run');
      else { p.x = tree[0]; p.z = tree[1]; p.anim = 'chop'; p.heading = Math.atan2(-8.0 - p.x, -11.2 - p.z); carry = Math.round(prog(ph, 1.9, 3.2) * 6); }
    }
    p.stack.userData.setCount(carry);
    p.stack.rotation.x = p.anim === 'carry' ? -0.4 : -0.05;
  }
}
