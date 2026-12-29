import {
  AddEquation,
  CustomBlending,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { Ball } from './fabric';
import { AIR, type Light, LIGHT } from './light';

export interface Particle {
  at: Vector3;
  speed: Vector3;
  /** How long it lives, in seconds. */
  life: number;
  size: number;
  /** What it is made of. Each group of particles knows its own ones. */
  kind: number;
}

interface Force {
  /** How fast the air takes it along, and how fast it goes up by itself. */
  drag: number;
  lift: number;
}

const QUAD = [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0];

/** Many small things that are born, fly and die. The oldest one leaves its place to the newest one. */
class Swarm {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  protected readonly at: Float32Array;
  protected readonly speed: Float32Array;
  private readonly age: Float32Array;
  private next = 0;

  constructor(
    private readonly most: number,
    uniforms: Record<string, IUniform>,
    vertexShader: string,
    fragmentShader: string,
    private readonly forces: Force[],
  ) {
    this.at = new Float32Array(most * 4);
    this.speed = new Float32Array(most * 4);
    this.age = new Float32Array(most * 4).fill(1);
    const shape = new InstancedBufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(QUAD, 3));
    shape.setIndex([0, 1, 2, 2, 1, 3]);
    for (const [name, array] of [
      ['at', this.at],
      ['speed', this.speed],
      ['age', this.age],
    ] as const) {
      const attribute = new InstancedBufferAttribute(array, 4);
      attribute.setUsage(DynamicDrawUsage);
      shape.setAttribute(name, attribute);
    }
    shape.instanceCount = most;
    this.mesh = new Mesh(
      shape,
      new ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        depthWrite: false,
        transparent: true,
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }

  add({ at, speed, life, size, kind }: Particle): void {
    const i = this.next * 4;
    this.next = (this.next + 1) % this.most;
    this.at.set([at.x, at.y, at.z, size], i);
    this.speed.set([speed.x, speed.y, speed.z, Math.random()], i);
    this.age.set([0, life, kind, 0], i);
  }

  /** Some of them go around the balls instead of through them. */
  move(seconds: number, wind: Vector3, balls: Ball[] = []): void {
    const { at, speed, age, forces } = this;
    for (let i = 0; i < at.length; i += 4) {
      if (age[i] >= 1) {
        continue;
      }
      age[i] += seconds / age[i + 1];
      const { drag, lift } = forces[age[i + 2]];
      const kept = Math.exp(-drag * seconds);
      speed[i] = wind.x + (speed[i] - wind.x) * kept;
      speed[i + 1] = wind.y + (speed[i + 1] - wind.y) * kept + lift * seconds;
      speed[i + 2] = wind.z + (speed[i + 2] - wind.z) * kept;
      for (const { at: center, radius } of balls) {
        const dx = at[i] - center.x;
        const dy = at[i + 1] - center.y;
        const dz = at[i + 2] - center.z;
        const far = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3;
        const inwards = (speed[i] * dx + speed[i + 1] * dy + speed[i + 2] * dz) / far;
        if (far < radius && inwards < 0) {
          // It keeps its speed, but along the surface.
          const push = -inwards * 1.12;
          speed[i] += (dx / far) * push;
          speed[i + 1] += (dy / far) * push * 1.15;
          speed[i + 2] += (dz / far) * push * 1.15;
        }
      }
      at[i] += speed[i] * seconds;
      at[i + 1] += speed[i + 1] * seconds;
      at[i + 2] += speed[i + 2] * seconds;
      if (at[i + 1] < 0.02) {
        at[i + 1] = 0.02;
        speed[i + 1] = Math.abs(speed[i + 1]) * 0.25;
      }
    }
    for (const name of ['at', 'speed', 'age']) {
      this.mesh.geometry.getAttribute(name).needsUpdate = true;
    }
  }
}

export const [FLAME, DUST] = [0, 1];

/** The fire and the dust: soft things that grow while they fade away. */
export class Puffs extends Swarm {
  constructor(light: Light, most: number) {
    super(
      most,
      light.uniforms,
      /* glsl */ `
        attribute vec4 at, speed, age;
        varying vec2 vPlace;
        varying vec3 vAt, vKind;
        void main() {
          vPlace = position.xy;
          vKind = vec3(age.x, age.z, speed.w);
          vec3 view = normalize(cameraPosition - at.xyz);
          vec3 way = speed.xyz + vec3(0.001, 0.001, 0.0);
          vec3 across = normalize(cross(way, view));
          vec3 along = cross(view, across);
          float seen = length(way - view * dot(way, view));
          float turn = speed.w * 6.2831853;
          if (age.z > 0.5) {
            vec3 a = across * cos(turn) + along * sin(turn);
            along = along * cos(turn) - across * sin(turn);
            across = a;
          }
          float size = at.w * (age.z > 0.5 ? 0.35 + 1.4 * sqrt(age.x) : 0.3 + 1.25 * pow(age.x, 0.7));
          float stretched = age.z > 0.5 ? 1.0 : 1.0 + seen * 0.07 * (1.0 - age.x);
          vAt = at.xyz + (across * position.x + along * position.y * stretched) * size;
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, age.x < 1.0 ? 1.0 : 0.0);
        }`,
      /* glsl */ `
        ${LIGHT}
        ${AIR}
        varying vec2 vPlace;
        varying vec3 vAt, vKind;
        void main() {
          float age = vKind.x, seed = vKind.z, far = length(vPlace);
          if (far > 1.0) discard;
          vec2 grain = vPlace * 0.16 + seed * vec2(7.3, 3.1);
          float rough = texture(noise, grain - vec2(0.0, age * 0.3)).g * 0.6 + texture(noise, grain * 2.3 + vec2(0.0, age * 0.5)).b * 0.4;
          if (vKind.y > 0.5) {
            float some = smoothstep(0.0, 0.7, (1.0 - far) * 0.9 + (rough - 0.5) * 1.3) * (1.0 - age) * 0.34;
            vec3 color = vec3(0.4, 0.29, 0.18) * (sun * 0.3 + fill + sky * 0.4 + fireLight * 0.02);
            gl_FragColor = vec4(color, 1.0) * some;
            return;
          }
          // A flame is brighter inside, and it breaks into tongues while it gets cold.
          float heat = (1.0 - far * far) * 1.05 + (rough - 0.5) * 1.9 - age * 1.02;
          float body = smoothstep(0.02, 0.16, heat);
          if (body < 0.004) discard;
          vec3 color = mix(vec3(0.75, 0.05, 0.012), vec3(4.6, 1.05, 0.09), smoothstep(0.08, 0.34, heat));
          color = mix(color, vec3(11.0, 5.4, 1.1), smoothstep(0.36, 0.72, heat));
          color = mix(color, vec3(17.0, 12.5, 5.5), smoothstep(0.78, 1.15, heat));
          // Its edge is drawn with a darker line.
          color *= mix(0.35, 1.0, smoothstep(0.05, 0.2, heat));
          float cover = body * mix(0.5, 0.85, smoothstep(0.1, 0.5, age)) * smoothstep(1.0, 0.75, age);
          gl_FragColor = vec4(color * cover, cover);
        }`,
      [
        { drag: 1.3, lift: 3.2 },
        { drag: 3.2, lift: 0.5 },
      ],
    );
  }
}

export const [SPARK, EMBER, EARTH] = [0, 1, 2];

/** The small and fast ones: sparks, embers and the earth that the hooves throw. */
export class Motes extends Swarm {
  constructor(light: Light, most: number) {
    super(
      most,
      light.uniforms,
      /* glsl */ `
        attribute vec4 at, speed, age;
        varying vec2 vPlace;
        varying vec3 vAt, vKind;
        void main() {
          vPlace = position.xy;
          vKind = vec3(age.x, age.z, speed.w);
          vec3 view = cameraPosition - at.xyz;
          float far = length(view);
          view /= far;
          vec3 across = normalize(cross(speed.xyz + vec3(0.001, 0.002, 0.0), view));
          vec3 along = cross(view, across);
          float tail = age.z > 1.5 ? 1.0 : 1.0 + length(speed.xyz) * (age.z < 0.5 ? 0.9 : 0.25);
          float size = max(at.w * (age.z > 1.5 ? 1.0 : 1.0 - age.x * 0.7), far * 0.0006);
          vAt = at.xyz + (across * position.x + along * position.y * tail) * size;
          gl_Position = projectionMatrix * viewMatrix * vec4(vAt, age.x < 1.0 ? 1.0 : 0.0);
        }`,
      /* glsl */ `
        ${LIGHT}
        varying vec2 vPlace;
        varying vec3 vAt, vKind;
        void main() {
          float shape = smoothstep(1.0, 0.6, length(vPlace));
          if (vKind.y > 1.5) {
            vec3 earth = mix(vec3(0.13, 0.075, 0.04), vec3(0.14, 0.2, 0.05), step(0.6, vKind.z));
            float up = vPlace.y * 0.5 + 0.5;
            gl_FragColor = vec4(earth * (fill * 0.7 + sun * 0.3 * up + fireLight * 0.03), 1.0) * step(0.3, shape);
            return;
          }
          vec3 color = vKind.y < 0.5 ? mix(vec3(16.0, 11.0, 5.0), vec3(8.0, 2.4, 0.3), vKind.x) : mix(vec3(9.0, 3.4, 0.5), vec3(2.0, 0.2, 0.02), vKind.x);
          float blink = 0.6 + 0.4 * sin(time * 40.0 + vKind.z * 50.0);
          gl_FragColor = vec4(color * shape * blink * (1.0 - vKind.x * vKind.x), 0.0);
        }`,
      [
        { drag: 1.1, lift: -9 },
        { drag: 2.6, lift: 2.4 },
        { drag: 0.6, lift: -9.8 },
      ],
    );
  }
}
