import {
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  Mesh,
  ShaderMaterial,
} from 'three';
import { GROUND } from './land';
import { AIR, type Light, LIGHT } from './light';
import { random } from './noise';

/** Everything that is far enough goes round and round, so the length of each turn has to fit in this one. */
export const ROUND = 4096;

const PLACE = /* glsl */ `
attribute vec4 place, kind;
uniform vec4 gust;

// Where the root is now. When it leaves on one side it comes back on the other one.
vec3 rootOf() {
  float land = place.x * place.z;
  float x = (fract((land - way) / place.z) - 0.5) * place.z;
  vec3 root = vec3(x + 0.9, 0.0, place.y);
  root.y = heightAt(vec2(x + 0.9 + way, place.y));
  return root;
}

// The wind comes in waves, and the wings of the dragon push everything away from below them.
vec2 windAt(vec3 at) {
  vec2 land = vec2(at.x + way, at.z);
  float wave = texture(noise, land / vec2(16.0, 24.0) + vec2(time * 0.11, time * 0.02)).r;
  float flutter = sin(time * 5.0 + land.x * 2.3 + land.y * 3.1 + kind.w * 6.0);
  vec2 wind = vec2(-0.55, 0.12) * (wave * 1.6 - 0.35) + vec2(0.05, 0.03) * flutter;
  vec2 away = at.xz - gust.xy;
  float near = length(away) + 0.01;
  wind += away / near * gust.w * exp(-pow(max(near - gust.z, 0.0), 2.0) * 0.3) * (0.8 + 0.2 * flutter);
  // What the horse leaves behind.
  wind.x -= 0.5 * exp(-pow(at.z / 0.8, 2.0)) * smoothstep(1.2, -0.5, at.x) * smoothstep(-4.5, -1.0, at.x);
  return wind;
}

float sunOn(vec3 at) {
  vec3 spot = (toShadows * vec4(at, 1.0)).xyz;
  if (max(abs(spot.x - 0.5), abs(spot.y - 0.5)) > 0.49) return 1.0;
  float open = 0.0;
  for (int i = 0; i < 4; i++) open += step(spot.z - 0.002, texture(shadows, spot.xy + (vec2(i & 1, i >> 1) - 0.5) * 0.006).r);
  return open / 4.0;
}
`;

/** Where each plant is: how far along its turn, how deep, how long the turn is, and one more number for its size. */
function plants(count: number, depths: (n: number) => number, seed: number) {
  const place = new Float32Array(count * 4);
  const kind = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const z = depths(random(i, 1, seed));
    const wide = 7.5 + (9 - z) * 0.92;
    place.set([random(i, 2, seed), z, ROUND / Math.round(ROUND / wide), 9 - z], i * 4);
    kind.set(
      [random(i, 3, seed), random(i, 4, seed), random(i, 5, seed), random(i, 6, seed)],
      i * 4,
    );
  }
  return {
    place: new InstancedBufferAttribute(place, 4),
    kind: new InstancedBufferAttribute(kind, 4),
  };
}

/** The same amount of grass in each part of the picture, so much less of it far away. */
const deep = (n: number) => {
  const [near, far] = [9 - 1.95, 9 + 34];
  return 9 - 1 / ((1 - n) / near + n / far);
};

export function grass(light: Light, gust: IUniform, count: number): Mesh {
  const blade = new InstancedBufferGeometry();
  const parts = 4;
  const corners: number[] = [];
  const triangles: number[] = [];
  for (let i = 0; i < parts; i++) {
    corners.push(-1, i / parts, 0, 1, i / parts, 0);
    const n = i * 2;
    triangles.push(n, n + 1, n + 2, ...(i < parts - 1 ? [n + 2, n + 1, n + 3] : []));
  }
  corners.push(0, 1, 0);
  blade.setAttribute('position', new Float32BufferAttribute(corners, 3));
  blade.setIndex(triangles);
  const { place, kind } = plants(count, deep, 11);
  blade.setAttribute('place', place);
  blade.setAttribute('kind', kind);
  blade.instanceCount = count;
  const mesh = new Mesh(
    blade,
    new ShaderMaterial({
      uniforms: { ...light.uniforms, gust },
      side: DoubleSide,
      vertexShader: /* glsl */ `
        ${LIGHT}
        ${GROUND}
        ${PLACE}
        ${AIR}
        centroid varying vec3 vColor;
        varying float vAcross;
        void main() {
          vec3 root = rootOf();
          vec2 land = vec2(root.x + way, root.z);
          float patchy = texture(noise, land / 8.0).g;
          float track = smoothstep(0.28, 0.75, abs(root.z + 0.02) + (texture(noise, land / 4.0).r - 0.5) * 0.4);
          float dry = 1.0 - smoothstep(0.06, 0.14, root.z - bank(land.x) + 0.05);
          float tall = (0.1 + 0.2 * patchy + 0.13 * kind.x) * mix(0.12, 1.0, track) * dry * (1.0 + place.w * 0.012);
          float turn = kind.y * 6.2831853;
          vec2 lean = vec2(cos(turn), sin(turn)) * (0.12 + 0.25 * kind.z) + windAt(root) * 0.95;
          float v = position.y;
          vec3 at = root + vec3(lean.x * v * v * tall, tall * v * (1.0 - 0.22 * dot(lean, lean) * v), lean.y * v * v * tall);
          vec3 stem = normalize(vec3(lean.x * v * 2.0, 1.0, lean.y * v * 2.0));
          vec3 toEye = cameraPosition - at;
          float far = length(toEye);
          vec3 view = toEye / far;
          vec3 side = normalize(cross(stem, mix(view, vec3(cos(turn), 0.0, sin(turn)), 0.35)));
          float wide = max(0.0075 + 0.005 * kind.w, far * 0.00058) * (1.0 - v * v * 0.75);
          at += side * position.x * wide;
          vAcross = position.x;

          vec3 base = mix(vec3(0.035, 0.1, 0.022), vec3(0.075, 0.15, 0.03), patchy);
          vec3 tip = mix(vec3(0.19, 0.34, 0.06), vec3(0.45, 0.46, 0.1), kind.x * 0.65 + patchy * 0.35);
          vec3 color = mix(base, tip, v * v * 0.55 + v * 0.45) * (0.78 + 0.44 * kind.w);
          float lit = sunOn(root + vec3(0.0, 0.05 + tall * 0.6 * v, 0.0));
          float behind = pow(max(dot(-view, toSun), 0.0), 2.0);
          vec3 light = sun * lit * v * (0.24 + 0.95 * behind) + fill * (0.35 + 0.5 * v) + sky * v * 0.75;
          vec3 toFire = fire - at;
          light += fireLight * v / (1.2 + dot(toFire, toFire));
          vColor = aired(color * light, far, -view);
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        centroid varying vec3 vColor;
        varying float vAcross;
        void main() {
          float side = min(vAcross * vAcross, 1.0);
          gl_FragColor = vec4(max(vColor, 0.0) * (1.0 - 0.45 * side * side), 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** The thousand flowers that fill the ground of the old tapestries. */
export function flowers(light: Light, gust: IUniform, count: number): Mesh {
  const petals = new InstancedBufferGeometry();
  petals.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  petals.setIndex([0, 1, 2, 2, 1, 3]);
  const near = (n: number) => 9 - 1 / ((1 - n) / 7.2 + n / 30);
  const { place, kind } = plants(count, near, 23);
  petals.setAttribute('place', place);
  petals.setAttribute('kind', kind);
  petals.instanceCount = count;
  const mesh = new Mesh(
    petals,
    new ShaderMaterial({
      uniforms: { ...light.uniforms, gust },
      side: DoubleSide,
      vertexShader: /* glsl */ `
        ${LIGHT}
        ${GROUND}
        ${PLACE}
        varying vec2 vPlace;
        varying vec3 vAt, vKind;
        varying float vSun;
        void main() {
          vec3 root = rootOf();
          vec2 land = vec2(root.x + way, root.z);
          float grown = smoothstep(0.62, 0.85, abs(root.z)) * (1.0 - smoothstep(-0.12, 0.0, root.z - bank(land.x)));
          // They grow in groups.
          grown *= smoothstep(0.42, 0.56, texture(noise, land / 16.0 + kind.x * 0.02).b);
          float tall = 0.2 + 0.2 * kind.y;
          vec2 wind = windAt(root);
          vec3 at = root + vec3(wind.x * 0.5, 1.0 - dot(wind, wind) * 0.2, wind.y * 0.5) * tall;
          vec3 up = normalize(vec3(wind.x * 0.6 + (kind.z - 0.5) * 0.8, 0.75, wind.y * 0.6 + 0.75));
          vec3 side = normalize(cross(up, vec3(0.0, 0.0, -1.0)));
          float size = (0.026 + 0.022 * kind.w) * grown * (1.0 + place.w * 0.02);
          vAt = at + (side * position.x + cross(side, up) * position.y) * size;
          vPlace = position.xy;
          vKind = kind.xyz;
          vSun = sunOn(at);
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT}
        ${AIR}
        varying vec2 vPlace;
        varying vec3 vAt, vKind;
        varying float vSun;
        void main() {
          float angle = atan(vPlace.y, vPlace.x) + vKind.z * 6.0, far = length(vPlace);
          float petal = 0.66 + 0.3 * abs(cos(angle * 2.5));
          float soft = fwidth(far) + 0.02;
          if (far > petal + soft) discard;
          vec3 color = vKind.x < 0.34 ? vec3(0.9, 0.86, 0.76) : vKind.x < 0.6 ? vec3(0.72, 0.07, 0.06) : vKind.x < 0.82 ? vec3(0.16, 0.26, 0.78) : vec3(0.92, 0.6, 0.08);
          color *= 0.7 + 0.3 * smoothstep(0.1, 0.8, far);
          vec3 heart = vKind.x < 0.82 ? vec3(0.95, 0.62, 0.1) : vec3(0.42, 0.12, 0.04);
          color = mix(heart, color, smoothstep(0.26, 0.32, far));
          color *= mix(0.25, 1.0, smoothstep(petal + soft, petal - 0.1, far));
          vec3 view = normalize(cameraPosition - vAt);
          float behind = pow(max(dot(-view, toSun), 0.0), 2.0);
          vec3 toFire = fire - vAt;
          vec3 lit = color * (sun * vSun * (0.28 + 0.5 * behind) + fill * 0.9 + sky * 0.6 + fireLight / (1.0 + dot(toFire, toFire)));
          gl_FragColor = vec4(aired(lit, distance(cameraPosition, vAt), -view), 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}
