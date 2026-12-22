import * as THREE from 'three';
import { containVideo } from '../media.js';
import { ROOM_WALL_Z } from './dimensions.js';

const center = new THREE.Vector3(0.55, 0.386, ROOM_WALL_Z + 0.005);

export function projectionFraming(fit, viewportAspect) {
  const target = center.clone();
  const frameHeight = Math.max(fit.height, fit.width / viewportAspect);
  const distance = Math.min(0.68, frameHeight / (2 * Math.tan(THREE.MathUtils.degToRad(39 / 2))));
  const position = target.clone().add(new THREE.Vector3(0, 0, distance));
  return { position, target, fov: THREE.MathUtils.radToDeg(2 * Math.atan(frameHeight / (2 * distance))) };
}

export function createWallProjection(scene, projector, video) {
  let fit = containVideo(0.71, 0.385, 16 / 9);
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const image = new THREE.Mesh(geometry, material);
  image.position.copy(center);
  image.visible = false;
  scene.add(image);

  const beamGeometry = new THREE.BufferGeometry();
  const beamVertices = new Float32Array(36);
  beamGeometry.setAttribute('position', new THREE.BufferAttribute(beamVertices, 3));
  beamGeometry.setAttribute('beamDistance', new THREE.Float32BufferAttribute([0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1], 1));
  const beamMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float beamDistance;
      varying float alongBeam;
      void main() {
        alongBeam = beamDistance;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float alongBeam;
      void main() {
        float density = 0.028 * smoothstep(0.0, 0.18, alongBeam) * (1.0 - smoothstep(0.45, 1.0, alongBeam));
        gl_FragColor = vec4(0.56, 0.60, 0.64, density);
      }
    `
  });
  const beam = new THREE.Mesh(beamGeometry, beamMaterial);
  beam.visible = false;
  beam.frustumCulled = false;
  scene.add(beam);

  function illuminate() {
    fit = containVideo(0.71, 0.385, video.videoWidth / video.videoHeight);
    image.scale.set(fit.width, fit.height, 1);
    const origin = projector.origin();
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) =>
      new THREE.Vector3(center.x + x * fit.width / 2, center.y + y * fit.height / 2, center.z + 0.002));
    for (let i = 0; i < corners.length; i++) {
      origin.toArray(beamVertices, i * 9);
      corners[i].toArray(beamVertices, i * 9 + 3);
      corners[(i + 1) % 4].toArray(beamVertices, i * 9 + 6);
    }
    beamGeometry.attributes.position.needsUpdate = true;
    projector.power(true);
    beam.visible = image.visible = true;
  }

  return {
    illuminate,
    frame: (aspect) => projectionFraming(fit, aspect),
    close() {
      projector.power(false);
      scene.remove(image, beam);
      for (const resource of [geometry, material, texture, beamGeometry, beamMaterial]) resource.dispose();
    }
  };
}
