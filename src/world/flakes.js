import * as THREE from 'three';

// A box of flakes fixed in world coordinates. Different speeds break up rows
// and the box wraps only at its edges, where the particles have already faded.
export function flakes(time, night) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: 4200 * 3 }, Math.random), 3));
  const snow = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { time, night }, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float opacity;
      void main(){
        float f = position.x + position.y;
        vec3 box = vec3(34., 19., 34.);
        vec3 wind = vec3(time * .62 + .39 * sin(time + f * 30.), -time * (.86 + position.x * .91), .44 * cos(time * .83 + f * 19.));
        vec3 p = mod(position * box + wind - cameraPosition, box) - box * .5;
        float d = length(p);
        opacity = smoothstep(.8, 2.6, d) * (1. - smoothstep(10., 17., d));
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + p, 1.);
        gl_PointSize = clamp((10. + 25. * position.z) / max(d, .8), 1.4, 10.);
      }`,
    fragmentShader: `
      uniform float night;
      varying float opacity;
      void main(){
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(vec3(.86, .93, 1.) * (1.22 - .75 * night), opacity * (1. - smoothstep(.17, .50, r)) * .88);
      }`,
  }));
  snow.frustumCulled = false;
  snow.visible = false;
  snow.renderOrder = 5;
  return snow;
}
