import * as THREE from '../vendor/three.module.min.js';
import { mulberry32, TAU, clamp, deg } from './util.js';
import { C, PAL, makePine, makeCliff } from './models.js';

/**
 * Warm zones. The first ring and the final city ring are circles; the three
 * lobes added in between are free curves traced from the reference (fence base
 * points, in world units with the furnace at the origin). Each lobe path runs
 * in the direction the fence is unrolled, starting and ending just inside ground
 * that is already enclosed. `close` lists extra points that close the polygon
 * through enclosed ground for inside tests.
 */
export const ZONES = [
  { id: 'main', x: 0, z: 0, r: 9.0 },
  {
    id: 'grove',
    pts: [[-6.3, -5.6], [-6.9, -6.2], [-7.8, -7.4], [-8.8, -8.5], [-9.6, -9.3], [-10.5, -10.2], [-11.3, -11.1], [-12.0, -12.0],
      [-12.4, -13.2], [-12.7, -14.4], [-12.7, -15.5], [-12.5, -16.5], [-11.8, -17.3], [-10.7, -17.7], [-9.6, -17.9], [-8.4, -17.9],
      [-7.1, -17.7], [-5.8, -17.3], [-4.7, -16.7], [-3.7, -15.8], [-3.0, -14.7], [-2.4, -13.5], [-2.1, -12.6], [-1.9, -11.5],
      [-1.8, -10.4], [-1.8, -9.3], [-1.8, -8.6]],
    close: [],
  },
  {
    id: 'mill',
    pts: [[8.2, 0.0], [8.9, -0.5], [9.6, -1.1], [10.4, -1.9], [11.2, -2.9], [12.1, -3.6], [13.0, -4.5], [13.8, -5.4], [14.5, -6.4],
      [15.2, -7.6], [15.5, -9.1], [15.6, -10.9], [15.5, -12.8], [15.1, -14.9], [14.3, -16.5], [13.1, -17.6], [11.5, -18.6],
      [9.8, -19.3], [8.2, -19.7], [6.5, -19.8], [4.7, -19.7], [3.0, -19.4], [2.2, -19.1], [1.3, -18.7], [0.5, -18.1], [-0.4, -17.4],
      [-1.2, -16.5], [-1.9, -14.9], [-2.4, -13.3], [-3.0, -13.0]],
    close: [[-2.8, -11.0], [-2.6, -8.0]],
  },
  {
    id: 'mine',
    pts: [[-3.2, 7.2], [-3.7, 7.8], [-3.3, 8.7], [-2.7, 9.8], [-2.0, 10.9], [-1.3, 11.7], [-0.5, 12.5], [0.3, 13.2], [1.1, 13.9],
      [2.0, 14.6], [2.8, 15.2], [3.6, 15.8], [4.4, 16.3], [5.3, 16.8], [6.2, 17.1], [7.2, 17.3], [8.2, 17.4], [9.2, 17.3],
      [10.4, 17.2], [11.6, 17.0], [12.8, 16.6], [14.0, 16.1], [15.3, 15.3], [16.4, 14.3], [17.4, 13.0], [18.1, 11.4], [18.5, 9.6],
      [18.6, 7.8], [18.4, 6.2], [17.9, 4.8], [17.0, 3.5], [15.9, 2.3], [14.6, 1.2], [13.2, 0.2], [11.9, -0.6], [10.9, -1.3],
      [10.4, -1.7], [9.9, -2.2]],
    close: [[8.0, -1.5]],
  },
  { id: 'city', x: 0.0, z: 1.3, r: 22.6 },
];

export const GAP = [deg(200), deg(217)];
const POST_SPACING = 0.19;
const PILLAR_EVERY = 9;

/** Catmull-Rom through the control points, then resampled at even arc-length steps. */
function samplePath(pts, step) {
  const dense = [];
  const P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < 10; k++) {
      const t = k / 10, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(pts[pts.length - 1]);
  const out = [];
  let s = 0, next = 0;
  for (let i = 1; i < dense.length; i++) {
    const a = dense[i - 1], b = dense[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= s + d) {
      const k = d > 0 ? (next - s) / d : 0;
      out.push({ x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, s: next, i: out.length });
      next += step;
    }
    s += d;
  }
  return out;
}

function inPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/** Signed distance to a closed polygon: negative inside. */
function polySd(poly, x, z) {
  let best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    const ex = b[0] - a[0], ez = b[1] - a[1], k = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1));
    best = Math.min(best, Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k));
  }
  return inPoly(poly, x, z) ? -best : best;
}

/* The traces put the first ring's centre at (-0.1, -0.5); the ring is centred on the fire, so they are moved by that much. */
const TRACE_OFFSET = [0.1, 0.5];
for (const z of ZONES) {
  if (!z.pts) continue;
  for (const p of z.pts.concat(z.close)) { p[0] += TRACE_OFFSET[0]; p[1] += TRACE_OFFSET[1]; }
  z.path = samplePath(z.pts, POST_SPACING);
  z.poly = z.path.filter((p) => p.i % 2 === 0).map((p) => [p.x, p.z]).concat(z.close);
  let sx = 0, sz = 0;
  for (const p of z.poly) { sx += p[0]; sz += p[1]; }
  z.x = sx / z.poly.length; z.z = sz / z.poly.length;
  z.r = 0;
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) z.r = Math.max(z.r, -polySd(z.poly, z.x + i, z.z + j));
}

/** Signed distance from a point to a zone outline (negative inside). */
export function zoneSd(z, x, zc) {
  return z.poly ? polySd(z.poly, x, zc) : Math.hypot(x - z.x, zc - z.z) - z.r;
}

const SDF = { n: 160, min: -30, size: 60 };
function lobeSdfTexture() {
  const { n, min, size } = SDF, lobes = ZONES.filter((z) => z.poly);
  const data = new Uint16Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = min + ((i + 0.5) / n) * size, zc = min + ((j + 0.5) / n) * size, o = (j * n + i) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = THREE.DataUtils.toHalfFloat(clamp(polySd(lobes[k].poly, x, zc), -40, 40));
      data[o + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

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
    uSdf: { value: lobeSdfTexture() },
    uSdfBox: { value: new THREE.Vector2(SDF.min, SDF.size) },
    uFire: { value: new THREE.Vector4(0, 0, 3.4, 1) },
    uGlow: { value: 0 },
    uDirtNear: { value: C(216, 160, 128) },
    uDirtFar: { value: C(178, 146, 130) },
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
        uniform sampler2D uSdf;
        uniform vec2 uSdfBox;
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
          vec3 lobes = texture2D(uSdf, (p - uSdfBox.x) / uSdfBox.y).rgb;
          for (int i = 0; i < ${ZONES.length}; i++) {
            vec4 z = uZones[i];
            float d = distance(p, z.xy) - z.z;
            if (i == 1) d = lobes.r; else if (i == 2) d = lobes.g; else if (i == 3) d = lobes.b;
            d += (1.0 - z.w) * (z.z + 3.0);
            sd = smin(sd, d, i == 0 || i == 4 ? 3.5 : 1.2);
          }
          float n = noise(p * 0.9) * 0.5 + noise(p * 2.7) * 0.25;
          float warm = smoothstep(-0.1, -1.3, sd + (n - 0.35) * 0.7);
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
    this.zones = ZONES.map((z) => ({ ...z, state: 'none', prog: 0, pillars: z.id !== 'main', posts: [], s0: 0, s1: 0 }));
    this.gapProg = 0;
    this.dirty = true;
    this.wall = [];
    let total = 0;
    for (const z of this.zones) {
      if (z.path) z.posts = z.path;
      else {
        const n = Math.round((TAU * z.r) / POST_SPACING);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU;
          z.posts.push({ a, x: z.x + Math.cos(a) * z.r, z: z.z + Math.sin(a) * z.r, i });
        }
      }
      total += z.posts.length;
    }
    const postGeo = new THREE.CylinderGeometry(0.105, 0.105, 1.42, 6);
    postGeo.translate(0, 0.71, 0);
    const capGeo = new THREE.CylinderGeometry(0.09, 0.105, 0.04, 6);
    capGeo.translate(0, 1.435, 0);
    const pillarGeo = new THREE.CylinderGeometry(0.15, 0.15, 1.72, 6);
    pillarGeo.translate(0, 0.86, 0);
    const pcapGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.05, 6);
    pcapGeo.translate(0, 1.74, 0);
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
    this.pillars = mk(pillarGeo, wood, Math.ceil(total / PILLAR_EVERY) + 8);
    this.pcaps = mk(pcapGeo, top, Math.ceil(total / PILLAR_EVERY) + 8);
    this.pcaps.castShadow = false;
    const hide0 = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const im of [this.posts, this.caps, this.pillars, this.pcaps]) for (let i = 0; i < im.count; i++) im.setMatrixAt(i, hide0);
    this.rnd = mulberry32(99);
    this.jitter = new Float32Array(total).map(() => 0.95 + this.rnd() * 0.1);
  }

  zone(id) { return this.zones.find((z) => z.id === id); }

  set(id, props) { Object.assign(this.zone(id), props); this.dirty = true; }

  contains(z, x, zc) { return z.poly ? inPoly(z.poly, x, zc) : Math.hypot(x - z.x, zc - z.z) < z.r - 0.02; }

  enclosed(z, x, zc) {
    for (const o of this.zones) if (o !== z && o.state === 'closed' && this.contains(o, x, zc)) return true;
    return false;
  }

  /** The stretch of a lobe path that lies outside ground already enclosed: [s0, s1] in arc length. */
  range(z) {
    const key = this.zones.map((o) => (o.state === 'closed' ? o.id : '')).join(',');
    if (z.rangeKey === key) return z.rangeVal;
    let s0 = -1, s1 = -1;
    for (const p of z.posts) {
      const out = !this.enclosed(z, p.x, p.z);
      if (s0 < 0) { if (out) s0 = p.s; } else if (!out) { s1 = p.s - POST_SPACING; break; }
    }
    if (s0 < 0) s0 = 0;
    if (s1 < 0) s1 = z.posts[z.posts.length - 1].s;
    z.rangeKey = key; z.rangeVal = [s0, s1];
    return z.rangeVal;
  }

  /** Start unrolling a lobe: the fence runs from where the path leaves enclosed ground to where it re-enters it. */
  begin(id) {
    const z = this.zone(id);
    [z.s0, z.s1] = this.range(z);
    z.state = 'building';
    z.prog = 0;
    this.dirty = true;
  }

  setGap(p) { if (p !== this.gapProg) { this.gapProg = p; this.dirty = true; } }

  /** Length of fence a push lays for this zone. */
  len(id) {
    const z = this.zone(id);
    if (id === 'main') return (GAP[1] - GAP[0]) * z.r;
    const [s0, s1] = z.state === 'none' ? this.range(z) : [z.s0, z.s1];
    return s1 - s0;
  }

  /** World position of the unrolling head for a zone; `a` is the roll's spin angle. */
  head(id, prog) {
    const z = this.zone(id);
    if (id === 'main') {
      const a = GAP[0] + (GAP[1] - GAP[0]) * prog;
      return { x: z.x + Math.cos(a) * z.r, z: z.z + Math.sin(a) * z.r, a };
    }
    const [s0, s1] = z.state === 'none' ? this.range(z) : [z.s0, z.s1];
    const s = s0 + (s1 - s0) * clamp(prog), f = s / POST_SPACING;
    const i = Math.min(z.posts.length - 2, Math.floor(f)), k = f - i;
    const a = z.posts[i], b = z.posts[i + 1];
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, a: s / 0.55 };
  }

  /**
   * Distance from a point to the nearest standing stretch of wall, or -1 when
   * the point is outside every closed zone. Used to keep the player on thawed ground.
   */
  clearance(x, zc) {
    if (!this.inside(x, zc)) return -1;
    if (this.dirty) this.update();
    let best = 1e9;
    for (const w of this.wall) {
      const d = (x - w.x) * (x - w.x) + (zc - w.z) * (zc - w.z);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  inside(x, zc) {
    for (const z of this.zones) if (z.state === 'closed' && this.contains(z, x, zc)) return true;
    return false;
  }

  visible(z, p) {
    if (z.state === 'none') return false;
    if (this.enclosed(z, p.x, p.z)) return false;
    if (z.id === 'main') {
      if (p.a >= GAP[0] && p.a <= GAP[1]) return (p.a - GAP[0]) / (GAP[1] - GAP[0]) <= this.gapProg;
      return true;
    }
    if (z.state === 'building') return p.s >= z.s0 - 1e-6 && p.s <= z.s0 + (z.s1 - z.s0) * z.prog;
    return true;
  }

  update() {
    if (!this.dirty) return;
    this.dirty = false;
    this.wall.length = 0;
    const m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    let k = 0, pk = 0;
    for (const z of this.zones) {
      for (const p of z.posts) {
        const vis = this.visible(z, p);
        const pillar = vis && z.pillars && p.i % PILLAR_EVERY === 0;
        if (vis && z.state === 'closed') this.wall.push(p);
        if (vis && !pillar) {
          const s = this.jitter[k];
          m.makeScale(1, s, 1).setPosition(p.x, 0, p.z);
          this.posts.setMatrixAt(k, m); this.caps.setMatrixAt(k, m);
        } else {
          this.posts.setMatrixAt(k, hide); this.caps.setMatrixAt(k, hide);
        }
        if (p.i % PILLAR_EVERY === 0) {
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
  const groveSpots = [[-10.9, -11.9], [-8.9, -11.2], [-7.6, -13.6], [-6.9, -15.4], [-5.5, -13.5], [-9.5, -13.1], [-8.9, -15.7], [-10.3, -14.9]];
  groveSpots.forEach(([x, z], i) => trees.grove.push(add(x, z, 20 + i, true, 1.05)));
  const millSpots = [[14.2, -8.8], [14.6, -10.9], [14.3, -13.1], [13.5, -15.3], [9.0, -11.2], [11.4, -10.4], [12.4, -12.2], [11.6, -16.4], [12.2, -14.3]];
  millSpots.forEach(([x, z], i) => trees.mill.push(add(x, z, 40 + i, true, 1.05)));

  const keepOut = (x, z) => {
    for (const zn of ZONES.slice(0, 4)) if (zoneSd(zn, x, z) < 2.2) return true;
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
