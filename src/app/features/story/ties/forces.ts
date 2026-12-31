/** Where a star is from the middle of the sky, and how fast it goes. */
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
  /** How many times wider than high the sky is. */
  wide: number,
  seconds: number,
  heat: number,
  held?: string,
): void {
  const all = [...stars.values()];
  // When they are few, the threads have to be noticed.
  const force = 5_200_000 * Math.min(1, all.length / 14) * seconds;
  // And when they are many they need more sky, so nothing calls them so loud.
  const call = 0.9 * Math.min(1, 24 / all.length) * seconds;
  all.forEach((a, i) => {
    a.vx -= a.x * call;
    a.vy -= a.y * call * wide;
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
export function settle(
  stars: ReadonlyMap<string, Star>,
  pulls: readonly Pull[],
  wide: number,
): void {
  // Whoever has hundreds of them does not want to wait either.
  const steps = Math.round(Math.max(120, Math.min(600, 60_000 / (stars.size + 1))));
  for (let i = 0; i < steps; i++) {
    push(stars, pulls, wide, 0.016, 1 - i / (steps * 1.07));
  }
}
