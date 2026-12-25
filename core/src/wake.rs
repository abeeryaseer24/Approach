//! The pair of vortices behind an aircraft, looked at in slices across its path. Age stands in for distance behind it.
//! Each vortex follows Burnham and Hallock's velocity profile, moves with its partner, the ground and the wind, and dies away in two phases.
use core::ptr::addr_of_mut;
const STEP: f32 = 0.5; const N: usize = 480; const LINES: usize = 360;
struct Wake { path: Vec<[f32; 5]>, smoke: Vec<f32>, core: f32, b0: f32, out: [f32; 8] }
static mut K: Option<Wake> = None;
fn k() -> &'static mut Wake { unsafe { (*addr_of_mut!(K)).get_or_insert_with(|| Wake { path: vec![[0.0; 5]; N], smoke: vec![0.0; LINES * N * 2], core: 2.0, b0: 28.0, out: [0.0; 8] }) } }
/// Speed at (z, y) from two vortices and their mirror images below the ground.
fn speed(s: &[f32; 5], rc: f32, z: f32, y: f32) -> (f32, f32) {
    let mut v = (0.0, 0.0); for (vz, vy, g) in [(s[0], s[1], s[4]), (s[2], s[3], -s[4]), (s[0], -s[1], -s[4]), (s[2], -s[3], s[4])] { let (dz, dy) = (z - vz, y - vy); let k = g / (core::f32::consts::TAU * (dz * dz + dy * dy + rc * rc)); v.0 += k * dy; v.1 -= k * dz; } v
}
/// Works out the whole wake. Mass in kg, lengths in m, speeds in m/s, wind from the left, `rough` 0 to 1 for how gusty the air is.
#[no_mangle] pub extern "C" fn wake_run(mass: f32, span: f32, v: f32, height: f32, wind: f32, rough: f32) -> *const f32 {
    let w = k(); let b0 = span * core::f32::consts::FRAC_PI_4; let g0 = mass * 9.81 / (1.17 * v * b0); let sink = g0 / (core::f32::consts::TAU * b0); let t0 = b0 / sink; w.b0 = b0; w.core = 0.035 * span; // t0 is the time to sink by one spacing
    let life = t0 * (5.2 - 3.6 * rough); let mut s = [-b0 / 2.0, height, b0 / 2.0, height, g0]; let mut spin = [0.0f32; 2]; let wz = |y: f32| wind * (y / 10.0).max(0.1).powf(0.15).min(1.6);
    // Smoke starts in rings round each tip and in the sheet between them
    for i in 0..LINES { let a = i as f32 * 2.399963; let r = ((i % 97) as f32 / 97.0).sqrt() * b0 * 0.3; let c = if i % 2 == 0 { -b0 / 2.0 } else { b0 / 2.0 }; w.smoke[i * N * 2] = c + a.cos() * r; w.smoke[i * N * 2 + 1] = (height + a.sin() * r).max(0.3); }
    for j in 0..N { let t = j as f32 * STEP; w.path[j] = s; if j + 1 == N { break; }
        let slow = 1.0 - 0.06 * (t / t0).min(8.0); let fast = if t > life { (-(t - life) / (0.55 * t0)).exp() } else { 1.0 }; let near = s[1].min(s[3]); if near < b0 * 0.8 { let k = STEP / t0 * 0.10; spin[0] += k; spin[1] += k; } s[4] = g0 * slow * fast * (-spin[0] * 0.8).exp();
        for _ in 0..5 { let h = STEP / 5.0; let me = [(s[0], s[1]), (s[2], s[3])]; for i in 0..2 { let (z, y) = me[i]; let (vz, mut vy) = speed(&s, 0.01, z, y); // the vortex itself adds nothing at its own centre
                // Close to the ground the flow under the pair lifts off and carries them up again
                let low = (0.62 * b0 - y).max(0.0) / b0; vy += low * sink * 2.4 * (s[4] / g0); s[i * 2] = z + (vz + wz(y)) * h; s[i * 2 + 1] = (y + vy * h).max(0.12 * b0); }
            for i in 0..LINES { let q = i * N * 2 + j * 2; let (z, y) = if t + h < STEP * j as f32 + h * 1.5 { (w.smoke[q], w.smoke[q + 1]) } else { (w.smoke[q + 2], w.smoke[q + 3]) }; let _ = (z, y); } }
        let mid = w.path[j]; for i in 0..LINES { let q = i * N * 2 + j * 2; let (mut z, mut y) = (w.smoke[q], w.smoke[q + 1]); for n in 0..6 { let f = (n as f32 + 0.5) / 6.0; let at = [mid[0] + (s[0] - mid[0]) * f, mid[1] + (s[1] - mid[1]) * f, mid[2] + (s[2] - mid[2]) * f, mid[3] + (s[3] - mid[3]) * f, s[4]]; let h = STEP / 6.0; let a = speed(&at, w.core, z, y); let b = speed(&at, w.core, z + a.0 * h * 0.5, y + a.1 * h * 0.5); z += (b.0 + wz(y)) * h; y = (y + b.1 * h).max(0.1); } w.smoke[q + 2] = z; w.smoke[q + 3] = y; }
    } w.out[0] = g0; w.out[1] = sink; w.out[2] = t0; w.out[3] = b0; w.out[4] = w.core; w.out.as_ptr()
}
#[no_mangle] pub extern "C" fn wake_path() -> *const f32 { k().path.as_ptr() as *const f32 }
#[no_mangle] pub extern "C" fn wake_smoke() -> *const f32 { k().smoke.as_ptr() }
/// What the wake does to a wing at (z, y): the rolling moment as a coefficient, and the mean up or down flow. Uses strips across the span.
#[no_mangle] pub extern "C" fn wake_roll(age: f32, z: f32, y: f32, span: f32, v: f32, bank: f32) -> *const f32 {
    let w = k(); let i = (age / STEP).max(0.0).min(N as f32 - 1.001); let (a, f) = (i as usize, i.fract()); let mut s = [0.0; 5]; for j in 0..5 { s[j] = w.path[a][j] * (1.0 - f) + w.path[a + 1][j] * f; } let (c, d) = (bank.cos(), bank.sin()); let mut m = 0.0; let mut up = 0.0; let mut all = 0.0;
    for n in 0..40 { let u = (n as f32 + 0.5) / 40.0 * 2.0 - 1.0; let r = u * span / 2.0; let (vz, vy) = speed(&s, w.core, z + r * c, y - r * d); let load = (1.0 - u * u).sqrt(); let n = (vy * c + vz * d) / v; m -= n * load * u * 0.5; up += n * load; all += load; } // lift on the right wing rolls left
    w.out[5] = 5.0 * m / all; w.out[6] = up / all * v; w.out[7] = s[4]; w.out.as_ptr()
}
