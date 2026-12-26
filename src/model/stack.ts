import { seeded } from '../ui';
import { spacing, TYPES, type TypeId } from './planes';
/** Aircraft waiting in a holding stack for one runway. Minutes. */
export interface Waiter { id: number; type: TypeId; level: number; z: number; phase: number; since: number; fuel: number; state: 'hold' | 'final' | 'gone'; f: number }
export const LAP = 4;
/** Minutes between landings for a pair, from the wake rules and the speed of the one behind. */
export const between = (a: TypeId, b: TypeId, extra = 0) => ((Math.max(3, spacing(TYPES[a].wake, TYPES[b].wake)) + extra) / (TYPES[b].vref - 5)) * 60;
export class Stack { t = 0; list: Waiter[] = []; landed = 0; left = 0; waited = 0; most = 0; burnt = 0; private r: () => number; private next = 0; private free = 0; private last: TypeId = 'b738'; private id = 0; waits: number[] = [];
  constructor(public o: { rate: number; extra: number; heavy: number; sort: boolean; fuel: number }, seed = 3) { this.r = seeded(seed); this.next = this.gap(); }
  private gap() { return (-Math.log(1 - this.r() * 0.9999) * 60) / this.o.rate; }
  get stack() { return this.list.filter(p => p.state === 'hold').sort((a, b) => a.level - b.level); }
  step(dt: number) { const o = this.o; this.t += dt; while (this.t >= this.next) { this.next += this.gap(); const h = this.r() < o.heavy, type: TypeId = h ? (['b77w', 'a333', 'b788'] as TypeId[])[(this.r() * 3) | 0] : (['b738', 'b738', 'at72', 'dh8d'] as TypeId[])[(this.r() * 4) | 0], level = this.stack.length; this.list.push({ id: this.id++, type, level, z: level, phase: this.r(), since: this.t, fuel: o.fuel * (0.8 + 0.4 * this.r()), state: 'hold', f: 0 }); }
    if (this.t >= this.free) { const s = this.stack; let p = s[0]; if (o.sort && s.length > 1) { const heavyLast = TYPES[this.last].wake === 'H', same = s.slice(0, 5).find(q => (TYPES[q.type].wake === 'H') === heavyLast && this.t - s[0].since < 18); if (same) p = same; } if (p) { const g = between(this.last, p.type, o.extra); p.state = 'final'; p.f = 0; this.last = p.type; this.free = (this.t - this.free < dt ? this.free : this.t) + g; const w = this.t - p.since; this.waited += w; this.waits.push(w); this.most = Math.max(this.most, w); this.landed++; for (const q of s) if (q.level > p.level) q.level--; } }
    for (const p of this.list) { if (p.state === 'hold') { p.phase = (p.phase + dt / LAP) % 1; p.z += Math.max(-dt * 1.5, Math.min(dt * 1.5, p.level - p.z)); p.fuel -= dt; this.burnt += dt * (TYPES[p.type].wake === 'H' ? 95 : TYPES[p.type].prop ? 11 : 38); if (p.fuel < 0) { p.state = 'gone'; this.left++; for (const q of this.list) if (q.state === 'hold' && q.level > p.level) q.level--; } } else p.f += dt / 6; } this.list = this.list.filter(p => p.f < 1); }
  get mean() { return this.landed ? this.waited / this.landed : 0; }
}
