import { FogView } from '../../core/api/models';
import { Area, meshOver } from '../../shared/geometry/area';

/** What covers the map. Whoever is not the DM only has the first two. */
export interface Fog {
  /** What they have in front of them, and what they only remember. */
  readonly clear: Area;
  readonly dim: Area;
  readonly backstage?: Backstage;
}

export interface Backstage {
  /** What the DM has opened by hand for everybody, and what each player sees besides that. */
  readonly open: Area;
  readonly asides: ReadonlyMap<string, Area>;
  /** The characters open it as they go, and in the dark only as far as they can see. */
  readonly eyes: boolean;
  readonly dark: boolean;
}

export function readFog(
  image: { width: number; height: number },
  { clear, dim, backstage }: FogView,
): Fog {
  const mesh = meshOver(image);
  const read = (area?: string) => (area ? Area.read(mesh, area) : Area.none(mesh));
  return {
    clear: read(clear),
    dim: read(dim),
    backstage: backstage && {
      ...backstage,
      open: read(backstage.open),
      asides: new Map(backstage.asides.map(({ player, area }) => [player, read(area)])),
    },
  };
}

/** What this player sees, as the DM knows. Without anybody in particular, what everybody does. */
export function seenBy(fog: Fog, player?: string): Pick<Fog, 'clear' | 'dim'> {
  const aside = player === undefined ? undefined : fog.backstage?.asides.get(player);
  return aside ? { clear: fog.clear.with(aside), dim: fog.dim.without(aside) } : fog;
}

/** What is open by hand, for everybody or only for somebody. */
export function openFor({ clear, backstage }: Fog, player?: string): Area {
  return player === undefined
    ? (backstage?.open ?? clear)
    : (backstage?.asides.get(player) ?? Area.none(clear.mesh));
}

/** The server does the same. Meanwhile, the DM already sees it. */
export function opened(fog: Fog, area: Area, player?: string): Fog {
  const { clear, dim, backstage } = fog;
  if (!backstage) {
    return fog;
  }
  if (player !== undefined) {
    return withAside(fog, player, openFor(fog, player).with(area));
  }
  const open = backstage.open.with(area);
  return { clear: clear.with(area), dim: dim.without(area), backstage: { ...backstage, open } };
}

/** What the characters are seeing now cannot be covered, and only the server knows which part it is. */
export function closed(fog: Fog, area: Area, player?: string): Fog {
  const { clear, dim, backstage } = fog;
  if (!backstage) {
    return fog;
  }
  if (player !== undefined) {
    return withAside(fog, player, openFor(fog, player).without(area));
  }
  const byHand = area.and(backstage.open);
  return {
    clear: clear.without(byHand),
    dim: dim.without(area),
    backstage: {
      ...backstage,
      open: backstage.open.without(area),
      asides: new Map([...backstage.asides].map(([id, aside]) => [id, aside.without(area)])),
    },
  };
}

function withAside(fog: Fog, player: string, area: Area): Fog {
  const backstage = fog.backstage!;
  return {
    ...fog,
    backstage: { ...backstage, asides: new Map(backstage.asides).set(player, area) },
  };
}
