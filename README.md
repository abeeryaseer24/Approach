# Approach

Dhaka air traffic control. Bring aircraft down to one runway through storms, wake and fuel emergencies, then take the controls and land one yourself.

- **Air traffic control**: a 3D airspace over Dhaka with holding stacks, departures, moving storms and five shifts. Drag from an aircraft to turn it. A computer controller can show you how.
- **Fly the approach**: a 737, ATR 72 or 777 on the way in to runway 14, from the cockpit, behind or beside the runway. Works with the keyboard, a gamepad, touch, or an RC transmitter on USB. Crosswind, gusts, a downburst, haze and night.
- **Wake**: the two vortices behind a landing jet, and what they do to the aircraft that follows.

## Run it

```
npm install
npm run dev
```

`npm test` runs the checks and `npm run build` makes a static site in `dist`.

The flight model and the wake are written in Rust, in `core/`, and compiled to WebAssembly. The compiled file is included, so Rust is only needed to change it: install Rust with the `wasm32-unknown-unknown` target, then `npm run core`.

## What it models

Six-axis flight at 240 steps a second with stall, ground effect, engine lag, gusts, wind that weakens near the ground, sprung wheels and tyres that slide. Vortex pairs with ground images, wind drift and decay. ICAO wake spacing by weight class.

The runway's direction and length follow Dhaka's real one. The entry points, airlines and procedures are invented. Do not use this for flight training or navigation.
