# Approach

Twenty-one flying labs: control the traffic, fly the aircraft, and see why any of it works. Everything is in 3D, runs in the browser and can be changed while it runs.

Open it: https://abeeryaseer24.github.io/Approach/

**Control the traffic.** Bring everyone down to one runway at Dhaka through storms, wake and fuel emergencies. Keep crossing aircraft apart high over the coast. Watch a holding stack grow when arrivals outpace the runway, and see the collision box tell one crew to climb and the other to descend.

**In the cockpit.** Land a 737, ATR 72 or 777 with a keyboard, gamepad, touch or an RC transmitter on USB. Lose an engine and choose between going and stopping. Glide with no engines at all, fly through a downburst, and follow the two landing beams. Bring down a helicopter whose engine has stopped, steer a balloon by height alone, take a rocket to orbit, and bring a capsule home from the Moon.

**How flying works.** Air round a wing until it stalls, the spinning wake behind a heavy jet, shortest and quickest paths round the Earth, and six ways to fill a cabin. The inside of a jet engine, how an airliner is balanced, folding a good paper plane, and a flock that nobody leads.

## Run it

Needs Node 24 or newer.

```
npm ci
npm run dev      # http://localhost:5204
npm test         # model checks
npm run build    # static site in dist/
```

The flight model and the wake are written in Rust and compiled to WebAssembly. The compiled file is in the repository. To change it, install the `wasm32-unknown-unknown` target and run `npm run core`.

## The physics

- **Flying**: six-axis flight at 240 steps a second, with stall, ground effect, engine lag, gusts, sprung wheels and tyres that slide.
- **Wake**: vortex pairs with ground images, wind drift and decay, and the ICAO spacing by weight class.
- **Upper sector**: all pairs run forward six minutes, and a controller that takes the smallest change that keeps everyone clear.
- **Collision box**: time to closest approach, with the TCAS II thresholds for high altitude.
- **Go or stop**: both choices integrated from the same failure, with V1 where they need the same runway.
- **Downburst**: Oseguera and Bowles, 1988. **Wing**: exact flow for a Joukowski section, with a simple stall rule.
- **Rockets**: two stages with drag, a gravity turn and closed steering to the chosen height. **Coming home**: planar entry with Sutton and Graves heating.
- **Jet engine**: a station by station cycle with typical losses. **Helicopter**: blade element and momentum theory, with the energy left in the rotor.
- **Paper plane**: Stengel's model. **Flock**: Reynolds' three rules, with the seven neighbours measured in starlings.
- **Routes**: great circles, constant headings, and a search for the quickest path through a wind belt.

## Limits

- The runway's direction and length follow Dhaka's real one. The entry points, airlines and procedures are invented.
- Each page says at the bottom what it leaves out.
- Not for flight training or navigation.

## Layout

- `core` Rust flight and wake
- `src/model` the models, with their tests
- `src/labs` one file for each new 3D page
- `src/lab` the 3D stage, materials and controls they share
- `src/views` traffic control, flying and wake
