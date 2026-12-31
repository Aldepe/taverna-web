import {
  type Material,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  type IUniform,
} from 'three';

/** Smooth noise, for everything that has to look as if a hand had made it. */
export const NOISE = /* glsl */ `
float randomAt(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noiseAt(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(randomAt(i), randomAt(i + vec2(1.0, 0.0)), f.x),
    mix(randomAt(i + vec2(0.0, 1.0)), randomAt(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float cloudsAt(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += size * noiseAt(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    size *= 0.5;
  }
  return sum;
}`;

/** By day the light comes through a window with a tree in front. By night there is a candle. */
const LIGHT = /* glsl */ `
${NOISE}
uniform float night, clock, plain, reach;
uniform vec3 candle;
varying vec3 vWorld;
vec3 moodAt(vec3 at) {
  vec2 q = vec2(at.x * 0.86 + at.z * 0.34, at.z * 0.9 - at.x * 0.3) * 0.085 + vec2(0.13, 0.06);
  vec2 pane = abs(fract(q) - 0.5);
  float bars = smoothstep(0.485, 0.44, max(pane.x, pane.y));
  vec2 sway = vec2(sin(clock * 0.7 + at.z * 0.2), cos(clock * 0.55 + at.x * 0.2)) * 0.16;
  float leaves = smoothstep(0.36, 0.64, noiseAt(at.xz * 0.34 + sway + 4.0) * 0.62 + noiseAt(at.xz * 0.9 - sway * 2.0) * 0.38);
  vec3 day = mix(vec3(0.7, 0.72, 0.76), vec3(1.08, 1.04, 0.96), bars * mix(0.42, 1.0, leaves));
  float flicker = 0.93 + 0.05 * sin(clock * 9.0) * sin(clock * 5.3) + 0.04 * noiseAt(vec2(clock * 5.0, 1.0));
  float far = distance(at, candle);
  vec3 warm = vec3(1.5, 0.96, 0.52) * flicker * 0.72;
  vec3 dark = vec3(0.16, 0.192, 0.32) + warm * (1.0 / (1.0 + far * far * 0.009) + 1.1 / (1.0 + far * far * 0.3));
  return mix(day, dark, night);
}`;

/** What the light of the room depends on. All the materials of a scene share it. */
export class Mood {
  readonly uniforms = {
    /** 0 by day and 1 by night. */
    night: { value: 0 },
    clock: { value: 0 },
    candle: { value: new Vector3() },
    /** 1 on the page, where things have their own colours, and 0 on the table, where the light changes them. */
    plain: { value: 1 },
    /** While a map comes, what is on it comes too: how much is painted, and as far as where it is unrolled. */
    painted: { value: 1 },
    reach: { value: 1e6 },
  } satisfies Record<string, IUniform>;

  /** Puts a material under this light. */
  light<M extends Material>(
    material: M,
    more?: (shader: WebGLProgramParametersWithUniforms) => void,
  ): M {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${LIGHT}`)
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight = mix(outgoingLight * moodAt(vWorld), diffuseColor.rgb * mix(1.0, 0.86, night), plain);\n#include <opaque_fragment>',
        );
      more?.(shader);
    };
    // Two materials that only differ in what is added here would otherwise share the same program.
    material.customProgramCacheKey = () => String(more);
    return material;
  }
}
