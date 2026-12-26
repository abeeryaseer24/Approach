/** What the two landing beams tell the needle. Angles in degrees, results in needle widths: 1 is full scale. */
export const SLOPE = 3;
const R = Math.PI / 180;
/** The two tones sent out by the glide slope aerial. The ground reflects them, which makes the lobes. */
export const tones = (deg: number) => { const s = Math.sin(deg * R) / Math.sin(SLOPE * R), carrier = Math.sin((Math.PI / 2) * s), side = Math.sin(Math.PI * s); return { carrier: Math.abs(carrier), top: Math.abs(carrier + 0.55 * side), low: Math.abs(carrier - 0.55 * side) }; };
/** Plus means fly up. It is zero at 3 degrees, and again at 9, where it works backwards. */
export const glide = (deg: number) => { const s = Math.sin(deg * R) / Math.sin(SLOPE * R); return Math.max(-1, Math.min(1, Math.cos((Math.PI / 2) * s) / Math.sin((Math.PI / 2) * (0.7 / 3)))); };
/** Plus means fly right. Full scale is two and a half degrees. */
export const loc = (deg: number) => Math.max(-1, Math.min(1, -deg / 2.5));
