import { CoverView, PageKind, PageStatus, Weather } from '../api/models';
import { IconName } from '../../shared/codex/icon';

/** How a kind of page is called and drawn. The colour is the one of its ribbon. */
export interface Kind {
  one: string;
  many: string;
  /** To begin one, and how it is called until somebody writes something better. */
  another: string;
  fresh: string;
  /** Its part of the address. The ones of the story do not have any, because they are in the index. */
  path?: string;
  icon: IconName;
  colour: string;
}

export const KINDS: Record<PageKind, Kind> = {
  ACT: {
    one: 'Acto',
    many: 'Actos',
    another: 'Otro acto',
    fresh: 'Acto nuevo',
    icon: 'page',
    colour: '#1b3a93',
  },
  CHAPTER: {
    ...{ one: 'Capítulo', many: 'Capítulos', another: 'Otro capítulo', fresh: 'Capítulo nuevo' },
    ...{ icon: 'page', colour: '#1b3a93' },
  },
  SCENE: {
    ...{ one: 'Escena', many: 'Escenas', another: 'Otra escena', fresh: 'Escena nueva' },
    ...{ icon: 'page', colour: '#1b3a93' },
  },
  PERSON: {
    ...{
      one: 'Personaje',
      many: 'Personajes',
      another: 'Otro personaje',
      fresh: 'Personaje nuevo',
    },
    ...{ path: 'personajes', icon: 'person', colour: '#a01f18' },
  },
  PLACE: {
    ...{ one: 'Lugar', many: 'Lugares', another: 'Otro lugar', fresh: 'Lugar nuevo' },
    ...{ path: 'lugares', icon: 'place', colour: '#2a663b' },
  },
  FACTION: {
    ...{ one: 'Facción', many: 'Facciones', another: 'Otra facción', fresh: 'Facción nueva' },
    ...{ path: 'facciones', icon: 'faction', colour: '#5a2b74' },
  },
  QUEST: {
    ...{ one: 'Misión', many: 'Misiones', another: 'Otra misión', fresh: 'Misión nueva' },
    ...{ path: 'misiones', icon: 'quest', colour: '#8a5a10' },
  },
  ITEM: {
    ...{ one: 'Objeto', many: 'Objetos', another: 'Otro objeto', fresh: 'Objeto nuevo' },
    ...{ path: 'objetos', icon: 'item', colour: '#7a3b16' },
  },
  DOCUMENT: {
    ...{
      one: 'Documento',
      many: 'Documentos',
      another: 'Otro documento',
      fresh: 'Documento nuevo',
    },
    ...{ path: 'documentos', icon: 'maps', colour: '#1a626d' },
  },
  LORE: {
    ...{ one: 'Saber', many: 'Saberes', another: 'Otro saber', fresh: 'Saber nuevo' },
    ...{ path: 'saberes', icon: 'lore', colour: '#3f4a5a' },
  },
  ENCOUNTER: {
    ...{
      one: 'Encuentro',
      many: 'Encuentros',
      another: 'Otro encuentro',
      fresh: 'Encuentro nuevo',
    },
    ...{ path: 'encuentros', icon: 'combat', colour: '#7a1a4c' },
  },
  CREATURE: {
    ...{
      one: 'Criatura',
      many: 'Criaturas',
      another: 'Otra criatura',
      fresh: 'Criatura nueva',
    },
    ...{ path: 'criaturas', icon: 'beast', colour: '#5a2b74' },
  },
  SESSION: {
    ...{ one: 'Sesión', many: 'Sesiones', another: 'Otra sesión', fresh: 'Sesión nueva' },
    ...{ path: 'sesiones', icon: 'session', colour: '#44414e' },
  },
};

/** The ones that have their own list, in the order of the index. */
export const SECTIONS: readonly PageKind[] = [
  ...(['PERSON', 'PLACE', 'FACTION', 'QUEST', 'ENCOUNTER', 'ITEM', 'DOCUMENT', 'LORE'] as const),
  ...(['CREATURE', 'SESSION'] as const),
];

const STATUSES: Record<PageStatus, string> = {
  DRAFT: 'Borrador',
  READY: 'Lista',
  DONE: 'Hecha',
  OPEN: 'Abierta',
  FAILED: 'Fracasada',
};

/** A scene is "Lista", and an encounter is "Listo". */
const OF_HIM: Partial<Record<PageStatus, string>> = { READY: 'Listo', DONE: 'Hecho' };

export function statusName({ kind, status }: Pick<CoverView, 'kind' | 'status'>): string {
  if (!status) {
    return '';
  }
  const isHim = kind === 'CHAPTER' || kind === 'ENCOUNTER';
  return (isHim ? OF_HIM[status] : undefined) ?? STATUSES[status];
}

/** The ones that each kind can have. */
export function statusesOf(kind: PageKind): readonly PageStatus[] {
  switch (kind) {
    case 'CHAPTER':
    case 'SCENE':
    case 'ENCOUNTER':
    case 'SESSION':
      return ['DRAFT', 'READY', 'DONE'];
    case 'QUEST':
      return ['OPEN', 'DONE', 'FAILED'];
    default:
      return [];
  }
}

/** What there can be in the air of a scene. */
export const WEATHERS: Record<Weather, string> = {
  DUST: 'Polvo en la luz',
  RAIN: 'Lluvia',
  SNOW: 'Nieve',
  EMBERS: 'Ascuas',
  NOTHING: 'Nada',
};

const ROMANS: readonly [number, string][] = [
  ...([
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
  ] as [number, string][]),
  ...([
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ] as [number, string][]),
];

/** The number of a chapter, as in the old books. */
export function roman(number: number): string {
  const [value, letters] = ROMANS.find(([each]) => each <= number) ?? [0, ''];
  return value ? letters + roman(number - value) : '';
}
