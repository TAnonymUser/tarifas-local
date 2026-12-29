// Only the driver's render-only taxi has no licence in the high bits of
// iState.w. A negative value marks four 5-bit dents above its three flags.
// The resulting 23-bit integer is exact in a Float32 instance attribute.
export function dentState(flags, damage) {
  if (!damage?.worst) return flags;
  const [front, back, left, right] = damage.zones;
  const level = v => Math.ceil(v * 31);
  return -(flags + 8 * (level(front) + 32 * (level(back) + 32 * (level(left) + 32 * level(right)))));
}

// Keep the original coordinates for painted lights, panel seams, glass and
// plates. The same deformation works at every LOD without copying meshes.
export const DENTS = `
  vec3 dentOffset = vec3(0.);
  if (iState.w < 0. && !rolls) {
    vec4 dents = mod(floor(-iState.w / vec4(8., 256., 8192., 262144.)), 32.) / 31.;
    vec3 p = position;
    float endHit = (p.x > 0. ? dents.x : dents.y) * smoothstep(1.48, 2.45, abs(p.x));
    float doorHit = (p.z < 0. ? dents.z : dents.w) * smoothstep(.44, .87, abs(p.z))
                  * (1. - smoothstep(.68, 1.48, abs(p.x))) * (1. - smoothstep(.83, 1.36, p.y));
    float crease = sin(17. * p.y + 3. * p.x + 2. * p.z);
    dentOffset.x -= sign(p.x) * endHit * (.36 + .05 * crease - .09 * abs(p.z));
    dentOffset.y += endHit * (.08 + .055 * cos(8. * p.z)) * smoothstep(.3, .87, p.y);
    dentOffset.z -= sign(p.z) * doorHit * (.17 + .045 * crease);
    objectNormal.y += crease * (.34 * endHit + .21 * doorHit);
  }`;
