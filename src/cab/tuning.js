// The garage is local to this browser. The cab model and the parts from passengers stay independent.
export const PRESETS = {
  'Εργοστασιακό': { engine: 0, aero: 0, grip: 0, brakes: 0 },
  'Sport': { engine: 3, aero: 2, grip: 3, brakes: 3 },
  'Turbo': { engine: 5, aero: 5, grip: 5, brakes: 5 },
};
const STORE = 'tarifas-garage-v1';
export const STOCK = PRESETS['Εργοστασιακό'];
export const localGarage = ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);

export function parts(raw) {
  const values = {};
  for (const key of Object.keys(STOCK)) {
    const n = raw?.[key];
    values[key] = Number.isInteger(n) ? Math.min(5, Math.max(0, n)) : 0;
  }
  return values;
}
export function readParts() {
  try { return parts(JSON.parse(localStorage.getItem(STORE))); } catch { return parts(); }
}
export function saveParts(values) {
  try { localStorage.setItem(STORE, JSON.stringify(parts(values))); return true; } catch { return false; }
}
export const nameOf = (values) => Object.keys(PRESETS).find((key) => Object.keys(STOCK).every((p) => values[p] === PRESETS[key][p])) || 'Δικό μου';

// Low gears are traction limited. Better airflow helps most at high speed.
// All coefficients are relative to the cab one actually has.
export function setup({ engine, aero, grip, brakes }, control = {}, race = false) {
  return {
    ...handling(control), race,
    low: (race ? 5.9 : 3.7) * (1 + engine * .17), power: (race ? 114 : 46) * (1 + engine * .26),
    limit: (race ? 31 : 0) + 3 * engine, drag: (race ? .00059 : .0011) * (1 - aero * .10),
    grip: 1 + grip * .05, brake: 1 + brakes * .09, sixth: race || engine >= 3 || aero >= 3,
  };
}
export const thrust = (kit, v, limit) => v > Math.min(kit.race ? 86 : 55, limit + kit.limit) ? 0 : Math.min(kit.low, kit.power / (v + 3));

// Full throttle, level road. Use the same drag, rolling resistance and rev limiter as Car.step.
export function estimate(kit, tune, damage) {
  const pull = tune.pull * (damage?.power ?? 1);
  const acceleration = (v) => pull * thrust(kit, v, tune.most) - kit.drag * tune.drag * v * v - .14;
  let lo = 0, hi = kit.race ? 87 : 56;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (acceleration(mid) > 0) lo = mid;
    else hi = mid;
  }
  let steps = 0, load = 0;
  const mu = tyreGrip(kit, 0, false) * (damage?.grip ?? 1);
  for (let v = 0; v < 100 / 3.6 && steps < 6000; steps++) {
    const capacity = traction(kit, mu, load), push = pull * thrust(kit, v, tune.most);
    const spin = kit.aids ? Math.max(0, Math.min(1, push / capacity - 1)) : 0;
    const a = Math.min(push, capacity) * (1 - .23 * spin) - kit.drag * tune.drag * v * v - .14;
    load += (a - load) * 9 / 120;
    v += a / 120;
  }
  return { kmh: Math.round(lo * 3.6), seconds: steps < 6000 ? steps / 120 : Infinity };
}

// Additional controls live in a separate record so existing four-slider builds survive upgrades.
export const OPTIONS = {
  drive: ['Κίνηση', ['FWD', 'RWD', 'AWD']],
  rubber: ['Ελαστικά', ['Δρόμου', 'Sport', 'Βροχής', 'Drift']],
  box: ['Κιβώτιο', ['Αυτόματο', 'Χειροκίνητο']],
  aids: ['Βοηθήματα', ['Όλα', 'Μόνο ABS', 'Κανένα']],
  paint: ['Αμάξωμα', ['Ταξί', 'Κόκκινο', 'Μπλε', 'Μαύρο', 'Λευκό']],
};
export const PAINT = [null, '#cf3026', '#297cca', '#24272e', '#e8e5de'];
export function handling(raw) {
  return Object.fromEntries(Object.entries(OPTIONS).map(([k, [, choices]]) => {
    const n = raw?.[k];
    return [k, Number.isInteger(n) && n >= 0 && n < choices.length ? n : 0];
  }));
}

export function tyreGrip(kit, wet, bought) {
  const grip = .95 - .34 * wet * (bought ? .5 : 1);
  return grip * [1, 1.09 - .24 * wet, .96 + .24 * wet, .85 - .04 * wet][kit.rubber];
}

// Front load falls on acceleration. A powered rear axle can use the transferred load.
export function traction(kit, mu, accel) {
  const transfer = Math.max(-.13, Math.min(.13, accel * .016));
  return mu * 9.81 * kit.grip * [.78 - transfer, .68 + transfer, 1][kit.drive];
}
export const factory = setup(STOCK);
