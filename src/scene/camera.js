import { MathUtils, Vector3 } from 'three';
import { COMPACT_LCD } from './dimensions.js';

const DEFAULT_TRAVEL_DURATION = 1750;
const CAMERA_APPROACH_SPEED_MULTIPLIER = 1.5;

const poses = {
  instagram: { target: [0, 0.009, 0.012], offset: [0.025, 0.375, 0.275], contact: 0.021, mediaBeside: 0.128 },
  valentine: { target: [0, 0.015, 0.018], offset: [0.03, 0.348, 0.278], contact: 0.027, mediaBeside: 0.155 },
  cinema: { target: [0.068, 0.092, 0.041], offset: [0.014, 0.172, 0.407], contact: -0.02, minAspect: 1.11 },
  'suan-somdet': { target: [0.006, COMPACT_LCD.y, 0.035], offset: [0.038, 0.047, 0.226],
    contact: 0.012, minAspect: 1.22 },
  polaroid: { target: [0.012, 0.157, 0.036], offset: [0.03, 0.156, 0.549], contact: 0.014 },
  photobooth: {
    target: [0.005, 0.055, 0.124], offset: [0.024, 0.35, 0.39], minAspect: 1
  },
  projector: { target: [-0.174, 0.252, 0.018], offset: [0.054, 0.141, 0.755], contact: 0.012 },
  letter: { target: [0, 0.018, 0.027], offset: [0.025, 0.36, 0.35], contact: -0.016 }
};

function widePose(aspect) {
  const framing = Math.max(1, 1.48 / aspect);
  return {
    position: new Vector3(0.027, 0.74 * framing, 1.54 * framing),
    target: new Vector3(0, 0.11, 0.018)
  };
}

function closePose(prop, aspect) {
  const pose = poses[prop.name];
  const framing = Math.max(1, (pose.minAspect ?? 0.93) / aspect);
  const target = new Vector3(...pose.target).add(prop.position);
  const offset = new Vector3(...pose.offset);
  if (pose.mediaBeside) {
    target.x += pose.mediaBeside * MathUtils.smoothstep(aspect, 1.15, 1.48);
  }
  return {
    target,
    position: offset.multiplyScalar(framing).add(target)
  };
}

export function createCameraMotion(camera, clock, draw, reduceMotion) {
  let from = null;
  let to = null;
  let amount = 0;
  const position = new Vector3();
  const target = new Vector3();
  const ceilingFocus = { distance: 1, strength: 0 };
  let lookingUp = false;

  function update() {
    if (lookingUp) return ceilingFocus;
    const pose = (shot) => {
      if (typeof shot === 'function') return shot(camera.aspect);
      return shot ? closePose(shot, camera.aspect) : widePose(camera.aspect);
    };
    const destination = pose(amount === 0 ? from : to);
    let fov = destination.fov ?? 39;
    position.copy(destination.position);
    target.copy(destination.target);
    if (amount > 0 && amount < 1) {
      const origin = pose(from);
      position.lerpVectors(origin.position, destination.position, amount);
      target.lerpVectors(origin.target, destination.target, amount);
      fov = MathUtils.lerp(origin.fov ?? 39, fov, amount);
    }
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const blur = (shot) => typeof shot === 'function' ? (shot.focus ?? 0) : shot ? 7.5 : 0;
    const strength = MathUtils.lerp(blur(from), blur(to), amount);
    return { distance: position.distanceTo(target), strength };
  }

  async function travel(destination, duration = DEFAULT_TRAVEL_DURATION) {
    from = to;
    to = destination;
    amount = 0;
    await clock.tween(reduceMotion.matches ? 0 : duration, (progress) => {
      amount = MathUtils.smootherstep(progress, 0, 1);
      draw(true);
    });
  }

  function approach(destination, duration = DEFAULT_TRAVEL_DURATION) {
    return travel(destination, duration / CAMERA_APPROACH_SPEED_MULTIPLIER);
  }

  function lookUp(duration) {
    lookingUp = true;
    const initial = camera.getWorldDirection(new Vector3());
    const pitch = Math.asin(initial.y);
    const yaw = Math.atan2(initial.x, -initial.z);
    return clock.tween(reduceMotion.matches ? 0 : duration, (progress) => {
      const amount = MathUtils.smootherstep(progress, 0, 1);
      const angle = MathUtils.lerp(pitch, 1.07, amount);
      const bearing = MathUtils.lerp(yaw, -0.23, amount);
      target.set(Math.sin(bearing) * Math.cos(angle), Math.sin(angle), -Math.cos(bearing) * Math.cos(angle))
        .add(camera.position);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      draw(true);
    });
  }

  function press(prop, shadow) {
    const tilt = poses[prop.name].contact;
    const startHeight = prop.position.y;
    const startRotation = prop.rotation.x;
    const opacity = shadow.material.opacity;
    return clock.tween(reduceMotion.matches ? 0 : 200, (progress) => {
      const compression = progress === 1 ? 0 : Math.sin(Math.PI * progress);
      prop.position.y = startHeight + (tilt ? 0.0012 : 0) * compression;
      prop.rotation.x = startRotation + tilt * compression;
      shadow.material.opacity = opacity * (1 + 0.045 * compression);
      draw(true);
    });
  }

  return { update, travel, approach, press, lookUp };
}
