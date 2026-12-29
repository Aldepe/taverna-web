import { CoverView } from '../api/models';
import { PretendStory } from '../../../testing/pretend-story';
import { placed, rowOf, scenesInOrder, titleForThePlayers, without } from './story-state';

const story = new PretendStory('nerea', true)
  .add('ACT', 'act', 'La luz')
  .add('CHAPTER', 'free', 'Capítulo suelto')
  .add('CHAPTER', 'one', 'Uno', { parent: 'act' })
  .add('CHAPTER', 'two', 'Dos', { parent: 'act' })
  .add('SCENE', 'loose', 'Suelta')
  .add('SCENE', 'c', 'C', { parent: 'free' })
  .add('SCENE', 'b', 'B', { parent: 'two' })
  .add('SCENE', 'a1', 'A1', { parent: 'one' })
  .add('SCENE', 'a2', 'A2', { parent: 'one', playersTitle: 'La puerta' });
const covers: CoverView[] = story.pages.map(({ cover }) => cover);

const ids = (some: readonly CoverView[]) => some.map(({ id }) => id).join(' ');
const view = (cover: CoverView, after?: string) => ({ cover, after, pieces: [], guests: [] });
const row = (some: readonly CoverView[]) => ids(rowOf(some, 'SCENE', 'one'));

describe('the index of the story', () => {
  it('tells the scenes in the order of their chapters, and the loose ones at the end', () => {
    expect(ids(scenesInOrder(covers))).toBe('a1 a2 b c loose');
  });

  it('puts a page after the one that goes before it, or the first one', () => {
    const fresh = { ...covers[7], id: 'new' };

    expect(row(placed(covers, view(fresh)))).toBe('new a1 a2');
    expect(row(placed(covers, view(fresh, 'a1')))).toBe('a1 new a2');
    expect(row(placed(covers, view(fresh, 'a2')))).toBe('a1 a2 new');
  });

  it('moves the one that was already there', () => {
    expect(row(placed(covers, view(covers[8])))).toBe('a2 a1');
    expect(row(placed(covers, view({ ...covers[8], parent: 'two' }, 'b')))).toBe('a1');
  });

  it('keeps what was inside something that is not there any more', () => {
    const left = without(covers, 'one');

    expect(left.find(({ id }) => id === 'one')).toBeUndefined();
    expect(ids(rowOf(left, 'SCENE'))).toBe('loose a1 a2');
  });

  it('knows how the players call a page', () => {
    expect(titleForThePlayers(covers[8])).toBe('La puerta');
    expect(titleForThePlayers(covers[7])).toBe('A1');
    expect(titleForThePlayers({ ...covers[7], backstage: undefined })).toBe('A1');
  });
});
