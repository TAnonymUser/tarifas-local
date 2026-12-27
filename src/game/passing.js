import { apart } from './decks.js';

// Two reusable sources, even on a busy avenue. Sum the energy from each side,
// pitch the tyre sound after the strongest vehicle on that side.
export function passing(car, cars, mix) {
  const c = Math.cos(car.h), s = Math.sin(car.h), vx = car.v * c, vz = car.v * s;
  for (const ear of mix) {
    ear.energy = ear.peak = 0;
    ear.pitch = 400;
  }
  for (const o of cars) {
    const x = o.x - car.x, z = o.z - car.z, sq = x * x + z * z;
    if (sq > 32 * 32 || sq < .01 || apart(car, o)) continue;
    const dx = o.v * Math.cos(o.h) - vx, dz = o.v * Math.sin(o.h) - vz;
    const speed = Math.hypot(dx, dz);
    if (speed < 1) continue;
    const d = Math.sqrt(sq), pan = (z * c - x * s) / d, closing = -(x * dx + z * dz) / d;
    const heavy = o.len > 6, bike = o.len < 3, size = heavy ? 1.4 : bike ? .75 : 1;
    const loud = size * Math.min(1, speed / 18) * (1 - d / 32) / (1 + sq / 52);
    for (const ear of mix) {
      const power = loud * loud * (.5 + .47 * ear.side * pan);
      ear.energy += power;
      if (power > ear.peak) {
        ear.peak = power;
        ear.pitch = ((heavy ? 230 : bike ? 780 : 480) + 10 * Math.abs(o.v)) * 343 / (343 - Math.min(70, closing));
      }
    }
  }
  return mix;
}
