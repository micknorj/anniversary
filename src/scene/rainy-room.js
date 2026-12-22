import * as THREE from 'three';
import { RAIN_WINDOW, ROOM_WALL_Z } from './dimensions.js';
import { box, mesh, surface } from './props.js';

function nightExterior() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 480;
  const context = canvas.getContext('2d');
  const { width, height } = canvas;
  let seed = 4657;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#101926');
  sky.addColorStop(0.66, '#2a394d');
  sky.addColorStop(1, '#152132');
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  // The silhouettes and light sources are defocused in the texture itself.
  for (const layer of [
    { color: '#243244', horizon: 247, blur: 12 },
    { color: '#151f2b', horizon: 342, blur: 7 },
    { color: '#111923', horizon: 410, blur: 4 }
  ]) {
    context.filter = `blur(${layer.blur}px)`;
    context.fillStyle = layer.color;
    for (let x = -20; x < width; ) {
      const span = 24 + random() * 73;
      const top = layer.horizon + random() * 80 - 42;
      context.fillRect(x, top, span, height + 18 - top);
      x += span * (0.82 + random() * 0.25);
    }
  }
  context.filter = 'none';

  for (let i = 0; i < 32; i++) {
    const x = 8 + random() * (width - 16);
    const y = 243 + random() * 184;
    const radius = 5 + random() ** 2 * 19;
    const amber = i % 3 !== 0;
    const color = amber ? '180, 140, 97' : '130, 156, 181';
    const glow = context.createRadialGradient(x, y, 0, x, y, radius * 1.8);
    glow.addColorStop(0, `rgba(${color}, ${0.28 + random() * 0.26})`);
    glow.addColorStop(0.38, `rgba(${color}, 0.20)`);
    glow.addColorStop(1, `rgba(${color}, 0)`);
    context.fillStyle = glow;
    context.fillRect(x - radius * 2, y - radius * 2, radius * 4, radius * 4);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function wetGlass(exterior) {
  return new THREE.ShaderMaterial({
    uniforms: {
      exterior: { value: exterior },
      rainTime: { value: 0 },
      detail: { value: 2 }
    },
    vertexShader: `
      varying vec2 paneUv;
      varying vec3 panePosition;
      void main() {
        paneUv = uv;
        panePosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D exterior;
      uniform float rainTime;
      uniform float detail;
      varying vec2 paneUv;
      varying vec3 panePosition;

      vec3 cellSeed(vec2 cell) {
        vec3 p = fract(vec3(cell.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yzz) * p.zyx);
      }

      vec3 beads(vec2 uv, vec2 grid) {
        vec3 seed = cellSeed(floor(uv * grid));
        vec2 pos = fract(uv * grid) - (0.2 + seed.xy * 0.6);
        float radius = mix(0.055, 0.22, seed.z * seed.z);
        vec2 shape = pos / vec2(radius, radius * 1.16);
        float drop = (1.0 - smoothstep(0.58, 1.0, length(shape))) * step(0.25, seed.z);
        return vec3(shape * drop, drop);
      }

      vec3 runoff(vec2 uv, vec2 grid, float offset) {
        float column = floor(uv.x * grid.x);
        vec3 speed = cellSeed(vec2(column, offset));
        vec2 p = vec2(uv.x * grid.x, uv.y * grid.y + rainTime * mix(0.045, 0.115, speed.y));
        vec3 seed = cellSeed(floor(p) + offset);
        float channel = fract(p.x) - mix(0.2, 0.8, speed.x) + sin(p.y * 2.5 + speed.z * 6.28) * 0.045;
        float lag = fract(p.y) - (0.10 + 0.42 * seed.x);
        vec2 shape = vec2(channel / mix(0.065, 0.16, seed.y), lag / mix(0.022, 0.044, seed.x));
        float drop = 1.0 - smoothstep(0.4, 1.0, length(shape));
        float trail = (1.0 - smoothstep(0.008, 0.045, abs(channel)))
          * smoothstep(-0.012, 0.060, lag) * (1.0 - smoothstep(0.075, 0.36, lag));
        float present = step(0.71, seed.z);
        return vec3(shape * drop + vec2(channel * trail, 0.0), drop * 0.85 + trail * 0.25) * present;
      }

      void main() {
        vec3 water = beads(paneUv, vec2(71.0, 47.0)) * 0.66;
        water += runoff(paneUv, vec2(21.0, 4.0), 12.0);
        if (detail > 0.5) water += beads(paneUv + 0.137, vec2(126.0, 88.0)) * 0.36;
        if (detail > 1.5) water += runoff(paneUv, vec2(37.0, 5.0), 82.0) * 0.48;

        vec3 sight = normalize(cameraPosition - panePosition);
        vec2 parallax = sight.xy * vec2(0.039, 0.023);
        vec2 throughGlass = clamp(paneUv - parallax + water.xy * 0.011, 0.006, 0.994);
        vec3 color = texture2D(exterior, throughGlass).rgb;
        float shadow = smoothstep(0.0, 0.08, min(min(paneUv.x, paneUv.y), min(1.0 - paneUv.x, 1.0 - paneUv.y)));
        color *= mix(0.54, 0.92, shadow);
        float streak = (paneUv.x + paneUv.y * 0.31 - 0.40) * 5.9;
        float reflection = exp(-streak * streak) * (0.19 + sight.x * 0.12);
        color += vec3(0.043, 0.035, 0.027) * reflection * (0.55 + 0.2 * detail);
        color += vec3(0.035, 0.045, 0.057) * max(0.0, water.z * 0.42 - water.y * 0.37);
        // Match the window exposure between the direct render and the focus pass.
        gl_FragColor = vec4(color * 1.25, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

export function buildRainyRoom(scene) {
  const { left, right, bottom, top } = RAIN_WINDOW;
  const width = right - left;
  const height = top - bottom;
  const x = (left + right) / 2;
  const y = (bottom + top) / 2;
  const z = ROOM_WALL_Z;
  const wall = surface(0x4a3831, 0.99);
  const trim = surface(0x39322e, 0.69);
  const sash = surface(0x51473e, 0.65);
  const gasket = surface(0x211d1d, 0.88);
  const wallDepth = 0.12;
  const room = new THREE.Group();
  room.name = 'rainy-night-room';
  scene.add(room);

  for (const [x0, x1, y0, y1] of [
    [-6, left, -2.1, 3.9], [right, 6, -2.1, 3.9],
    [left, right, -2.1, bottom], [left, right, top, 3.9]
  ]) {
    const section = mesh(room, new THREE.BoxGeometry(x1 - x0, y1 - y0, wallDepth),
      wall, (x0 + x1) / 2, (y0 + y1) / 2, z - wallDepth / 2, false);
    section.name = x0 === right ? 'projection-wall' : 'room-wall';
  }

  for (const edge of [left, right]) {
    box(room, trim, 0.039, height + 0.040, 0.080, edge, y, z - 0.026, 0.004);
    box(room, gasket, 0.016, height, 0.022, edge + Math.sign(x - edge) * 0.023, y, z - 0.052, 0.002);
  }
  for (const edge of [bottom, top]) {
    box(room, trim, width + 0.038, 0.041, 0.080, x, edge, z - 0.026, 0.004);
    box(room, gasket, width - 0.042, 0.015, 0.022, x, edge + Math.sign(y - edge) * 0.024, z - 0.052, 0.002);
  }
  box(room, sash, width + 0.058, 0.026, 0.125, x, bottom - 0.012, z - 0.013, 0.004);
  box(room, sash, 0.030, height - 0.041, 0.043, x, y, z - 0.046, 0.004);

  const glassMaterial = wetGlass(nightExterior());
  const glass = mesh(room, new THREE.PlaneGeometry(width, height), glassMaterial, x, y, z - 0.071, false);
  glass.name = 'rain-window-glass';
  const bounce = new THREE.PointLight(0x829ebd, 0.055, 0.9);
  bounce.position.set(x + 0.13, bottom + 0.22, z + 0.15);
  room.add(bounce);
  return glass;
}
