import { clamp, seeded } from '../ui';
import { spacing, TYPES, type TypeId } from './planes';
/** Dhaka's airspace as a controller sees it. x east and y north in nautical miles from the runway threshold; feet, knots, degrees, seconds. */
export const RUNWAY = 140, LENGTH = 1.73, RANGE = 42, GLIDE = 318; // landing direction, length in nm, edge of the airspace, feet per nm on a 3° slope
const R = Math.PI / 180; export const vec = (deg: number): [number, number] => [Math.sin(deg * R), Math.cos(deg * R)]; export const wrap = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180; export const bearing = (dx: number, dy: number) => (Math.atan2(dx, dy) / R + 360) % 360;
const [DX, DY] = vec(RUNWAY);
/** Entry points. The names are Bangladeshi rivers and the places are invented. */
export const FIXES: Record<string, [number, number]> = { TISTA: [-9, 36], SURMA: [28, 25], MEGNA: [36, -10], SAGAR: [9, -37], PODMA: [-28, -26], JAMUN: [-37, 10] };
export type Mode = 'vector' | 'direct' | 'hold' | 'ils' | 'roll' | 'missed' | 'ready' | 'takeoff' | 'climb';
export interface Plane {
  id: number; call: string; type: TypeId; dep: boolean; x: number; y: number; alt: number; ias: number; hdg: number; bank: number; vs: number;
  toHdg: number; toAlt: number; toSpd: number; mode: Mode; fix: string; cleared: boolean; caught: boolean; hold: { x: number; y: number; course: number; leg: number; t: number } | null; turn: number;
  fuel: number; alarm: '' | 'fuel' | 'medical'; born: number; storm: number; told: Set<string>; trail: [number, number, number][]; track: number; gs: number;
}
export interface Cell { x: number; y: number; r: number; top: number; vx: number; vy: number; power: number; grow: number }
export interface Say { t: number; who: string; text: string; call: string }
export interface Scenario { id: string; name: string; about: string; minutes: number; gap: number; first: number; departures: number; storms: number; wind: [number, number]; mix: TypeId[]; special?: 'fuel' | 'closed'; seed: number }
const MIX: TypeId[] = ['b738', 'at72', 'b738', 'b77w', 'dh8d', 'a333', 'at72', 'b788', 'b738'];
export const SCENARIOS: Scenario[] = [
  { id: 'quiet', name: 'Quiet morning', about: 'Six arrivals, clear sky. Learn to turn, descend and clear them.', minutes: 26, gap: 215, first: 3, departures: 0, storms: 0, wind: [160, 8], mix: ['b738', 'at72', 'b738', 'dh8d'], seed: 3 },
  { id: 'rush', name: 'Evening rush', about: 'Heavy and medium aircraft mixed, with departures waiting for a gap.', minutes: 34, gap: 145, first: 4, departures: 5, storms: 0, wind: [170, 12], mix: MIX, seed: 7 },
  { id: 'storm', name: 'Nor’wester', about: 'A line of storms crosses the airfield from the north-west. Nobody will fly through the middle of it.', minutes: 32, gap: 180, first: 3, departures: 2, storms: 6, wind: [310, 24], mix: MIX, seed: 11 },
  { id: 'fuel', name: 'Low on fuel', about: 'Three crews arrive with little left after a diversion. Find them a way to the front.', minutes: 26, gap: 160, first: 5, departures: 2, storms: 1, wind: [150, 10], mix: MIX, special: 'fuel', seed: 19 },
  { id: 'closed', name: 'Runway closed', about: 'A burst tyre shuts the only runway for ten minutes. Stack them, then unstack them in order.', minutes: 38, gap: 165, first: 4, departures: 3, storms: 0, wind: [140, 9], mix: MIX, special: 'closed', seed: 23 },
];
const LINES = ['Meghna', 'Padma', 'Jamuna', 'Surma', 'Karnaphuli', 'Rupsha', 'Teesta', 'Titas'];
/** How far out along the final approach, and how far to its right. */
export const onFinal = (x: number, y: number) => ({ out: -(x * DX + y * DY), side: x * DY - y * DX });
export const finalPoint = (out: number, side = 0): [number, number] => [-DX * out + DY * side, -DY * out - DX * side];

export class Airspace {
  t = 0; planes: Plane[] = []; cells: Cell[] = []; says: Say[] = []; landed = 0; departed = 0; lost = 0; missed = 0; diverted = 0; conflictTime = 0; stormTime = 0; wakeTime = 0; delay = 0; over = ''; closedUntil = 0; clashes: { a: number; b: number; now: boolean; why: 'close' | 'wake' }[] = []; free = 0; total = 0;
  private r: () => number; private nextId = 1; private due: { t: number; dep: boolean; type: TypeId; fix: string; special: '' | 'fuel' | 'medical' }[] = [];
  constructor(public s: Scenario) {
    this.r = seeded(s.seed); const fixes = Object.keys(FIXES); let last = ''; const n = Math.floor((s.minutes * 60 - 780) / s.gap) + s.first;
    for (let i = 0; i < n; i++) { let f = last; while (f === last) f = fixes[Math.floor(this.r() * fixes.length)]; last = f; this.due.push({ t: i < s.first ? i * 62 : (i - s.first + 1) * s.gap + (s.first - 1) * 62, dep: false, type: s.mix[Math.floor(this.r() * s.mix.length)], fix: f, special: s.special === 'fuel' && i % 3 === 2 && i < 9 ? 'fuel' : !s.special && i === 5 && s.id !== 'quiet' ? 'medical' : '' }); }
    for (let i = 0; i < s.departures; i++) this.due.push({ t: 100 + i * ((s.minutes * 60 - 700) / s.departures), dep: true, type: s.mix[Math.floor(this.r() * s.mix.length)], fix: fixes[Math.floor(this.r() * fixes.length)], special: '' }); this.due.sort((a, b) => a.t - b.t); this.total = this.due.length;
    for (let i = 0; i < s.storms; i++) { const a = (i - (s.storms - 1) / 2) * 8.5; this.cells.push({ x: s.storms > 1 ? -30 + a * 0.72 + this.r() * 5 : -14, y: s.storms > 1 ? 24 + a * 0.75 + this.r() * 5 : -16, r: 3.2 + this.r() * 2.4, top: 28000 + this.r() * 14000, vx: 0.0036 + this.r() * 0.001, vy: -0.0026 - this.r() * 0.001, power: 0.7 + this.r() * 0.3, grow: this.r() * 6 }); }
    if (s.special === 'closed') this.closedUntil = 0;
  }
  say(p: Plane | null, text: string, who = p?.call ?? 'Dhaka') { this.says.push({ t: this.t, who, text, call: p?.call ?? '' }); if (this.says.length > 200) this.says.shift(); }
  private once(p: Plane, key: string, text: string) { if (!p.told.has(key)) { p.told.add(key); this.say(p, text); } }
  wind(alt: number): [number, number] { const [from, kt] = this.s.wind, k = kt * (0.6 + 1.4 * clamp(alt / 10000, 0, 1)), [a, b] = vec(from + 180); return [a * k, b * k]; }
  add(dep: boolean, type: TypeId, fix: string, special: '' | 'fuel' | 'medical') {
    const [fx, fy] = FIXES[fix], T = TYPES[type], id = this.nextId++, inb = bearing(-fx, -fy), used = new Set(this.planes.map(p => p.call)); let call = ''; do call = `${LINES[Math.floor(this.r() * LINES.length)]} ${100 + Math.floor(this.r() * 899)}`; while (used.has(call));
    const stack = this.planes.filter(p => !p.dep && p.fix === fix && Math.hypot(p.x - fx, p.y - fy) < 9), top = Math.max(7000, ...stack.map(p => Math.max(p.alt, p.toAlt) + 1000)), alt = clamp(Math.ceil(top / 1000) * 1000 + (stack.length ? 0 : Math.floor(this.r() * 3) * 1000), 7000, 15000), base = { id, call, type, dep, fix, bank: 0, vs: 0, cleared: false, caught: false, hold: null, turn: 0, alarm: special, born: this.t, storm: 0, told: new Set<string>(), trail: [] as [number, number, number][], fuel: (special === 'fuel' ? 19 : 48 + this.r() * 20) * 60 };
    const p: Plane = dep ? { ...base, x: DX * 0.03, y: DY * 0.03, alt: 0, ias: 0, hdg: RUNWAY, toHdg: RUNWAY, toAlt: 10000, toSpd: Math.min(250, T.top), mode: 'ready', track: RUNWAY, gs: 0 } : { ...base, x: fx * 1.12, y: fy * 1.12, alt, ias: Math.min(250, T.top - 10), hdg: inb, toHdg: inb, toAlt: alt, toSpd: Math.min(250, T.top - 10), mode: 'direct', track: inb, gs: 250 };
    this.planes.push(p); this.say(p, dep ? `Holding short, ready for departure to ${fix}.` : special === 'fuel' ? `Mayday, mayday, mayday, fuel. ${Math.round(p.fuel / 60)} minutes left, ${fix} at ${alt} feet.` : special === 'medical' ? `With you at ${fix}, ${alt} feet. We have a sick passenger and need to land soon.` : `With you at ${fix}, ${alt} feet, ${T.name}.`); return p;
  }
  // ---- instructions
  heading(p: Plane, h: number, turn = 0) { if (p.dep && p.mode !== 'climb') return; if (p.mode === 'roll') return; p.mode = p.dep ? 'climb' : 'vector'; p.toHdg = ((Math.round(h) % 360) + 360) % 360; p.turn = turn; p.hold = null; p.cleared = p.caught = false; this.say(p, `Heading ${String(p.toHdg || 360).padStart(3, '0')}.`); }
  altitude(p: Plane, a: number) { if (p.mode === 'roll' || p.mode === 'ready' || p.caught) return; const was = p.toAlt; p.toAlt = clamp(Math.round(a / 100) * 100, 1500, 15000); if (p.toAlt !== was) this.say(p, `${p.toAlt < p.alt ? 'Down' : 'Up'} to ${p.toAlt} feet.`); }
  speed(p: Plane, s: number) { if (p.mode === 'roll' || p.mode === 'ready') return; const T = TYPES[p.type], v = clamp(Math.round(s / 10) * 10, Math.ceil((T.vref + 10) / 10) * 10, T.top); p.toSpd = v; this.say(p, v !== Math.round(s / 10) * 10 ? `Unable, ${v} knots is ${v > s ? 'our slowest' : 'our fastest'}.` : `${v} knots.`); }
  direct(p: Plane, fix: string) { if (p.mode === 'ready' || p.mode === 'roll') return; p.fix = fix; p.mode = p.dep ? 'climb' : 'direct'; p.hold = null; p.cleared = p.caught = false; this.say(p, `Direct ${fix}.`); }
  holding(p: Plane) { if (p.dep || p.mode === 'roll') return; const near = p.mode === 'direct' ? FIXES[p.fix] : ([p.x, p.y] as [number, number]); p.hold = { x: near[0], y: near[1], course: p.mode === 'direct' ? bearing(near[0] - p.x, near[1] - p.y) : p.hdg, leg: 0, t: 0 }; p.mode = 'hold'; p.cleared = p.caught = false; this.say(p, `Holding${p.fix && near === FIXES[p.fix] ? ` at ${p.fix}` : ' here'}, right turns.`); }
  approach(p: Plane) { if (p.dep || p.mode === 'roll') return; p.cleared = true; p.hold = null; if (p.mode === 'hold' || p.mode === 'direct') { p.mode = 'vector'; p.toHdg = p.hdg; } this.say(p, 'Cleared ILS approach runway 14.'); }
  around(p: Plane, why = '') { if (p.dep || (p.mode !== 'ils' && !p.caught)) return; p.mode = 'missed'; p.toHdg = RUNWAY; p.toAlt = 3000; p.toSpd = 200; p.cleared = p.caught = false; this.missed++; this.say(p, `Going around${why ? `, ${why}` : ''}.`); }
  takeoff(p: Plane) { if (p.mode !== 'ready') return false; if (this.closedUntil > this.t) { this.say(p, 'The runway is closed. Holding short.'); return false; } if (this.planes.some(q => q !== p && (q.mode === 'takeoff' || q.mode === 'roll')) || this.free > this.t) { this.say(p, 'There is traffic on the runway. Holding short.'); return false; } p.mode = 'takeoff'; this.say(p, 'Cleared for take-off runway 14.'); return true; }

  step(dt: number) {
    if (this.over) return; this.t += dt; while (this.due.length && this.due[0].t <= this.t) { const d = this.due.shift()!; this.add(d.dep, d.type, d.fix, d.special); }
    if (this.s.special === 'closed' && !this.closedUntil && this.landed >= 1) { this.closedUntil = this.t + 600; this.say(null, 'The last arrival burst a tyre. The runway is closed for ten minutes.', 'Tower'); for (const p of this.planes) if (p.caught) this.around(p, 'runway closed'); }
    if (this.closedUntil && this.closedUntil <= this.t && this.closedUntil > this.t - dt) this.say(null, 'The runway is open again.', 'Tower');
    for (const c of this.cells) { c.x += c.vx * dt; c.y += c.vy * dt; c.grow += dt / 240; }
    for (const p of [...this.planes]) this.fly(p, dt); this.watch(dt);
    if (!this.due.length && !this.planes.length) this.over = 'done'; if (this.lost) this.over = 'lost';
  }
  size(c: Cell) { return c.r * (0.8 + 0.2 * Math.sin(c.grow)); }
  /** Worst storm at a point, 0 to 1. */
  weather(x: number, y: number, alt: number) { let w = 0; for (const c of this.cells) if (alt < c.top) w = Math.max(w, c.power * clamp((this.size(c) - Math.hypot(x - c.x, y - c.y)) / (this.size(c) * 0.5), 0, 1)); return w; }
  private fly(p: Plane, dt: number) {
    const T = TYPES[p.type]; if (p.mode === 'ready') return; const f = onFinal(p.x, p.y);
    if (p.mode === 'roll') { p.ias = Math.max(18, p.ias - 3.4 * dt); p.x += (DX * p.ias * dt) / 3600; p.y += (DY * p.ias * dt) / 3600; p.alt = 0; if (p.ias <= 32 || -f.out > LENGTH - 0.12) { this.remove(p); this.landed++; this.delay += Math.max(0, this.t - p.born - 900); this.free = this.t + 4; } return; }
    if (p.mode === 'takeoff') { p.ias += (T.prop ? 3.6 : 4.2) * dt; const v = T.vref + 8; p.x += (DX * p.ias * dt) / 3600; p.y += (DY * p.ias * dt) / 3600; p.gs = p.ias; if (p.ias > v) { p.mode = 'climb'; p.toHdg = RUNWAY; p.alt = 30; this.free = this.t; } return; }
    // Fuel
    p.fuel -= dt; if (!p.dep) { if (p.fuel < 720 && !p.alarm) { p.alarm = 'fuel'; this.say(p, 'Mayday, mayday, mayday, fuel. We have twelve minutes left.'); } if (p.fuel < 300) this.once(p, 'five', 'Five minutes of fuel. We must land now.'); if (p.fuel <= 0) { this.lost++; this.say(p, 'We have lost the engines.'); } }
    // Where to point
    let want = p.toHdg, spd = p.toSpd, alt = p.toAlt; const go = (x: number, y: number) => bearing(x - p.x, y - p.y);
    if (p.mode === 'direct') { const [fx, fy] = FIXES[p.fix], d = Math.hypot(fx - p.x, fy - p.y); if (d < 0.7) this.holding(p); else want = go(fx, fy); }
    if (p.mode === 'hold' && p.hold) { const h = p.hold, d = Math.hypot(h.x - p.x, h.y - p.y); spd = Math.min(spd, 220, Math.max(T.clean, 180)); if (h.leg === 0) { want = go(h.x, h.y); if (d < 0.6 || h.t < 0) { h.leg = 1; h.t = 0; } } else { want = h.course + 180; if (h.leg === 1) { p.turn = 1; if (Math.abs(wrap(want - p.hdg)) < 5) { h.leg = 2; h.t = 0; p.turn = 0; } } else { h.t += dt; if (h.t > 55) { h.leg = 3; } } if (h.leg === 3) { want = go(h.x, h.y); p.turn = 1; if (Math.abs(wrap(want - p.hdg)) < 12) { h.leg = 0; p.turn = 0; } } } }
    if (p.mode === 'climb') { const [fx, fy] = FIXES[p.fix]; if (p.alt < 1500) want = RUNWAY; else if (p.toHdg === RUNWAY && !p.told.has('nav')) want = go(fx * 1.3, fy * 1.3); if (p.alt < 1500) spd = Math.min(spd, T.vref + 30); if (Math.hypot(p.x, p.y) > RANGE - 2) { this.remove(p); this.departed++; return; } }
    if (p.mode === 'missed' && p.alt > 2900) { p.mode = 'vector'; this.say(p, 'Level at 3,000 feet, waiting for a heading.'); }
    // The localiser and the glide slope
    const slope = f.out * GLIDE + 50; if (p.cleared && !p.caught && f.out > 1.5 && f.out < 22 && Math.abs(wrap(p.hdg - RUNWAY)) < 65) { const closing = -(p.hdg !== RUNWAY ? Math.sign(wrap(p.hdg - RUNWAY)) : 0) * Math.sign(f.side), r = this.radius(p), lead = r * (1 - Math.cos(wrap(p.hdg - RUNWAY) * R)) + 0.08; if (Math.abs(f.side) < lead && (closing >= 0 || Math.abs(f.side) < 0.3)) { p.caught = true; p.mode = 'ils'; if (p.alt > slope + 500) this.once(p, 'high', 'We are above the glide slope and coming down fast.'); else this.say(p, 'Established on the localiser.'); } }
    if (p.caught) {
      want = RUNWAY - clamp(f.side * 34, -32, 32); const w = this.wind(p.alt), cross = w[0] * DY - w[1] * DX; want -= clamp((cross / Math.max(90, p.gs)) / R, -14, 14); alt = Math.min(p.toAlt, p.alt); if (p.alt >= slope - 60) alt = Math.max(0, slope); spd = f.out < 4.6 ? T.vref + 5 : f.out < 8 ? Math.min(spd, Math.max(T.vref + 5, 160)) : f.out < 14 ? Math.min(spd, Math.max(T.vref + 5, 190)) : spd;
      if (f.out < 3 && (p.alt > slope + 260 || p.ias > T.vref + 35 || Math.abs(f.side) > 0.2)) { this.around(p, 'not stable'); return; }
      if (f.out < 0.55 && f.out > 0) { if (this.closedUntil > this.t) { this.around(p, 'runway closed'); return; } if (this.planes.some(q => q !== p && (q.mode === 'roll' || q.mode === 'takeoff' || (q.mode === 'climb' && q.alt < 100))) || this.free > this.t) { this.around(p, 'traffic on the runway'); return; } if (this.weather(p.x, p.y, p.alt) > 0.45) { this.around(p, 'windshear'); return; } }
      if (f.out <= -0.12 || (f.out < 0 && p.alt < 30)) { p.mode = 'roll'; p.alt = 0; p.vs = 0; p.bank = 0; p.hdg = RUNWAY; p.trail = []; this.say(p, 'On the ground.'); return; }
    }
    // Fly there
    const tas = p.ias * (1 + p.alt * 1.6e-5); let turn = wrap(want - p.hdg); if (p.turn && Math.abs(turn) > 20) turn = p.turn > 0 ? (turn < 0 ? turn + 360 : turn) : turn > 0 ? turn - 360 : turn; else if (p.mode === 'vector' && Math.abs(turn) < 20) p.turn = 0;
    const full = p.caught ? 25 : 25, bank = clamp(turn * 1.6, -full, full); p.bank += clamp(bank - p.bank, -5 * dt, 5 * dt); p.hdg = (p.hdg + ((9.81 * Math.tan(p.bank * R)) / (tas * 0.5144) / R) * dt + 360) % 360;
    const down = T.sink * (p.ias > 230 ? 1 : 0.8), rate = alt > p.alt ? T.climb * (1 - p.alt / 45000) : -(p.caught ? Math.min(2400, Math.max(500, (p.gs / 60) * GLIDE + (p.alt - slope) * 3)) : down), vs = Math.abs(alt - p.alt) < 25 ? (alt - p.alt) * 6 : clamp((alt - p.alt) * 6, -Math.abs(rate), Math.abs(rate)); p.vs += clamp(vs - p.vs, -260 * dt, 260 * dt); p.alt = Math.max(0, p.alt + (p.vs / 60) * dt); if (p.alt > 9900 === false && p.ias > 252) spd = Math.min(spd, 250);
    p.ias += clamp(spd - p.ias, -(p.vs < -900 ? 0.55 : 1.05) * (p.caught && f.out < 9 ? 1.5 : 1) * dt, 1.3 * dt); const w = this.wind(p.alt), [hx, hy] = vec(p.hdg), vx = hx * tas + w[0], vy = hy * tas + w[1]; p.x += (vx * dt) / 3600; p.y += (vy * dt) / 3600; p.gs = Math.hypot(vx, vy); p.track = bearing(vx, vy);
    if (!p.dep && Math.hypot(p.x, p.y) > RANGE + 9) { this.remove(p); this.diverted++; this.say(p, 'Leaving your airspace, diverting to Chattogram.'); return; }
    // Storms
    const here = this.weather(p.x, p.y, p.alt); if (here > 0.25) { p.storm += dt; this.stormTime += dt; p.alt += Math.sin(this.t * 2.1 + p.id) * 14 * here * dt * 4; this.once(p, `in${Math.floor(p.storm / 60)}`, 'Heavy turbulence here. We need to get out of this.'); } else if (!p.caught && p.mode !== 'hold') { const [tx, ty] = vec(p.track); for (let k = 2; k < 9; k++) if (this.weather(p.x + tx * k, p.y + ty * k, p.alt) > 0.3) { this.once(p, `see${Math.floor(this.t / 150)}`, `Storm ahead at ${k + 1} miles. Request a turn to avoid.`); break; } }
  }
  radius(p: Plane) { const v = p.ias * (1 + p.alt * 1.6e-5) * 0.5144; return (v * v) / (9.81 * Math.tan(25 * R)) / 1852; }
  private remove(p: Plane) { this.planes = this.planes.filter(q => q !== p); }
  /** Counts losses of separation and looks a minute ahead for the next ones. */
  private watch(dt: number) {
    this.clashes = []; const air = this.planes.filter(p => p.alt > 60 && p.mode !== 'roll' && p.mode !== 'takeoff'), ahead = (p: Plane, t: number): [number, number, number] => { const [a, b] = vec(p.track); return [p.x + (a * p.gs * t) / 3600, p.y + (b * p.gs * t) / 3600, p.alt + (p.vs / 60) * t]; };
    for (let i = 0; i < air.length; i++) for (let j = i + 1; j < air.length; j++) { const a = air[i], b = air[j], d = Math.hypot(a.x - b.x, a.y - b.y), up = Math.abs(a.alt - b.alt); if (d > 14) continue; const both = a.caught && b.caught, need = both ? 2.5 : 3;
      if (d < need && up < 900 && !((a.dep || b.dep) && Math.min(a.alt, b.alt) < 1500 && Math.abs(wrap(bearing(b.x - a.x, b.y - a.y) - a.track)) < 200 && (a.caught || b.caught))) { this.clashes.push({ a: a.id, b: b.id, now: true, why: 'close' }); this.conflictTime += dt; continue; }
      const [l, n] = onFinal(a.x, a.y).out < onFinal(b.x, b.y).out ? [a, b] : [b, a]; if (both && d < spacing(TYPES[l.type].wake, TYPES[n.type].wake) - 0.15 && spacing(TYPES[l.type].wake, TYPES[n.type].wake) > 3) { this.clashes.push({ a: a.id, b: b.id, now: true, why: 'wake' }); this.wakeTime += dt; continue; }
      if (!both) for (let t = 10; t <= 60; t += 10) { const p = ahead(a, t), q = ahead(b, t), stop = (r: Plane, z: number) => (r.vs < 0 ? Math.max(z, Math.min(r.toAlt, r.alt)) : Math.min(z, Math.max(r.toAlt, r.alt))); if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3 && Math.abs(stop(a, p[2]) - stop(b, q[2])) < 900) { this.clashes.push({ a: a.id, b: b.id, now: false, why: 'close' }); break; } } }
  }
  get score() { return Math.max(0, Math.round(this.landed * 100 + this.departed * 60 - this.conflictTime * 4 - this.wakeTime * 2 - this.stormTime * 1.5 - this.missed * 40 - this.diverted * 150 - this.delay / 20)); }
}
