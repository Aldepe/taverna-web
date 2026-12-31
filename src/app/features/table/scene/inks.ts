import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SplineCurve,
  SRGBColorSpace,
  Vector2,
} from 'three';
import { DrawingView } from '../../../core/api/models';
import { LETTERS, outline, WIDTHS } from '../geometry/drawing';
import { Place } from '../../../shared/geometry/grid';
import { INKS } from '../inks';
import { type Mood } from '../../../shared/scene/mood';
import { clamp, ease } from '../../../shared/scene/motion';

type ToWorld = (place: Place) => { x: number; z: number };

/** Something drawn, with the time that it takes to appear. */
interface Ink {
  group: Group;
  /** How long its line is, and how much of it is already there. */
  long: number;
  passed: number;
  lasts: number;
}

/** What is drawn on the map. */
export class Inks {
  readonly group = new Group();
  private readonly inks = new Map<string, Ink>();
  private readonly known = new Map<string, DrawingView>();
  private draft?: Ink;
  private ruler: Ink[] = [];
  private marked?: string;

  constructor(
    private readonly mood: Mood,
    private toWorld: ToWorld,
  ) {}

  /** The new ones get drawn little by little, unless this person has just drawn them. */
  show(drawings: ReadonlyMap<string, DrawingView>, atOnce: (id: string) => boolean): void {
    for (const [id, ink] of this.inks) {
      if (!drawings.has(id)) {
        this.drop(ink);
        this.inks.delete(id);
        this.known.delete(id);
      }
    }
    let order = 0;
    for (const [id, drawing] of drawings) {
      order++;
      if (this.known.get(id) !== drawing && !this.inks.has(id)) {
        const ink = this.make(drawing);
        ink.lasts = atOnce(id) ? 0 : clamp(ink.long * 0.09, 0.3, 1.5);
        this.inks.set(id, ink);
        this.known.set(id, drawing);
      }
      this.inks.get(id)!.group.children.forEach((mesh) => (mesh.renderOrder = 1 + order / 10_000));
    }
  }

  /** Everything again, because the map or the grid is another one. */
  clear(toWorld: ToWorld): void {
    this.toWorld = toWorld;
    this.inks.forEach((ink) => this.drop(ink));
    this.inks.clear();
    this.known.clear();
  }

  /** What somebody is drawing at this moment. */
  sketch(drawing?: DrawingView): void {
    if (this.draft) {
      this.drop(this.draft);
    }
    this.draft = drawing && this.make(drawing);
  }

  measure(from?: Place, to?: Place): void {
    this.ruler.forEach((ink) => this.drop(ink));
    // Red over white, to be seen on any map.
    const lines = [
      { colour: 'WHITE', thickness: 'BROAD' },
      { colour: 'RED', thickness: 'MEDIUM' },
    ] as const;
    this.ruler =
      from && to
        ? lines.map((look, i) => {
            const ink = this.make({
              ...{ id: '', kind: 'LINE', points: [from.x, from.y, to.x, to.y], ...look },
              ...{ filled: false, hidden: false },
            });
            ink.group.children.forEach((mesh) => (mesh.renderOrder = 3 + i));
            return ink;
          })
        : [];
  }

  /** The one that would be erased. */
  mark(id?: string): void {
    if (this.marked !== id) {
      for (const [each, value] of [
        [this.marked, 0],
        [id, 1],
      ] as const) {
        const ink = each && this.inks.get(each);
        if (ink) {
          paints(ink).forEach((paint) => (paint.uniforms['marked'].value = value));
        }
      }
      this.marked = id;
    }
  }

  advance(seconds: number, still: boolean): boolean {
    let moving = false;
    for (const ink of this.inks.values()) {
      if (ink.passed < 1) {
        ink.passed = still || !ink.lasts ? 1 : Math.min(1, ink.passed + seconds / ink.lasts);
        this.draw(ink);
        moving = true;
      }
    }
    return moving;
  }

  /** One of each kind. */
  samples(): Group {
    const group = new Group();
    const place = [0, 0, 1, 1];
    for (const kind of ['RECTANGLE', 'TEXT'] as const) {
      const ink = this.make({
        ...{ id: '', kind, points: place, words: ' ', colour: 'BLACK', thickness: 'FINE' },
        ...{ filled: true, hidden: false },
      });
      group.add(ink.group);
    }
    return group;
  }

  dispose(): void {
    this.clear(this.toWorld);
    this.sketch();
    this.measure();
  }

  private draw({ passed, long, group }: Ink): void {
    for (const mesh of group.children as Mesh<BufferGeometry, ShaderMaterial>[]) {
      const { upTo, seen } = mesh.material.uniforms;
      upTo.value = passed < 1 ? ease(passed) * long : 1e6;
      seen.value = clamp(passed * 2 - 1, 0, 1);
    }
  }

  private make(drawing: DrawingView): Ink {
    const group = new Group();
    const wide = WIDTHS[drawing.thickness];
    const color = INKS[drawing.colour];
    let long = 0;
    if (drawing.kind === 'TEXT') {
      group.add(this.write(drawing, color));
    } else {
      let line = outline(drawing).map((place) => {
        const { x, z } = this.toWorld(place);
        return new Vector2(x, z);
      });
      const byHand = drawing.kind === 'FREEHAND';
      const closed = ['RECTANGLE', 'POLYGON', 'CIRCLE'].includes(drawing.kind);
      if (drawing.filled && closed) {
        group.add(this.fill(line, color));
      }
      if (drawing.kind === 'ARROW') {
        group.add(this.head(line, wide, color));
        line = shortened(line, wide * 2.4);
      }
      if (byHand && line.length > 2) {
        line = new SplineCurve(line).getSpacedPoints(clamp(line.length * 5, 12, 1500));
      }
      const ribbon = stroke(line, wide, closed, byHand);
      long = ribbon.long;
      group.add(this.paint(ribbon.geometry, color, 0));
    }
    if (drawing.hidden) {
      paints({ group }).forEach((paint) => (paint.uniforms['secret'].value = 1));
    }
    this.group.add(group);
    return { group, long, passed: 0, lasts: 0 };
  }

  private paint(
    geometry: BufferGeometry,
    color: string,
    mode: 0 | 1 | 2,
    words?: CanvasTexture,
  ): Mesh {
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        defines: { MODE: mode },
        uniforms: {
          colour: { value: new Color(color) },
          words: { value: words ?? null },
          upTo: { value: 1e6 },
          seen: { value: 1 },
          marked: { value: 0 },
          secret: { value: 0 },
          night: this.mood.uniforms.night,
          clock: this.mood.uniforms.clock,
          painted: this.mood.uniforms.painted,
          reach: this.mood.uniforms.reach,
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
      }),
    );
    mesh.position.y = 0.012;
    return mesh;
  }

  /** Lines of a pen, as whoever shades an area in a notebook. */
  private fill(edge: Vector2[], color: string): Mesh {
    const geometry = new ShapeGeometry(new Shape(edge)).rotateX(Math.PI / 2);
    return this.paint(geometry, color, 1);
  }

  private head(line: Vector2[], wide: number, color: string): Mesh {
    const end = line[line.length - 1];
    const back = shortened(line, wide * 4);
    const way = end
      .clone()
      .sub(back[back.length - 1])
      .normalize();
    const side = new Vector2(-way.y, way.x).multiplyScalar(wide * 1.9);
    const start = end.clone().addScaledVector(way, -wide * 4.2);
    const corners = [end, start.clone().add(side), start.clone().sub(side)];
    const geometry = new BufferGeometry();
    const at = corners.flatMap(({ x, y }) => [x, 0, y]);
    geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
    geometry.setAttribute('along', new Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    return this.paint(geometry, color, 0);
  }

  private write({ words = '', points, thickness }: DrawingView, color: string): Mesh {
    const high = LETTERS[thickness];
    const size = 96;
    const canvas = document.createElement('canvas');
    let pen = canvas.getContext('2d')!;
    const font = `750 ${size * 0.8}px 'Texturina Variable', serif`;
    pen.font = font;
    canvas.width = Math.ceil(pen.measureText(words).width + size * 0.6);
    canvas.height = Math.ceil(size * 1.35);
    pen = canvas.getContext('2d')!;
    pen.font = font;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.lineJoin = 'round';
    pen.lineWidth = size * 0.16;
    // Light around the dark inks and dark around the light ones, to be read over any map.
    const isLight = color === INKS.WHITE || color === INKS.GOLD;
    pen.strokeStyle = isLight ? '#1f1a14' : '#fffaf0';
    pen.strokeText(words, canvas.width / 2, canvas.height / 2);
    pen.fillStyle = color;
    pen.fillText(words, canvas.width / 2, canvas.height / 2);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    const scale = high / size;
    const plane = new PlaneGeometry(canvas.width * scale, canvas.height * scale);
    const mesh = this.paint(plane.rotateX(-Math.PI / 2), color, 2, texture);
    const { x, z } = this.toWorld({ x: points[0], y: points[1] });
    mesh.position.set(x, 0.013, z);
    return mesh;
  }

  private drop(ink: Ink): void {
    this.group.remove(ink.group);
    for (const mesh of ink.group.children as Mesh<BufferGeometry, ShaderMaterial>[]) {
      (mesh.material.uniforms['words'].value as CanvasTexture | null)?.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}

const paints = ({ group }: Pick<Ink, 'group'>) =>
  (group.children as Mesh<BufferGeometry, ShaderMaterial>[]).map((mesh) => mesh.material);

/** The line without its last bit, which is where the point of the arrow goes. */
function shortened(line: Vector2[], by: number): Vector2[] {
  const left = [...line];
  while (left.length > 1) {
    const [before, last] = left.slice(-2);
    const far = before.distanceTo(last);
    if (far > by) {
      left[left.length - 1] = last.clone().lerp(before, by / far);
      return left;
    }
    by -= far;
    left.pop();
  }
  return [line[0], line[0].clone().lerp(line[line.length - 1], 0.01)];
}

/** A ribbon along a line. Where it turns it is wider, so that the corners are sharp. */
function stroke(
  line: Vector2[],
  wide: number,
  closed: boolean,
  byHand: boolean,
): { geometry: BufferGeometry; long: number } {
  const points = line.filter((point, i) => !i || point.distanceTo(line[i - 1]) > 1e-5);
  if (points.length < 2) {
    points.push(points[0].clone().addScalar(0.001));
  }
  const half = wide / 2;
  const last = points.length - 1;
  const ways = points.slice(1).map((point, i) => point.clone().sub(points[i]).normalize());
  const at: number[] = [];
  const along: number[] = [];
  const index: number[] = [];
  let long = 0;
  points.forEach((point, i) => {
    const before = ways[i - 1] ?? (closed ? ways[last - 1] : ways[0]);
    const after = ways[i] ?? (closed ? ways[0] : ways[last - 1]);
    const middle = before.clone().add(after);
    const way = middle.length() > 0.01 ? middle.normalize() : after;
    const stretch = 1 / Math.max(0.45, way.dot(after));
    // A hand does not press the same all the time.
    const press = byHand
      ? 0.72 + 0.28 * Math.sin(Math.min(1, i / 7) * 1.57) * (0.9 + 0.2 * Math.sin(long * 2.3))
      : 1;
    if (i) {
      long += point.distanceTo(points[i - 1]);
    }
    // The ends go on a little, and the paint makes them round.
    const more = closed ? 0 : i === 0 ? -half : i === last ? half : 0;
    for (const side of [-1, 1]) {
      const out = half * press * stretch * side;
      at.push(point.x - way.y * out + way.x * more, 0, point.y + way.x * out + way.y * more);
      along.push(long + more, side, half);
    }
    if (i) {
      index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('along', new Float32BufferAttribute(along, 3));
  geometry.setIndex(index);
  geometry.userData = { long: closed ? 0 : long };
  return { geometry, long };
}

const VERTEX = /* glsl */ `
attribute vec3 along;
varying vec3 vAlong;
varying vec2 vUv, vPlace;
void main() {
  vAlong = along;
  vUv = uv;
  vPlace = (modelMatrix * vec4(position, 1.0)).xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 colour;
uniform sampler2D words;
uniform float upTo, seen, marked, secret, night, clock, painted, reach;
varying vec3 vAlong;
varying vec2 vUv, vPlace;
void main() {
  if (abs(vPlace.x) > reach) discard;
  vec3 color = colour;
  float amount = 1.0;
  #if MODE == 0
    if (vAlong.x > upTo) discard;
    float side = abs(vAlong.y), soft = fwidth(vAlong.y);
    amount = smoothstep(1.0, 1.0 - max(soft, 0.12), side);
    // The start is round.
    if (vAlong.x < 0.0 && vAlong.z > 0.0) amount *= smoothstep(1.05, 0.85, length(vec2(vAlong.x / vAlong.z, vAlong.y)));
    color *= 1.0 - 0.22 * smoothstep(0.4, 1.0, side);
    amount *= mix(0.95, 0.5 * step(0.4, fract(vAlong.x * 2.2)) + 0.25, secret);
  #elif MODE == 1
    float stripes = abs(fract((vPlace.x + vPlace.y) * 2.6) - 0.5) * 2.0;
    float soft = fwidth((vPlace.x + vPlace.y) * 2.6) * 2.0;
    amount = mix(0.13, 0.4, smoothstep(0.24 + soft, 0.24 - soft, stripes)) * seen * mix(1.0, 0.5, secret);
  #else
    vec4 text = texture2D(words, vUv);
    color = text.rgb / max(text.a, 0.001);
    amount = text.a * seen * mix(1.0, 0.55, secret);
  #endif
  color = mix(color, vec3(0.75, 0.03, 0.01), marked * (0.55 + 0.25 * sin(clock * 7.0)));
  gl_FragColor = vec4(color * mix(1.0, 0.86, night), amount * smoothstep(0.55, 1.0, painted));
  #include <colorspace_fragment>
}`;
