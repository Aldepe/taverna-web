import {
  AdditiveBlending,
  type BufferGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  EdgesGeometry,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  ShaderMaterial,
  type Texture,
} from 'three';
import { type Mood } from './mood';
import { turned } from './shapes';
import { WOOD } from './textures';

/** The wood goes on a little under the parchment. */
const FLOOR = -0.04;

/** The table where the map lies, with a candle, some dice and some coins around it. */
export class Room {
  readonly group = new Group();
  private readonly candle = new Group();
  private readonly dice = new Group();
  private readonly coins = new Group();

  constructor(
    private readonly mood: Mood,
    wood: Texture,
  ) {
    const repeated = 9;
    wood.repeat.set(repeated, repeated);
    const top = new Mesh(
      new PlaneGeometry(WOOD.width * repeated, WOOD.height * repeated).rotateX(-Math.PI / 2),
      mood.light(
        new MeshStandardMaterial({
          map: wood,
          color: '#b98f72',
          roughness: 0.55,
          envMapIntensity: 0.7,
        }),
      ),
    );
    top.position.y = FLOOR;
    this.makeCandle();
    this.makeDice();
    this.makeCoins();
    this.group.add(top, this.candle, this.dice, this.coins);
    this.group.traverse((each) => {
      each.receiveShadow = true;
      each.castShadow = each !== top;
    });
  }

  /** Each thing goes to its corner, whatever the size of the map is. */
  arrange(halfWidth: number, halfHeight: number): void {
    this.candle.position.set(halfWidth + 2.6, FLOOR, -halfHeight - 0.6);
    this.mood.uniforms.candle.value.copy(this.candle.position).setY(1.6);
    this.dice.position.set(-halfWidth - 2, FLOOR, halfHeight - 1.6);
    this.coins.position.set(halfWidth + 2.4, FLOOR, halfHeight - 1.4);
  }

  dispose(): void {
    this.group.traverse((each) => {
      const { geometry, material } = each as Partial<Mesh<BufferGeometry, Material>>;
      geometry?.dispose();
      material?.dispose();
    });
  }

  private makeCandle(): void {
    const { mood } = this;
    const dish = new Mesh(
      turned(
        [
          ...([
            [0, 0],
            [1, 0],
            [1.12, 0.06],
            [1.2, 0.2],
            [1.14, 0.2],
          ] as [number, number][]),
          ...([
            [1.02, 0.1],
            [0.34, 0.1],
            [0.34, 0.34],
            [0.4, 0.38],
            [0, 0.38],
          ] as [number, number][]),
        ],
        48,
      ),
      this.brass(),
    );
    const wax = new Mesh(
      turned(
        [
          [0, 0.3],
          [0.27, 0.3],
          [0.27, 1.1],
          [0.22, 1.18],
          [0.1, 1.12],
          [0, 1.1],
        ],
        32,
      ),
      mood.light(
        new MeshStandardMaterial({
          color: '#f4e6c0',
          roughness: 0.5,
          emissive: '#ff9a3a',
          emissiveIntensity: 0.18,
        }),
      ),
    );
    const { night, clock } = mood.uniforms;
    // It always faces whoever is looking.
    const flame = new Mesh(
      new PlaneGeometry(1.5, 1.5),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { night, clock },
        vertexShader: /* glsl */ `
          varying vec2 at;
          void main() {
            at = uv * 2.0 - 1.0;
            vec4 place = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            place.xy += position.xy;
            gl_Position = projectionMatrix * place;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 at;
          uniform float night, clock;
          void main() {
            float far = length(at * vec2(1.0, 0.92));
            float flicker = 0.92 + 0.08 * sin(clock * 11.0) * sin(clock * 6.7);
            vec3 color = vec3(1.0, 0.5, 0.14) * exp(-far * 4.2) * 1.1 * flicker;
            color += vec3(1.0, 0.85, 0.5) * smoothstep(0.2, 0.05, far * flicker) * 1.4;
            gl_FragColor = vec4(color * night * smoothstep(1.0, 0.6, far), 1.0);
          }`,
      }),
    );
    flame.position.y = 1.32;
    this.candle.add(dish, wax, flame);
  }

  private makeDice(): void {
    const edge = new LineBasicMaterial({ color: '#e8bb4c' });
    const die = (shape: BufferGeometry, color: string, x: number, y: number, z: number) => {
      const gem = this.mood.light(
        new MeshPhysicalMaterial({
          color,
          roughness: 0.14,
          clearcoat: 1,
          flatShading: true,
          envMapIntensity: 1.4,
        }),
      );
      const mesh = new Mesh(shape, gem);
      mesh.add(new LineSegments(new EdgesGeometry(shape), edge));
      mesh.position.set(x, y, z);
      mesh.rotation.set(0.62, x * 2, 0.2);
      this.dice.add(mesh);
    };
    die(new IcosahedronGeometry(0.62), '#1e3f90', -0.2, 0.52, 0.4);
    die(new OctahedronGeometry(0.5), '#a01f18', -1.3, 0.34, -1.1);
    die(new DodecahedronGeometry(0.48), '#2a663b', 0.3, 0.42, -1.6);
  }

  private makeCoins(): void {
    const coin = new CylinderGeometry(0.34, 0.34, 0.07, 32);
    const brass = this.brass();
    const places = [
      [0, 0, 0],
      [0.42, 0, 0.35],
      [0.1, 0.07, 0.12],
      [-0.3, 0, 0.46],
      [0.8, 0, -0.1],
    ];
    for (const [x, y, z] of places) {
      const mesh = new Mesh(coin, brass);
      mesh.position.set(x, y + 0.035, z);
      this.coins.add(mesh);
    }
  }

  private brass(): MeshStandardMaterial {
    return this.mood.light(
      new MeshStandardMaterial({ color: '#e2b04a', metalness: 1, roughness: 0.28 }),
    );
  }
}
