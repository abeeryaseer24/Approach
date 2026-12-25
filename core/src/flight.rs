//! World axes: x along the runway from the threshold, y up, z to the right. Body axes: x to the nose, y up, z to the right wing.
//! Rolling right is positive about x, yawing right is negative about y, nose up is positive about z.
use core::ptr::addr_of_mut;
type V = [f64; 3];
fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn mul(a: V, k: f64) -> V { [a[0] * k, a[1] * k, a[2] * k] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn len(a: V) -> f64 { (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt() }
/// Turns a vector by a quaternion (w, x, y, z), or back again.
fn turn(q: [f64; 4], v: V, back: bool) -> V { let s = if back { -1.0 } else { 1.0 }; let u = [q[1] * s, q[2] * s, q[3] * s]; let t = mul(cross(u, v), 2.0); add(add(v, mul(t, q[0])), cross(u, t)) }
fn lim(v: f64, a: f64, b: f64) -> f64 { v.max(a).min(b) }

#[derive(Clone, Copy)]
struct Air { mass: f64, area: f64, span: f64, chord: f64, roll: f64, yaw: f64, pitch: f64, thrust: f64, spool: f64, prop: bool, vref: f64, gear: V, nose: f64, tail: f64 }
const KINDS: [Air; 3] = [
    Air { mass: 62000.0, area: 125.0, span: 34.3, chord: 3.96, roll: 1.05e6, yaw: 3.4e6, pitch: 2.6e6, thrust: 2.0 * 105e3, spool: 2.2, prop: false, vref: 71.0, gear: [-1.2, -3.4, 2.86], nose: 14.4, tail: 16.5 },
    Air { mass: 21000.0, area: 61.0, span: 27.05, chord: 2.26, roll: 2.4e5, yaw: 6.2e5, pitch: 4.4e5, thrust: 2.0 * 34e3, spool: 0.9, prop: true, vref: 55.0, gear: [-0.9, -2.3, 2.05], nose: 9.9, tail: 12.0 },
    Air { mass: 240000.0, area: 437.0, span: 64.8, chord: 7.0, roll: 1.9e7, yaw: 5.0e7, pitch: 3.5e7, thrust: 2.0 * 500e3, spool: 3.0, prop: false, vref: 76.6, gear: [-2.2, -5.9, 5.5], nose: 28.9, tail: 33.0 },
];
pub struct Flight {
    k: Air, pos: V, vel: V, q: [f64; 4], w: V, power: f64, flap: f64, gear: f64, spoil: f64, trim: f64, hold: [f64; 2], t: f64,
    wind: [f64; 3], shear: f64, gust: f64, turb: V, seed: u32, ice: f64, burst: [f64; 4],
    surf: V, ias: f64, alpha: f64, stall: bool, ground: u32, touch: [f64; 6], down: bool, crash: u32, load: f64, vs: f64, auto_i: [f64; 3], out: [f64; 40],
}
static mut F: Option<Flight> = None;
fn f() -> &'static mut Flight { unsafe { (*addr_of_mut!(F)).get_or_insert_with(|| Flight::new(0)) } }
const G: f64 = 9.81;
impl Flight {
    fn new(kind: usize) -> Flight { Flight { k: KINDS[kind.min(2)], pos: [0.0; 3], vel: [70.0, 0.0, 0.0], q: [1.0, 0.0, 0.0, 0.0], w: [0.0; 3], power: 0.3, flap: 1.0, gear: 1.0, spoil: 0.0, trim: 0.0, hold: [0.0; 2], t: 0.0, wind: [0.0; 3], shear: 0.0, gust: 0.0, turb: [0.0; 3], seed: 77, ice: 0.0, burst: [0.0; 4], surf: [0.0; 3], ias: 70.0, alpha: 0.0, stall: false, ground: 0, touch: [0.0; 6], down: false, crash: 0, load: 1.0, vs: 0.0, auto_i: [0.0; 3], out: [0.0; 40] } }
    fn rand(&mut self) -> f64 { self.seed ^= self.seed << 13; self.seed ^= self.seed >> 17; self.seed ^= self.seed << 5; self.seed as f64 / u32::MAX as f64 * 2.0 - 1.0 }
    /// Bank, pitch and heading from the runway direction, in radians.
    fn angles(&self) -> V { let n = turn(self.q, [1.0, 0.0, 0.0], false); let r = turn(self.q, [0.0, 0.0, 1.0], false); let u = turn(self.q, [0.0, 1.0, 0.0], false); let _ = r; let pitch = n[1].max(-1.0).min(1.0).asin(); let bank = (-r[1]).atan2(u[1]); [bank, pitch, n[2].atan2(n[0])] }
    /// Air moving over the ground here: wind that weakens near the surface, gusts, and a downburst if there is one.
    fn air(&self) -> V {
        let h = self.pos[1].max(1.0); let k = (h / 10.0).max(0.15).powf(0.14 + 0.1 * self.shear).min(1.9); let mut a = [self.wind[0] * k + self.turb[0], self.turb[1] * (h / 60.0).min(1.0), self.wind[2] * k + self.turb[2]];
        let b = self.burst; if b[2] > 0.0 { let dx = self.pos[0] - b[0]; let dz = self.pos[2] - b[1]; let r = (dx * dx + dz * dz).sqrt().max(1.0); let s = r / b[3]; let up = (h / 90.0).min(1.0); let out = b[2] * s * (0.5 * (1.0 - s * s)).exp() * (-(h / 420.0)).exp() * (1.0 - (-(h / 12.0)).exp()); a[0] += out * dx / r; a[2] += out * dz / r; a[1] -= 0.75 * b[2] * (-s * s).exp() * up; } a
    }
    /// One step. Sticks are −1 to 1: pull back, roll right, yaw right. Throttle and brake are 0 to 1.
    fn step(&mut self, dt: f64, stick: V, throttle: f64, brake: f64, assist: bool) {
        if self.crash > 0 { return; } let k = self.k; self.t += dt; let rho = 1.225 * (-self.pos[1] / 9500.0).exp() * 0.955; // a warm day in Dhaka
        // Gusts drift about a mean of zero, with slower and larger ones higher up
        let v = self.ias.max(20.0); for i in 0..3 { let l = if i == 1 { self.pos[1].max(20.0).min(300.0) } else { 280.0 }; let a = dt * v / l; let s = self.gust * if i == 1 { 0.7 } else { 1.0 }; let n = self.rand() + self.rand() + self.rand(); self.turb[i] += -self.turb[i] * a + s * (2.0 * a).sqrt() * n; }
        let rel = turn(self.q, sub(self.vel, self.air()), true); let speed = len(rel).max(0.1); let al = (-rel[1]).atan2(rel[0].max(0.1)); let be = (rel[2] / speed).max(-1.0).min(1.0).asin(); let qbar = 0.5 * rho * speed * speed; self.ias = speed * (rho / 1.225f64).sqrt(); self.alpha = al;
        let (p, r, q) = (self.w[0], -self.w[1], self.w[2]); let ang = self.angles(); let slow = lim(qbar / (0.5 * 1.17 * k.vref * k.vref), 0.12, 3.0);
        // Sticks to control surfaces. With help on, the stick asks for a rate and letting go holds the attitude.
        let mut want = stick; if assist && self.ground == 0 { let bank = ang[0]; let rate = if stick[1].abs() > 0.02 { self.hold[1] = bank; stick[1] * 0.3 } else { let h = if bank.abs() < 0.05 { 0.0 } else { lim(self.hold[1], -0.6, 0.6) }; lim((h - bank) * 1.1, -0.2, 0.2) }; let rate = if bank.abs() > 0.6 && rate * bank > 0.0 { 0.0 } else { rate };
            want[1] = lim((rate - p) * 2.6 / slow.sqrt(), -1.0, 1.0); if stick[0].abs() > 0.02 { self.hold[0] = ang[1]; } let qr = if stick[0].abs() > 0.02 { stick[0] * 0.075 } else { lim((self.hold[0] - ang[1]) * 0.9, -0.05, 0.05) }; let guard = if al > 0.2 && qr > 0.0 { -0.02 } else { qr };
            let e = guard - (q * bank.cos() - 0.0 * r); self.trim = lim(self.trim + e * dt * 1.6 / slow, -0.8, 0.8); want[0] = lim(e * 5.0 / slow + self.trim, -1.0, 1.0); want[2] = lim(stick[2] + be * -1.2 + 0.0 * r, -1.0, 1.0); } else { want[0] = lim(stick[0] + self.trim, -1.0, 1.0); if assist { self.hold = [ang[1], ang[0]]; } }
        for i in 0..3 { let d = want[i] - self.surf[i]; self.surf[i] += lim(d, -3.2 * dt, 3.2 * dt); }
        // Lift with a stall, extra lift close to the ground, and drag from flaps, wheels and spoilers
        let hw = (self.pos[1] + k.gear[1] + 2.5).max(1.0); let ge = 1.0 - (-(2.6 * hw / k.span)).exp() * 0.55; let cl0 = 0.22 + 0.86 * self.flap - self.ice * 0.1; let top = 0.27 - 0.035 * self.flap; let cla = if k.prop { 5.7 } else { 5.4 };
        let sp = self.spoil; let lin = cl0 + cla * al * (1.0 + 0.07 * (1.0 - ge)); let past = ((al - top) / 0.045).max(0.0); let mut cl = if al > top { (cl0 + cla * top) * (0.62 + 0.38 * (-past).exp()) } else { lin.max(-0.9) }; self.stall = al > top - 0.03 && speed > 20.0; cl *= 1.0 - 0.72 * sp;
        let cd = 0.021 + 0.088 * self.flap + 0.017 * self.gear + 0.085 * sp + ge * cl * cl * if k.prop { 0.036 } else { 0.049 } + if al > top { (al - top) * 2.2 } else { 0.0 } + self.ice * 0.02;
        let (lift, drag) = (cl * qbar * k.area, cd * qbar * k.area); let hb = k.span / (2.0 * speed.max(25.0)); let hc = k.chord / (2.0 * speed.max(25.0));
        // Engines take a moment to answer. Jets are slowest from idle.
        let lag = if k.prop { k.spool } else { k.spool * (1.6 - self.power) }; self.power += lim((throttle - self.power) / lag, -0.5, 0.5) * dt; let push = k.thrust * (if k.prop { 1.25 / (1.0 + speed / 95.0) } else { 1.0 - speed / 480.0 }) * (0.035 + 0.965 * self.power) * rho / 1.225;
        let side = (-0.85 * be + 0.17 * self.surf[2]) * qbar * k.area; let mut force = [push - drag * al.cos() + lift * al.sin(), lift * al.cos() + drag * al.sin(), side];
        let (e, a, d) = (self.surf[0], self.surf[1], self.surf[2]); let wob = if self.stall && al > top { (self.t * 7.0).sin() * 0.03 } else { 0.0 };
        let mut m = [qbar * k.area * k.span * (-0.11 * be - 0.46 * p * hb + 0.16 * r * hb + 0.08 * a + 0.008 * d + wob), -qbar * k.area * k.span * (0.13 * be - 0.17 * r * hb - 0.04 * p * hb - 0.004 * a + 0.075 * d), qbar * k.area * k.chord * (0.06 - 1.15 * (al - 0.05) - 24.0 * q * hc + 0.62 * e - if al > top { 0.25 } else { 0.0 })];
        self.load = (force[1]) / (k.mass * G);
        // Wheels: springs, dampers and tyres that slide if asked for too much
        let fwd = turn(self.q, [1.0, 0.0, 0.0], false); let ax = [fwd[0], 0.0, fwd[2]]; let n = len(ax).max(1e-6); let ax = mul(ax, 1.0 / n); let rt = [-ax[2], 0.0, ax[0]]; self.ground = 0; let wt = k.mass * G; let was = self.vel[1];
        for i in 0..3 { let at = match i { 0 => [k.gear[0], k.gear[1], -k.gear[2]], 1 => [k.gear[0], k.gear[1], k.gear[2]], _ => [k.nose * 0.86, k.gear[1] + 0.05, 0.0] }; let w = add(self.pos, turn(self.q, at, false)); if w[1] >= 0.0 { continue; }
            let vb = turn(self.q, cross(self.w, at), false); let vv = add(self.vel, vb); let share = if i == 2 { 0.12 } else { 0.44 }; let ks = share * wt / 0.17; let cs = 1.5 * (ks * share * k.mass).sqrt(); let load = (-w[1] * ks - vv[1] * cs * if vv[1] < 0.0 { 1.0 } else { 0.5 }).max(0.0).min(wt * 1.8); if load <= 0.0 { continue; }
            if !self.down { self.down = true; self.touch = [w[0], self.pos[2], -was, ang[0], ang[1], self.ias]; if was < -5.2 { self.crash = 1; } } self.ground += 1;
            let slide = vv[0] * rt[0] + vv[2] * rt[2]; let roll = vv[0] * ax[0] + vv[2] * ax[2]; let steer = if i == 2 { d * 0.12 * (1.0 - (roll / 90.0).min(0.85)) } else { 0.0 }; let slip = (slide / roll.abs().max(3.0)).atan() - steer; let soft = if self.pos[2].abs() > 23.0 || self.pos[0] < -60.0 || self.pos[0] > 3260.0 { 0.5 } else { 1.0 }; let grip = 0.75 * soft * load; let fs = -grip * lim(slip * 9.0, -1.0, 1.0); let drag = (0.015 + (1.0 - soft) * 0.25 + if i < 2 { brake * 0.42 } else { 0.0 }) * load * lim(roll / 0.6, -1.0, 1.0);
            let fw = [ax[0] * -drag + rt[0] * fs, load, ax[2] * -drag + rt[2] * fs]; let fb = turn(self.q, fw, true); force = add(force, fb); m = add(m, cross(at, fb)); }
        // Anything else that touches the ground
        for (at, why) in [([k.gear[0] - 1.0, 0.4, k.span / 2.0], 2u32), ([k.gear[0] - 1.0, 0.4, -k.span / 2.0], 2), ([-k.tail * 0.8, k.gear[1] * 0.18, 0.0], 3), ([k.nose, -1.2, 0.0], 4)] { let w = add(self.pos, turn(self.q, at, false)); if w[1] < 0.0 { self.crash = why; } } if self.gear < 0.5 && self.pos[1] < 1.6 { self.crash = 5; }
        // Move it
        let acc = add(mul(turn(self.q, force, false), 1.0 / k.mass), [0.0, -G, 0.0]); self.vel = add(self.vel, mul(acc, dt)); self.pos = add(self.pos, mul(self.vel, dt)); self.vs = self.vel[1];
        let i = [k.roll, k.yaw, k.pitch]; let iw = [i[0] * self.w[0], i[1] * self.w[1], i[2] * self.w[2]]; let c = cross(self.w, iw); for j in 0..3 { self.w[j] += (m[j] - c[j]) / i[j] * dt; }
        let o = self.w; let z = self.q; let h = 0.5 * dt; self.q = [z[0] - h * (z[1] * o[0] + z[2] * o[1] + z[3] * o[2]), z[1] + h * (z[0] * o[0] + z[2] * o[2] - z[3] * o[1]), z[2] + h * (z[0] * o[1] + z[3] * o[0] - z[1] * o[2]), z[3] + h * (z[0] * o[2] + z[1] * o[1] - z[2] * o[0])]; let n = (self.q[0] * self.q[0] + self.q[1] * self.q[1] + self.q[2] * self.q[2] + self.q[3] * self.q[3]).sqrt(); for j in 0..4 { self.q[j] /= n; }
    }
    /// Follows the runway beam and the three degree path down, then flares. Returns the sticks and the throttle.
    fn pilot(&mut self, dt: f64, target: f64) -> (V, f64) {
        let a = self.angles(); let gs = self.vel[0].max(20.0); let h = self.pos[1] + self.k.gear[1]; let aim = 300.0; let path = ((aim - self.pos[0]) * 0.0524).max(0.0); let flare = h < 13.0 * (self.k.span / 34.0).max(0.8).min(1.5);
        let track = self.vel[2] / gs; let goal = lim(-self.pos[2] / (gs * 9.0), -0.35, 0.35); self.auto_i[1] = lim(self.auto_i[1] + (goal - track) * dt * 0.05, -0.08, 0.08); let bank = lim((goal - track) * 2.4 + self.auto_i[1], -0.42, 0.42); let bank = if h < 12.0 { lim(bank, -0.05, 0.05) } else { bank };
        let sink = if flare { -(0.45 + 0.17 * h) } else { -gs * 0.0524 + lim((path - h) * 0.22, -4.0, 4.0) }; let dvs = sink - self.vs; self.auto_i[0] = lim(self.auto_i[0] + dvs * dt * 0.007, -0.2, 0.25); let pitch = lim(self.auto_i[0] + dvs * if flare { 0.022 } else { 0.012 }, -0.12, 0.2);
        let q = self.w[2]; let p = self.w[0]; let e = lim((pitch - a[1]) * 1.1, -0.06, 0.06) - q; self.trim = lim(self.trim + e * dt * 1.6, -0.8, 0.8); let dv = target - self.ias; self.auto_i[2] = lim(self.auto_i[2] + dv * dt * 0.012, 0.0, 0.9); let thr = if flare && h < if self.k.prop { 4.0 } else { 9.0 } { 0.0 } else { lim(self.auto_i[2] + dv * 0.05, 0.0, 1.0) };
        let kick = if h < 9.0 { lim(-(a[2]) * 5.0 + self.w[1] * 6.0, -1.0, 1.0) } else { lim(self.w[1] * 1.5, -0.4, 0.4) }; let kick = if self.ground > 0 { lim(-(a[2]) * 5.0 - self.pos[2] * 0.03 - self.vel[2] * 0.08 + self.w[1] * 6.0, -1.0, 1.0) } else { kick };
        ([lim(e * 5.0, -1.0, 1.0), lim((bank - a[0]) * 2.6 - p * 2.6, -1.0, 1.0), kick], thr)
    }
}
#[no_mangle] pub extern "C" fn fly_open(kind: usize, x: f64, height: f64, z: f64, speed: f64, heading: f64) { let mut n = Flight::new(kind); let s = speed; n.pos = [x, height, z]; let c = (heading * -0.5).cos(); let q = [c, 0.0, (heading * -0.5).sin(), 0.0]; n.q = q; n.vel = turn(q, [s, -s * 0.0524, 0.0], false); n.ias = s; n.auto_i = [0.04, 0.0, 0.25]; n.hold = [0.04, 0.0]; let p = 0.04f64 * 0.5; n.q = [q[0] * p.cos(), q[2] * p.sin(), q[2] * p.cos(), q[0] * p.sin()]; *f() = n; }
/// Head wind, wind from the left, gust strength, all in m/s, then how sharply the wind falls off near the ground.
#[no_mangle] pub extern "C" fn fly_wind(head: f64, left: f64, gust: f64, shear: f64) { let n = f(); n.wind = [-head, 0.0, left]; n.gust = gust; n.shear = shear; }
#[no_mangle] pub extern "C" fn fly_burst(x: f64, z: f64, strength: f64, radius: f64) { f().burst = [x, z, strength, radius]; }
#[no_mangle] pub extern "C" fn fly_set(flap: f64, gear: f64, spoil: f64) { let n = f(); n.flap = flap; n.gear = gear; n.spoil = spoil; }
/// Runs at 240 steps a second. Mode 0: stick straight to the surfaces, 1: with help, 2: the autopilot flies. `hold` above zero lets the engines look after the speed.
#[no_mangle] pub extern "C" fn fly_step(count: u32, pull: f64, roll: f64, yaw: f64, throttle: f64, brake: f64, mode: u32, hold: f64) -> f64 {
    let n = f(); let dt = 1.0 / 240.0; let mut thr = throttle; for _ in 0..count { let (s, t) = if mode == 2 { n.pilot(dt, if hold > 0.0 { hold } else { n.k.vref + 2.5 }) } else { ([pull, roll, yaw], throttle) }; thr = t; if mode != 2 && hold > 0.0 { let dv = hold - n.ias; n.auto_i[2] = lim(n.auto_i[2] + dv * dt * 0.012, 0.0, 0.9); thr = lim(n.auto_i[2] + dv * 0.05, 0.0, 1.0); if n.ground > 0 { thr = 0.0; } } n.step(dt, s, thr, brake, mode == 1); } thr
}
/// Position, velocity, turn, angles, speeds and what happened, for the page to read.
#[no_mangle] pub extern "C" fn fly_state() -> *const f64 { let n = f(); let a = n.angles(); let w = n.air(); let g = n.ground as f64; n.out[..36].copy_from_slice(&[n.pos[0], n.pos[1], n.pos[2], n.vel[0], n.vel[1], n.vel[2], n.q[1], n.q[2], n.q[3], n.q[0], a[0], a[1], a[2], n.ias, n.alpha, n.power, n.surf[0], n.surf[1], n.surf[2], g, if n.stall { 1.0 } else { 0.0 }, n.crash as f64, if n.down { 1.0 } else { 0.0 }, n.touch[0], n.touch[1], n.touch[2], n.touch[3], n.touch[4], n.touch[5], n.load, w[0], w[1], w[2], n.t, n.k.vref, -n.k.gear[1]]); n.out.as_ptr() }
