import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Outside, clearance } from './outside.js';
import { angle } from '../angle.js';

const wall = [-4, -3, -4, 3, 10, 0];
const car = {
  x: 0, z: 0, h: 0, v: 50, pos: new THREE.Vector3(), quat: new THREE.Quaternion(),
  road: () => 0, city: { around: () => [{ walls: { query: () => [wall] } }] },
};
test('a trailing camera pulls in before a wall without reacting to the floor above', () => {
  assert.equal(clearance(car, -1, 0, 7, .3), 3.45);
  assert.equal(clearance(car, 1, 0, 7, .3), 7);
  assert.equal(clearance({ ...car, pos: new THREE.Vector3(0, 12, 0) }, -1, 0, 7, .3), 7);
});
test('all external cameras follow the car, widen at speed and restore the cabin lens', () => {
  const cam = new THREE.PerspectiveCamera(54, 1.6), rig = new Outside(), gaze = { yaw: 0, pitch: -.06 };
  for (const i of [1, 2, 3]) {
    rig.change(i);
    rig.aim(cam, car, gaze, .1, true);
    assert.ok(cam.fov > angle(cam.aspect));
    assert.ok(cam.position.y > .45);
    assert.ok(cam.getWorldDirection(new THREE.Vector3()).x > .7);
    if (i === 1) assert.ok(cam.position.x > -4 && cam.position.x < 0);
    else assert.ok(cam.position.x > 0);
  }
  rig.change(0);
  const cab = new THREE.PerspectiveCamera();
  rig.aim(cam, car, gaze, .1, true, cab);
  assert.ok(cam.fov > angle(cam.aspect));
  assert.equal(cab.fov, cam.fov);
  rig.fixed = true;
  rig.aim(cam, car, gaze, .1, true, cab);
  assert.equal(cam.fov, angle(cam.aspect));
  assert.equal(cab.fov, cam.fov);
});
