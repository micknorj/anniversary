import * as THREE from 'three';
import { memoryFont } from '../typography.js';
import { createCameraMotion } from './camera.js';
import { buildCeiling } from './ceiling.js';
import { createFocus } from './focus.js';
import { anniversaryEnvelope, dropEnvelope, fadeInProjector, miniatureProjector } from './final-props.js';
import { createWallProjection } from './projection.js';
import { createAdaptiveQuality, qualityTiers } from './quality.js';
import { buildRainyRoom } from './rainy-room.js';
import { box, chocolate, compactCamera, instantCamera, lamp, mesh, phone, surface } from './props.js';
import { makePhotoboothSet } from './photobooth.js';
import { makePopcorn } from './popcorn.js';
import { contactTexture, roomReflection, walnut } from './textures.js';

function contact(scene, map, prop, width, depth, opacity, zOffset = 0) {
  const material = new THREE.MeshBasicMaterial({
    map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
  });
  const shadow = mesh(scene, new THREE.PlaneGeometry(width, depth), material,
    prop.position.x, 0.0005, prop.position.z + zOffset, false);
  shadow.rotation.x = -Math.PI / 2;
  shadow.rotateZ(prop.rotation.y);
  return shadow;
}

function lightDesk(scene) {
  scene.add(new THREE.HemisphereLight(0xe1cbbb, 0x483028, 0.84));
  const indirect = new THREE.DirectionalLight(0xffe3cb, 0.57);
  indirect.position.set(0.75, 1.3, 0.85);
  scene.add(indirect);

  const key = new THREE.SpotLight(0xffd3a0, 2.35, 2.7, 1.04, 0.81);
  key.position.set(-0.525, 0.334, -0.223);
  key.target.position.set(-0.19, -0.12, 0.03);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.06;
  key.shadow.camera.far = 2.4;
  key.shadow.normalBias = 0.0015;
  key.shadow.bias = -0.00009;
  key.shadow.radius = 3;
  scene.add(key, key.target);

  const spill = new THREE.PointLight(0xffbf84, 0.16, 1.4);
  spill.position.set(-0.54, 0.337, -0.254);
  scene.add(spill);
  return { key, spill };
}

function buildSet(scene, projector, letter, booth, lampFixture, popcorn) {
  const wood = new THREE.MeshStandardMaterial({ map: walnut(), roughness: 0.83 });
  const side = surface(0x42291e, 0.82);
  box(scene, wood, 1.91, 0.045, 1.09, 0, -0.0225, -0.015, 0.011);
  box(scene, side, 1.84, 0.093, 0.982, 0, -0.083, -0.034, 0.005);
  box(scene, wood, 1.83, 0.051, 0.009, 0, -0.078, 0.469, 0.002);
  for (const x of [-0.872, 0.872]) {
    box(scene, side, 0.069, 0.62, 0.074, x, -0.368, 0.415);
  }
  const floor = mesh(scene, new THREE.PlaneGeometry(12, 8), surface(0x291f1c), 0, -0.675, 0);
  floor.rotation.x = -Math.PI / 2;

  const contactMap = contactTexture();
  const props = [
    [lampFixture, 0.34, 0.32, 0.8],
    [phone(scene), 0.177, 0.29, 0.82],
    [chocolate(scene), 0.234, 0.295, 0.72],
    [popcorn.prop, 0.22, 0.19, 0.69],
    [compactCamera(scene), 0.247, 0.158, 0.83],
    [instantCamera(scene), 0.35, 0.31, 0.87, 0.034],
    [booth.doll, 0.174, 0.153, 0.76],
    [projector, 0.236, 0.173, 0.76],
    [letter, 0.29, 0.19, 0.62]
  ];
  const memories = new Map();
  for (const [object, width, depth, opacity, offset] of props) {
    const shadow = contact(scene, contactMap, object, width, depth, opacity, offset);
    shadow.visible = object.visible;
    if (object !== booth.doll) memories.set(object.name, { object, shadow });
  }
  memories.set('photobooth', { object: booth.papers });
  return memories;
}

function createNotification(phone, appName) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  const wallpaper = context.createLinearGradient(0, 0, 256, 512);
  wallpaper.addColorStop(0, '#5f514c');
  wallpaper.addColorStop(1, '#212227');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const screen = mesh(phone, new THREE.PlaneGeometry(0.104, 0.211),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), 0, 0.01915, 0, false);
  screen.rotateX(-Math.PI / 2);
  screen.visible = false;
  return (visible, message = appName) => {
    screen.visible = visible;
    if (!visible) return;
    context.fillStyle = wallpaper;
    context.fillRect(0, 0, 256, 512);
    context.fillStyle = '#d9cfc3';
    context.beginPath();
    context.roundRect(14, 85, 228, 61, 12);
    context.fill();
    context.fillStyle = '#3b312e';
    context.font = `23px ${memoryFont}`;
    context.fillText(message, 28, 123, 199);
    texture.needsUpdate = true;
  };
}

export function mountDesk(viewport, clock, reduceMotion, appName, onDraw, initialQuality) {
  const webkit = /AppleWebKit/i.test(navigator.userAgent)
    && (!/Chrome|Chromium|Edg|OPR/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  const renderer = new THREE.WebGLRenderer({ antialias: !webkit, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  viewport.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x251a16);
  scene.environment = roomReflection();
  scene.environmentIntensity = 0.58;
  const { key, spill } = lightDesk(scene);
  const rainGlass = buildRainyRoom(scene);
  const ceiling = buildCeiling(scene);
  const lampShadow = key.shadow;
  const deskLamp = lamp(scene);
  const projector = miniatureProjector(scene);
  const letter = anniversaryEnvelope(scene);
  const booth = makePhotoboothSet(scene);
  const popcorn = makePopcorn(scene);
  const memories = buildSet(scene, projector.prop, letter.prop, booth, deskLamp.fixture, popcorn);
  const notification = createNotification(memories.get('instagram').object, appName);

  const camera = new THREE.PerspectiveCamera(39, 1, 0.04, 16);
  const focus = renderer.extensions.has('EXT_color_buffer_float') ? createFocus(renderer, scene, camera) : null;
  const motion = createCameraMotion(camera, clock, render, reduceMotion);
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const point = new THREE.Vector3();
  const hitObjects = [...memories.values()].map(({ object }) => object).concat(booth.doll);
  const deskPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.002);
  let pendingQuality;
  let previousMotionTime;
  let profileFrames = 0;
  const quality = createAdaptiveQuality((tier) => { pendingQuality = tier; }, webkit ? 'medium' : 'high');
  const rainFrustum = new THREE.Frustum();
  const rainView = new THREE.Matrix4();
  let rainStarted = false;
  let rainFrame;
  let lastRain;
  let lastDraw;
  let endingSample;

  function hasVisibleRain() {
    rainView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    rainFrustum.setFromProjectionMatrix(rainView);
    return rainFrustum.intersectsObject(rainGlass)
      || (ceiling.room.visible && rainFrustum.intersectsObject(ceiling.ceiling));
  }

  function scheduleRain() {
    if (rainFrame !== undefined || !rainStarted || reduceMotion.matches || document.hidden || !hasVisibleRain()) return;
    rainFrame = requestAnimationFrame(updateRain);
  }

  function updateRain(now) {
    rainFrame = undefined;
    if (reduceMotion.matches || document.hidden || !hasVisibleRain()) {
      lastRain = undefined;
      return;
    }
    lastRain ??= now;
    const elapsed = now - lastRain;
    const interval = 1000 / qualityTiers[currentTier].rainFps;
    if (elapsed >= interval) {
      const step = elapsed - elapsed % interval;
      const seconds = Math.min(step, 250) / 1000;
      if (rainFrustum.intersectsObject(rainGlass)) rainGlass.material.uniforms.rainTime.value += seconds;
      if (ceiling.room.visible) ceiling.uniforms.reflectionTime.value += seconds;
      lastRain += step;
      if (performance.now() - lastDraw > 12) render(false, true);
    }
    scheduleRain();
  }

  function syncRain() {
    if (rainFrame !== undefined) cancelAnimationFrame(rainFrame);
    rainFrame = lastRain = undefined;
    scheduleRain();
  }

  function render(active = false, rainOnly = false) {
    if (active) {
      const now = performance.now();
      if (import.meta.env.DEV && previousMotionTime !== undefined && now - previousMotionTime >= 4
        && now - previousMotionTime <= 150) {
        if (profileFrames >= 360) {
          performance.clearMeasures('memory-desk-active-frame');
          profileFrames = 0;
        }
        performance.measure('memory-desk-active-frame', { start: previousMotionTime, end: now });
        profileFrames++;
        if (profileFrames % 32 === 0) {
          const durations = performance.getEntriesByName('memory-desk-active-frame').slice(-32)
            .map(({ duration }) => duration).sort((a, b) => a - b);
          console.debug('Memory Desk render sample', JSON.stringify({
            tier: currentTier,
            frames: durations.length,
            medianMs: durations[15],
            p75Ms: durations[23],
            jsHeapMiB: performance.memory?.usedJSHeapSize / 1048576
          }));
        }
      }
      previousMotionTime = now;
      quality.sample(now);
    }
    if (pendingQuality) applyQuality();
    const { distance, strength } = motion.update();
    if (rainOnly) renderer.shadowMap.autoUpdate = false;
    try {
      if (focus && strength > 0.02 && (!webkit || currentTier === 'high')) focus.render(distance, strength);
      else renderer.render(scene, camera);
    } finally {
      if (rainOnly) renderer.shadowMap.autoUpdate = true;
    }
    lastDraw = performance.now();
    if (import.meta.env?.DEV && rainOnly && endingSample) {
      endingSample.started ??= lastDraw;
      if (++endingSample.frames === 25) {
        console.debug('Memory Desk ending hold', JSON.stringify({
          framesPerSecond: (24000 / (lastDraw - endingSample.started)).toFixed(1),
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles
        }));
        endingSample = undefined;
      }
    }
    if (!rainOnly) onDraw?.();
    scheduleRain();
  }

  let currentTier;
  function applyQuality() {
    currentTier = pendingQuality;
    pendingQuality = undefined;
    const tier = qualityTiers[currentTier];
    rainGlass.material.uniforms.detail.value = tier.rainDetail;
    ceiling.uniforms.detail.value = tier.rainDetail;
    if (lampShadow.mapSize.x !== tier.shadow) {
      lampShadow.map?.dispose();
      lampShadow.map = null;
      lampShadow.mapSize.set(tier.shadow, tier.shadow);
      lampShadow.needsUpdate = true;
    }
    viewport.dataset.graphicsTier = currentTier;
    resizeBuffers();
  }

  function resizeBuffers() {
    const { clientWidth: width, clientHeight: height } = viewport;
    if (width === 0 || height === 0) return;
    const tier = qualityTiers[currentTier];
    const ratio = Math.min(window.devicePixelRatio || 1, tier.ratio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    focus?.setQuality(ratio, tier.focusSamples);
    focus?.resize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  quality.set(initialQuality);
  render();
  new ResizeObserver(() => {
    resizeBuffers();
    render();
  }).observe(viewport);
  renderer.domElement.addEventListener('webglcontextrestored', () => render());
  document.addEventListener('visibilitychange', syncRain);
  reduceMotion.addEventListener('change', syncRain);

  function pointRay(x, y) {
      const bounds = viewport.getBoundingClientRect();
      cursor.set(2 * (x - bounds.left) / bounds.width - 1, 1 - 2 * (y - bounds.top) / bounds.height);
      ray.setFromCamera(cursor, camera);
  }

  return {
    sampleEndingHold() {
      if (import.meta.env?.DEV && !reduceMotion.matches) endingSample = { frames: 0 };
    },
    lookAtCeiling(duration) {
      ceiling.uniforms.lampGlow.value = key.visible ? 1 : 0;
      ceiling.room.visible = true;
      return motion.lookUp(duration);
    },
    startRain() {
      rainStarted = true;
      scheduleRain();
    },
    toggleLamp() {
      const lit = !key.visible;
      key.visible = spill.visible = lit;
      deskLamp.setLit(lit);
      render();
      return lit;
    },
    hit(x, y) {
      pointRay(x, y);
      for (const hit of ray.intersectObjects(hitObjects, true)) {
        let object = hit.object;
        let part;
        while (object.visible && object.parent !== scene) {
          part ??= object.userData.memoryPart;
          object = object.parent;
        }
        if (object.visible && object.parent === scene) return { memory: object.name, part };
      }
      return null;
    },
    deskDepth(x, y) {
      pointRay(x, y);
      return ray.ray.intersectPlane(deskPlane, point)?.z;
    },
    screenPoint(memory, part) {
      const object = part ? booth.items[part] : memories.get(memory).object;
      object.getWorldPosition(point);
      if (part) point.z += 0.035;
      else point.y += 0.035;
      point.project(camera);
      return [50 * (point.x + 1), 50 * (1 - point.y)];
    },
    async approach(memory) {
      const { object, shadow } = memories.get(memory);
      if (shadow) await motion.press(object, shadow);
      await motion.approach(object);
    },
    retreat() {
      return motion.travel(null);
    },
    setQuality(mode) {
      quality.set(mode);
      render();
    },
    inspectPaper(part) {
      const shot = (aspect) => {
        const target = booth.subject(part);
        const offset = new THREE.Vector3(0, part === 'strip' ? 0.255 : 0.345, 0.08);
        return { target, position: target.clone().addScaledVector(offset, Math.max(1, 0.88 / aspect)) };
      };
      shot.focus = 4;
      return motion.approach(shot, 900);
    },
    showNotification(visible, message) {
      notification(visible, message);
      render();
    },
    reveal(memory) {
      const { object, shadow } = memories.get(memory);
      object.visible = true;
      shadow.visible = true;
      render();
    },
    async approachProjector() {
      const projectorEntry = memories.get('projector');
      await Promise.all([
        fadeInProjector(projectorEntry, clock, reduceMotion.matches),
        motion.approach(projectorEntry.object, 1950)
      ]);
      render();
    },
    dropLetter(onImpact) {
      return dropEnvelope(memories.get('letter'), clock, reduceMotion.matches, render, onImpact);
    },
    travel(memory, duration) {
      return motion.travel(memories.get(memory).object, duration);
    },
    approachTo(destination, duration) {
      const shot = typeof destination === 'function' ? destination : memories.get(destination).object;
      return motion.approach(shot, duration);
    },
    travelTo(shot, duration) {
      return motion.travel(shot, duration);
    },
    createProjection(video) {
      return createWallProjection(scene, projector, video);
    },
    letter,
    prop(memory) {
      return memories.get(memory).object;
    },
    booth, popcorn,
    render
  };
}
