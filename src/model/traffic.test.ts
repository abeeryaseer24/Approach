import { describe, expect, it } from 'vitest';
import { Airspace, FIXES, finalPoint, onFinal, SCENARIOS, wrap, type Plane } from './traffic';
import { Auto } from './auto';
import { spacing } from './planes';
const empty = (wind: [number, number] = [0, 0]) => { const a = new Airspace({ ...SCENARIOS[0], minutes: 13, first: 0, gap: 1e9, wind }); return a; }, run = (a: Airspace, s: number, f?: () => void) => { for (let t = 0; t < s; t += 0.5) { a.step(0.5); f?.(); } };
const plane = (a: Airspace, x: number, y: number, alt: number, hdg: number, type: Plane['type'] = 'b738') => { const p = a.add(false, type, 'TISTA', ''); Object.assign(p, { x, y, alt, toAlt: alt, hdg, toHdg: hdg, mode: 'vector', ias: 210, toSpd: 210 }); return p; };
describe('flying', () => {
  it('turns the short way and to the side asked', () => { const a = empty(), p = plane(a, 0, 0, 6000, 350); a.heading(p, 20); run(a, 40); expect(Math.abs(wrap(p.hdg - 20))).toBeLessThan(2); });
  it('takes about two minutes to turn right round', () => { const a = empty(), p = plane(a, 0, 0, 3000, 0); p.ias = p.toSpd = 180; let went = 0, last = p.hdg; a.heading(p, 180, 1); let t = 0; while (went < 172 && t < 300) { a.step(0.5); t += 0.5; went += wrap(p.hdg - last); last = p.hdg; } expect(t).toBeGreaterThan(45); expect(t).toBeLessThan(85); });
  it('comes down at a believable rate', () => { const a = empty(), p = plane(a, 0, 0, 9000, 0); a.altitude(p, 4000); run(a, 150); expect(p.alt).toBeGreaterThan(4300); run(a, 100); expect(p.alt).toBeCloseTo(4000, -2); });
  it('drifts with the wind', () => { const a = empty([270, 30]), p = plane(a, 0, 0, 5000, 0); run(a, 120); expect(p.x).toBeGreaterThan(0.7); });
  it('lands from a proper intercept, in a crosswind too', () => { for (const w of [[0, 0], [50, 20], [230, 20]] as [number, number][]) { const a = empty(w), [x, y] = finalPoint(13, 4), p = plane(a, x, y, 3000, 100); a.approach(p); let off = 0; run(a, 420, () => { if (p.caught && onFinal(p.x, p.y).out < 5 && p.alt > 50) off = Math.max(off, Math.abs(onFinal(p.x, p.y).side)); }); expect(a.landed).toBe(1); expect(off).toBeLessThan(0.08); } });
  it('goes around when it is far too high', () => { const a = empty(), [x, y] = finalPoint(7, 0), p = plane(a, x, y, 7000, 140); a.approach(p); run(a, 200); expect(a.missed).toBe(1); expect(a.landed).toBe(0); });
  it('holds near the fix', () => { const a = empty([300, 20]), p = a.add(false, 'a333', 'SURMA', ''); let far = 0; run(a, 1200, () => { if (a.t > 200) far = Math.max(far, Math.hypot(p.x - FIXES.SURMA[0], p.y - FIXES.SURMA[1])); }); expect(p.mode).toBe('hold'); expect(far).toBeLessThan(9); });
});
describe('rules', () => {
  it('uses the wake table', () => { expect(spacing('H', 'M')).toBe(5); expect(spacing('M', 'M')).toBe(3); expect(spacing('M', 'L')).toBe(5); });
  it('warns before it counts a conflict', () => { const a = empty(); plane(a, -5, 0, 5000, 90); plane(a, 5, 0, 5000, 270); let warned = -1, hit = -1; run(a, 90, () => { for (const c of a.clashes) { if (!c.now && warned < 0) warned = a.t; if (c.now && hit < 0) hit = a.t; } }); expect(warned).toBeGreaterThan(-1); expect(hit).toBeGreaterThan(warned + 20); });
  it('ends when a crew runs out of fuel', () => { const a = empty(), p = plane(a, 0, 20, 5000, 0); p.fuel = 5; run(a, 10); expect(a.over).toBe('lost'); });
});
describe('scenarios', () => { for (const s of SCENARIOS) it(`the computer can work ${s.id}`, () => { const a = new Airspace(s), c = new Auto(a); let t = 0; for (; t < 7200 && !a.over; t += 0.5) { a.step(0.5); c.tick(); } console.log(s.id, a.over, 'min', (t / 60).toFixed(0), 'of', a.total, 'landed', a.landed, 'dep', a.departed, 'missed', a.missed, 'div', a.diverted, 'conflict', a.conflictTime.toFixed(0), 'wake', a.wakeTime.toFixed(0), 'storm', a.stormTime.toFixed(0), 'delay', a.delay.toFixed(0), 'score', a.score, a.planes.map(p => `${p.call} ${p.mode} ${p.x.toFixed(0)},${p.y.toFixed(0)} ${p.alt.toFixed(0)}`).join('; ').slice(0, 200)); expect(a.over).toBe('done'); expect(a.landed + a.departed).toBeGreaterThan(a.total * 0.9); }); });
