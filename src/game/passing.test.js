import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passing } from './passing.js';

test('tyre noise follows the side, speed and height of a passing vehicle', () => {
  const cab = { x: 0, z: 0, h: 0, v: 10 };
  const hear = (other) => passing(cab, [{ x: 6, z: 3, h: Math.PI, v: 10, len: 4, ...other }], [{ side: -1 }, { side: 1 }]);
  const [left, right] = hear({});
  assert.ok(right.energy > left.energy);
  assert.ok(hear({ z: -3 })[0].energy > left.energy);
  assert.ok(right.pitch > hear({ x: -6 })[1].pitch);
  assert.equal(hear({ h: 0 })[1].energy, 0);
  assert.equal(hear({ x: 50 })[1].energy, 0);
  assert.equal(hear({ deck: 5 })[1].energy, 0);
});
