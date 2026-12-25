import { describe, expect, it } from 'vitest';
import { core, floats } from './core';
const run = (h: number, wind = 0, rough = 0) => { const o = floats(core.wake_run(240000, 64.8, 77, h, wind, rough), 8); return { g: o[0], sink: o[1], t0: o[2], b0: o[3], path: floats(core.wake_path(), 480 * 5) }; };
describe('wake', () => {
  it('starts as strong as the weight says', () => { const w = run(300); expect(w.g).toBeCloseTo((240000 * 9.81) / (1.17 * 77 * w.b0), 0); expect(w.sink).toBeGreaterThan(1.2); expect(w.sink).toBeLessThan(2.2); });
  it('sinks as a pair far from the ground', () => { const w = run(300), t = 30, y = w.path[60 * 5 + 1]; console.log('sank', (300 - y).toFixed(1), 'expected', (w.sink * t).toFixed(1)); expect(300 - y).toBeGreaterThan(w.sink * t * 0.75); expect(300 - y).toBeLessThan(w.sink * t * 1.05); });
  it('spreads apart near the ground', () => { const w = run(30); expect(w.path[120 * 5 + 2] - w.path[120 * 5]).toBeGreaterThan(w.b0 * 1.6); });
  it('a light crosswind keeps one vortex over the runway', () => { const at = (wind: number) => { const w = run(30, wind); return Math.min(Math.abs(w.path[160 * 5]), Math.abs(w.path[160 * 5 + 2])); }; console.log('nearest after 80 s', [0, 1, 1.5, 2, 3, 6].map(v => `${v}: ${at(v).toFixed(0)}`).join(', ')); expect(Math.min(at(1), at(1.5), at(2))).toBeLessThan(at(0)); expect(at(6)).toBeGreaterThan(at(1.5)); });
  it('rolls a small aircraft more than a large one, and less with age', () => { run(300); const roll = (age: number, span: number) => { const i = Math.round(age * 2) * 5, p = floats(core.wake_path(), 480 * 5); return Math.abs(floats(core.wake_roll(age, p[i], p[i + 1], span, 70, 0), 8)[5]); }; console.log('roll', roll(20, 15.9).toFixed(3), roll(20, 35).toFixed(3), roll(120, 35).toFixed(3)); expect(roll(20, 15.9)).toBeGreaterThan(roll(20, 35)); expect(roll(210, 35)).toBeLessThan(roll(20, 35) * 0.5); });
});
