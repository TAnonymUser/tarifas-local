import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Storm } from './climate.js';
import { motor, tyreSound, windSound } from './motor.js';
import { setup, PRESETS } from '../cab/tuning.js';

test('one delayed thunder per bolt, switching away cancels it', () => {
  const s = new Storm(), thunder = [];
  const step = dt => s.update(dt,1,v=>thunder.push(v),()=>.5);
  assert.equal(step(3),1);
  assert.equal(s.angle,1);
  assert.ok(step(1)<.01);
  assert.equal(thunder.length,0);
  step(1); step(1);
  assert.equal(thunder.length,1);
  assert.ok(thunder[0]>0);
  assert.equal(step(14),1);
  s.reset();
  assert.equal(step(2),0);
  assert.equal(thunder.length,1);
});

test('engine orders change at the garage thresholds, including the race kit', () => {
  const kits = Object.values(PRESETS).map(v=>setup(v));
  kits.push(setup(PRESETS.Turbo,{},true));
  assert.deepEqual(kits.map(k=>motor(k).name),['I4','I6 Sport','I4 Turbo','V8 Race']);
  assert.deepEqual(kits.map(k=>motor(k).cylinders),[4,6,4,8]);
});

test('squeal follows slip, and wind rises with speed and exposure', () => {
  const tyre = (slip,wet=0)=>tyreSound({slip,v:16},wet);
  assert.equal(tyre(0).volume,0);
  assert.ok(tyre(1).volume<tyre(2).volume && tyre(2).volume>tyre(2,1).volume);
  assert.ok(tyre(1).pitch<tyre(2).pitch);
  assert.equal(windSound(0,.7).volume,0);
  assert.ok(windSound(20,0).volume<windSound(55,0).volume);
  assert.ok(windSound(55,0).volume<windSound(55,.7).volume);
});
