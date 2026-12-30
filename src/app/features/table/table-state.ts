import {
  CombatView,
  DrawingView,
  FogView,
  GridView,
  MapResponse,
  TokenView,
  WallView,
} from '../../core/api/models';
import { MapMessage } from '../../core/live/live';

export interface OpenMap {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  grid: GridView;
  version: number;
  /** The image only comes with what this person has seen of it. */
  inPieces: boolean;
}

/** Who has a token in the hand, and where it is by now. */
export interface Hand {
  by: string;
  x: number;
  y: number;
}

/** What the server has said about the map that is open. */
export interface TableState {
  readonly map?: OpenMap;
  /** The last change that came with the map. The ones that arrive later are always newer. */
  readonly stamp: number;
  readonly tokens: ReadonlyMap<string, TokenView>;
  /** In the order they were drawn. */
  readonly drawings: ReadonlyMap<string, DrawingView>;
  readonly hands: ReadonlyMap<string, Hand>;
  readonly combat?: CombatView;
  readonly fog?: FogView;
  /** Only the DM gets them. */
  readonly walls: ReadonlyMap<string, WallView>;
}

export const NOTHING: TableState = {
  stamp: 0,
  tokens: new Map(),
  drawings: new Map(),
  hands: new Map(),
  walls: new Map(),
};

export function opened({
  tokens,
  drawings,
  stamp,
  combat,
  fog,
  walls,
  ...map
}: MapResponse): TableState {
  return {
    map: { ...map, inPieces: isInPieces(fog) },
    stamp,
    tokens: new Map(tokens.map((token) => [token.id, token])),
    drawings: new Map(drawings.map((drawing) => [drawing.id, drawing])),
    hands: new Map(),
    combat,
    fog,
    walls: new Map(walls?.map((wall) => [wall.id, wall])),
  };
}

/** The DM gets the whole image, because somebody has to know what there is under the fog. */
const isInPieces = (fog?: FogView) => !!fog && !fog.backstage;

/** The table after hearing something. What is about another map, or was already in here, changes nothing. */
export function after(state: TableState, message: MapMessage): TableState {
  if (message.type === 'TABLE' || message.map !== state.map?.id) {
    return state;
  }
  // They come in order. Several can have the same one, when they are parts of one change.
  if ('stamp' in message && message.stamp <= state.stamp) {
    return state;
  }
  switch (message.type) {
    case 'MAP': {
      const { name, grid, version } = message;
      return { ...state, map: { ...state.map, name, grid, version } };
    }
    case 'TOKEN':
      return { ...state, tokens: withOne(state.tokens, message.token) };
    case 'TOKEN_GONE':
      return {
        ...state,
        tokens: without(state.tokens, [message.token]),
        hands: without(state.hands, [message.token]),
      };
    case 'TOKEN_HELD': {
      const { by, x, y } = message;
      return { ...state, hands: new Map(state.hands).set(message.token, { by, x, y }) };
    }
    case 'TOKEN_LET_GO':
      return { ...state, hands: without(state.hands, [message.token]) };
    case 'COMBAT':
      return { ...state, combat: message.combat };
    case 'DRAWING':
      return { ...state, drawings: withOne(state.drawings, message.drawing) };
    case 'DRAWINGS_GONE':
      return { ...state, drawings: without(state.drawings, message.drawings) };
    case 'FOG': {
      const { fog } = message;
      return { ...state, fog, map: { ...state.map, inPieces: isInPieces(fog) } };
    }
    case 'WALLS':
      return {
        ...state,
        walls: new Map([...state.walls, ...message.walls.map((wall) => [wall.id, wall] as const)]),
      };
    case 'WALLS_GONE':
      return { ...state, walls: without(state.walls, message.walls) };
    case 'POINTED':
      return state;
  }
}

export function withOne<T extends { id: string }>(
  all: ReadonlyMap<string, T>,
  one: T,
): ReadonlyMap<string, T> {
  return new Map(all).set(one.id, one);
}

export function without<T>(
  all: ReadonlyMap<string, T>,
  gone: readonly string[],
): ReadonlyMap<string, T> {
  const left = new Map(all);
  gone.forEach((id) => left.delete(id));
  return left;
}
