/**
 * Solids described by their distance: negative inside, zero on the surface and positive outside. Joining two of them
 * with a soft edge is like pressing two pieces of clay together.
 */
export type Vec = readonly [number, number, number];
export type Solid = (x: number, y: number, z: number) => number;

const { abs, cos, max, min, sin, sqrt } = Math;

export function ball([cx, cy, cz]: Vec, radius: number): Solid {
  return (x, y, z) => sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - radius;
}

export function egg([cx, cy, cz]: Vec, [rx, ry, rz]: Vec): Solid {
  const smallest = min(rx, ry, rz);
  return (x, y, z) => {
    const px = (x - cx) / rx;
    const py = (y - cy) / ry;
    const pz = (z - cz) / rz;
    const size = sqrt(px * px + py * py + pz * pz);
    const slope = sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
    return slope === 0 ? -smallest : (size * (size - 1)) / slope;
  };
}

/** From one point to another, with a radius in each one. */
export function limb(a: Vec, b: Vec, ra: number, rb: number): Solid {
  const [ax, ay, az] = a;
  const [bx, by, bz] = [b[0] - ax, b[1] - ay, b[2] - az];
  const l2 = bx * bx + by * by + bz * bz;
  const rr = ra - rb;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (x, y, z) => {
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    const along = px * bx + py * by + pz * bz;
    const beyond = along - l2;
    const qx = px * l2 - bx * along;
    const qy = py * l2 - by * along;
    const qz = pz * l2 - bz * along;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = along * along * l2;
    const z2 = beyond * beyond * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(beyond) * a2 * z2 > k) {
      return sqrt(x2 + z2) * il2 - rb;
    }
    if (Math.sign(along) * a2 * y2 < k) {
      return sqrt(x2 + y2) * il2 - ra;
    }
    return (sqrt(x2 * a2 * il2) + along * rr) * il2 - ra;
  };
}

/** A horn or a claw: it bends from one point to another as if the one in the middle pulled from it. */
export function bent(a: Vec, middle: Vec, b: Vec, ra: number, rb: number, steps = 7): Solid {
  const at = (t: number) =>
    [0, 1, 2].map(
      (i) => (1 - t) ** 2 * a[i] + 2 * t * (1 - t) * middle[i] + t * t * b[i],
    ) as unknown as Vec;
  const radius = (t: number) => ra + (rb - ra) * t;
  const parts = Array.from({ length: steps }, (_, i) => [i / steps, (i + 1) / steps]);
  return join(
    0.003,
    ...parts.map(([from, to]) => limb(at(from), at(to), radius(from), radius(to))),
  );
}

/** Everything on one side of a plane. The normal points outside. */
export function half([px, py, pz]: Vec, normal: Vec): Solid {
  const length = sqrt(normal[0] ** 2 + normal[1] ** 2 + normal[2] ** 2);
  const [nx, ny, nz] = [normal[0] / length, normal[1] / length, normal[2] / length];
  return (x, y, z) => (x - px) * nx + (y - py) * ny + (z - pz) * nz;
}

/** The same solid, narrower or wider sideways. */
export function flat(solid: Solid, width: number, middle = 0): Solid {
  const safe = min(width, 1);
  return (x, y, z) => solid(x, y, middle + (z - middle) / width) * safe;
}

/** Turned around a point: first about x, then about y and then about z, in degrees. */
export function turn(solid: Solid, [cx, cy, cz]: Vec, degrees: Vec): Solid {
  const [a, b, c] = degrees.map((each) => (each * Math.PI) / 180);
  const [ca, sa, cb, sb, cc, sc] = [cos(a), sin(a), cos(b), sin(b), cos(c), sin(c)];
  // The rows of the matrix, which applied to a point undo the turn when they are read as columns.
  const m = [
    [cb * cc, sa * sb * cc - ca * sc, ca * sb * cc + sa * sc],
    [cb * sc, sa * sb * sc + ca * cc, ca * sb * sc - sa * cc],
    [-sb, sa * cb, ca * cb],
  ];
  return (x, y, z) => {
    const px = x - cx;
    const py = y - cy;
    const pz = z - cz;
    return solid(
      cx + m[0][0] * px + m[1][0] * py + m[2][0] * pz,
      cy + m[0][1] * px + m[1][1] * py + m[2][1] * pz,
      cz + m[0][2] * px + m[1][2] * py + m[2][2] * pz,
    );
  };
}

export function softMin(a: number, b: number, k: number): number {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}

export function join(k: number, ...solids: Solid[]): Solid {
  return (x, y, z) => {
    let d = solids[0](x, y, z);
    for (let i = 1; i < solids.length; i++) {
      d = softMin(d, solids[i](x, y, z), k);
    }
    return d;
  };
}

/** What is inside of all of them. */
export function meet(k: number, ...solids: Solid[]): Solid {
  return (x, y, z) => {
    let d = solids[0](x, y, z);
    for (let i = 1; i < solids.length; i++) {
      d = -softMin(-d, -solids[i](x, y, z), k);
    }
    return d;
  };
}

export function cut(k: number, solid: Solid, ...holes: Solid[]): Solid {
  return (x, y, z) => {
    let d = solid(x, y, z);
    for (const hole of holes) {
      d = -softMin(-d, hole(x, y, z), k);
    }
    return d;
  };
}

/** A skin of the given thickness over a solid, which is how straps, cloths and plates are made to fit. */
export function over(solid: Solid, thickness: number): Solid {
  return (x, y, z) => solid(x, y, z) - thickness;
}

/** A place with its own directions: u along, v up from there and w sideways. The angle is the one of u, in degrees. */
export function frame(origin: Vec, degrees: number, size = 1) {
  const [c, s] = [cos((degrees * Math.PI) / 180) * size, sin((degrees * Math.PI) / 180) * size];
  const at = (u: number, v: number, w = 0): Vec => [
    origin[0] + c * u - s * v,
    origin[1] + s * u + c * v,
    origin[2] + w * size,
  ];
  return {
    at,
    /** The opposite: where a point of the world is, seen from here. */
    seen: (x: number, y: number, z: number): Vec => [
      ((x - origin[0]) * c + (y - origin[1]) * s) / size ** 2,
      ((y - origin[1]) * c - (x - origin[0]) * s) / size ** 2,
      (z - origin[2]) / size,
    ],
    egg: (u: number, v: number, w: number, radii: Vec, tilt = 0): Solid => {
      const middle = at(u, v, w);
      const [ru, rv, rw] = radii;
      return turn(egg(middle, [ru * size, rv * size, rw * size]), middle, [0, 0, degrees + tilt]);
    },
    limb: (a: Vec, b: Vec, ra: number, rb: number): Solid =>
      limb(at(...a), at(...b), ra * size, rb * size),
  };
}
