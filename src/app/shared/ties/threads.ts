import { Mark, MentionResponse, TieKind, TieView } from '../../core/api/models';
import { Thing } from '../../core/story/things';
import { idOf } from '../../core/story/ties';

/** Something with a name that is in the drawing. */
export interface Knot {
  id: string;
  thing: Thing;
  mark?: Mark;
}

/** What joins two of them: a tie that somebody has written or, thinner, that one comes out in the page of the other. */
export interface Thread {
  id: string;
  from: string;
  to: string;
  words: string;
  /** How it reads from the second one. */
  back: string;
  kind?: TieKind;
  /** The players do not know it, or not all of them. */
  secret: boolean;
  tie?: TieView;
}

/** The mentions between two that already have something written do not say anything new. */
export function threadsOf(
  ties: readonly TieView[],
  mentions: readonly MentionResponse[],
  known: ReadonlyMap<string, unknown>,
): Thread[] {
  const pair = (a: string, b: string) => [a, b].sort().join(' ');
  const joined = new Set<string>();
  const written = ties.flatMap((tie): Thread[] => {
    const [from, to] = [idOf(tie.from), idOf(tie.to)];
    if (!known.has(from) || !known.has(to)) {
      return [];
    }
    joined.add(pair(from, to));
    const { id, words, kind, backstage, aside } = tie;
    const readers = backstage?.readers;
    const isSecret = readers ? !readers.everybody && !readers.players.length : aside;
    return [{ id, from, to, words, back: tie.back ?? words, kind, tie, secret: isSecret }];
  });
  const mentioned = mentions.flatMap(({ from, to }): Thread[] => {
    const both = pair(from, to);
    if (joined.has(both) || !known.has(from) || !known.has(to)) {
      return [];
    }
    joined.add(both);
    return [{ id: both, from, to, words: 'habla de', back: 'sale en', secret: false }];
  });
  return [...written, ...mentioned];
}

/** The ones of one of them, as they read from there. The written ones go first. */
export const around = (threads: readonly Thread[], id: string) =>
  threads
    .filter(({ from, to }) => from === id || to === id)
    .map((thread) => ({
      thread,
      other: thread.from === id ? thread.to : thread.from,
      words: thread.from === id ? thread.words : thread.back,
    }))
    .sort((a, b) => Number(!!b.thread.tie) - Number(!!a.thread.tie));
