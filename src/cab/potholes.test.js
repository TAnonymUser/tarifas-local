import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Car } from './drive.js';
import { setup, PRESETS } from './tuning.js';

const flat = { H: () => 0, around: () => [] };
const input = { gas: 0, brake: 0, steer: 0 };

function drive(z,deck=0) {
  const car = new Car(flat,null);
  car.place(0,0,0);
  car.v=70;
  car.holes=[{x:3.1,z,deck,r:.39,depth:.078}];
  car.update(.05,input,0,[]);
  return car;
}

test('at 252 km/h a pothole under one wheel moves the body and slows the cab even at 20 fps', () => {
  const right=drive(.78), left=drive(-.78), between=drive(0), bridge=drive(.78,5);
  assert.ok(right.bump>.7 && left.bump>.7);
  assert.ok(right.v < between.v && right.springs.up < 0 && right.springs.nod < 0);
  assert.ok(left.springs.sway*right.springs.sway<0);
  assert.equal(bridge.v,between.v);
  assert.equal(bridge.springs.sway,0);
  assert.equal(between.springs.up,0);
});

test('snow reduces available braking force even with the same road moisture', () => {
  const brake = snow => {
    const car = new Car(flat,null);
    car.place(0,0,0);
    car.v=21;
    car.snow=snow;
    for (let k=0;k<60;k++) car.update(1/60,{...input,brake:1},.52,[]);
    return car.v;
  };
  assert.ok(brake(true)>brake(false)+1);
});

test('holding a manual gear reaches the limiter, lifting the throttle releases it', () => {
  const car = new Car(flat,null);
  car.place(0,0,0);
  car.kit = setup(PRESETS.Turbo,{box:1});
  for (let k=0;k<280;k++) car.update(1/60,{...input,gas:1},0,[]);
  assert.equal(car.gear,1);
  assert.equal(car.limiter,true);
  car.update(1/60,input,0,[]);
  assert.equal(car.limiter,false);
});
