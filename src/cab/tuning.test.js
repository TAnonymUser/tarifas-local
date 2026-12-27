import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Car, TUNES } from './drive.js';
import { PRESETS, STOCK, estimate, nameOf, parts, setup } from './tuning.js';

const flat = { H: () => 0, around: () => [] };
const pedal = { gas: 1, brake: 0, steer: 0 };

test('garage estimates agree with the car on a flat road at different frame rates', () => {
  for (const hz of [20, 60]) {
    let last = { kmh: 0, seconds: Infinity };
    for (const profile of Object.values(PRESETS)) {
      const car = new Car(flat, null);
      car.kit = setup(profile);
      car.place(0, 0, 0);
      let hundred;
      for (let k = 1; k <= 150 * hz; k++) {
        car.update(1 / hz, pedal, 0, []);
        if (!hundred && car.v * 3.6 >= 100) hundred = k / hz;
      }
      const result = estimate(car.kit, TUNES.plain);
      assert.equal(Math.round(car.v * 3.6), result.kmh);
      assert.ok(Math.abs(hundred - result.seconds) < .07);
      assert.ok(result.seconds < last.seconds && result.kmh > last.kmh);
      if (profile === PRESETS.Turbo) {
        assert.equal(car.gear, 6);
        assert.equal(result.kmh, 198);
        car.kit = setup(STOCK);
        car.update(.05, pedal, 0, []);
        assert.equal(car.gear, 5);
        assert.ok(car.v < 55 && car.v > 50);
      }
      last = result;
    }
  }
});

test('each slider works independently and parts from passengers still help', () => {
  const values = parts({ engine: 9, grip: -1, brakes: '5', aero: null });
  assert.deepEqual(values, { ...STOCK, engine: 5 });
  assert.equal(nameOf(values), 'Δικό μου');
  assert.equal(nameOf(parts(null)), 'Εργοστασιακό');
  const top = (v) => estimate(setup(v), TUNES.plain).kmh;
  assert.ok(top(values) > top(STOCK) && top({ ...STOCK, aero: 4 }) > top(STOCK));
  const stop = (profile, bought) => {
    const car = new Car(flat, null);
    car.kit = setup(profile);
    car.brakes = car.tyres = bought;
    car.place(0, 0, 0);
    car.v = 20;
    for (let k = 0; k < 360 && car.v > .2; k++) car.update(1 / 60, { ...pedal, gas: 0, brake: 1 }, 1, []);
    return car.x;
  };
  assert.ok(stop(PRESETS.Turbo, true) < stop(PRESETS.Turbo, false));
  assert.ok(stop(PRESETS.Turbo, false) < stop(STOCK, false));
  assert.ok(setup({ ...STOCK, grip: 5 }).grip > setup(STOCK).grip);
});

test('a short steering correction at speed does not produce full lock', () => {
  const car = new Car(flat, null);
  car.place(0, 0, 0);
  car.v = 50;
  car.update(.04, { ...pedal, steer: 1 }, 0, []);
  const tap = car.steer;
  car.update(.25, { ...pedal, steer: 1 }, 0, []);
  assert.ok(tap > 0 && tap < .35 * car.steer);
  car.update(.1, pedal, 0, []);
  assert.equal(car.steer, 0);
});

test('Race reaches its seventh gear and matches the flat-road estimate, independently of screen rate', () => {
  for (const hz of [18, 60]) {
    const car = new Car(flat, null);
    car.kit = setup(PRESETS.Turbo, { drive: 2, rubber: 1 }, true);
    car.place(0, 0, 0);
    const prediction = estimate(car.kit, TUNES.plain);
    let sprint;
    for (let i = 1; i <= 85 * hz; i++) {
      car.update(1 / hz, pedal, 0, []);
      if (!sprint && car.v * 3.6 >= 100) sprint = i / hz;
    }
    assert.ok(Math.abs(sprint - prediction.seconds) <= 1 / hz + .01);
    assert.equal(car.gear, 7);
    assert.equal(Math.round(car.v * 3.6), prediction.kmh);
    assert.equal(prediction.kmh, 310);
  }
});

test('boost only works in Race with throttle, spends a finite tank, cools and recharges', () => {
  const car = new Car(flat, null);
  car.place(0, 0, 0);
  car.v = 20;
  const fire = { ...pedal, boost: true };
  car.update(.1, fire, 0, []);
  assert.equal(car.charge, 1);
  car.kit = setup(PRESETS.Turbo, { drive: 2 }, true);
  car.update(.1, { ...fire, brake: 1 }, 0, []);
  assert.equal(car.charge, 1);
  for (let i = 0; i < 310; ++i) car.update(1 / 60, fire, 0, []);
  assert.equal(car.charge, 0);
  assert.equal(car.boost, false);
  car.update(.5, pedal, 0, []);
  assert.equal(car.charge, 0);
  for (let i = 0; i < 19 * 60; ++i) car.update(1 / 60, pedal, 0, []);
  assert.equal(car.charge, 1);
});

test('manual respects the selected ratio and rejects a downshift above redline', () => {
  const car = new Car(flat, null);
  car.kit = setup(PRESETS.Turbo, { box: 1 });
  car.place(0, 0, 0);
  for (let i = 0; i < 300; i++) car.update(1 / 60, pedal, 0, []);
  assert.equal(car.gear, 1);
  assert.equal(Math.round(car.v * 3.6), 30);
  assert.ok(car.shift(1));
  for (let i = 0; i < 120; i++) car.update(1 / 60, pedal, 0, []);
  assert.ok(car.v * 3.6 > 40);
  assert.equal(car.shift(-1), false);
  assert.equal(car.gear, 2);
});

test('rain tyres, driven wheels and assists alter grip, stopping and slides', () => {
  const drive = (control, v, input, wet) => {
    const car = new Car(flat, null);
    car.place(0, 0, 0);
    car.v = v;
    car.kit = setup(PRESETS.Turbo, control, true);
    for (let i = 0; i < 35; i++) car.update(1 / 60, input, wet, []);
    return car;
  };
  const brake = { gas: 0, steer: 1, brake: 1 };
  const abs = drive({}, 20, brake, 1), lock = drive({ aids: 2 }, 20, brake, 1);
  assert.ok(abs.abs && !lock.abs && abs.v < lock.v && abs.h > lock.h);
  assert.ok(drive({ rubber: 2 }, 20, brake, 1).v < drive({ rubber: 1 }, 20, brake, 1).v);
  assert.ok(drive({ drive: 2 }, 0, pedal, 1).v > drive({}, 0, pedal, 1).v);
  assert.ok(drive({}, 0, pedal, 1).tcs);
  const road = { ...pedal, steer: 1 }, tail = { drive: 1, rubber: 3 };
  assert.ok(drive(tail, 15, road, 0).drift < drive({ ...tail, aids: 1 }, 15, road, 0).drift);
});
