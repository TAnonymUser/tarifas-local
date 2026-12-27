import { HALF } from './springs.js';

const hash = n => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

// Positions are anchored to road coordinates, independent of tile loading order.
export function potholes(nav, x, z, radius = 88) {
  const seen = new Set(), holes = [];
  for (const { e } of nav.hash.query(x - radius, z - radius, x + radius, z + radius)) {
    if (seen.has(e) || e.len < 26 || !e.fwd.length || e.cls > 5) continue;
    seen.add(e);
    const [a, b] = e.pts[0], seed = Math.round(a * 31 + b * 73 + e.len * 13);
    const lanes = [...e.fwd, ...e.bwd.map(n => -n)];
    for (let s = 11 + hash(seed) * 61; s < e.len - 8; s += 58 + 76 * hash(seed + s)) {
      const [cx, cz, dx, dz] = nav.at(e, s), k = seed + Math.floor(s);
      if ((cx - x) ** 2 + (cz - z) ** 2 > radius ** 2) continue;
      const lane = lanes[Math.floor(hash(k) * lanes.length)];
      const offset = lane + (hash(k + 3) < .5 ? -.76 : .76) + (hash(k + 2) - .5) * .28;
      if (Math.abs(offset) > e.hw - .38) continue;
      holes.push({ x: cx - dz * offset, z: cz + dx * offset, r: .36 + .20 * hash(k + 4), depth: .042 + .044 * hash(k + 5), seed: k });
    }
  }
  return holes.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - (b.x - x) ** 2 - (b.z - z) ** 2).slice(0, 40);
}

// Evaluate each contact patch during the collision substeps. A short dip can
// fit entirely between two rendered frames at highway speed.
export function strike(car, cos, sin) {
  if (!car.holes?.length || Math.abs(car.v) < .5) return;
  for (const p of car.holes) {
    const dx = p.x - car.x, dz = p.z - car.z;
    if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4 || Math.abs((car.deck || 0) - p.deck) > 1.5) continue;
    const x = dx * cos + dz * sin, z = dz * cos - dx * sin;
    const d = Math.hypot(Math.abs(x) - HALF, Math.abs(z) - .78);
    const wheel = (x > 0 ? 1 : 2) * (z > 0 ? 1 : -1);
    if (d >= p.r) { p.contact = 0; continue; }
    if (p.contact === wheel) continue;
    p.contact = wheel;
    const impact = Math.min(1, Math.abs(car.v) / 17) * p.depth * (1 - .63 * Math.min(1, Math.abs(Math.abs(z) - .78) / p.r));
    const springs = car.springs;
    springs.vy -= impact * 6.5;
    springs.vp -= Math.sign(x) * impact * 5.2;
    springs.vr -= Math.sign(z) * impact * 5.6;
    car.v *= 1 - impact * .095;
    car.bump = Math.max(car.bump || 0, impact * 11);
  }
}
