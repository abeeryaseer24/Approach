/** Two aircraft closing on each other, each with the anti-collision box that airliners carry (TCAS II, high level setting). Feet, nautical miles, seconds. */
export type Reply = 'obey' | 'wrong' | 'none';
export interface Meeting { angle: number; dh: number; kt: number; replyB: Reply; delay: number; working: boolean }
export const WARN = 48, ACT = 35, MISS = 700;
export interface Side { x: number; y: number; z: number; vz: number; hdg: number; order: number; at: number }
export class Tcas { t = -75; a: Side; b: Side; stage: 'quiet' | 'traffic' | 'act' | 'clear' = 'quiet'; least = 1e9; gap = 1e9; order = ''; said: [number, string][] = [];
  constructor(public o: Meeting) { const v = o.kt / 3600, h = (o.angle * Math.PI) / 180; this.a = { x: v * -75, y: 0, z: 35000 + o.dh, vz: 0, hdg: 0, order: 0, at: 1e9 }; this.b = { x: -Math.cos(h) * v * 75, y: -Math.sin(h) * v * 75, z: 35000, vz: 0, hdg: h, order: 0, at: 1e9 }; }
  get flat() { return Math.hypot(this.a.x - this.b.x, this.a.y - this.b.y); }
  step(dt: number) { const { a, b, o } = this, v = o.kt / 3600, was = this.flat; this.t += dt; for (const p of [a, b]) { p.x += Math.cos(p.hdg) * v * dt; p.y += Math.sin(p.hdg) * v * dt; if (this.t > p.at && p.order) { const want = p.order * 1500; p.vz += Math.max(-dt * 482, Math.min(dt * 482, want - p.vz)); } else if (this.stage === 'clear') p.vz += Math.max(-dt * 300, Math.min(dt * 300, -p.vz)); p.z += (p.vz / 60) * dt; }
    const near = this.flat, close = (was - near) / dt, up = Math.abs(a.z - b.z); if (near < 6) this.least = Math.min(this.least, Math.hypot(near * 6076, up)); if (near < this.gap) this.gap = near;
    const tau = close > 0 ? near / close : 1e9; if (o.working && this.stage === 'quiet' && tau < WARN && up < 1200) { this.stage = 'traffic'; this.said.push([this.t, 'Traffic, traffic']); }
    if (o.working && this.stage === 'traffic' && tau < ACT && up < MISS) { this.stage = 'act'; const s = a.z >= b.z ? 1 : -1; a.order = s; a.at = this.t + o.delay; b.order = o.replyB === 'obey' ? -s : o.replyB === 'wrong' ? s : 0; b.at = this.t + o.delay; this.order = s > 0 ? 'Climb, climb' : 'Descend, descend'; this.said.push([this.t, this.order]); }
    if (close < 0 && this.stage !== 'clear' && this.t > 0.5) { if (this.stage === 'act') this.said.push([this.t, 'Clear of conflict']); this.stage = 'clear'; a.order = b.order = 0; } }
  /** Height between them when they are closest. */
  static run(o: Meeting) { const k = new Tcas(o); let best = 1e9, up = 0; while (k.t < 12) { k.step(0.05); if (k.flat < best) { best = k.flat; up = Math.abs(k.a.z - k.b.z); } } return up; }
}
