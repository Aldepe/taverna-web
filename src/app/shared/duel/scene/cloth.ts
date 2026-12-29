import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, type Vector3Tuple } from 'three';
import { type Fabric, THREADS } from './fabric';
import { AIR, type Light, LIGHT, PAINT } from './light';

export interface Dye {
  color: Readonly<Vector3Tuple>;
  /** How much light goes through it, from 0 to 1. */
  thin: number;
  /** How wide the golden border is, as a part of the cloth in each direction. */
  border: [across: number, along: number];
  /** Cut like the tail of a swallow, as the pennons of the lances. */
  forked?: boolean;
}

/** Draws a cloth that hangs from some threads, much smoother than the threads themselves. */
export function cloth(light: Light, fabric: Fabric, dye: Dye): { mesh: Mesh; shade: Mesh } {
  const sheet = new PlaneGeometry(1, 1, (fabric.threads - 1) * 3, (fabric.knots - 1) * 3);
  const uniforms = {
    ...light.uniforms,
    threads: { value: fabric.texture },
    color: { value: dye.color },
    border: { value: dye.border },
  };
  const defines = { THIN: dye.thin.toFixed(2), ...(dye.forked && { FORKED: '' }) };
  const spread = /* glsl */ `
    ${THREADS}
    vec3 spread(vec2 at, out vec3 normal) {
      float place = clamp(at.x, 0.0, 0.9999) * float(textureSize(threads, 0).y - 1);
      int i = int(place), last = textureSize(threads, 0).y - 1;
      float t = place - float(i);
      vec3 wa, wb, wc, wd;
      vec3 b = along(i, at.y, wb), c = along(i + 1, at.y, wc);
      vec3 a = i > 0 ? along(i - 1, at.y, wa) : 2.0 * b - c;
      vec3 d = i + 2 <= last ? along(i + 2, at.y, wd) : 2.0 * c - b;
      vec3 k1 = (c - a) * 0.5, k2 = a - 2.5 * b + 2.0 * c - 0.5 * d, k3 = (d - a) * 0.5 + 1.5 * (b - c);
      vec3 across = k1 + t * (2.0 * k2 + 3.0 * t * k3);
      normal = normalize(cross(across, mix(wb, wc, t)));
      return b + t * (k1 + t * (k2 + t * k3));
    }`;
  const mesh = new Mesh(
    sheet,
    new ShaderMaterial({
      defines,
      uniforms,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        ${spread}
        varying vec3 vAt, vNormal;
        varying vec2 vPlace;
        void main() {
          vPlace = vec2(uv.x, 1.0 - uv.y);
          vAt = spread(vPlace, vNormal);
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT}
        ${PAINT}
        ${AIR}
        uniform vec3 color;
        uniform vec2 border;
        varying vec3 vAt, vNormal;
        varying vec2 vPlace;
        void main() {
          vec2 edge = min(vPlace, 1.0 - vPlace) / border;
          edge.y = (1.0 - vPlace.y) / border.y;
          float inside = min(edge.x, edge.y);
          #ifdef FORKED
          float cut = (1.0 - vPlace.y) * 2.4 - (1.0 - abs(vPlace.x - 0.5) * 2.0);
          if (cut < 0.0) discard;
          inside = min(inside, cut / border.y / 2.4);
          #endif
          vec3 view = normalize(cameraPosition - vAt);
          vec3 normal = normalize(vNormal);
          if (dot(normal, view) < 0.0) normal = -normal;
          float soft = max(fwidth(inside), 0.01);
          float gold = 1.0 - smoothstep(1.0 - soft, 1.0 + soft, inside);
          Paint it = Paint(mix(color, vec3(0.86, 0.5, 0.11), gold), mix(0.18, 0.55, gold), gold * 0.7, 1.0, THIN * (1.0 - gold * 0.6));
          // The ink next to the gold and at the very edge.
          float line = max(smoothstep(1.8, 0.6, abs(inside - 1.0) / soft), smoothstep(1.6, 0.4, inside / soft));
          it.color *= 1.0 - 0.85 * line;
          vec3 lit = painted(vAt, normal, view, it);
          gl_FragColor = vec4(aired(lit, distance(cameraPosition, vAt), -view), 1.0);
        }`,
    }),
  );
  const shade = new Mesh(
    sheet,
    new ShaderMaterial({
      defines,
      uniforms,
      side: DoubleSide,
      colorWrite: false,
      vertexShader: /* glsl */ `
        ${spread}
        varying vec2 vPlace;
        void main() {
          vec3 normal;
          vPlace = vec2(uv.x, 1.0 - uv.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(spread(vPlace, normal), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vPlace;
        void main() {
          #ifdef FORKED
          if ((1.0 - vPlace.y) * 2.4 < 1.0 - abs(vPlace.x - 0.5) * 2.0) discard;
          #endif
          gl_FragColor = vec4(1.0);
        }`,
    }),
  );
  mesh.frustumCulled = shade.frustumCulled = false;
  return { mesh, shade };
}
