import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  type Vector3Tuple,
} from 'three';
import { random } from './noise';
import { type Fabric, THREADS } from './fabric';
import { AIR, type Light, LIGHT } from './light';

const PARTS = 10;

export interface Locks {
  /** How many hairs there are for each thread. */
  each: number;
  /** How thick a lock is at its root and how much it opens at the end, in metres. */
  root: number;
  end: number;
  /** How wide a hair is, in metres. */
  width: number;
  color: Readonly<Vector3Tuple>;
  /** The colour of the deepest ones. */
  dark: Readonly<Vector3Tuple>;
  /** Hairs also grow between one thread and the next one. */
  joined?: boolean;
}

/** Draws hair by hair, as strips that always look at the camera. */
export function hair(light: Light, fabric: Fabric, locks: Locks): { mesh: Mesh; shade: Mesh } {
  const strip = new InstancedBufferGeometry();
  const corners: number[] = [];
  const triangles: number[] = [];
  for (let i = 0; i <= PARTS; i++) {
    corners.push(-1, i / PARTS, 0, 1, i / PARTS, 0);
    if (i < PARTS) {
      const n = i * 2;
      triangles.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  strip.setAttribute('position', new Float32BufferAttribute(corners, 3));
  strip.setIndex(triangles);
  const count = fabric.threads * locks.each;
  const place = new Float32Array(count * 4);
  const kind = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const any = (n: number) => random(i, n, 7);
    const angle = any(0) * Math.PI * 2;
    const away = Math.sqrt(any(1));
    // It mostly follows one thread, so that they gather in locks.
    const between = any(2) < 0.5 ? any(3) * 0.35 : 1 - any(3) * 0.35;
    const thread = i % fabric.threads;
    const last = thread === fabric.threads - 1;
    place.set(
      [thread, locks.joined && !last ? between : 0, Math.cos(angle) * away, Math.sin(angle) * away],
      i * 4,
    );
    kind.set([0.72 + any(4) * 0.28, any(5), any(6) * 2 - 1, any(7)], i * 4);
  }
  strip.setAttribute('place', new InstancedBufferAttribute(place, 4));
  strip.setAttribute('kind', new InstancedBufferAttribute(kind, 4));
  strip.instanceCount = count;

  const uniforms = {
    ...light.uniforms,
    threads: { value: fabric.texture },
    root: { value: locks.root },
    end: { value: locks.end },
    width: { value: locks.width },
    color: { value: locks.color },
    dark: { value: locks.dark },
  };
  const grow = /* glsl */ `
    attribute vec4 place, kind;
    uniform float root, end, width;
    ${THREADS}

    vec3 grow(vec3 eye, float least, out vec3 way) {
      float v = position.y * kind.x;
      int thread = int(place.x);
      vec3 next = vec3(0.0);
      vec3 at = along(thread, v, way);
      if (place.y > 0.0) {
        vec3 other = along(thread + 1, v, next);
        at = mix(at, other, place.y);
        way = mix(way, next, place.y);
      }
      way = normalize(way);
      vec3 side = normalize(cross(way, vec3(0.12, 0.2, 1.0)));
      float open = mix(root, end, v) * (1.0 - 0.55 * v * v);
      at += (side * place.z + cross(way, side) * place.w) * open;
      at += side * sin(v * 7.0 + kind.w * 6.28) * 0.012 * v;
      vec3 toEye = eye - at;
      float wide = max(width, length(toEye) * least) * (1.0 - pow(position.y, 2.5)) * mix(0.75, 1.0, kind.y);
      return at + normalize(cross(way, toEye)) * position.x * wide;
    }`;
  const mesh = new Mesh(
    strip,
    new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      vertexShader: /* glsl */ `
        ${LIGHT}
        ${grow}
        centroid varying vec3 vAt, vWay;
        varying vec4 vKind;
        centroid varying float vAlong, vSun, vDeep;
        float shadowed(vec3 at) {
          vec3 spot = (toShadows * vec4(at, 1.0)).xyz;
          return step(spot.z - 0.004, texture(shadows, spot.xy).r);
        }
        void main() {
          vAt = grow(cameraPosition, 0.00042, vWay);
          vKind = kind;
          vAlong = position.y;
          vDeep = length(place.zw);
          vSun = shadowed(vAt + toSun * 0.05);
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${LIGHT}
        ${AIR}
        uniform vec3 color, dark;
        centroid varying vec3 vAt, vWay;
        varying vec4 vKind;
        centroid varying float vAlong, vSun, vDeep;
        void main() {
          vec3 way = normalize(vWay), view = normalize(cameraPosition - vAt);
          // One of each few hairs is drawn with ink.
          float inked = step(0.8, vKind.y);
          vec3 tone = mix(dark, color, smoothstep(0.1, 0.9, vDeep * 0.5 + vKind.w * 0.5)) * (0.8 + 0.4 * vKind.y);
          tone = mix(tone, dark * 0.16, inked * 0.9);
          float across = sqrt(max(1.0 - pow(dot(way, toSun), 2.0), 0.0));
          vec3 light = sun * across * 0.42 * vSun + fill * 0.75 + mix(ground, sky, 0.6) * (0.45 + 0.55 * vAlong);
          vec3 lit = tone * light;
          // The shine goes across the hairs, and the sun behind them draws every one.
          float glint = sqrt(max(1.0 - pow(dot(way, normalize(toSun + view)), 2.0), 0.0));
          lit += sun * pow(glint, 60.0) * 0.3 * vSun * (1.0 - inked);
          float behind = pow(max(dot(-view, toSun), 0.0), 2.0);
          lit += sun * color * behind * mix(0.35, 1.25, vKind.w) * mix(vSun, 1.0, 0.3) * (1.0 - inked);
          vec3 toFire = fire - vAt;
          lit += tone * fireLight / (0.6 + dot(toFire, toFire)) * 0.8;
          gl_FragColor = vec4(aired(lit, distance(cameraPosition, vAt), -view), 1.0);
        }`,
    }),
  );
  const shade = new Mesh(
    strip,
    new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      colorWrite: false,
      vertexShader: /* glsl */ `
        uniform vec3 toSun;
        ${grow}
        void main() {
          vec3 way;
          gl_Position = projectionMatrix * viewMatrix * vec4(grow(position + toSun * 100.0, 0.0, way), 1.0);
        }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
    }),
  );
  mesh.frustumCulled = shade.frustumCulled = false;
  return { mesh, shade };
}
