import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, TAU, clamp, deg } from './util.js';
import { C, PAL, makePine, makeCliff } from './models.js';

/**
 * Warm zones. Each one is a circle; the palisade runs along the outline of the
 * union of all closed zones, and the ground inside thaws from snow to dirt.
 */
export const ZONES = [
  { id: 'main', x: 0, z: 0, r: 9.0 },
  { id: 'grove', x: -6.4, z: -11.6, r: 5.3, dir: 1 },
  { id: 'mill', x: 6.22, z: -10.5, r: 9.21, dir: -1 },
  { id: 'mine', x: 7.45, z: 7.52, r: 10.04, dir: -1 },
  { id: 'city', x: 0.0, z: 1.3, r: 22.6 },
];

export const GAP = [deg(209), deg(228)];
const POST_SPACING = 0.29;

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = C(222, 232, 240);
  scene.fog = new THREE.Fog(C(214, 226, 240), 60, 190);

  const hemi = new THREE.HemisphereLight(C(236, 244, 255), C(150, 176, 214), 2.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(C(255, 240, 220), 1.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const fireLight = new THREE.PointLight(C(255, 150, 60), 0, 26, 1.3);
  fireLight.position.set(0, 3.2, 0);
  scene.add(fireLight);

  return { scene, hemi, sun, fireLight };
}

export function placeSun(sun, target, dist) {
  const half = clamp(dist * 0.62, 16, 70);
  const c = sun.shadow.camera;
  if (c.right !== half) {
    c.left = -half; c.right = half; c.top = half; c.bottom = -half;
    c.near = 1; c.far = 220;
    c.updateProjectionMatrix();
  }
  sun.target.position.set(target.x, 0, target.z);
  sun.position.set(target.x + 44, 84, target.z - 34);
  sun.target.updateMatrixWorld();
}

/* ---------- ground ---------- */

export function createGround(scene) {
  const uniforms = {
    uZones: { value: ZONES.map(() => new THREE.Vector4(0, 0, 1, 0)) },
    uFire: { value: new THREE.Vector4(0, 0, 3.4, 1) },
    uGlow: { value: 0 },
    uDirtNear: { value: C(216, 160, 128) },
    uDirtFar: { value: C(180, 157, 158) },
    uPatch: { value: C(200, 156, 146) },
  };
  const mat = new THREE.MeshLambertMaterial({ color: PAL.snow });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWp;
        uniform vec4 uZones[${ZONES.length}];
        uniform vec4 uFire;
        uniform float uGlow;
        uniform vec3 uDirtNear, uDirtFar, uPatch;
        float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 p = vWp.xz;
          float sd = 100.0;
          for (int i = 0; i < ${ZONES.length}; i++) {
            vec4 z = uZones[i];
            float d = distance(p, z.xy) - z.z + (1.0 - z.w) * (z.z + 3.0);
            sd = smin(sd, d, 3.5);
          }
          float n = noise(p * 0.9) * 0.5 + noise(p * 2.7) * 0.25;
          float warm = smoothstep(-0.25, -1.9, sd + (n - 0.35) * 0.7);
          float fd = distance(p, uFire.xy);
          float fpatch = uFire.w * smoothstep(uFire.z, uFire.z - 0.9, fd + (n - 0.35) * 0.3);
          float nearF = smoothstep(15.0, 2.0, length(p)) * uGlow;
          vec3 dirt = mix(uDirtFar, uDirtNear, nearF) * (0.95 + n * 0.1);
          vec3 col = diffuseColor.rgb * (0.985 + n * 0.03);
          col = mix(col, uPatch, fpatch * 0.92);
          col = mix(col, dirt, warm);
          diffuseColor.rgb = col;
        }`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  return { ground, uniforms };
}

/* ---------- palisade ---------- */

export class Fence {
  constructor(scene) {
    this.zones = ZONES.map((z) => ({ ...z, state: 'none', prog: 0, pillars: false, posts: [] }));
    this.gapProg = 0;
    this.dirty = true;
    const main = this.zones[0];
    let total = 0;
    for (const z of this.zones) {
      const n = Math.round((TAU * z.r) / POST_SPACING);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        z.posts.push({ a, x: z.x + Math.cos(a) * z.r, z: z.z + Math.sin(a) * z.r, i });
      }
      total += n;
      if (z.dir) {
        const dx = z.x - main.x, dz = z.z - main.z, d = Math.hypot(dx, dz);
        const base = Math.atan2(-dz, -dx);
        const half = Math.acos(clamp((d * d + z.r * z.r - main.r * main.r) / (2 * d * z.r), -1, 1));
        z.a0 = base + z.dir * half;
        z.span = TAU - 2 * half;
      }
    }
    const postGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.86, 6);
    postGeo.translate(0, 0.43, 0);
    const capGeo = new THREE.CylinderGeometry(0.125, 0.15, 0.04, 6);
    capGeo.translate(0, 0.875, 0);
    const pillarGeo = new THREE.CylinderGeometry(0.2, 0.2, 1.14, 6);
    pillarGeo.translate(0, 0.57, 0);
    const pcapGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.05, 6);
    pcapGeo.translate(0, 1.16, 0);
    const wood = new THREE.MeshLambertMaterial({ color: PAL.wood, flatShading: true });
    const top = new THREE.MeshLambertMaterial({ color: PAL.woodTop });
    const mk = (geo, mat, n) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.castShadow = true; m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    this.posts = mk(postGeo, wood, total);
    this.caps = mk(capGeo, top, total);
    this.caps.castShadow = false;
    this.pillars = mk(pillarGeo, wood, Math.ceil(total / 5) + 8);
    this.pcaps = mk(pcapGeo, top, Math.ceil(total / 5) + 8);
    this.pcaps.castShadow = false;
    const hide0 = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const im of [this.posts, this.caps, this.pillars, this.pcaps]) for (let i = 0; i < im.count; i++) im.setMatrixAt(i, hide0);
    this.rnd = mulberry32(99);
    this.jitter = new Float32Array(total).map(() => 0.94 + this.rnd() * 0.14);
  }

  zone(id) { return this.zones.find((z) => z.id === id); }

  set(id, props) { Object.assign(this.zone(id), props); this.dirty = true; }

  /** Start unrolling a lobe: the path stops where it runs into an already closed zone. */
  begin(id) {
    const z = this.zone(id);
    z.state = 'building';
    z.prog = 0;
    const full = z.spanFull || (z.spanFull = z.span);
    let span = full;
    for (let u = 0.15; u < full; u += 0.02) {
      const a = z.a0 + z.dir * u;
      const x = z.x + Math.cos(a) * z.r, zz = z.z + Math.sin(a) * z.r;
      if (this.zones.some((o) => o !== z && o.state === 'closed' && Math.hypot(x - o.x, zz - o.z) < o.r - 0.1)) { span = u; break; }
    }
    z.span = span;
    this.dirty = true;
  }

  setGap(p) { if (p !== this.gapProg) { this.gapProg = p; this.dirty = true; } }

  /** World position and travel heading of the unrolling head for a zone being built. */
  head(id, prog) {
    const z = this.zone(id);
    if (id === 'main') {
      const a = GAP[0] + (GAP[1] - GAP[0]) * prog;
      return { x: Math.cos(a) * z.r, z: Math.sin(a) * z.r, a, dir: 1 };
    }
    const a = z.a0 + z.dir * z.span * prog;
    return { x: z.x + Math.cos(a) * z.r, z: z.z + Math.sin(a) * z.r, a, dir: z.dir };
  }

  /**
   * Distance from a point to the nearest standing stretch of wall, or -1 when
   * the point is outside every closed zone. Used to keep the player on thawed ground.
   */
  clearance(x, zc) {
    let inside = false, best = 1e9;
    const closed = this.zones.filter((z) => z.state === 'closed');
    for (const z of closed) {
      const d = Math.hypot(x - z.x, zc - z.z);
      if (d < z.r) inside = true;
      if (d < 1e-6) continue;
      const bx = z.x + ((x - z.x) / d) * z.r, bz = z.z + ((zc - z.z) / d) * z.r;
      if (closed.some((o) => o !== z && Math.hypot(bx - o.x, bz - o.z) < o.r - 0.02)) continue;
      best = Math.min(best, Math.abs(d - z.r));
    }
    return inside ? best : -1;
  }

  inside(x, zc) {
    for (const z of this.zones) if (z.state === 'closed' && Math.hypot(x - z.x, zc - z.z) < z.r) return true;
    return false;
  }

  visible(z, p) {
    if (z.state === 'none') return false;
    for (const o of this.zones) {
      if (o === z || o.state !== 'closed') continue;
      if (Math.hypot(p.x - o.x, p.z - o.z) < o.r - 0.02) return false;
    }
    if (z.id === 'main') {
      let a = p.a;
      if (a >= GAP[0] && a <= GAP[1]) return (a - GAP[0]) / (GAP[1] - GAP[0]) <= this.gapProg;
      return true;
    }
    if (z.state === 'building') {
      let u = ((p.a - z.a0) * z.dir) % TAU;
      if (u < 0) u += TAU;
      return u <= z.span * z.prog;
    }
    return true;
  }

  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    let k = 0, pk = 0;
    for (const z of this.zones) {
      for (const p of z.posts) {
        const vis = this.visible(z, p);
        const pillar = vis && z.pillars && p.i % 5 === 0;
        if (vis && !pillar) {
          const s = this.jitter[k];
          m.makeScale(1, s, 1).setPosition(p.x, 0, p.z);
          this.posts.setMatrixAt(k, m); this.caps.setMatrixAt(k, m);
        } else {
          this.posts.setMatrixAt(k, hide); this.caps.setMatrixAt(k, hide);
        }
        if (p.i % 5 === 0) {
          if (pillar) { m.makeScale(1, 1, 1).setPosition(p.x, 0, p.z); this.pillars.setMatrixAt(pk, m); this.pcaps.setMatrixAt(pk, m); }
          else { this.pillars.setMatrixAt(pk, hide); this.pcaps.setMatrixAt(pk, hide); }
          pk++;
        }
        k++;
      }
    }
    for (const im of [this.posts, this.caps, this.pillars, this.pcaps]) im.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- vegetation and backdrop ---------- */

export function createForest(scene) {
  const rnd = mulberry32(2024);
  const trees = { grove: [], mill: [], inner: [], first: null, far: [] };
  const add = (x, z, seed, frozen, h = 1) => {
    const t = makePine(seed, frozen, h * 0.95);
    t.position.set(x, 0, z);
    scene.add(t);
    return t;
  };
  trees.first = add(-2.0, -4.7, 3, false, 0.82);
  for (const [x, z, s] of [[-6.5, 1.2, 5], [-3.1, 5.8, 6]]) trees.inner.push(add(x, z, s, true, 1.02));
  const groveSpots = [[-9.2, -11.6], [-7.9, -10.9], [-7.0, -12.4], [-6.3, -14.2], [-5.0, -13.0], [-8.6, -13.6], [-7.4, -15.0], [-5.4, -15.0]];
  groveSpots.forEach(([x, z], i) => trees.grove.push(add(x, z, 20 + i, true, 1.05)));
  const millSpots = [[9.2, -16.0], [11.2, -14.6], [12.2, -12.4], [10.0, -13.2], [9.0, -11.2], [11.4, -10.4], [8.0, -17.4], [3.4, -17.6], [12.6, -15.6]];
  millSpots.forEach(([x, z], i) => trees.mill.push(add(x, z, 40 + i, true, 1.05)));

  const keepOut = (x, z) => {
    for (const zn of ZONES.slice(0, 4)) if (Math.hypot(x - zn.x, z - zn.z) < zn.r + 2.2) return true;
    if (Math.hypot(x - 13.6, z - 10.8) < 6) return true;
    if (Math.hypot(x + 7, z + 21) < 7.5) return true;
    return false;
  };
  let n = 0;
  for (let i = 0; i < 900 && n < 300; i++) {
    const a = rnd() * TAU, r = 13 + Math.pow(rnd(), 0.75) * 120;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (keepOut(x, z)) continue;
    const density = r < 27 ? 0.1 : r < 46 ? 0.34 : 0.85;
    if (rnd() > density) continue;
    trees.far.push(add(x, z, 100 + i, true, 0.95 + rnd() * 0.3));
    n++;
  }
  // tree line behind the opening shot (camera looks west-north-west there)
  for (let i = 0; i < 46; i++) {
    const a = deg(150 + rnd() * 150), r = 26 + rnd() * 26;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (keepOut(x, z)) continue;
    trees.far.push(add(x, z, 700 + i, true, 1.0 + rnd() * 0.3));
  }

  const cliffs = new THREE.Group();
  const ring = [
    [165, 74, 34, 16], [182, 70, 30, 20], [198, 76, 36, 15], [214, 72, 30, 22], [230, 78, 36, 16], [246, 74, 32, 21],
    [262, 80, 38, 17], [278, 76, 34, 22], [294, 82, 36, 16], [310, 78, 34, 20], [326, 84, 36, 15], [342, 88, 30, 17],
  ];
  ring.forEach(([a, r, w, h], i) => {
    const c = makeCliff(i + 1, w, h, 14);
    c.position.set(Math.cos(deg(a)) * r, 0, Math.sin(deg(a)) * r);
    c.rotation.y = -deg(a) + Math.PI / 2;
    cliffs.add(c);
  });
  scene.add(cliffs);
  return trees;
}
