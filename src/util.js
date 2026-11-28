export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const outCubic = (k) => { k = clamp(k); return 1 - Math.pow(1 - k, 3); };
export const inCubic = (k) => { k = clamp(k); return k * k * k; };
export const inOut = (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
export const outBack = (k) => {
  k = clamp(k);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
};
export const outElastic = (k) => {
  k = clamp(k);
  if (k === 0 || k === 1) return k;
  return Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
};
export const prog = (t, a, b) => clamp((t - a) / (b - a));

export function lerpAngle(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/**
 * Sample a keyframe track. keys: [[t, v, ease?], ...] sorted by t, where v is a
 * number or an array of numbers. The ease on a key shapes the segment that ends at it.
 */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 1;
  while (keys[i][0] < t) i++;
  const a = keys[i - 1], b = keys[i];
  let k = (t - a[0]) / (b[0] - a[0]);
  const e = b[2];
  if (e === 'step') k = 0;
  else if (e === 'lin') { /* linear */ }
  else if (e === 'out') k = outCubic(k);
  else if (e === 'in') k = inCubic(k);
  else k = smooth(k);
  if (Array.isArray(a[1])) return a[1].map((v, j) => lerp(v, b[1][j], k));
  return lerp(a[1], b[1], k);
}

/** Piecewise-linear track, used for counters read off the reference. */
export function linTrack(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 1;
  while (keys[i][0] < t) i++;
  const a = keys[i - 1], b = keys[i];
  return lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0]));
}

export const TAU = Math.PI * 2;
export const deg = (d) => (d * Math.PI) / 180;
