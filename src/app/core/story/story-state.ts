import { CoverView, PageKind, PageView } from '../api/models';

type Row = Pick<CoverView, 'kind' | 'parent'>;

const isInTheRow =
  ({ kind, parent }: Row) =>
  (other: CoverView) =>
    other.kind === kind && other.parent === parent;

/** The pages of a kind that are inside the same one, or in none, in their order. */
export const rowOf = (
  covers: readonly CoverView[],
  kind: PageKind,
  parent?: string,
): readonly CoverView[] => covers.filter(isInTheRow({ kind, parent }));

/**
 * The index with a page as it is now, in its place. The page only says which one goes before it, because that is all
 * that whoever is looking can know about the order.
 */
export function placed(covers: readonly CoverView[], { cover, after }: PageView): CoverView[] {
  const others = covers.filter(({ id }) => id !== cover.id);
  const first = others.findIndex(isInTheRow(cover));
  const before = others.findIndex(({ id }) => id === after);
  const at = before >= 0 ? before + 1 : after || first < 0 ? others.length : first;
  return [...others.slice(0, at), cover, ...others.slice(at)];
}

/** Without it. What was inside is still there, but it does not know where it was. */
export const without = (covers: readonly CoverView[], gone: string): CoverView[] =>
  covers
    .filter(({ id }) => id !== gone)
    .map((cover) => (cover.parent === gone ? { ...cover, parent: undefined } : cover));

/** The scenes in the order in which the story tells them: the ones of each chapter, and then the loose ones. */
export function scenesInOrder(covers: readonly CoverView[]): readonly CoverView[] {
  const chapters = [
    ...rowOf(covers, 'ACT').flatMap(({ id }) => rowOf(covers, 'CHAPTER', id)),
    ...rowOf(covers, 'CHAPTER'),
  ];
  return [...chapters.flatMap(({ id }) => rowOf(covers, 'SCENE', id)), ...rowOf(covers, 'SCENE')];
}

/** How the players know a page, which can be by another title. */
export function titleForThePlayers({ title, backstage }: CoverView): string {
  const theirs = backstage?.playersTitle ?? '';
  return theirs === '' ? title : theirs;
}
