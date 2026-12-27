import * as THREE from 'three';
import { angle } from '../angle.js';

export const CAMERAS = ['Καμπίνα', 'Πίσω από το ταξί', 'Καπό', 'Προφυλακτήρας'];
const { clamp, damp } = THREE.MathUtils;
const ahead = new THREE.Vector3(), rotation = new THREE.Euler(0, 0, 0, 'YXZ');

// The same wall segments that stop the cab also stop the boom. Retraction is
// immediate, extension damped, so passing a door won't make the view jump.
export function clearance(car, dx, dz, length, rise) {
  const { x, z, city } = car, x2 = x + dx * length, z2 = z + dz * length;
  const minX = Math.min(x, x2), minZ = Math.min(z, z2), maxX = Math.max(x, x2), maxZ = Math.max(z, z2);
  const check = (walls) => {
    if (!walls) return;
    for (const w of walls.query(minX, minZ, maxX, maxZ)) {
      const u = w[2] - w[0], v = w[3] - w[1], det = dx * v - dz * u;
      if (Math.abs(det) < 1e-6) continue;
      const a = w[0] - x, b = w[1] - z;
      const d = (a * v - b * u) / det, k = (a * dz - b * dx) / det;
      if (d <= 0 || d > length || k < 0 || k > 1) continue;
      const y = car.pos.y + 1.2 + rise * d;
      if (w[5] > y + .4 || w[4] < y - .4 || (car.deck < -3 && w.length < 6)) continue;
      length = Math.max(.25, d - .55);
    }
  };
  check(city.rocks);
  check(city.south?.rocks);
  for (const ch of city.around(x, z, 180)) check(ch.walls), check(ch.rails);
  return length;
}

export class Outside {
  mode = 0;
  wide = 0;
  change(mode) {
    this.mode = mode;
    this.heading = this.boom = undefined;
    this.wide = 0;
  }
  aim(camera, car, gaze, dt, enabled, cabin) {
    const mode = enabled ? this.mode : 0;
    const speed = THREE.MathUtils.smoothstep(Math.abs(car.v), 1, 53);
    const target = (mode ? 12 : 7) * speed + (car.boost ? (mode ? 4 : 2) : 0);
    this.wide = enabled && !this.fixed ? damp(this.wide, target, 4, dt) : 0;
    const fov = angle(camera.aspect) + this.wide;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (!mode) {
      if (cabin && cabin.fov !== fov) {
        cabin.fov = fov;
        cabin.updateProjectionMatrix();
      }
      return;
    }
    if (mode === 1) {
      const h = this.heading ?? car.h;
      this.heading = h + Math.atan2(Math.sin(car.h - h), Math.cos(car.h - h)) * (1 - Math.exp(-7 * dt));
      const yaw = this.heading - gaze.yaw, dx = -Math.cos(yaw), dz = -Math.sin(yaw);
      const distance = 6.35 + Math.min(Math.abs(car.v) * .022, 1.2);
      const rise = clamp(.24 - gaze.pitch, .055, car.roofed ? .25 : .84);
      const reach = clearance(car, dx, dz, distance, rise);
      this.boom = Math.min(reach, damp(this.boom ?? reach, reach, 4, dt));
      const x = car.x + dx * this.boom, z = car.z + dz * this.boom;
      const lift = car.roofed ? .65 : 1.35;
      const y = Math.max(car.road(x, z) + .64, car.pos.y + 1.2 + this.boom * rise + Math.max(0, 4 - this.boom) * lift);
      camera.position.set(x, y, z);
      const look = Math.min(4.6, Math.max(0, this.boom - 2.8));
      const grade = car.road(car.x - dx * look, car.z - dz * look) - car.road(car.x, car.z);
      camera.lookAt(car.x - dx * look, car.pos.y + 1.13 + clamp(grade, -.5, .5), car.z - dz * look);
    } else {
      ahead.set(mode === 2 ? 1.04 : 2.27, mode === 2 ? 1.19 : .54, 0);
      camera.position.copy(ahead).applyQuaternion(car.quat).add(car.pos);
      rotation.set(gaze.pitch + (mode === 2 ? -.02 : .04), -Math.PI / 2 + gaze.yaw, 0);
      camera.quaternion.setFromEuler(rotation).premultiply(car.quat);
    }
  }
}
