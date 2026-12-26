/** A downburst (after Oseguera and Bowles, 1988) and an airliner flying through it. Metres and seconds. */
const ZT = 600, EP = 30;
const shape = (z: number) => Math.exp(-z / ZT) - Math.exp(-z / EP), PEAK = 0.319 * shape((EP * ZT) / (ZT - EP) * Math.log(ZT / EP));
export class Burst { k: number; constructor(public x: number, public R: number, public peak: number) { this.k = peak / (PEAK * R * 2) * 1; }
  /** Wind along x, up, and across, at a point. */
  at(x: number, z: number, y = 0): [number, number, number] { const dx = x - this.x, r = Math.max(1, Math.hypot(dx, y)), q = (r / this.R) ** 2, out = ((this.k * this.R * this.R) / r) * (1 - Math.exp(-q)) * shape(Math.max(0, z)), w = -this.k * 2 * Math.exp(-q) * (EP * (Math.exp(-Math.max(0, z) / EP) - 1) - ZT * (Math.exp(-Math.max(0, z) / ZT) - 1)); return [(out * dx) / r, w, (out * y) / r]; } }
export type Plan = 'land' | 'late' | 'early';
export interface Craft { x: number; z: number; v: number; g: number; thrust: number; pitch: number; mode: 'path' | 'escape'; t: number; end: '' | 'crash' | 'down' | 'away'; low: number; slow: number; log: { x: number; z: number; ias: number }[]; seen: number }
export const VREF = 72, START = -6200;
export const craft = (): Craft => ({ x: START, z: 60 - START * 0.0524 - 60 + 15, v: VREF + 3, g: -0.0524, thrust: 0.1, pitch: 0.05, mode: 'path', t: 0, end: '', low: 1e9, slow: 1e9, log: [], seen: 1e9 });
/** Runway threshold at x = 0. */
export function step(c: Craft, b: Burst, plan: Plan, react: number, dt: number) { if (c.end) return; const G = 9.81, [ux, uz] = b.at(c.x, c.z), vx = c.v * Math.cos(c.g) + ux, vz = c.v * Math.sin(c.g) + uz, h = 0.2, [nx, nz] = b.at(c.x + vx * h, c.z + vz * h), ax = (nx - ux) / h, az = (nz - uz) / h; c.t += dt;
  const early = plan === 'early' && c.mode === 'path' && b.x - c.x < b.R * 1.2 + 1500 && b.peak > 9, felt = c.v < VREF - 7; if (felt && c.seen > c.t) c.seen = c.t; if (c.mode === 'path' && (early || (plan !== 'land' && c.seen + react < c.t))) c.mode = 'escape';
  let cl: number; const clmax = 2.5, q = (c.v / VREF) ** 2, need = 1.55; // lift for level flight at the reference speed
  let ask: number; if (c.mode === 'escape') { ask = 0.62; const want = 0.26; c.pitch += Math.max(-0.05 * dt, Math.min(0.05 * dt, want - c.pitch)); } else { const on = 15 - c.x * 0.0524, err = on - c.z, want = Math.max(-0.02, Math.min(0.17, 0.045 + err * 0.004 + (on > c.z ? 0.002 : 0) - (vz + vx * 0.0524) * 0.006)); c.pitch += Math.max(-0.06 * dt, Math.min(0.06 * dt, want - c.pitch)); ask = Math.max(0.03, Math.min(0.19, 0.115 + (VREF + 3 - c.v) * 0.016)); }
  c.thrust += Math.max(-0.05 * dt, Math.min((c.thrust < 0.12 ? 0.018 : 0.045) * dt, (c.mode === 'escape' ? 0.36 : Math.min(0.19, ask)) - c.thrust)); const alpha = c.pitch - c.g; cl = Math.min(clmax, need + (alpha - 0.0974) * 5.2); if (alpha > 0.28) cl = Math.max(1.2, clmax - (alpha - 0.28) * 6);
  const lift = (cl / need) * q, drag = (0.115 * q * (0.55 + 0.45 * (cl / need) ** 2)); c.v += (G * (c.thrust - drag - Math.sin(c.g)) - ax * Math.cos(c.g) - az * Math.sin(c.g)) * dt; c.g += ((G * (lift - Math.cos(c.g)) + ax * Math.sin(c.g) - az * Math.cos(c.g)) / Math.max(20, c.v)) * dt; c.x += vx * dt; c.z += vz * dt; c.slow = Math.min(c.slow, c.v); if (c.x < -150 || c.mode === 'escape') c.low = Math.min(c.low, c.z); if (!c.log.length || c.x - c.log[c.log.length - 1].x > 40) c.log.push({ x: c.x, z: c.z, ias: c.v });
  if (c.z <= 0) c.end = c.x > -60 && -vz < 4.6 ? 'down' : 'crash'; if (c.x > 3500 || c.z > 700) c.end = 'away'; }
export function run(b: Burst, plan: Plan, react: number) { const c = craft(); for (let i = 0; i < 20000 && !c.end; i++) step(c, b, plan, react, 0.01); return c; }
