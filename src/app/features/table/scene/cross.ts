import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { type Mood } from '../../../shared/scene/mood';

/**
 * Two strokes of a thick pen, first one and then the other. The place goes from -1 to 1, and what comes out is how much
 * ink there is. It is painted on the medals of the page, and over the figures of the table.
 */
export const CROSS = /* glsl */ `
float strokeAt(vec2 p, vec2 a, vec2 b, vec2 c, float upTo) {
  float near = 9.0;
  vec2 from = a;
  for (int i = 1; i <= 8; i++) {
    float t = min(float(i) / 8.0, upTo);
    vec2 to = mix(mix(a, b, t), mix(b, c, t), t);
    vec2 way = to - from, off = p - from;
    near = min(near, length(off - way * clamp(dot(off, way) / max(dot(way, way), 1e-6), 0.0, 1.0)));
    from = to;
  }
  return near;
}
float crossAt(vec2 p, float drawn) {
  float near = strokeAt(p, vec2(-0.72, -0.6), vec2(0.0, -0.12), vec2(0.76, 0.68), clamp(drawn * 2.2, 0.0, 1.0));
  if (drawn > 0.5) {
    near = min(near, strokeAt(p, vec2(0.72, -0.68), vec2(0.04, 0.04), vec2(-0.76, 0.64), clamp(drawn * 2.0 - 1.0, 0.0, 1.0)));
  }
  float soft = fwidth(near);
  return smoothstep(0.1 + soft, 0.1 - soft, near) * step(0.01, drawn);
}`;

/** For the figures, which fall on their back and are crossed out there. */
export function cross({ uniforms: { night } }: Mood): Mesh<PlaneGeometry, ShaderMaterial> {
  return new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      ...{ transparent: true, depthWrite: false },
      uniforms: { night, drawn: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 at;
        void main() {
          at = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${CROSS}
        varying vec2 at;
        uniform float night, drawn;
        void main() {
          gl_FragColor = vec4(vec3(0.42, 0.012, 0.006) * mix(1.0, 0.7, night), 0.94 * crossAt(at, drawn));
          #include <colorspace_fragment>
        }`,
    }),
  );
}
