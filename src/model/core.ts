import data from './core.wasm?inline';
/** Loads the Rust core. Source is in /core, rebuilt with "npm run core". */
interface Core {
  memory: WebAssembly.Memory; reserve(bytes: number): void;
  fly_open(kind: number, x: number, height: number, z: number, speed: number, heading: number): void; fly_wind(head: number, left: number, gust: number, shear: number): void; fly_burst(x: number, z: number, strength: number, radius: number): void; fly_set(flap: number, gear: number, spoil: number): void;
  fly_step(count: number, pull: number, roll: number, yaw: number, throttle: number, brake: number, mode: number, hold: number): number; fly_state(): number;
  wake_run(mass: number, span: number, v: number, height: number, wind: number, rough: number): number; wake_path(): number; wake_smoke(): number; wake_roll(age: number, z: number, y: number, span: number, v: number, bank: number): number;
}
const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), c => c.charCodeAt(0));
export const core = (await WebAssembly.instantiate(bytes)).instance.exports as unknown as Core;
core.reserve(8 << 20); // growing later would cut off arrays shared with the page
export const floats = (at: number, n: number) => new Float32Array(core.memory.buffer, at, n);
export const doubles = (at: number, n: number) => new Float64Array(core.memory.buffer, at, n);
