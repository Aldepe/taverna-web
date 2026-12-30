import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Material,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { Die, Face, Sides, solid } from './solids';

/** In the picture with all the faces, how many pixels each one has. */
const CELL = 232;
const REACH = 0.48;
/** How much smaller than its face the enamel is. What is left around it is gold. */
const INSET = 0.085;

/** How big the number is on each kind of face. */
const SIZE: Record<Sides, number> = { 4: 0.27, 6: 0.5, 8: 0.36, 10: 0.36, 12: 0.42, 20: 0.36 };

const layoutOf = (many: number) => {
  const across = Math.ceil(Math.sqrt(many));
  return { across, down: Math.ceil(many / across) };
};
const radiusOf = ({ points, at }: Face) => Math.max(...points.map((point) => point.distanceTo(at)));
const besideOf = ({ up, normal }: Face) => up.clone().cross(normal);

/** The tens go as 00, 10, 20... and in the others, the ten is a zero. */
export function labelOf(number: number, { sides, tens }: Pick<Die, 'sides' | 'tens'>): string {
  if (sides !== 10) {
    return `${number}`;
  }
  return tens ? `${(number % 10) * 10}`.padStart(2, '0') : `${number % 10}`;
}

const skins = new Map<string, Material>();

/** The enamel of all the faces in one picture, and another one that says where there is gold. */
export function skinOf(die: Die, colour: string): Material {
  const key = `${die.sides}${die.tens ? 't' : ''}${colour}`;
  const skin = skins.get(key) ?? paint(die, colour);
  skins.set(key, skin);
  return skin;
}

function paint(die: Die, colour: string): Material {
  const { faces, corners } = solid(die.sides);
  const { across, down } = layoutOf(faces.length);
  const [enamel, metal] = [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = across * CELL;
    canvas.height = down * CELL;
    return canvas.getContext('2d')!;
  });
  metal.fillStyle = 'rgb(150,70,0)';
  metal.fillRect(0, 0, across * CELL, down * CELL);
  enamel.fillStyle = colour;
  enamel.fillRect(0, 0, across * CELL, down * CELL);
  faces.forEach((face, i) => {
    const x = ((i % across) + 0.5) * CELL;
    const y = (Math.floor(i / across) + 0.5) * CELL;
    const [beside, radius] = [besideOf(face), radiusOf(face)];
    const flat = (point: Vector3, part = 1): [number, number] => {
      const from = point.clone().sub(face.at);
      const scale = (CELL * REACH * part) / radius;
      return [x + from.dot(beside) * scale, y - from.dot(face.up) * scale];
    };
    shine(enamel, x, y);
    const border = (on: CanvasRenderingContext2D, style: string, width: number) => {
      on.beginPath();
      face.points.forEach((point, j) => on[j ? 'lineTo' : 'moveTo'](...flat(point, 0.86)));
      on.closePath();
      Object.assign(on, { strokeStyle: style, lineWidth: width, lineJoin: 'round' });
      on.stroke();
    };
    border(enamel, '#00000066', 9);
    border(enamel, '#e8bb4c', 4);
    border(metal, 'rgb(90,70,255)', 4);
    if (die.sides === 4) {
      // Each corner has its number, and the three faces that meet there say it.
      face.points.forEach((point) => {
        const [cx, cy] = flat(point, 0.46);
        const turn = Math.atan2(cx - x, y - cy);
        engrave(enamel, metal, `${corners.indexOf(point) + 1}`, cx, cy, CELL * SIZE[4], turn);
      });
    } else {
      const lower = die.sides === 20 || die.sides === 8 ? CELL * 0.03 : 0;
      const size = CELL * (die.tens ? 0.27 : SIZE[die.sides]);
      engrave(enamel, metal, labelOf(face.number, die), x, y + lower, size);
    }
  });
  const map = new CanvasTexture(enamel.canvas);
  const relief = new CanvasTexture(metal.canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = relief.anisotropy = 8;
  return new MeshPhysicalMaterial({
    ...{ map, metalnessMap: relief, roughnessMap: relief, bumpMap: relief, bumpScale: 1.6 },
    ...{ metalness: 1, roughness: 1, clearcoat: 0.55, clearcoatRoughness: 0.12 },
  });
}

function shine(on: CanvasRenderingContext2D, x: number, y: number): void {
  const light = on.createRadialGradient(x - 30, y - 40, 6, x, y, CELL * 0.6);
  light.addColorStop(0, '#ffffff3a');
  light.addColorStop(0.5, '#ffffff00');
  light.addColorStop(1, '#00000070');
  on.fillStyle = light;
  on.fillRect(x - CELL / 2, y - CELL / 2, CELL, CELL);
}

function engrave(
  enamel: CanvasRenderingContext2D,
  metal: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  turn = 0,
): void {
  for (const on of [enamel, metal]) {
    on.save();
    on.translate(x, y);
    on.rotate(turn);
    on.font = `800 ${size}px "Texturina Variable", serif`;
    on.textAlign = 'center';
    const { actualBoundingBoxAscent: above, actualBoundingBoxDescent: below } =
      on.measureText(text);
    const base = (above - below) / 2;
    if (on === enamel) {
      Object.assign(on, { strokeStyle: '#1a1006', lineWidth: size * 0.13, lineJoin: 'round' });
      on.strokeText(text, 0, base);
      const gold = on.createLinearGradient(0, -size / 2, size / 3, size / 2);
      gold.addColorStop(0, '#fff3c4');
      gold.addColorStop(0.45, '#f0c558');
      gold.addColorStop(1, '#c98d25');
      on.fillStyle = gold;
    } else {
      on.fillStyle = 'rgb(40,80,255)';
    }
    on.fillText(text, 0, base);
    // Otherwise nobody could tell a six from a nine.
    if (/^[69]$/.test(text)) {
      on.fillRect(-size * 0.2, base + size * 0.09, size * 0.4, size * 0.07);
    }
    on.restore();
  }
}

export const GOLD = new MeshStandardMaterial({
  ...{ color: '#e6b54a', metalness: 1, roughness: 0.27, envMapIntensity: 1.35 },
});

const bodies = new Map<Sides, BufferGeometry>();

/** Each face a little smaller than it was. What is left between them, along the edges and in the corners, is gold. */
export function bodyOf(sides: Sides): BufferGeometry {
  const body = bodies.get(sides) ?? sculpt(sides);
  bodies.set(sides, body);
  return body;
}

function sculpt(sides: Sides): BufferGeometry {
  const { faces, corners } = solid(sides);
  const { across, down } = layoutOf(faces.length);
  const [places, normals, uvs]: number[][] = [[], [], []];
  const push = (point: Vector3, normal: Vector3, uv: readonly [number, number] = [0, 0]) => {
    places.push(...point.toArray());
    normals.push(...normal.toArray());
    uvs.push(...uv);
  };
  const inset = sides === 6 ? 0.1 : INSET;
  const small = faces.map(
    ({ points, at }) =>
      new Map(points.map((point) => [corners.indexOf(point), point.clone().lerp(at, inset)])),
  );
  faces.forEach((face, i) => {
    const [beside, radius] = [besideOf(face), radiusOf(face)];
    const uvOf = (point: Vector3) => {
      const from = point.clone().sub(face.at);
      const [u, v] = [from.dot(beside), from.dot(face.up)].map((part) => (part / radius) * REACH);
      return [
        ((i % across) + 0.5 + u) / across,
        1 - (Math.floor(i / across) + 0.5 - v) / down,
      ] as const;
    };
    const [first, ...others] = small[i].values();
    others.slice(1).forEach((point, k) => {
      for (const each of [first, others[k], point]) {
        push(each, face.normal, uvOf(each));
      }
    });
  });
  const enamel = places.length / 3;
  faces.forEach(({ normal }, i) => {
    const ids = [...small[i].keys()];
    ids.forEach((a, k) => {
      const b = ids[(k + 1) % ids.length];
      const j = small.findIndex((other, o) => o !== i && other.has(a) && other.has(b));
      if (j > i) {
        const beyond = faces[j].normal;
        const [p, q] = [small[i].get(a)!, small[i].get(b)!];
        const [r, s] = [small[j].get(b)!, small[j].get(a)!];
        push(q, normal);
        push(p, normal);
        push(s, beyond);
        push(q, normal);
        push(s, beyond);
        push(r, beyond);
      }
    });
  });
  corners.forEach((corner, id) => {
    const axis = corner.clone().normalize();
    const ring = faces.flatMap(({ normal }, i) => {
      const point = small[i].get(id);
      return point ? [{ point, normal }] : [];
    });
    const x = ring[0].point.clone().addScaledVector(axis, -ring[0].point.dot(axis)).normalize();
    const y = axis.clone().cross(x);
    const angle = ({ point }: { point: Vector3 }) => Math.atan2(point.dot(y), point.dot(x));
    ring.sort((one, other) => angle(one) - angle(other));
    ring.slice(2).forEach((third, k) => {
      for (const { point, normal } of [ring[0], ring[k + 1], third]) {
        push(point, normal.clone().lerp(axis, 0.5).normalize());
      }
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.addGroup(0, enamel, 0);
  geometry.addGroup(enamel, places.length / 3 - enamel, 1);
  return geometry;
}
