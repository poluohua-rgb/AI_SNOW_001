import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, clamp, lerp, lerpAngle, outBack, outCubic, prog, TAU, deg } from './util.js';
import {
  C, makeCharacter, poseCharacter, setFrozen, makeLogStack, makeLog, makeStump, makeCampfire, makeFurnace1,
  makeFurnaceBase, makeFurnace3, makeFenceRoll, makePad, makePallet, makeCabinSnowy, makeSawmill, makeMine,
  makeCart, makeHouse, makeEmoji, makeQuestionBang, makeHelp, makePlus100, makeUpgradeBubble, setTreeFrozen,
} from './models.js';
import { createScene, createGround, createForest, Fence, placeSun, ZONES } from './world.js';

const PEOPLE = [
  { x: -6.9, z: -9.5, zone: 'grove', outfit: 'red', s: 0.92 },
  { x: 2.2, z: -11.5, zone: 'mill', outfit: 'pink', s: 0.9 },
  { x: 5.7, z: -11.0, zone: 'mill', outfit: 'grey', s: 0.95 },
  { x: 8.7, z: -7.5, zone: 'mill', outfit: 'teal', s: 0.95 },
  { x: 10.45, z: 4.0, zone: 'mine', outfit: 'navy', s: 0.95 },
  { x: 8.0, z: 9.8, zone: 'mine', outfit: 'pink', s: 0.92 },
  { x: 5.1, z: 11.0, zone: 'mine', outfit: 'grey', s: 0.95 },
  { x: -2.6, z: 13.6, zone: null, outfit: 'teal', s: 0.95 },
  { x: 17.4, z: -1.4, zone: null, outfit: 'navy', s: 0.95 },
  { x: -14.2, z: -6.0, zone: null, outfit: 'grey', s: 0.95 },
];

export const SITES = {
  cabin: { x: 5.8, z: -13.9 },
  mine: { x: 14.4, z: 10.4 },
  pad: { x: -3.5, z: -6.0, rot: 0.38 },
};

class Particles {
  constructor(scene, max = 2600) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.p = [];
    for (let i = 0; i < max; i++) this.p.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, r: 1, g: 1, b: 1, a: 1, grav: 0 });
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 900 } },
      vertexShader: `attribute vec4 aCol; attribute float aSize; varying vec4 vCol; uniform float uScale;
        void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uScale / -mv.z; }`,
      fragmentShader: `varying vec4 vCol; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.35, d) * vCol.a; if (a < 0.01) discard; gl_FragColor = vec4(vCol.rgb, a); }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  emit(x, y, z, o) {
    const q = this.p[this.next];
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    q.life = q.max = o.life || 1;
    q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0;
    q.s0 = o.s0 || 0.5; q.s1 = o.s1 === undefined ? q.s0 : o.s1;
    q.r = o.r === undefined ? 1 : o.r; q.g = o.g === undefined ? 1 : o.g; q.b = o.b === undefined ? 1 : o.b;
    q.a = o.a === undefined ? 1 : o.a;
    q.grav = o.grav || 0;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const q = this.p[i];
      if (q.life <= 0) { this.col[i * 4 + 3] = 0; this.size[i] = 0; continue; }
      q.life -= dt;
      q.vy -= q.grav * dt;
      this.pos[i * 3] += q.vx * dt; this.pos[i * 3 + 1] += q.vy * dt; this.pos[i * 3 + 2] += q.vz * dt;
      const k = 1 - clamp(q.life / q.max);
      this.size[i] = lerp(q.s0, q.s1, k);
      this.col[i * 4] = q.r; this.col[i * 4 + 1] = q.g; this.col[i * 4 + 2] = q.b;
      this.col[i * 4 + 3] = q.a * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
}

export class Game {
  constructor(renderer) {
    this.renderer = renderer;
    this.time = 0;
    this.rnd = mulberry32(12345);
    const s = createScene();
    Object.assign(this, s);
    this.camera = new THREE.PerspectiveCamera(18, 720 / 900, 2, 900);
    this.cam = { tx: 0, tz: 0, dist: 100, pitch: deg(41.4), yaw: 0, fov: 18, ty: 0 };
    this.groundFx = createGround(this.scene);
    this.fence = new Fence(this.scene);
    this.trees = createForest(this.scene);
    this.particles = new Particles(this.scene);

    this.res = { wood: 0, coal: 0 };
    this.temp = -85;
    this.hud = { logo: 0, logoMix: 0, flash: 0, blur: 0, visible: 1, tempWarm: 0 };
    this.zoneWarm = ZONES.map(() => 0);
    this.furnaceStage = 0;

    this.buildStatics();
    this.buildPeople();
    this.buildPlayer();
    this.floaters = [];
    this.flying = [];
    this.bubbles = {};
    this.buildBubbles();

    this.fence.set('main', { state: 'closed' });
    this.zoneWarmTarget = ZONES.map(() => 0);
  }

  /* ----- construction ----- */

  buildStatics() {
    const sc = this.scene;
    this.campfire = makeCampfire(); this.campfire.scale.setScalar(0.72); sc.add(this.campfire);
    this.furnaceBase = makeFurnaceBase(false); this.furnaceBase.visible = false; sc.add(this.furnaceBase);
    this.furnace1 = makeFurnace1(); this.furnace1.visible = false; sc.add(this.furnace1);
    this.furnace2 = makeFurnaceBase(true); this.furnace2.visible = false; sc.add(this.furnace2);
    this.furnace3 = makeFurnace3(); this.furnace3.visible = false; sc.add(this.furnace3);

    this.stump = makeStump(); this.stump.scale.setScalar(0.76); this.stump.visible = false; sc.add(this.stump);
    this.roll = makeFenceRoll(); this.roll.visible = false; sc.add(this.roll);
    this.rollScale = 1.1;

    this.pad = makePad();
    this.pad.position.set(SITES.pad.x, 0, SITES.pad.z);
    this.pad.rotation.y = SITES.pad.rot;
    this.pad.visible = false;
    sc.add(this.pad);
    this.pallets = [makePallet(7), makePallet(7)];
    this.pallets[0].position.set(0.9, 0.02, -0.5); this.pallets[1].position.set(-0.3, 0.02, -0.6);
    for (const p of this.pallets) { p.userData.setLayers(0); this.pad.add(p); }

    this.cabin = makeCabinSnowy(); this.cabin.position.set(SITES.cabin.x, 0, SITES.cabin.z); sc.add(this.cabin);
    this.sawmill = makeSawmill(); this.sawmill.position.copy(this.cabin.position); this.sawmill.visible = false; sc.add(this.sawmill);
    this.mineRuin = makeMine(false); this.mineRuin.position.set(SITES.mine.x, 0, SITES.mine.z); this.mineRuin.rotation.y = 0.5; this.mineRuin.scale.setScalar(1.2); sc.add(this.mineRuin);
    this.mine = makeMine(true); this.mine.position.copy(this.mineRuin.position); this.mine.rotation.y = 0.5; this.mine.scale.setScalar(1.2); this.mine.visible = false; sc.add(this.mine);

    this.rails = [this.makeRail(1.1, -2.3, SITES.cabin.x - 0.4, SITES.cabin.z + 2.4), this.makeRail(2.3, 1.9, SITES.mine.x - 2.4, SITES.mine.z - 1.8)];
    this.cart = makeCart(); this.cart.visible = false; sc.add(this.cart);

    this.city = new THREE.Group();
    this.city.visible = false;
    const rnd = mulberry32(77);
    const spots = [];
    for (let ring = 0; ring < 2; ring++) {
      const n = ring ? 13 : 7, r = ring ? 17.5 : 9.5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + ring * 0.2 + (rnd() - 0.5) * 0.12;
        const x = 1 + Math.cos(a) * r, z = -1 + Math.sin(a) * r * 0.98;
        if (Math.hypot(x - SITES.cabin.x, z - SITES.cabin.z) < 5 || Math.hypot(x - SITES.mine.x, z - SITES.mine.z) < 5.5) continue;
        spots.push([x, z]);
      }
    }
    spots.forEach(([x, z], i) => {
      const h = makeHouse(i + 1);
      h.scale.setScalar(1.35);
      h.position.set(x, 0, z);
      h.userData.delay = rnd() * 0.35;
      this.city.add(h);
    });
    sc.add(this.city);
  }

  makeRail(x0, z0, x1, z1) {
    const g = new THREE.Group();
    const len = Math.hypot(x1 - x0, z1 - z0);
    const tieMat = new THREE.MeshLambertMaterial({ color: C(110, 74, 54) });
    const railMat = new THREE.MeshLambertMaterial({ color: C(60, 56, 62) });
    const n = Math.floor(len / 0.5);
    const ties = [];
    for (let i = 0; i < n; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.2), tieMat);
      t.position.set(0, 0.05, (i + 0.5) * 0.5);
      t.receiveShadow = true;
      g.add(t); ties.push(t);
    }
    const rails = [];
    for (const sx of [-0.36, 0.36]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 1), railMat);
      r.position.set(sx, 0.11, 0);
      g.add(r); rails.push(r);
    }
    g.position.set(x0, 0, z0);
    g.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    g.visible = false;
    g.userData = { len, ties, rails, from: [x0, z0], to: [x1, z1], prog: -1 };
    this.scene.add(g);
    return g;
  }

  setRail(i, p) {
    const r = this.rails[i], u = r.userData;
    if (u.prog === p) return;
    u.prog = p;
    r.visible = p > 0;
    const L = u.len * p;
    u.ties.forEach((t, k) => { t.visible = (k + 0.5) * 0.5 <= L; });
    for (const rr of u.rails) { rr.scale.z = Math.max(0.001, L); rr.position.z = L / 2; }
  }

  buildPeople() {
    this.people = PEOPLE.map((d, i) => {
      const ch = makeCharacter(d.outfit, d.s * 0.8);
      ch.position.set(d.x, 0, d.z);
      ch.rotation.y = Math.atan2(-d.x, -d.z) + (i % 3 - 1) * 0.4;
      setFrozen(ch, 1);
      poseCharacter(ch, 'frozen', i);
      this.scene.add(ch);
      const icon = makeEmoji('cold', 0.8);
      icon.visible = false;
      this.scene.add(icon);
      const grin = makeEmoji('grin', 0.8);
      grin.visible = false;
      this.scene.add(grin);
      const stack = makeLogStack(8);
      ch.userData.parts.stackAnchor.add(stack);
      return { ...d, ch, icon, grin, stack, state: 'frozen', thaw: 0, home: { x: d.x, z: d.z }, anim: 'frozen', heading: ch.rotation.y, i, grinT: -1 };
    });
  }

  buildPlayer() {
    const ch = makeCharacter('player', 0.84);
    this.scene.add(ch);
    const stack = makeLogStack(13);
    ch.userData.parts.stackAnchor.add(stack);
    this.player = { ch, stack, x: -8.1, z: -2.2, heading: 0, anim: 'idle', carry: 0, frozen: 0, speed: 0, tilt: 0 };
  }

  buildBubbles() {
    const b = this.bubbles;
    b.qb = makeQuestionBang(); b.help = makeHelp(); b.upgrade = makeUpgradeBubble();
    b.scream = makeEmoji('scream', 1.1); b.cold = makeEmoji('cold', 1.1); b.grin = makeEmoji('grin', 1.1);
    for (const k in b) { b[k].visible = false; b[k].userData.base = b[k].scale.clone(); this.scene.add(b[k]); }
  }

  /** Show a pop-up sprite at a world position with a pop-in scale k (0..1) and opacity. */
  bubble(name, x, y, z, k, opacity = 1) {
    const s = this.bubbles[name];
    s.visible = k > 0.001 && opacity > 0.001;
    if (!s.visible) return;
    s.position.set(x, y, z);
    s.scale.copy(s.userData.base).multiplyScalar(k);
    s.material.opacity = opacity;
  }

  /* ----- actions shared by the scripted replay and player control ----- */

  floater(x, y, z) {
    let f = this.floaters.find((q) => q.life <= 0);
    if (!f) {
      if (this.floaters.length > 40) return;
      f = { obj: makePlus100(), life: 0 };
      this.scene.add(f.obj);
      this.floaters.push(f);
    }
    f.life = 0.95; f.x = x; f.y = y; f.z = z;
    f.obj.visible = true;
  }

  flyLog(from, to, dur = 0.34, arc = 2.2) {
    let f = this.flying.find((q) => q.t >= q.dur);
    if (!f) {
      if (this.flying.length > 30) return;
      f = { obj: makeLog(), t: 1, dur: 1 };
      this.scene.add(f.obj);
      this.flying.push(f);
    }
    Object.assign(f, { t: 0, dur, arc, from: from.clone(), to: to.clone() });
    f.obj.visible = true;
  }

  puff(x, y, z, n = 10, spread = 1, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * TAU, v = (0.4 + this.rnd()) * spread;
      this.particles.emit(x + Math.cos(a) * spread * 0.4, y + this.rnd() * 0.5, z + Math.sin(a) * spread * 0.4, {
        life: 0.5 + this.rnd() * 0.5, vx: Math.cos(a) * v, vy: 0.6 + this.rnd() * 1.4, vz: Math.sin(a) * v,
        s0: 0.5, s1: 1.4 + this.rnd(), a: 0.75, ...o,
      });
    }
  }

  setFurnaceStage(n) {
    this.furnaceStage = n;
    this.campfire.visible = n === 0;
    this.furnaceBase.visible = n === 1;
    this.furnace1.visible = n === 2;
    this.furnace2.visible = n === 3;
    this.furnace3.visible = n === 4;
  }

  thawPerson(p) {
    if (p.state !== 'frozen') return;
    p.state = 'thawing';
    p.grinT = this.time;
    this.puff(p.x, 0.8, p.z, 8, 0.8, { r: 0.8, g: 0.95, b: 1 });
  }

  closeZone(id) {
    const z = this.fence.zone(id);
    z.state = 'closed'; z.pillars = true; z.prog = 1;
    this.fence.dirty = true;
    this.zoneWarmTarget[ZONES.findIndex((q) => q.id === id)] = 1;
    for (const p of this.people) if (p.zone === id) this.thawPerson(p);
  }

  /* ----- per-frame ----- */

  /** Advance visuals by dt; the caller has already moved this.time forward. */
  step(dt) {
    const t = this.time;

    // zone warmth eases toward its target; trees inside thaw along with it
    for (let i = 0; i < ZONES.length; i++) {
      const tgt = this.zoneWarmTarget[i];
      this.zoneWarm[i] += clamp(tgt - this.zoneWarm[i], -dt * 2.2, dt * 2.2);
      const z = ZONES[i];
      this.groundFx.uniforms.uZones.value[i].set(z.x, z.z, z.r, this.zoneWarm[i]);
    }
    for (const tr of this.trees.inner) setTreeFrozen(tr, 1 - this.zoneWarm[0]);
    for (const tr of this.trees.grove) setTreeFrozen(tr, 1 - this.zoneWarm[1]);
    for (const tr of this.trees.mill) setTreeFrozen(tr, 1 - this.zoneWarm[2]);

    // player
    const pl = this.player;
    pl.ch.position.set(pl.x, 0, pl.z);
    pl.ch.rotation.y = pl.heading;
    poseCharacter(pl.ch, pl.anim, t);
    setFrozen(pl.ch, Math.round(pl.frozen * 20) / 20);
    pl.stack.userData.setCount(pl.carry);
    pl.stack.rotation.x = lerp(pl.stack.rotation.x, -pl.tilt, 0.25);

    // people
    for (const p of this.people) {
      if (p.state === 'thawing') {
        p.thaw = Math.min(1, p.thaw + dt * 2.4);
        setFrozen(p.ch, Math.round((1 - p.thaw) * 20) / 20);
        if (p.thaw >= 1) { p.state = 'worker'; p.anim = 'idle'; }
      }
      p.ch.position.set(p.x, 0, p.z);
      p.ch.rotation.y = p.heading;
      poseCharacter(p.ch, p.state === 'frozen' ? 'frozen' : p.anim, t + p.i * 1.7);
      p.icon.visible = p.state === 'frozen' && this.showColdIcons && !this.fence.inside(p.x, p.z);
      if (p.icon.visible) p.icon.position.set(p.x, 2.25 + Math.sin(t * 5 + p.i) * 0.04, p.z);
      const gk = p.grinT >= 0 ? t - p.grinT : -1;
      p.grin.visible = gk >= 0.1 && gk < 1.25;
      if (p.grin.visible) {
        p.grin.position.set(p.x, 2.2, p.z);
        const s = 0.8 * outBack(prog(gk, 0.1, 0.35));
        p.grin.scale.set(s, s * 1.09, 1);
        p.grin.material.opacity = 1 - prog(gk, 1.0, 1.25);
      }
    }

    // floaters and flying logs
    for (const f of this.floaters) {
      if (f.life <= 0) { f.obj.visible = false; continue; }
      f.life -= dt;
      const k = 1 - f.life / 0.95;
      f.obj.position.set(f.x, f.y + k * 1.3, f.z);
      const sp = f.obj.userData.sprite;
      sp.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const s = 1.15 * (k < 0.15 ? outBack(k / 0.15) : 1);
      sp.scale.set(s, s * (96 / 256), 1);
    }
    for (const f of this.flying) {
      if (f.t >= f.dur) { f.obj.visible = false; continue; }
      f.t += dt;
      const k = clamp(f.t / f.dur);
      f.obj.position.lerpVectors(f.from, f.to, k);
      f.obj.position.y += Math.sin(k * Math.PI) * f.arc;
      f.obj.rotation.set(k * 5, k * 3, 0);
    }

    // fire
    this.campfire.userData.flame.userData.animate(t);
    this.furnace1.userData.flame.userData.animate(t);
    if (this.sawmill.visible && Math.floor(t * 12) !== Math.floor((t - dt) * 12)) {
      this.particles.emit(SITES.cabin.x + 1.7, 3.3, SITES.cabin.z - 0.5, { life: 1.8, vx: 0.25, vy: 2.0, vz: -0.2, s0: 0.6, s1: 2.2, r: 0.3, g: 0.3, b: 0.34, a: 0.55 });
    }
    if (this.mine.visible) this.mine.userData.wheel.rotation.x = t * 3;

    this.particles.update(dt);
    this.fence.update();
  }

  applyCamera() {
    const c = this.cam, cam = this.camera;
    if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
    const cp = Math.cos(c.pitch);
    cam.position.set(c.tx + Math.sin(c.yaw) * cp * c.dist, c.ty + Math.sin(c.pitch) * c.dist, c.tz + Math.cos(c.yaw) * cp * c.dist);
    cam.lookAt(c.tx, c.ty, c.tz);
    placeSun(this.sun, { x: c.tx, z: c.tz }, c.dist);
  }

  render() {
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);
  }
}
