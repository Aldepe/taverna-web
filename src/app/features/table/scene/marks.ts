import {
  type BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Vector2,
} from 'three';
import { clamp, ease, Span } from './motion';
import { ring } from './shapes';

interface Mark {
  mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  span: Span;
  /** What it looks like at each moment, from 0 to 1. */
  look: (passed: number, mesh: Mesh<BufferGeometry, MeshBasicMaterial>) => void;
}

const FOOT = new CircleGeometry(0.085, 14).scale(0.62, 1, 1).rotateX(-Math.PI / 2);
const DOT = new CircleGeometry(0.16, 24).rotateX(-Math.PI / 2);
const THIN = ring(0.84, 1);
const HALO = ring(0.78, 1.06);
const THINNER = ring(0.92, 1);

const fade = (passed: number, { material }: Mark['mesh']) => {
  material.opacity = clamp((1 - passed) * 3, 0, 1);
};

/** What is only there for a moment: somebody pointing, the steps of a token and the dust when it falls. */
export class Marks {
  readonly group = new Group();
  private marks: Mark[] = [];

  /** "Look here", in the colour of whoever says it. */
  point(x: number, z: number, colour: string): void {
    for (let i = 0; i < 3; i++) {
      const grow = (passed: number, { scale, material }: Mark['mesh']) => {
        const size = 0.3 + ease(passed) * 1.8;
        scale.set(size, 1, size);
        material.opacity = 1 - passed * passed;
      };
      // Light under the colour, to be seen on grass and on water.
      this.add(HALO, '#fffaf0', new Span(1.4, i * 0.38), x, z, grow);
      this.add(THIN, colour, new Span(1.4, i * 0.38), x, z, grow);
    }
    this.add(DOT, '#fffaf0', new Span(2.1), x, z, fade);
    this.add(DOT, colour, new Span(2.1), x, z, (passed, mesh) => {
      mesh.scale.setScalar(0.7);
      fade(passed, mesh);
    });
  }

  dust(x: number, z: number, radius: number): void {
    this.add(THINNER, '#4a3524', new Span(0.55), x, z, (passed, mesh) => {
      const size = radius * (1 + passed * 0.7);
      mesh.scale.set(size, 1, size);
      mesh.material.opacity = 0.42 * (1 - passed);
    });
  }

  walk(from: Vector2, to: Vector2, colour: string): void {
    const stride = 0.42;
    const way = to.clone().sub(from);
    const count = Math.min(60, Math.floor(way.length() / stride));
    way.normalize();
    for (let i = 1; i < count; i++) {
      const side = i % 2 ? 0.11 : -0.11;
      const x = from.x + way.x * i * stride - way.y * side;
      const z = from.y + way.y * i * stride + way.x * side;
      const mesh = this.add(FOOT, colour, new Span(2.6, i * 0.045), x, z, (passed, foot) => {
        foot.material.opacity = clamp(passed * 24, 0, 0.75) * clamp((1 - passed) * 2.6, 0, 1);
      });
      mesh.rotation.y = -Math.atan2(way.y, way.x) - Math.PI / 2;
    }
  }

  sample(): Mesh {
    return new Mesh(FOOT, paint('#000'));
  }

  advance(seconds: number): boolean {
    this.marks = this.marks.filter(({ mesh, span, look }) => {
      const passed = span.pass(seconds);
      mesh.visible = passed >= 0;
      if (passed >= 1) {
        this.group.remove(mesh);
        mesh.material.dispose();
        return false;
      }
      look(Math.max(0, passed), mesh);
      return true;
    });
    return this.marks.length > 0;
  }

  dispose(): void {
    this.marks.forEach(({ mesh }) => mesh.material.dispose());
    this.marks = [];
  }

  private add(
    shape: BufferGeometry,
    color: string,
    span: Span,
    x: number,
    z: number,
    look: Mark['look'],
  ): Mesh<BufferGeometry, MeshBasicMaterial> {
    const mesh = new Mesh(shape, paint(color));
    mesh.position.set(x, 0.02, z);
    mesh.renderOrder = 8;
    mesh.visible = false;
    this.group.add(mesh);
    this.marks.push({ mesh, span, look });
    return mesh;
  }
}

const paint = (color: string) =>
  new MeshBasicMaterial({
    ...{ color, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false },
  });
