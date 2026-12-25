/** Aircraft types with round figures typical of each. Speeds in knots, lengths in metres, mass in tonnes at landing. */
export type Wake = 'H' | 'M' | 'L'; export type TypeId = 'b77w' | 'a333' | 'b788' | 'b738' | 'at72' | 'dh8d' | 'c208';
export interface Type { name: string; wake: Wake; vref: number; clean: number; top: number; climb: number; sink: number; span: number; length: number; body: number; mass: number; sweep: number; engines: 2 | 1; prop: boolean; high: boolean; wing: number }
export const TYPES: Record<TypeId, Type> = {
  b77w: { name: 'Boeing 777-300ER', wake: 'H', vref: 149, clean: 220, top: 320, climb: 2200, sink: 2200, span: 64.8, length: 73.9, body: 6.2, mass: 240, sweep: 32, engines: 2, prop: false, high: false, wing: 437 },
  a333: { name: 'Airbus A330-300', wake: 'H', vref: 140, clean: 210, top: 310, climb: 2000, sink: 2200, span: 60.3, length: 63.7, body: 5.6, mass: 180, sweep: 30, engines: 2, prop: false, high: false, wing: 362 },
  b788: { name: 'Boeing 787-8', wake: 'H', vref: 142, clean: 210, top: 310, climb: 2300, sink: 2200, span: 60.1, length: 56.7, body: 5.8, mass: 165, sweep: 32, engines: 2, prop: false, high: false, wing: 325 },
  b738: { name: 'Boeing 737-800', wake: 'M', vref: 138, clean: 205, top: 300, climb: 2400, sink: 2200, span: 35.8, length: 39.5, body: 3.8, mass: 62, sweep: 25, engines: 2, prop: false, high: false, wing: 125 },
  at72: { name: 'ATR 72-600', wake: 'M', vref: 107, clean: 150, top: 240, climb: 1400, sink: 1600, span: 27, length: 27.2, body: 2.8, mass: 21, sweep: 2, engines: 2, prop: true, high: true, wing: 61 },
  dh8d: { name: 'Dash 8-400', wake: 'M', vref: 118, clean: 165, top: 270, climb: 1900, sink: 1900, span: 28.4, length: 32.8, body: 2.7, mass: 27, sweep: 3, engines: 2, prop: true, high: true, wing: 63 },
  c208: { name: 'Cessna Caravan', wake: 'L', vref: 78, clean: 95, top: 160, climb: 900, sink: 1200, span: 15.9, length: 12.7, body: 1.7, mass: 3.6, sweep: 0, engines: 1, prop: true, high: true, wing: 26 },
};
/** Nautical miles behind a leader on the same path, by ICAO's wake categories. Three where no wake rule applies. */
export const spacing = (lead: Wake, next: Wake) => (lead === 'H' ? (next === 'H' ? 4 : next === 'M' ? 5 : 6) : lead === 'M' && next === 'L' ? 5 : 3);
