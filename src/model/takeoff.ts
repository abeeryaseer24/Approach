/** Go or stop: an airliner that loses an engine on the runway. SI units inside, knots outside. */
export interface Plan { tonnes: number; hot: number; wet: boolean; runway: number; head: number }
const KT = 0.5144, G = 9.81, S = 125, FULL = 2 * 107000;
export const speeds = (p: Plan) => { const vs = Math.sqrt((2 * p.tonnes * 1000 * G) / (rho(p) * S * 2.05)), vr = vs * 1.08; return { vr: vr / KT, v2: (vs * 1.17) / KT }; };
export const rho = (p: Plan) => 1.225 * (288 / (273 + p.hot));
const thrust = (p: Plan, v: number, engines: number) => (engines / 2) * FULL * (p.hot > 30 ? 1 - (p.hot - 30) * 0.011 : 1) * (1 - 0.0024 * v);
export interface Now { x: number; v: number; h: number; t: number; mode: 'run' | 'dead' | 'go' | 'stop' | 'air' | 'halt'; g: number }
export const start = (): Now => ({ x: 0, v: 0, h: 0, t: 0, mode: 'run', g: 0 });
/** One small step. The engine fails at `fail` knots, and the crew acts `react` seconds later. */
export function step(n: Now, p: Plan, o: { fail: number; stop: boolean; react: number }, dt: number, mem: { at: number }) { if (n.mode === 'halt') return; const m = p.tonnes * 1000, air = n.v + p.head * KT, q = 0.5 * rho(p) * air * air * S, { vr } = speeds(p); n.t += dt; if (n.mode === 'run' && air / KT >= o.fail) { n.mode = 'dead'; mem.at = n.t; } if (n.mode === 'dead' && n.t - mem.at > o.react) n.mode = o.stop ? 'stop' : 'go';
  if (n.mode === 'stop') { const mu = p.wet ? 0.2 : 0.37, a = -(q * 0.11 + mu * (m * G - q * 0.12)) / m; n.v = Math.max(0, n.v + a * dt); if (!n.v) n.mode = 'halt'; } else { const e = n.mode === 'run' ? 2 : 1, up = n.mode === 'air' || ((n.mode === 'go' || n.mode === 'run') && air / KT >= vr); const T = thrust(p, n.v, e), D = up ? q * 0.036 + 0.052 * (((m * G) / Math.max(1, q)) ** 2) * q + (e === 1 ? q * 0.006 : 0) : q * 0.038 + 0.018 * Math.max(0, m * G - q * 0.5); if (up) { n.mode = n.mode === 'run' ? 'run' : 'air'; const g = Math.max(-0.02, Math.min(0.16, (T - D) / (m * G))); n.g += Math.max(-0.03 * dt, Math.min(0.03 * dt, g - n.g)); n.h += n.v * n.g * dt; n.v += ((T - D) / m - G * n.g) * dt; } else n.v = Math.max(0, n.v + ((T - D) / m) * dt); } n.x += n.v * dt; if (n.h < 0) n.h = 0; }
/** Metres needed to stop, or to be 35 feet up, when the engine fails at each speed. */
export function need(p: Plan, fail: number, stop: boolean, react = 1.5) { const n = start(), mem = { at: 0 }; for (let i = 0; i < 40000; i++) { step(n, p, { fail, stop, react }, 0.02, mem); if (n.mode === 'halt' || n.h > 10.7 || n.x > 9000) break; } return Math.min(9000, n.x); }
/** The speed at which going and stopping take the same length. */
export function balance(p: Plan) { let a = 40, b = speeds(p).vr; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (need(p, m, true) < need(p, m, false)) a = m; else b = m; } return { v1: a, metres: Math.max(need(p, a, true), need(p, a, false)) }; }
