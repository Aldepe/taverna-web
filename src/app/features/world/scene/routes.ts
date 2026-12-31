import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  type IUniform,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import { Road } from '../../../core/atlas/roads';
import { Place } from '../../../shared/geometry/grid';
import { type Mood } from '../../../shared/scene/mood';

type ToWorld = (place: Place) => { x: number; z: number };

/** How long a dash and its gap are, in squares. */
const DASH = { land: 0.42, sea: 0.24 };

/** The roads of a map, and the way of the group when it travels. They are painted on the map. */
export class Routes {
  readonly group = new Group();
  private readonly roads: Line;
  /** What is being drawn, or by where one would go. */
  private readonly sketchLine: Line;
  private readonly trail: Line;

  constructor(
    mood: Mood,
    private readonly toWorld: ToWorld,
  ) {
    this.roads = new Line(mood, 1);
    this.sketchLine = new Line(mood, 2);
    this.trail = new Line(mood, 3);
    this.group.add(this.roads.mesh, this.sketchLine.mesh, this.trail.mesh);
  }

  show(roads: readonly Road[]): void {
    this.roads.draw(
      roads.map(({ line, surface }) => ({
        line: this.inWorld(line),
        look: surface === 'SEA' ? 1 : 0,
      })),
    );
  }

  /** Which one is under the mouse, or open. */
  light(index: number): void {
    this.roads.uniforms.lit.value = index;
  }

  sketch(line: readonly Place[] = []): void {
    this.sketchLine.draw(line.length > 1 ? [{ line: this.inWorld(line), look: 2 }] : []);
  }

  /** The way that the group has gone by, up to so many squares. */
  follow(line: readonly Place[] | undefined): void {
    this.trail.draw(line ? [{ line: this.inWorld(line), look: 3 }] : []);
    this.trail.uniforms.drawn.value = 0;
    this.trail.uniforms.fade.value = 1;
  }

  /** How far they have gone, and how much of the trail is left when they have arrived. */
  gone(far: number, left = 1): void {
    this.trail.uniforms.drawn.value = far;
    this.trail.uniforms.fade.value = left;
  }

  /** How wide they are, in squares. */
  set wide(wide: number) {
    for (const each of [this.roads, this.sketchLine, this.trail]) {
      each.uniforms.wide.value = wide;
    }
  }

  dispose(): void {
    [this.roads, this.sketchLine, this.trail].forEach((each) => each.dispose());
  }

  private inWorld(line: readonly Place[]) {
    return line.map((place) => this.toWorld(place));
  }
}

interface Drawn {
  line: { x: number; z: number }[];
  /** 0 by land, 1 by sea, 2 while it is being drawn and 3 where the group has just been. */
  look: number;
}

/** Some lines that are painted at once. How wide they are changes without making them again. */
class Line {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly uniforms = {
    wide: { value: 0.05 },
    lit: { value: -1 },
    drawn: { value: 1e6 },
    fade: { value: 1 },
  } satisfies Record<string, IUniform>;

  constructor(mood: Mood, order: number) {
    const material = mood.light(
      new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide }),
      (shader) => {
        Object.assign(shader.uniforms, this.uniforms);
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            /* glsl */ `#include <common>
attribute vec3 side, about;
uniform float wide;
varying vec3 vAbout;
varying float vAcross;`,
          )
          .replace(
            '#include <begin_vertex>',
            /* glsl */ `vAbout = about;
vAcross = side.z * 1.9;
vec3 transformed = position + vec3(side.x, 0.0, side.y) * side.z * wide * 1.9;`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            /* glsl */ `#include <common>
uniform float wide, lit, drawn, fade;
varying vec3 vAbout;
varying float vAcross;`,
          )
          .replace('#include <map_fragment>', DASHES);
      },
    );
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
    this.mesh.position.y = 0.012 + order * 0.001;
    this.mesh.visible = false;
  }

  draw(lines: readonly Drawn[]): void {
    const places: number[] = [];
    const sides: number[] = [];
    const about: number[] = [];
    const corners: number[] = [];
    lines.forEach(({ line, look }, index) => {
      let far = 0;
      line.forEach(({ x, z }, i) => {
        const [before, after] = [line[i - 1] ?? line[i], line[i + 1] ?? line[i]];
        far += i ? Math.hypot(x - before.x, z - before.z) : 0;
        const [wx, wz] = [after.x - before.x, after.z - before.z];
        const long = Math.hypot(wx, wz) || 1;
        const first = places.length / 3;
        for (const way of [-1, 1]) {
          places.push(x, 0, z);
          sides.push(-wz / long, wx / long, way);
          about.push(far, look, index);
        }
        if (i < line.length - 1) {
          corners.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
        }
      });
    });
    const { geometry } = this.mesh;
    geometry.dispose();
    const next = new BufferGeometry();
    const put = (name: string, numbers: number[]) =>
      next.setAttribute(name, new BufferAttribute(new Float32Array(numbers), 3));
    put('position', places);
    put('side', sides);
    put('about', about);
    next.setIndex(corners);
    this.mesh.geometry = next;
    this.mesh.visible = corners.length > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** By land they are dashes, by sea they are dots, and where the group has been the line is whole. */
const DASHES = /* glsl */ `
float look = vAbout.y;
bool isLit = abs(vAbout.z - lit) < 0.5 && look < 1.5;
float thick = wide * (isLit ? 1.5 : 1.0);
vec2 p = vec2(0.0, vAcross * wide);
if (look < 2.5) {
  float each = look > 0.5 && look < 1.5 ? ${DASH.sea} : ${DASH.land};
  float along = (fract(vAbout.x / each - (look > 1.5 ? clock * 0.9 : 0.0)) - 0.5) * each;
  float half_ = look > 0.5 && look < 1.5 ? 0.0 : each * 0.3 - thick;
  p.x = max(abs(along) - max(half_, 0.0), 0.0);
} else {
  p.x = max(vAbout.x - drawn, 0.0);
}
float away = length(p) - thick;
float soft = max(fwidth(vAcross * wide), 0.0005);
float ink = smoothstep(soft, -soft, away);
float halo = smoothstep(thick * 0.9 + soft, 0.0, away) * 0.55;
vec3 color = look > 2.5 ? vec3(0.42, 0.012, 0.008)
  : look > 1.5 ? vec3(0.42, 0.012, 0.008)
  : look > 0.5 ? vec3(0.02, 0.09, 0.2) : vec3(0.2, 0.035, 0.015);
if (isLit) color = vec3(0.42, 0.012, 0.008);
diffuseColor = vec4(mix(vec3(1.0, 0.92, 0.74), color, ink), max(ink, halo) * fade);
if (diffuseColor.a < 0.01) discard;
`;
