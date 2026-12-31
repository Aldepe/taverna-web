import {
  type BufferGeometry,
  CircleGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  RingGeometry,
  Vector2,
} from 'three';

/** A disc lying on the table. */
export function disc(radius: number, height = 0): BufferGeometry {
  return new CircleGeometry(radius, 72).rotateX(-Math.PI / 2).translate(0, height, 0);
}

/** A ring lying on the table, with a texture that goes around it. */
export function ring(inner: number, outer: number, height = 0): BufferGeometry {
  const geometry = new RingGeometry(inner, outer, 96, 1);
  const at = geometry.attributes['position'];
  const around: number[] = [];
  for (let i = 0; i < at.count; i++) {
    const column = i % 97;
    around.push(column / 96, i < 97 ? 0 : 1);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(around, 2));
  return geometry.rotateX(-Math.PI / 2).translate(0, height, 0);
}

/** Something turned on a lathe, from its profile. */
export function turned(profile: [number, number][], steps = 96): BufferGeometry {
  return new LatheGeometry(
    profile.map(([x, y]) => new Vector2(x, y)),
    steps,
  );
}
