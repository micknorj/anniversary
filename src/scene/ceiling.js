import * as THREE from 'three';
import { ROOM_WALL_Z } from './dimensions.js';

export function buildCeiling(scene) {
  const room = new THREE.Group();
  const height = 1.58;
  const front = 3.35;
  const halfWidth = 3.1;
  const depth = front - ROOM_WALL_Z;
  const center = (front + ROOM_WALL_Z) / 2;
  const material = new THREE.ShaderMaterial({
    uniforms: { reflectionTime: { value: 0 }, lampGlow: { value: 1 }, detail: { value: 2 } },
    vertexShader: `
      varying vec2 ceilingPoint;
      void main() {
        ceilingPoint = (modelMatrix * vec4(position, 1.0)).xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float reflectionTime;
      uniform float lampGlow;
      uniform float detail;
      varying vec2 ceilingPoint;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 cell = floor(p);
        vec2 blend = fract(p);
        blend = blend * blend * (3.0 - 2.0 * blend);
        return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), blend.x),
          mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0)), blend.x), blend.y);
      }

      void main() {
        vec2 p = ceilingPoint;
        vec2 fromWindow = (p - vec2(-0.70, -0.08)) * vec2(0.88, 1.20);
        vec2 fromLamp = (p - vec2(-0.53, 0.39)) * vec2(0.92, 0.87);
        float windowLight = exp(-dot(fromWindow, fromWindow));
        float warmth = lampGlow * exp(-dot(fromLamp, fromLamp));
        vec2 flow = vec2(reflectionTime * 0.034, reflectionTime * 0.019);
        float rain = noise(p * vec2(3.6, 2.3) + flow);
        if (detail > 0.5) rain = mix(rain, noise(p * vec2(5.6, 3.2) - flow * 0.7 + 9.6), 0.37);
        float textureGrain = (noise(p * 73.0) - 0.5) * 0.0028;
        vec3 color = vec3(0.049, 0.037, 0.030) + textureGrain;
        color += vec3(0.075, 0.043, 0.024) * warmth;
        color += vec3(0.029, 0.041, 0.052) * windowLight * (0.62 + rain * 0.65);
        float seam = smoothstep(0.0, 0.20, p.y + ${-ROOM_WALL_Z});
        gl_FragColor = vec4(color * mix(0.72, 1.0, seam), 1.0);
        #include <colorspace_fragment>
      }
    `
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 2, depth), material);
  ceiling.position.set(0, height, center);
  ceiling.rotation.x = Math.PI / 2;
  room.add(ceiling);
  const wall = new THREE.MeshStandardMaterial({ color: 0x4a3831, roughness: 0.99 });
  for (const direction of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(depth, 2.26), wall);
    side.position.set(direction * halfWidth, 0.45, center);
    side.rotation.y = -direction * Math.PI / 2;
    room.add(side);
  }
  const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 2, 2.26), wall);
  frontWall.position.set(0, 0.45, front);
  frontWall.rotation.y = Math.PI;
  room.add(frontWall);
  room.visible = false;
  scene.add(room);
  return { room, ceiling, uniforms: material.uniforms };
}
