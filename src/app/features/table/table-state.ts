import { CombatView, DrawingView, GridView, MapResponse, TokenView } from '../../core/api/models';
import { MapMessage } from '../../core/live/live';

export interface OpenMap {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  grid: GridView;
  version: number;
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
}

export const NOTHING: TableState = {
  stamp: 0,
  tokens: new Map(),
  drawings: new Map(),
  hands: new Map(),
};

export function opened({ tokens, drawings, stamp, combat, ...map }: MapResponse): TableState {
  return {
    map,
    stamp,
    tokens: new Map(tokens.map((token) => [token.id, token])),
    drawings: new Map(drawings.map((drawing) => [drawing.id, drawing])),
    hands: new Map(),
    combat,
  };
}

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
