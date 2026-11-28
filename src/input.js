import { clamp, lerp, lerpAngle, outBack, prog, smooth, deg } from './util.js';
import { GAP } from './world.js';
import { SITES } from './game.js';
import { Replay } from './timeline.js';

/**
 * Player control: the same Game actions the scripted replay calls, driven by
 * keyboard (WASD / arrows) or a drag anywhere on the stage instead of a timeline.
 * The hints are additions for the playable mode (not in the reference), so they
 * are written in the user's language.
 */

const SPEED = 9.5;
const MARGIN = 0.55;
const CHOP_REACH = 2.0;
const TASKS = [
  { id: 'main', wood: 500, coal: 0, dur: 0.5, hint: '停在树旁自动砍树，攒够木头后走到围墙缺口的木桩卷处' },
  { id: 'grove', wood: 1000, coal: 0, dur: 1.9, hint: '有人喊救命！带着木头走到围墙上的木桩卷处，把树林圈进来' },
  { id: 'mill', wood: 1200, coal: 0, dur: 2.2, hint: '带着木头走到木桩卷处，把小木屋圈进来' },
  { id: 'mine', wood: 1500, coal: 0, dur: 2.2, hint: '带着木头走到木桩卷处，把矿场圈进来' },
  { id: 'upgrade', wood: 3000, coal: 1500, dur: 1.2, hint: '攒够木头和煤后走到熔炉旁升级' },
];
const MILL_SPOTS = [[7.4, -12.3, 9.0, -11.2], [4.4, -15.2, 5.6, -14.6], [10.4, -9.6, 11.4, -10.4]];
const MINE_SPOTS = [[12.3, 7.0, 13.4, 10], [10.6, 12.4, 13.0, 11], [8.2, 12.2, 11, 11]];

export class PlayerControl {
  constructor(game, el) {
    this.game = game;
    this.finished = false;
    this.endTime = 0;
    this.stage = 0;
    this.busy = null;
    this.timers = [];
    this.chopT = 0;
    this.hits = new Map();
    this.falling = [];
    this.income = { wood: 0, coal: 0 };
    this.acc = { wood: 0, coal: 0 };
    this.at = {};
    this.cityT = -1;
    this.started = false;
    this.script = new Replay();
    this.hint = document.getElementById('hint');
    this.lastHint = '';
    if (!PlayerControl.bound) PlayerControl.bind(el);
  }

  static bind(el) {
    PlayerControl.bound = true;
    const keys = PlayerControl.keys = new Set();
    const stick = PlayerControl.stick = { on: false, x: 0, y: 0, ox: 0, oy: 0 };
    const map = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    addEventListener('keydown', (e) => { if (map[e.code]) { keys.add(map[e.code]); if (PlayerControl.active) e.preventDefault(); } });
    addEventListener('keyup', (e) => { if (map[e.code]) keys.delete(map[e.code]); });
    addEventListener('blur', () => keys.clear());
    el.addEventListener('pointerdown', (e) => {
      if (!PlayerControl.active) return;
      stick.on = true; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!stick.on) return;
      const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, d = Math.hypot(dx, dy);
      const k = d > 8 ? Math.min(1, d / 60) / d : 0;
      stick.x = dx * k; stick.y = dy * k;
    });
    const up = () => { stick.on = false; stick.x = stick.y = 0; };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  axis() {
    const k = PlayerControl.keys, s = PlayerControl.stick;
    let x = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0) + s.x;
    let z = (k.has('d') ? 1 : 0) - (k.has('u') ? 1 : 0) + s.y;
    const d = Math.hypot(x, z);
    if (d > 1) { x /= d; z /= d; }
    return { x, z, d: Math.min(1, d) };
  }

  start() {
    const g = this.game;
    this.started = true;
    g.showColdIcons = true;
    g.temp = -85;
    for (const tr of g.trees.inner) tr.visible = true;
    Object.assign(g.cam, { tx: g.player.x, tz: g.player.z, dist: 62, pitch: deg(41.4), yaw: 0 });
    g.hud.logo = 0;
  }

  after(delay, fn) { this.timers.push({ t: this.game.time + delay, fn }); }

  sfx(name) { if (this.game.sfx) this.game.sfx(name); }

  taskSpot(task) {
    const f = this.game.fence;
    if (task.id === 'upgrade') return { x: 0, z: 0, r: 4.2 };
    if (task.id === 'main') { const h = f.head('main', 0.04); return { x: h.x, z: h.z, r: 2.4 }; }
    const z = f.zone(task.id);
    return { x: z.x + Math.cos(z.a0) * z.r, z: z.z + Math.sin(z.a0) * z.r, r: 2.6 };
  }

  trees() {
    const t = this.game.trees;
    return [t.first, ...t.inner, ...t.grove, ...t.mill];
  }

  /** The player may only stand on thawed ground: inside the wall and a little off any standing stretch of it. */
  canStand(x, z) {
    return this.game.fence.clearance(x, z) >= MARGIN;
  }

  obstacles() {
    const g = this.game, out = [];
    out.push([0, 0, g.furnaceStage > 0 ? 2.3 : 1.2]);
    out.push([SITES.cabin.x, SITES.cabin.z, 2.3]);
    out.push([SITES.mine.x, SITES.mine.z, 2.9]);
    for (const tr of this.trees()) if (!tr.userData.felled) out.push([tr.position.x, tr.position.z, 0.6]);
    return out;
  }

  move(dx, dz) {
    const pl = this.game.player;
    let x = pl.x + dx, z = pl.z + dz;
    for (const [ox, oz, r] of this.obstacles()) {
      const d = Math.hypot(x - ox, z - oz);
      if (d < r && d > 1e-4) { x = ox + ((x - ox) / d) * r; z = oz + ((z - oz) / d) * r; }
    }
    if (this.canStand(x, z)) { pl.x = x; pl.z = z; return true; }
    if (this.canStand(x, pl.z)) { pl.x = x; return true; }
    if (this.canStand(pl.x, z)) { pl.z = z; return true; }
    return false;
  }

  /** After a scripted move (pushing the roll along the wall) step back onto legal ground. */
  settle() {
    const g = this.game, pl = g.player;
    if (this.canStand(pl.x, pl.z)) return;
    let best = null, bd = 1e9;
    for (let i = 0; i < 16; i++) {
      for (const r of [0.4, 0.8, 1.2, 1.8, 2.6]) {
        const x = pl.x + Math.cos(i * 0.3927) * r, z = pl.z + Math.sin(i * 0.3927) * r;
        if (r < bd && this.canStand(x, z)) { bd = r; best = [x, z]; }
      }
    }
    if (best) { pl.x = best[0]; pl.z = best[1]; }
  }

  update(dt) {
    const g = this.game, pl = g.player, t = g.time;
    if (!this.started) this.start();
    if (this.finished) { this.endTime += dt; return; }

    for (const tm of this.timers) if (!tm.done && t >= tm.t) { tm.done = true; tm.fn(); }

    /* movement */
    const ax = this.axis();
    let moving = false;
    if (this.busy) {
      this.runTask(dt);
    } else {
      this.settle();
      if (ax.d > 0.05) {
        this.move(ax.x * SPEED * dt, ax.z * SPEED * dt);
        pl.heading = lerpAngle(pl.heading, Math.atan2(ax.x, ax.z), 0.3);
        moving = true;
      }
    }
    pl.carry = clamp(Math.floor(g.res.wood / 100), 0, 12);

    /* chopping the nearest thawed tree while standing still */
    let chopping = false;
    if (!this.busy && !moving) {
      let best = null, bd = CHOP_REACH;
      for (const tr of this.trees()) {
        if (tr.userData.felled || !g.fence.inside(tr.position.x, tr.position.z)) continue;
        const d = Math.hypot(tr.position.x - pl.x, tr.position.z - pl.z);
        if (d < bd) { bd = d; best = tr; }
      }
      if (best) {
        chopping = true;
        pl.heading = lerpAngle(pl.heading, Math.atan2(best.position.x - pl.x, best.position.z - pl.z), 0.3);
        best.rotation.z = Math.sin(t * 21) * 0.05;
        this.chopT += dt;
        if (this.chopT >= 0.15) {
          this.chopT = 0;
          const n = (this.hits.get(best) || 0) + 1;
          this.hits.set(best, n);
          g.res.wood += 100;
          g.floater(best.position.x + Math.cos(n * 2.2) * 0.7, 1.6 + (n % 3) * 0.45, best.position.z + 0.3);
          this.sfx(n % 2 ? 'chop' : 'ding');
          if (n >= 6) {
            best.userData.felled = true; this.falling.push({ tr: best, t0: t });
            if (best === g.trees.first) { g.stump.visible = true; g.stump.position.copy(best.position); }
          }
        }
      }
    }
    for (const f of this.falling) {
      const k = prog(t, f.t0, f.t0 + 0.28);
      f.tr.visible = k < 1;
      f.tr.scale.setScalar(f.tr.userData.baseScale * (1 - k * 0.85));
      f.tr.rotation.z = k * 1.1;
    }
    this.falling = this.falling.filter((f) => f.tr.visible);

    if (!this.busy) {
      pl.anim = moving ? (pl.carry > 0 ? 'carry' : 'run') : chopping ? 'chop' : 'idle';
      pl.tilt = moving && pl.carry > 0 ? 0.42 : 0.06;
    }

    /* objectives */
    const task = TASKS[this.stage];
    if (task && !this.busy) {
      const s = this.taskSpot(task);
      const near = Math.hypot(pl.x - s.x, pl.z - s.z) < s.r;
      const ready = g.res.wood >= task.wood && g.res.coal >= task.coal;
      g.roll.visible = task.id !== 'upgrade';
      if (g.roll.visible) {
        g.roll.position.set(s.x, 0, s.z);
        g.roll.scale.setScalar(1.1 * (ready ? 1 + Math.sin(t * 7) * 0.08 : 0.8));
      }
      if (task.id === 'upgrade') {
        g.bubble('upgrade', 0, 6.9, 0, 1, 1);
        g.bubbles.upgrade.userData.setFill(Math.min(g.res.wood / task.wood, g.res.coal / task.coal, 1));
      }
      if (near && ready) this.beginTask(task);
    }

    this.runWorld(dt);

    /* camera follows the player; pulls back for the finale */
    const c = g.cam;
    if (this.cityT < 0) {
      c.tx = lerp(c.tx, pl.x, 0.08); c.tz = lerp(c.tz, pl.z - 1.5, 0.08);
      c.dist = lerp(c.dist, 62, 0.05);
    } else {
      const k = smooth(prog(t, this.cityT, this.cityT + 0.9));
      c.tx = lerp(c.tx, 0.3, 0.1); c.tz = lerp(c.tz, -1.35, 0.1);
      c.dist = lerp(62, 254, k);
      g.scene.fog.near = lerp(60, 190, k); g.scene.fog.far = lerp(190, 520, k);
      for (const h of g.city.children) h.scale.setScalar(1.35 * Math.max(0.001, outBack(prog(t, this.cityT + h.userData.delay, this.cityT + 0.4 + h.userData.delay))));
      if (t > this.cityT + 3.2) { this.finished = true; this.endTime = 0; this.sfx('gust'); }
    }
    this.showHint(task);
  }

  showHint(task) {
    if (!this.hint) return;
    let txt = '';
    if (task) {
      const g = this.game;
      const need = [`木头 ${Math.min(g.res.wood, task.wood)}/${task.wood}`];
      if (task.coal) need.push(`煤 ${Math.min(g.res.coal, task.coal)}/${task.coal}`);
      txt = `${task.hint}\n${need.join('　')}`;
    }
    if (txt !== this.lastHint) { this.hint.textContent = txt; this.lastHint = txt; }
  }

  /** Villagers, rails, cart and passive income: the same routines the replay runs, started by what the player has built. */
  runWorld(dt) {
    const g = this.game, t = g.time, at = this.at, sc = this.script;
    if (at.grove !== undefined) sc.redWorker(g, t - at.grove + 17.5, dt, g.people[0]);
    if (at.mill !== undefined) {
      const tt = t - at.mill;
      g.setRail(0, prog(tt, 0.4, 0.9));
      sc.workers(g, tt, dt, [g.people[1], g.people[2], g.people[3]], 0.65, MILL_SPOTS, 0.9);
      sc.tick(tt, dt, 1.0, 1e9, 0.22, (i) => {
        const a = i * 2.4, r = 1.2 + (i % 4) * 0.7;
        g.floater(SITES.cabin.x + 0.6 + Math.cos(a) * r, 1.6 + (i % 3) * 0.5, SITES.cabin.z + 1 + Math.sin(a) * r * 0.8);
      });
      g.pallets[0].userData.setLayers(Math.round(lerp(0, 6, prog(tt, 0.5, 3))));
    }
    if (at.mine !== undefined) {
      const tt = t - at.mine;
      g.setRail(1, prog(tt, 0.8, 1.3));
      sc.workers(g, tt, dt, [g.people[4], g.people[5], g.people[6]], 0.75, MINE_SPOTS, 1.0);
      sc.tick(tt, dt, 1.3, 1e9, 0.24, (i) => {
        const a = i * 1.9, r = 1.0 + (i % 3) * 0.8;
        g.floater(SITES.mine.x - 0.8 + Math.cos(a) * r, 1.4 + (i % 3) * 0.5, SITES.mine.z + 1.2 + Math.sin(a) * r * 0.7);
      });
      g.pallets[1].userData.setLayers(Math.round(lerp(0, 6, prog(tt, 0.5, 3))));
      g.cart.visible = tt >= 1.4;
      if (g.cart.visible) {
        const u = g.rails[1].userData, k = 0.5 - 0.5 * Math.cos((tt - 1.4) * 1.5), kk = 0.12 + (1 - k) * 0.8;
        g.cart.position.set(lerp(u.from[0], u.to[0], kk), 0, lerp(u.from[1], u.to[1], kk));
        g.cart.rotation.y = g.rails[1].rotation.y + Math.PI / 2;
      }
    }
    for (const k of ['wood', 'coal']) {
      this.acc[k] += this.income[k] * dt;
      const whole = Math.floor(this.acc[k]);
      if (whole > 0) { g.res[k] += whole; this.acc[k] -= whole; }
    }
  }

  beginTask(task) {
    const g = this.game;
    g.res.wood -= task.wood; g.res.coal -= task.coal;
    this.busy = { task, t0: g.time };
    this.sfx('whoosh');
    if (task.id !== 'main' && task.id !== 'upgrade') g.fence.begin(task.id);
    if (task.id === 'upgrade') { g.bubble('upgrade', 0, 0, 0, 0, 0); g.setFurnaceStage(3); g.puff(0, 1, 0, 26, 3.4); this.sfx('upgrade'); }
  }

  runTask(dt) {
    const g = this.game, pl = g.player, { task, t0 } = this.busy;
    const p = prog(g.time, t0, t0 + task.dur);
    if (task.id === 'upgrade') {
      pl.anim = 'cheer';
      if (p >= 1) { this.busy = null; this.finishTask(task); }
      return;
    }
    const zone = g.fence.zone(task.id);
    if (task.id === 'main') g.fence.setGap(p); else { zone.prog = p; g.fence.dirty = true; }
    const span = task.id === 'main' ? GAP[1] - GAP[0] : zone.span;
    const h = g.fence.head(task.id, p);
    const back = g.fence.head(task.id, Math.max(0, p - 1.25 / (span * zone.r)));
    g.roll.visible = true;
    const rs = lerp(1.1, 0.7, p);
    g.roll.scale.set(rs, 1.1, rs);
    g.roll.position.set(h.x, 0, h.z);
    g.roll.rotation.y = -h.a * 3;
    pl.x = back.x; pl.z = back.z;
    pl.heading = Math.atan2(h.x - back.x, h.z - back.z);
    pl.anim = 'push';
    if (Math.floor(g.time / 0.133) !== Math.floor((g.time - dt) / 0.133)) this.sfx('tick');
    if (p >= 1) { this.busy = null; g.roll.visible = false; this.finishTask(task); }
  }

  finishTask(task) {
    const g = this.game;
    this.stage++;
    this.sfx('sparkle');
    switch (task.id) {
      case 'main':
        g.fence.setGap(1);
        g.groundFx.uniforms.uFire.value.w = 0;
        g.setFurnaceStage(1); g.puff(0, 0.5, 0, 14, 2.2); this.sfx('thud');
        this.after(0.6, () => {
          g.setFurnaceStage(2); g.furnace1.scale.set(1, 1, 1);
          g.zoneWarmTarget[0] = 1; g.fence.set('main', { pillars: true });
          g.groundFx.uniforms.uGlow.value = 1; g.fireLight.intensity = 22;
          g.temp = -49; this.sfx('ignite');
        });
        break;
      case 'grove':
        g.closeZone('grove');
        g.pad.visible = true; g.pad.scale.setScalar(1);
        this.at.grove = g.time;
        break;
      case 'mill':
        g.closeZone('mill');
        this.at.mill = g.time;
        this.after(0.5, () => {
          g.cabin.visible = false; g.sawmill.visible = true; g.sawmill.scale.setScalar(1);
          g.puff(SITES.cabin.x, 1, SITES.cabin.z, 26, 3.2);
          this.income.wood = 110; this.sfx('build');
        });
        break;
      case 'mine':
        g.closeZone('mine');
        this.at.mine = g.time;
        this.after(0.5, () => {
          g.mineRuin.visible = false; g.mine.visible = true;
          g.puff(SITES.mine.x, 1, SITES.mine.z, 24, 3.2);
          this.income.coal = 240; this.sfx('build');
        });
        break;
      case 'upgrade':
        g.setFurnaceStage(4); g.furnace3.scale.set(1, 1, 1);
        g.temp = 14; g.hud.tempWarm = 1;
        g.fence.set('city', { state: 'closed' });
        g.zoneWarmTarget[4] = 1;
        g.city.visible = true;
        g.fireLight.distance = 60; g.fireLight.intensity = 62;
        this.cityT = g.time;
        this.sfx('fanfare');
        break;
      default:
    }
  }
}
