import { BufferGeometry, Float32BufferAttribute, type IUniform, Mesh, ShaderMaterial } from 'three';
import { AIR, type Light, LIGHT, PAINT } from './light';

/** The shape of the ground: flat where the horse runs, with small bumps, and a bank that goes down to the water. */
export const GROUND = /* glsl */ `
float bank(float x) {
  return 1.75 + 0.35 * (texture(noise, vec2(x / 16.0, 0.21)).r - 0.5) + 0.25 * (texture(noise, vec2(x / 8.0, 0.57)).g - 0.5);
}
float heightAt(vec2 at) {
  float bumps = texture(noise, at / 32.0).r - 0.5;
  float track = smoothstep(0.55, 2.4, abs(at.y));
  float height = bumps * 0.5 * track * smoothstep(4.0, -3.0, at.y);
  float down = at.y - bank(at.x);
  return height - 0.42 * smoothstep(-0.28, 0.35, down);
}
`;

/** The rows of the ground, closer together near the horse. */
const ROWS = [
  3.2, 2.6, 2.4, 2.25, 2.1, 1.98, 1.86, 1.74, 1.62, 1.5, 1.36, 1.2, 1, 0.7, 0.3, -0.3, -0.8, -1.4,
  -2.2, -3.2, -4.5, -6, -8, -10.5, -14, -19, -26, -38, -60, -110,
];
const COLUMNS = 72;

export function ground(light: Light, bright: IUniform): Mesh {
  const corners: number[] = [];
  const triangles: number[] = [];
  ROWS.forEach((z, row) => {
    const wide = 7 + (9 - z) * 0.85;
    for (let column = 0; column <= COLUMNS; column++) {
      corners.push((column / COLUMNS - 0.5) * wide, 0, z);
      if (row && column) {
        const n = row * (COLUMNS + 1) + column;
        triangles.push(n - COLUMNS - 2, n - COLUMNS - 1, n - 1, n - 1, n - COLUMNS - 1, n);
      }
    }
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(corners, 3));
  shape.setIndex(triangles);
  const mesh = new Mesh(
    shape,
    new ShaderMaterial({
      uniforms: { ...light.uniforms, bright },
      vertexShader: /* glsl */ `
        ${LIGHT}
        ${GROUND}
        varying vec3 vAt, vNormal;
        void main() {
          vec2 place = vec2(position.x + way, position.z);
          vAt = vec3(position.x, heightAt(place), position.z);
          float dx = heightAt(place + vec2(0.12, 0.0)) - vAt.y, dz = heightAt(place + vec2(0.0, 0.12)) - vAt.y;
          vNormal = normalize(vec3(-dx, 0.12, -dz));
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT}
        ${GROUND}
        ${PAINT}
        ${AIR}
        uniform vec2 bright;
        varying vec3 vAt, vNormal;
        void main() {
          vec2 place = vec2(vAt.x + way, vAt.z);
          vec4 rough = texture(noise, place / 4.0), fine = texture(noise, place / vec2(2.0, 1.0));
          vec3 grass = mix(vec3(0.05, 0.12, 0.03), vec3(0.17, 0.25, 0.05), rough.g);
          vec3 earth = mix(vec3(0.2, 0.12, 0.065), vec3(0.4, 0.27, 0.15), rough.b * 0.6 + fine.a * 0.5);
          // The track is worn in the middle, with an uneven edge.
          float worn = 1.0 - smoothstep(0.3, 0.62, abs(vAt.z + 0.02) + (rough.r - 0.5) * 0.5);
          float wet = smoothstep(-0.05, -0.2, vAt.y);
          vec3 color = mix(grass, earth, max(worn * 0.92, smoothstep(-0.02, -0.12, vAt.y)));
          color *= mix(1.0, 0.45, wet);
          vec3 normal = normalize(vNormal + vec3(fine.a - 0.5, 0.0, fine.b - 0.5) * 0.7 * max(worn, wet));
          vec3 view = normalize(cameraPosition - vAt);
          // Seen from so low it would be all edge, and the grass has none.
          normal = normalize(normal + view * 0.5);
          vec3 lit = painted(vAt, normal, view, Paint(color, 0.15 + wet * 0.5, 0.0, 0.9, 0.0));
          // Far away it is painted like the hills behind it.
          float field = texture(noise, place / vec2(40.0, 22.0)).g;
          lit = mix(lit, mix(vec3(0.12, 0.27, 0.07), vec3(0.34, 0.43, 0.11), field) * bright.y, smoothstep(-9.0, -30.0, vAt.z));
          gl_FragColor = vec4(aired(lit, distance(cameraPosition, vAt), -view), 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** The water in front reflects the duel, trembling. */
export function water(
  light: Light,
  height: number,
  reflection: IUniform,
  toReflection: IUniform,
): Mesh {
  const shape = new BufferGeometry();
  shape.setAttribute(
    'position',
    new Float32BufferAttribute(
      [-14, height, 1.3, -14, height, 9, 14, height, 1.3, 14, height, 9],
      3,
    ),
  );
  shape.setIndex([0, 1, 2, 2, 1, 3]);
  const mesh = new Mesh(
    shape,
    new ShaderMaterial({
      uniforms: { ...light.uniforms, reflection, toReflection },
      vertexShader: /* glsl */ `
        varying vec3 vAt;
        void main() {
          vAt = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT}
        ${GROUND}
        ${AIR}
        uniform sampler2D reflection;
        uniform mat4 toReflection;
        varying vec3 vAt;
        void main() {
          vec2 place = vec2(vAt.x + way, vAt.z);
          vec2 flow = vec2(time * 0.05, 0.0);
          vec4 a = texture(noise, place / vec2(4.0, 2.0) + flow), b = texture(noise, place / vec2(2.0, 0.8) - flow * 1.6);
          vec2 ripple = (vec2(a.b, a.a) - 0.5) * 0.6 + (vec2(b.g, b.b) - 0.5) * 0.4;
          float far = distance(cameraPosition, vAt);
          vec3 view = (cameraPosition - vAt) / far;
          vec3 normal = normalize(vec3(ripple.x * 0.16, 1.0, ripple.y * 0.1));
          vec4 spot = toReflection * vec4(vAt + vec3(ripple.x * 0.35, 0.0, ripple.y * 0.8), 1.0);
          vec3 mirror = texture(reflection, spot.xy / spot.w).rgb;
          float edge = bank(place.x) + 0.12;
          float deep = smoothstep(0.0, 1.6, vAt.z - edge);
          vec3 below = mix(vec3(0.1, 0.13, 0.07), vec3(0.015, 0.05, 0.06), deep) * (fill + sky * 0.6);
          float grazing = 0.1 + 0.9 * pow(1.0 - max(dot(normal, view), 0.0), 4.0);
          vec3 color = mix(below, mirror, clamp(grazing + 0.18, 0.0, 0.92));
          // White lines where it touches the bank.
          float foam = smoothstep(0.62, 0.7, a.a * 0.55 + b.a * 0.45 + 0.25 * smoothstep(0.22, 0.0, vAt.z - edge)) * smoothstep(0.5, 0.0, vAt.z - edge);
          color = mix(color, (fill + sun * 0.3) * 0.9, foam * 0.7);
          float glint = pow(max(dot(normalize(vec3(ripple.x * 0.5, 1.0, ripple.y * 0.5)), normalize(toSun + view)), 0.0), 500.0);
          color += sun * glint * 1.3;
          gl_FragColor = vec4(aired(color, far, -view), 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
