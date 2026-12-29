import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { PretendServer, refuses } from '../../../testing/pretend-server';
import { everybody, piece, PretendStory } from '../../../testing/pretend-story';
import { Live } from '../live/live';
import { Session } from '../session/session';
import { Story } from './story';

const here = '/api/v1/campaigns/7';
const settle = async () => {
  for (let step = 0; step < 12; step++) {
    await new Promise((resolve) => setTimeout(resolve));
  }
};

/** Somebody opens the campaign. */
async function come(dm = true) {
  const told = new PretendStory(dm ? 'nerea' : 'jon', dm)
    .add('SCENE', 'door', 'La puerta', {
      pieces: [piece('TEXT', 'aloud', { text: 'Está abierta.' }), piece('NOTE', 'note')],
    })
    .add('PERSON', 'elvira', 'Elvira', { readers: everybody });
  const account = { id: told.me, email: 'one@example.com', name: told.me };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .tells('7', told);
  TestBed.configureTestingModule({
    providers: [
      ...server.providers,
      { provide: ActivatedRoute, useValue: { snapshot: { params: { id: '7' } } } },
      Live,
      Story,
    ],
  });
  await TestBed.inject(Session).known();
  const story = TestBed.inject(Story);
  TestBed.inject(Live).enter('7');
  await settle();
  return { server, told, story, titles: () => story.covers().map(({ title }) => title) };
}

describe('the story', () => {
  it('only has for a player what they have been shown', async () => {
    const { told, story, titles } = await come(false);
    expect(titles()).toEqual(['Elvira']);

    told.show('door', 'aloud');
    await settle();
    expect(titles()).toContain('La puerta');
    expect(story.page('door')?.page.pieces.map(({ id }) => id)).toEqual(['aloud']);

    told.show('door', undefined, { everybody: false, players: [] });
    await settle();
    expect(titles()).toEqual(['Elvira']);
    expect(story.page('door')).toBeUndefined();
  });

  it('does not miss what happens while the index is on its way', async () => {
    const { server, told, story, titles } = await come(false);
    server.on(`GET ${here}/story`, () => {
      const old = told.answer('GET /story', undefined)!.body;
      told.show('door');
      told.present('door');
      return old;
    });

    server.live.cut();
    await vi.waitFor(() => expect(titles()).toContain('La puerta'), 3_000);
    expect(story.stage().scene).toBe('door');
  });

  it('keeps the last page that arrives, although the answer comes later', async () => {
    const { server, told, story } = await come();
    server.on(`GET ${here}/pages/door`, () => {
      const old = told.answer('GET /pages/door', undefined)!.body;
      void told.answer('PUT /pages/door/pieces/aloud', { text: 'Está cerrada.', version: 0 });
      return old;
    });

    story.open('door');
    await settle();

    expect(story.page('door')?.page.pieces[0].text).toBe('Está cerrada.');
  });

  it('asks again for the open pages when it comes back', async () => {
    const { server, story } = await come();
    story.open('door');
    await settle();

    server.live.cut();

    await vi.waitFor(
      () => expect(server.received(`GET ${here}/pages/door`)).toHaveLength(2),
      3_000,
    );
  });

  it('knows when there is no such page', async () => {
    const { story } = await come(false);

    story.open('door');
    await settle();

    expect(story.isLost('door')).toBe(true);
  });

  it('saves one change behind the other, each one over the version of the last one', async () => {
    const { server, told, story } = await come();
    // Nobody says that it has changed, as when the connection is slow.
    told.tell = () => undefined;

    await Promise.all([
      story.edit('door', { title: 'La puerta del faro' }),
      story.edit('door', { status: 'READY' }),
    ]);

    expect(server.received(`PUT ${here}/pages/door`)).toMatchObject([
      { title: 'La puerta del faro', status: 'DRAFT', version: 0 },
      { title: 'La puerta del faro', status: 'READY', version: 1 },
    ]);
    expect(story.known().get('door')).toMatchObject({ title: 'La puerta del faro' });
  });

  it('goes on trying to save while there is no connection', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'], shouldAdvanceTime: true });
    try {
      const { server, story } = await come();
      server.on(`PUT ${here}/pages/door/pieces/aloud`, refuses(0));

      const saving = story.write('door', 'aloud', { title: '', cue: '', text: 'Nueva' }, 0);
      await settle();
      expect(story.saving()).toBe('waiting');

      server.on(`PUT ${here}/pages/door/pieces/aloud`, null);
      await vi.advanceTimersByTimeAsync(3_000);
      await saving;
      expect(story.saving()).toBe('saved');
    } finally {
      vi.useRealTimers();
    }
  });

  it('never says that something is saved when it is not', async () => {
    const { story } = await come();
    const writing = { title: '', cue: '', text: 'Nueva' };

    await expect(story.write('door', 'aloud', writing, 5)).rejects.toBeDefined();
    expect(story.saving()).toBe('rejected');

    await story.write('door', 'aloud', writing, 0);
    expect(story.saving()).toBe('saved');
  });

  it('only tells the DM for whom something is', async () => {
    const { server, told, story } = await come();
    server.live.says({
      type: 'PEOPLE',
      people: ['Jon', 'Lucía'].map((name) => ({ account: name, name, dm: false, here: true })),
    });
    told.show('door', 'aloud', { everybody: false, players: ['Jon', 'Lucía'] });
    story.open('door');
    await settle();

    expect(story.whisper(story.page('door')!.page.pieces[0])).toBe('Solo lo ven Jon y Lucía.');
    expect(story.whisper({ aside: true })).toBe('Esto no lo ven todos.');
    expect(story.whisper({ aside: false })).toBe('');
  });
});
