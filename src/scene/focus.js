import { DepthTexture, HalfFloatType, UnsignedIntType, Vector2, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

export function createFocus(renderer, scene, camera) {
  const target = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    depthTexture: new DepthTexture(1, 1, UnsignedIntType)
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const focus = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      depthMap: { value: null },
      uvPixel: { value: new Vector2() },
      nearClip: { value: camera.near },
      farClip: { value: camera.far },
      focusDistance: { value: 1 },
      sampleCount: { value: 12 },
      strength: { value: 0 }
    },
    vertexShader: `
      varying vec2 screenUv;
      void main() {
        screenUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      #include <packing>
      varying vec2 screenUv;
      uniform sampler2D tDiffuse;
      uniform sampler2D depthMap;
      uniform vec2 uvPixel;
      uniform float nearClip;
      uniform float farClip;
      uniform float focusDistance;
      uniform float strength;
      uniform int sampleCount;

      float distanceAt(vec2 point) {
        return -perspectiveDepthToViewZ(texture2D(depthMap, point).x, nearClip, farClip);
      }

      void main() {
        float distance = distanceAt(screenUv);
        float radius = smoothstep(0.065, 0.48, abs(distance - focusDistance)) * strength;
        vec4 color = texture2D(tDiffuse, screenUv);
        float total = 1.0;
        for (int i = 0; i < sampleCount; i++) {
          float angle = float(i) * 2.399963;
          float ring = sqrt((float(i) + 1.0) / float(sampleCount));
          vec2 point = screenUv + vec2(cos(angle), sin(angle)) * ring * radius * uvPixel;
          float weight = smoothstep(0.02, 0.11, abs(distanceAt(point) - focusDistance));
          color += texture2D(tDiffuse, point) * weight;
          total += weight;
        }
        gl_FragColor = color / total;
      }
    `
  });
  const renderFocus = focus.render.bind(focus);
  focus.render = (engine, writeBuffer, readBuffer, ...args) => {
    focus.uniforms.depthMap.value = readBuffer.depthTexture;
    renderFocus(engine, writeBuffer, readBuffer, ...args);
  };
  composer.addPass(focus);
  composer.addPass(new OutputPass());
  const edges = new ShaderPass(FXAAShader);
  composer.addPass(edges);

  return {
    setQuality(pixelRatio, samples) {
      composer.setPixelRatio(pixelRatio);
      focus.uniforms.sampleCount.value = samples;
    },
    resize(width, height) {
      composer.setSize(width, height);
      focus.uniforms.uvPixel.value.set(1 / width, 1 / height);
      const ratio = renderer.getPixelRatio();
      edges.uniforms.resolution.value.set(1 / (width * ratio), 1 / (height * ratio));
    },
    render(distance, strength) {
      focus.uniforms.focusDistance.value = distance;
      focus.uniforms.strength.value = strength;
      composer.render();
    }
  };
}
