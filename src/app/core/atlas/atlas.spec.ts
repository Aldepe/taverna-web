import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { pin, route } from '../../../testing/pretend-atlas';
import { PretendServer, refuses } from '../../../testing/pretend-server';
import { everybody, PretendStory } from '../../../testing/pretend-story';
import { Area, meshOver } from '../../shared/geometry/area';
import { Live } from '../live/live';
import { Session } from '../session/session';
import { Story } from '../story/story';
import { Atlas } from './atlas';

const settle = async () => {
  for (let step = 0; step < 14; step++) {
    await new Promise((resolve) => setTimeout(resolve));
  }
};

/** Somebody who has the maps of a campaign open. */
async function look(me = 'nerea') {
  const story = new PretendStory(me, me === 'nerea')
    .add('PLACE', 'cape', 'Cabo Hondo', { readers: everybody })
    .add('PLACE', 'light', 'El faro', { readers: everybody })
    .add('PLACE', 'cave', 'La cueva');
  story.atlas.with('coast', 'La costa', {
    pins: [pin('cape', 400, 900, 'PORT'), pin('light', 1200, 500, 'LIGHTHOUSE')],
    routes: [route('road', ['cape', 'light'], [800, 700])],
    banner: { x: 400, y: 900, place: 'cape' },
  });
  const account = { id: me, email: 'one@example.com', name: me };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .tells('7', story);
  TestBed.configureTestingModule({
    providers: [
      ...server.providers,
      { provide: ActivatedRoute, useValue: { snapshot: { params: { id: '7' } } } },
      ...[Live, Story, Atlas],
    ],
  });
  await TestBed.inject(Session).known();
  const atlas = TestBed.inject(Atlas);
  TestBed.inject(Live).enter('7');
  await vi.waitFor(() => expect(atlas.ready()).toBe(true));
  await settle();
  return { atlas, server, story, map: () => atlas.map('coast')! };
}

describe('the atlas', () => {
  it('does not wait for the server to move a place', async () => {
    const { atlas, map } = await look();

    const moving = atlas.putPin('coast', pin('cape', 500, 950, 'PORT'));
    expect(map().pins.get('cape')).toMatchObject({ x: 500, y: 950 });
    await moving;
    await settle();

    expect(map().pins.get('cape')).toMatchObject({ x: 500, y: 950 });
  });

  it('puts it back when the server does not want it', async () => {
    const { atlas, server, map } = await look();
    server.on('PUT /api/v1/campaigns/7/atlas/coast/pins/cape', refuses(409, 'TOO_MANY_PINS'));

    await expect(atlas.putPin('coast', pin('cape', 500, 950, 'PORT'))).rejects.toBeDefined();
    await settle();

    expect(map().pins.get('cape')).toMatchObject({ x: 400, y: 900 });
  });

  it('takes the routes away with the place where they went', async () => {
    const { atlas, map } = await look();

    void atlas.takePinOut('coast', 'light');

    expect([...map().pins.keys()]).toEqual(['cape']);
    expect(map().routes.size).toBe(0);
  });

  it('says by where the group has gone, and not only where it is', async () => {
    const { atlas, map } = await look('jon');
    const journeys: unknown[] = [];
    atlas.journeys.subscribe((journey) => journeys.push(journey));

    expect(TestBed.inject(Story).dm()).toBe(false);
    await atlas.travel('coast', { place: 'light', by: ['road'] });
    await settle();

    expect(map().banner?.place).toBe('light');
    expect(journeys).toEqual([
      {
        map: 'coast',
        way: [
          { x: 400, y: 900 },
          { x: 800, y: 700 },
          { x: 1200, y: 500 },
        ],
      },
    ]);
  });

  it('cuts the image the first time that it is covered, and the lands are the ones of the server', async () => {
    const { atlas, story, map } = await look();
    story.atlas.cut.add('coast');
    await atlas.cover('coast', 0);
    await settle();
    expect(map().explored?.isEmpty).toBe(true);

    const west = Area.where(meshOver(map()), (x) => x < 600);
    void atlas.explore('coast', west, true);
    expect(map().explored?.has(400, 900)).toBe(true);
    await settle();

    expect(map().explored?.has(400, 900)).toBe(true);
    expect(map().explored?.has(1200, 500)).toBe(false);
    await atlas.uncover('coast');
    await settle();
    expect(map().explored).toBeUndefined();
  });

  it('asks again when somebody gets to know a place that was already there', async () => {
    const { atlas, story } = await look('jon');
    story.atlas.answer('PUT', ['coast', 'pins', 'cave'], pin('cave', 900, 900, 'CAVE'));
    await settle();
    expect(atlas.where('cave')).toEqual([]);

    story.show('cave');

    await vi.waitFor(() => expect(atlas.where('cave').map(({ id }) => id)).toEqual(['coast']));
  });
});
