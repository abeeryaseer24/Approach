import { spacing, TYPES } from './planes';
import { Airspace, FIXES, finalPoint, onFinal, bearing, wrap, type Plane } from './traffic';
/** A computer controller. It stacks arrivals at their entry points, gives each a landing slot, and lets it go in time to make it. */
export class Auto {
  private plan = new Map<number, { slot: number; stage: number; side: number }>(); private last = 0; private next = 0;
  constructor(private a: Airspace) {}
  private path(p: Plane, side: number) { const b = finalPoint(13.5, side * 4.5), g = finalPoint(10.5, 0); return Math.hypot(p.x - b[0], p.y - b[1]) + Math.hypot(b[0] - g[0], b[1] - g[1]) + 10.5; }
  private time(p: Plane, side: number) { const T = TYPES[p.type], v = Math.min(210, T.top - 10); return ((this.path(p, side) - 10.5) / (v * 1.08)) * 3600 + (5.5 / Math.min(185, T.top - 10)) * 3600 + (5 / (T.vref + 8)) * 3600 + 25; }
  /** Whether the last 14 miles will be free of storms around the time this aircraft flies them. */
  private clear(wait: number) { const a = this.a; for (const c of a.cells) for (const t of [wait - 240, wait]) for (let k = 0; k < 12; k++) { const [x, y] = finalPoint(k); if (Math.hypot(x - c.x - c.vx * t, y - c.y - c.vy * t) < c.r * 0.9) return false; } return true; }
  tick() {
    const a = this.a; if (a.t < this.next) return; this.next = a.t + 2; const ids = new Set(a.planes.map(p => p.id)); for (const k of this.plan.keys()) if (!ids.has(k)) this.plan.delete(k);
    const wait = a.planes.filter(p => !p.dep && !this.plan.has(p.id) && p.mode !== 'roll').sort((p, q) => (p.alarm ? p.fuel / 60 : 1000 + p.born) - (q.alarm ? q.fuel / 60 : 1000 + q.born));
    // A crew in trouble goes to the front: everyone who has not yet turned in waits for them
    if (wait.some(p => p.alarm)) for (const [id, q] of [...this.plan]) { const p = a.planes.find(z => z.id === id)!; if (q.stage === 0 && !p.alarm && Math.hypot(p.x - FIXES[p.fix][0], p.y - FIXES[p.fix][1]) < 9) { this.plan.delete(id); if (p.mode === 'vector') { a.direct(p, p.fix); let z = 7000; while (a.planes.some(o => o !== p && !o.dep && o.fix === p.fix && Math.min(Math.abs(o.alt - z), Math.abs(o.toAlt - z)) < 950)) z += 1000; a.altitude(p, z); } } }
    if (wait.some(p => p.alarm)) this.last = Math.max(0, ...[...this.plan.values()].map(q => q.slot));
    // Lowest in each stack goes first, unless someone is in trouble
    for (const p of wait) { const under = a.planes.some(q => q !== p && !q.dep && !this.plan.has(q.id) && q.fix === p.fix && q.alt < p.alt - 300 && Math.hypot(q.x - p.x, q.y - p.y) < 9); if (under && !p.alarm) continue; const s = onFinal(p.x, p.y).side >= 0 ? 1 : -1, eta = a.t + this.time(p, s), prev = [...this.plan.entries()].map(([id, q]) => ({ p: a.planes.find(z => z.id === id)!, slot: q.slot })).filter(q => q.p).sort((x, y) => y.slot - x.slot)[0], gap = prev ? ((spacing(TYPES[prev.p.type].wake, TYPES[p.type].wake) + 1.9) / TYPES[p.type].vref) * 3600 + Math.max(0, TYPES[prev.p.type].vref < TYPES[p.type].vref ? 45 : 0) : 0, slot = Math.max(eta, prev ? prev.slot + gap : 0, a.closedUntil + 60, this.last + 95); if (slot - eta < 8 && (p.alarm || p.fuel < 1700 || this.clear(eta - a.t))) { this.plan.set(p.id, { slot, stage: 0, side: s }); this.last = slot; } }
    for (const p of a.planes) { const q = this.plan.get(p.id); if (p.dep) { if (p.mode === 'ready' && a.t > p.born + 5) { const near = Math.min(99, ...a.planes.filter(z => z.caught).map(z => onFinal(z.x, z.y).out)); if (near > 5.2 && a.closedUntil < a.t && a.free < a.t && !a.planes.some(z => z.mode === 'roll' || z.mode === 'takeoff' || (z.dep && z.mode === 'climb' && z.alt < 2500))) a.takeoff(p); } continue; }
      // Move a stack that a storm is heading for
      if (!q && (p.mode === 'hold' || p.mode === 'direct')) { const bad = (f: string) => a.cells.some(c => [0, 300, 700].some(t => Math.hypot(FIXES[f][0] - c.x - c.vx * t, FIXES[f][1] - c.y - c.vy * t) < c.r + 4)); if (bad(p.fix)) { const f = Object.keys(FIXES).filter(k => !bad(k)).sort((m, n) => Math.hypot(FIXES[m][0] - p.x, FIXES[m][1] - p.y) - Math.hypot(FIXES[n][0] - p.x, FIXES[n][1] - p.y))[0]; if (f) { a.direct(p, f); let z = 7000; while (a.planes.some(o => o !== p && !o.dep && o.fix === f && Math.min(Math.abs(o.alt - z), Math.abs(o.toAlt - z)) < 950)) z += 1000; a.altitude(p, z); } } }
      if (!q) { if (p.mode === 'vector' && p.alt > 2800) { const f = Object.entries(FIXES).sort((m, n) => Math.hypot(m[1][0] - p.x, m[1][1] - p.y) - Math.hypot(n[1][0] - p.x, n[1][1] - p.y))[0][0]; p.fix = f; a.direct(p, f); a.altitude(p, 6000); } continue; }
      if (p.mode === 'missed') { this.plan.delete(p.id); continue; } if (p.caught || p.mode === 'roll') continue;
      const T = TYPES[p.type], [bx, by] = finalPoint(13.5, q.side * 4.5), h = Math.round(bearing(bx - p.x, by - p.y)), d = Math.hypot(bx - p.x, by - p.y);
      if (q.stage === 0) { let aim = h; for (let k = 0; k < 9; k++) { const t = h + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 14, r = (t * Math.PI) / 180; let bad = false; for (let m = 0; m < Math.min(d, 14); m++) if (a.weather(p.x + Math.sin(r) * m, p.y + Math.cos(r) * m, p.alt) > 0.1) bad = true; if (!bad) { aim = t; break; } } if (Math.abs(wrap(aim - p.toHdg)) > 4 || p.mode !== 'vector') a.heading(p, aim); if (p.toSpd !== Math.min(210, T.top - 10)) a.speed(p, Math.min(210, T.top - 10)); const alt = d > 20 ? 6000 : d > 11 ? 4000 : 3000; if (p.toAlt > alt) a.altitude(p, alt); if (d < 1.6) q.stage = 1; }
      if (q.stage === 1) { a.heading(p, 140 - q.side * 40); a.speed(p, Math.min(180, T.top - 10)); a.altitude(p, 3000); a.approach(p); q.stage = 2; }
      else if (q.stage === 2 && onFinal(p.x, p.y).out < 6) { this.plan.delete(p.id); a.heading(p, 320); }
    }
  }
}
