/** Where a star is, and how fast it goes. */
export interface Star {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Pull {
  from: string;
  to: string;
}

interface Room {
  width: number;
  height: number;
}

/** How far two that are joined want to be from each other, in pixels. */
const APART = 150;
const SLOWS = 0.86;

/**
 * They push each other away, the threads bring them together, and the middle calls all of them. The hotter it is the more
 * they move, so it always has to end up cold.
 */
export function push(
  stars: ReadonlyMap<string, Star>,
  pulls: readonly Pull[],
  { width, height }: Room,
  seconds: number,
  heat: number,
  held?: string,
): void {
  const all = [...stars.values()];
  // With more of them, each one has less room.
  const force = 5_200_000 * Math.min(1, 24 / all.length) * seconds;
  all.forEach((a, i) => {
    a.vx += (width / 2 - a.x) * 0.9 * seconds;
    a.vy += (height / 2 - a.y) * 0.9 * (width / height) * seconds;
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      const [dx, dy] = [a.x - b.x || 0.1, (a.y - b.y || 0.1) * 1.1];
      const far2 = Math.max(1600, dx * dx + dy * dy);
      const strong = force / far2 / Math.sqrt(far2);
      a.vx += dx * strong;
      a.vy += dy * strong;
      b.vx -= dx * strong;
      b.vy -= dy * strong;
    }
  });
  for (const { from, to } of pulls) {
    const [a, b] = [stars.get(from), stars.get(to)];
    if (a && b) {
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const far = Math.hypot(dx, dy) || 1;
      const strong = ((far - APART) * 2.2 * seconds) / far;
      a.vx += dx * strong;
      a.vy += dy * strong;
      b.vx -= dx * strong;
      b.vy -= dy * strong;
    }
  }
  for (const [id, star] of stars) {
    if (id !== held) {
      star.vx *= SLOWS;
      star.vy *= SLOWS;
      star.x += star.vx * seconds * 9 * heat;
      star.y += star.vy * seconds * 9 * heat;
    }
  }
}

/** Where they end up, without seeing how they get there. */
export function settle(stars: ReadonlyMap<string, Star>, pulls: readonly Pull[], room: Room): void {
  // Whoever has hundreds of them does not want to wait either.
  const steps = Math.round(Math.max(120, Math.min(600, 60_000 / (stars.size + 1))));
  for (let i = 0; i < steps; i++) {
    push(stars, pulls, room, 0.016, 1 - i / (steps * 1.07));
  }
}
