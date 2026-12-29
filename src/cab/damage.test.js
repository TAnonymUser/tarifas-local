import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Car } from './drive.js';
import { Damage } from './damage.js';
import { estimate, PRESETS, setup } from './tuning.js';
import { dentState } from '../actors/dents.js';
import { Garage } from '../ui/garage.js';
import { Driving } from '../ui/driving.js';

const flat = { H: () => 0, around: () => [] };
const idle = { gas: 0, brake: 0, steer: 0 };
const hit = (force, way = [1, 0]) => ({ force, way });
const taxi = (damage) => {
  const car = new Car(flat, null);
  car.place(0, 0, 0);
  car.damage = damage;
  return car;
};

test('slow parking, missing directions and disabled collisions leave the taxi unchanged', () => {
  const d = new Damage();
  d.update(.1, [hit(3), {force: 14}], 0);
  assert.equal(d.worst, 0);
  const disabled = new Damage(false);
  disabled.update(.1, [hit(20)], 0);
  assert.equal(disabled.worst, 0);
  const a = taxi(disabled), b = taxi();
  for (const car of [a, b]) for (let i = 0; i < 180; i++) car.update(1 / 60, { ...idle, gas: 1, steer: .2 }, .4, []);
  for (const key of ['v', 'x', 'z', 'h']) assert.equal(a[key], b[key]);
});

test('the peak contact counts once per side, then a later crash adds damage', () => {
  const d = new Damage(), one = new Damage();
  d.update(.01, [hit(8), hit(8)], 0);
  d.update(.06, [hit(12), hit(6), hit(12, [0, -1])], 0);
  one.update(.01, [hit(12)], 0);
  assert.deepEqual(d.zones, [one.worst, 0, one.worst, 0]);
  d.update(.4, [hit(12)], 0);
  assert.equal(d.zones[0], 2 * one.worst);
  d.update(.4, [hit(75)], 0);
  assert.equal(d.worst, 1);
});

test('diagonal blows split between panels in local coordinates; a nudge from a peer is reversed', () => {
  const d = new Damage(), c = taxi(d);
  d.update(.02, [hit(13, [Math.SQRT1_2, Math.SQRT1_2])], Math.PI / 2);
  assert.ok(d.zones[0] > 0 && Math.abs(d.zones[0] - d.zones[2]) < 1e-10);
  assert.equal(d.zones[1] + d.zones[3], 0);
  d.repair();
  c.bumped([1, 0], 12);
  c.update(.01, idle, 0, []);
  d.update(.01, c.hits, c.h);
  assert.ok(d.zones[1] > 0);
  assert.equal(d.zones[0], 0);
});

test('a wall hit at road speed has the same effect at 20, 60 and 120 fps', () => {
  const crash = hz => {
    const c = taxi(new Damage());
    c.city = { ...flat, rocks: { query: () => [[6, -8, 6, 8, 5]] } };
    c.v = 15;
    for (let i = 0; i < hz; i++) {
      c.update(1 / hz, idle, 0, []);
      c.damage.update(1 / hz, c.hits, c.h);
    }
    assert.ok(c.damage.zones[0] > .6 && c.damage.zones[0] < .8);
    assert.deepEqual(c.damage.zones.slice(1), [0, 0, 0]);
    return c.damage.worst;
  };
  const results = [20, 60, 120].map(crash);
  assert.ok(Math.max(...results) - Math.min(...results) < .002);
});

test('power, braking and wheel alignment respond to the damaged panel and recover', () => {
  const d = new Damage();
  const drive = (v, input) => {
    const c = taxi(d);
    c.v = v;
    for (let i = 0; i < 90; i++) c.update(1 / 60, { ...idle, ...input }, 0, []);
    return c;
  };
  const fast = drive(0, { gas: 1 }), stop = drive(21, { brake: 1 });
  d.update(1, [hit(22)], 0);
  assert.ok(drive(0, { gas: 1 }).v < fast.v * .7);
  assert.ok(drive(21, { brake: 1 }).x > stop.x);
  assert.equal(drive(15, {}).h, 0);
  d.update(1, [hit(21, [0, 1])], 0);
  assert.ok(drive(15, {}).h > 0);
  d.repair();
  assert.equal(drive(0, { gas: 1 }).v, fast.v);
  assert.equal(drive(21, { brake: 1 }).x, stop.x);
  d.update(1, [hit(21, [0, -1])], 0);
  assert.ok(drive(15, {}).h < 0);
  d.update(1, [hit(21, [0, 1]), hit(25, [-1, 0])], 0);
  assert.equal(drive(15, {}).h, 0);
  assert.ok(d.grip >= .69 && d.brake >= .8);
});

test('the garage shows achievable performance without changing the kit or passenger parts', () => {
  const g = new Garage(true), c = taxi();
  g.attach(c);
  c.kit = setup(PRESETS.Turbo);
  c.brakes = c.tyres = true;
  const kit = { ...c.kit }, original = estimate(kit, c.tune);
  c.damage.update(1, [hit(20)], 0);
  const actual = estimate(c.kit, c.tune, g.damage);
  assert.ok(actual.kmh < original.kmh);
  assert.ok(actual.seconds > original.seconds);
  for (let i = 0; i < 1200; i++) c.update(.1, { ...idle, gas: 1 }, 0, []);
  assert.equal(Math.round(c.v * 3.6), actual.kmh);
  g.damage.repair();
  assert.deepEqual(c.kit, kit);
  assert.ok(c.brakes && c.tyres);
  assert.deepEqual(estimate(c.kit, c.tune, g.damage), original);
});

test('render data survives Float32 without changing indicators, other cabs or repaired cars', () => {
  const d = new Damage();
  assert.equal(dentState(127 * 32 + 1), 4065);
  d.update(1, [hit(19), hit(13, [-1, 0]), hit(7, [0, -1]), hit(21, [0, 1])], 0);
  for (const flags of [1, 3, 5, 7]) {
    const state = Math.fround(dentState(flags, d));
    assert.ok(state < 0);
    assert.equal(-state % 8, flags);
    assert.deepEqual([8, 256, 8192, 262144].map(k => Math.floor(-state / k) % 32), d.zones.map(n => Math.ceil(n * 31)));
  }
  d.repair();
  assert.equal(dentState(7, d), 7);
});

test('repair clears the dashboard inside the workshop, even without another driving frame', () => {
  const d = new Damage(), messages = [];
  const hud = { toast: message => messages.push(message) };
  const display = Object.assign(Object.create(Driving.prototype), {
    game: { car: taxi(d), hud, map: { open: false } }, worst: 0, damage: { hidden: true }
  });
  d.addEventListener('change', () => display.showDamage());
  d.update(.1, [hit(6)], 0);
  assert.equal(display.damage.hidden, false);
  assert.match(display.damage.textContent, /9%/);
  hud.card = { holds: true };
  d.repair();
  assert.equal(display.damage.hidden, true);
  assert.equal(display.damage.textContent, '');
  assert.equal(messages.length, 1);
});
