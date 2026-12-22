import * as THREE from 'three';

function texture(width, height, paint, linear = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  paint(context, width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  return map;
}

function noise(x, y) {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function smoothNoise(x, y) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const u = THREE.MathUtils.smootherstep(x - column, 0, 1);
  const v = THREE.MathUtils.smootherstep(y - row, 0, 1);
  const top = THREE.MathUtils.lerp(noise(column, row), noise(column + 1, row), u);
  const bottom = THREE.MathUtils.lerp(noise(column, row + 1), noise(column + 1, row + 1), u);
  return THREE.MathUtils.lerp(top, bottom, v);
}

export function walnut() {
  const map = texture(1536, 768, (context, width, height) => {
    const image = context.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const bend = 12 * smoothNoise(x / 470, y / 165)
          + 3 * smoothNoise(x / 185, y / 48);
        const grain = y + bend;
        const broad = smoothNoise(x / 520, grain / 37);
        const bands = smoothNoise(x / 330, grain / 8);
        const pores = smoothNoise(x / 84, grain * 1.1);
        const fiber = Math.pow(0.5 + 0.5 * Math.sin(grain * 0.93 + bands * 4), 8);
        const contrast = broad * 19 + bands * 15 + pores * 9 - fiber * 5;
        const detail = contrast + noise(x, y) * 3;
        const offset = (y * width + x) * 4;
        image.data[offset] = 53 + detail;
        image.data[offset + 1] = 30 + detail * 0.62;
        image.data[offset + 2] = 20 + detail * 0.37;
        image.data[offset + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  });
  map.anisotropy = 8;
  return map;
}

export function contactTexture() {
  return texture(128, 128, (context) => {
    const fade = context.createRadialGradient(64, 64, 4, 64, 64, 64);
    fade.addColorStop(0, 'rgba(14,8,5,0.9)');
    fade.addColorStop(0.5, 'rgba(14,8,5,0.52)');
    fade.addColorStop(1, 'rgba(14,8,5,0)');
    context.fillStyle = fade;
    context.fillRect(0, 0, 128, 128);
  });
}

export function roomReflection() {
  const map = texture(512, 256, (context, width, height) => {
    context.fillStyle = '#231b16';
    context.fillRect(0, 0, width, height);
    const field = context.createLinearGradient(0, 0, 0, height);
    field.addColorStop(0, '#352b25');
    field.addColorStop(0.5, '#605148');
    field.addColorStop(1, '#23150e');
    context.fillStyle = field;
    context.fillRect(0, 0, width, height);

    const lamp = context.createRadialGradient(354, 81, 1, 354, 81, 37);
    lamp.addColorStop(0, '#ffe0a5');
    lamp.addColorStop(0.34, '#c7955c');
    lamp.addColorStop(1, '#c7955c00');
    context.fillStyle = lamp;
    context.fillRect(314, 41, 80, 80);
    context.fillStyle = '#ffe2b6';
    context.beginPath();
    context.ellipse(354, 81, 10, 5, 0.25, 0, Math.PI * 2);
    context.fill();

    const bounce = context.createRadialGradient(139, 122, 1, 139, 122, 78);
    bounce.addColorStop(0, '#b5896699');
    bounce.addColorStop(0.43, '#89664d66');
    bounce.addColorStop(1, '#89664d00');
    context.fillStyle = bounce;
    context.fillRect(60, 43, 158, 158);
  });
  map.mapping = THREE.EquirectangularReflectionMapping;
  return map;
}
