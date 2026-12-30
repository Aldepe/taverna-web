import { expect, Page } from '@playwright/test';
import { entryOf } from '../src/testing/pretend-catalogue';
import { ALDRIC, LIA, TEA } from '../src/testing/pretend-party';
import { everybody, piece, PretendStory } from '../src/testing/pretend-story';
import { connect, PretendCable } from './pretend-live';
import { Answers, campaign, nerea, pretend } from './pretend-taverna';

export const jon = { id: '33333333-0000-4000-8000-000000000003', name: 'Jon' };
export const people = [
  { account: nerea.id, name: nerea.name, dm: true, here: true },
  { account: jon.id, name: jon.name, dm: false, here: true },
  { account: '44444444-0000-4000-8000-000000000004', name: 'Oier', dm: false, here: false },
];
export const elvira = 'eeeeeeee-0000-4000-8000-000000000001';
const merrow = entryOf('Merrow');

/** Any picture is good enough, because what is on it does not matter here. */
export const PICTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAFCAIAAAD38zoCAAAAEUlEQVR42mPI6vHAihjoIAEAJ/kxsZSwCGUAAAAASUVORK5CYII=',
  'base64',
);
export const showPictures = (page: Page) =>
  page.route('**/api/v1/images/**', (route) =>
    route.fulfill({ body: PICTURE, contentType: 'image/png' }),
  );

const onlyJon = { everybody: false, players: [jon.id] };
const changedAt = '2026-12-20T18:00:00Z';

/** A campaign with some of everything, as it is in the middle of it. */
export function lighthouse(me: { id: string } = nerea): PretendStory {
  const story = new PretendStory(me.id, me.id === nerea.id)
    .add('ACT', 'act', 'La luz que mira a tierra')
    .add('CHAPTER', 'one', 'Tres noches sin barcos', { parent: 'act', status: 'DONE' })
    .add('SCENE', 'tavern', 'La taberna del Ancla Rota', {
      ...{ parent: 'one', status: 'DONE', weather: 'RAIN', readers: everybody },
    })
    .add('CHAPTER', 'two', 'El faro', { parent: 'act', status: 'READY' })
    .add('SCENE', 'door', 'La puerta del faro', {
      ...{ parent: 'two', status: 'READY', picture: '1', readers: everybody },
      pieces: [
        piece('TEXT', 'aloud', { text: 'La puerta está **abierta**.', readers: everybody }),
        piece('NOTE', 'steps', { text: `Las huellas son de [Elvira](page:${elvira}).` }),
        piece('LINK', 'who', { link: elvira }),
        piece('TEXT', 'reply', { text: '«No la he girado yo».', cue: 'Si preguntan por la luz' }),
        piece('LINK', 'letter', { link: 'book' }),
        piece('SECRET', 'dead', { title: 'Murió la tercera noche', text: 'Está en la cala.' }),
        piece('PICTURE', 'stairs', { title: 'La escalera', picture: '2' }),
      ],
    })
    .add('SCENE', 'light', 'Arriba, la luz', { parent: 'two' })
    .add('SCENE', 'loose', 'Un encuentro en el camino')
    .add('PERSON', elvira, 'Elvira, la farera', {
      ...{ playersTitle: 'Una mujer empapada', tags: ['faro', 'muertos'] },
      pieces: [
        piece('TEXT', 'known', { text: 'Cuida el faro.', readers: onlyJon }),
        piece('NOTE', 'voice', { text: 'Habla despacio.' }),
        piece('LINK', 'salt', { link: 'guild' }),
      ],
    })
    .add('PERSON', 'tomas', 'Tomás', { readers: everybody, tags: ['pueblo'] })
    .add('PLACE', 'cape', 'Cabo Hondo', { readers: everybody })
    .add('FACTION', 'guild', 'La Cofradía de la Sal', { readers: everybody })
    .add('DOCUMENT', 'book', 'El cuaderno del faro', {
      pieces: [piece('TEXT', 'night', { text: '*Noche primera.* Otra vez.', readers: everybody })],
    })
    .add('QUEST', 'quest', 'Que el faro mire al mar', {
      ...{ readers: everybody, done: 1, steps: 2 },
      pieces: [
        piece('GOAL', 'climb', { title: 'Subir al faro', done: true, readers: everybody }),
        piece('GOAL', 'ask', { title: 'Averiguar quién gira la luz', readers: everybody }),
      ],
    })
    .add('ENCOUNTER', 'fight', 'Lo que sube del mar', { status: 'READY', map: '5' })
    .add('CREATURE', 'seen', 'Merrow', {
      ...{ readers: everybody, entry: merrow.id, emblem: merrow.monster!.emblem },
    })
    .add('LORE', 'spell', 'Bola de fuego', {
      readers: everybody,
      entry: entryOf('Bola de fuego').id,
    })
    .add('SESSION', 'four', 'Sesión 4', {
      ...{ status: 'READY', heldOn: '2027-01-09', done: 1, steps: 2, guests: [jon.id] },
      pieces: [
        piece('LINK', 'plan', { link: 'door' }),
        piece('TASK', 'ready', { title: 'Repasar la voz de Elvira', done: true }),
        piece('TASK', 'print', { title: 'Imprimir el cuaderno' }),
      ],
    });
  story.encounters
    .with('fight', 'Guerrero sahuagin', 3, { spots: [{ x: 350, y: 250 }] })
    .with('fight', 'Merrow');
  const note = { title: '', shared: false, version: 0, changedAt };
  const old = Array.from({ length: 12 }, (_, i) => ({
    ...{ ...note, id: `old${i}`, author: people[2].account, shared: true },
    ...{ title: `Día ${i + 1}`, text: 'Andando.' },
  }));
  story.notes = [
    { ...note, id: 'n1', author: jon.id, title: 'Sospechas', text: 'Miente.' },
    { ...note, id: 'n2', author: jon.id, page: elvira, text: 'No parpadea.' },
    {
      ...note,
      id: 'n3',
      author: people[2].account,
      title: 'Lo que sabemos',
      text: '- trece',
      shared: true,
    },
    ...old,
  ];
  return story;
}

export interface OpenCampaign {
  story: PretendStory;
  answers: Answers;
  live: PretendCable;
}

/** The same campaign, when everybody has their character: Jon plays with Sir Aldric and Oier with Lía. */
export function withHeroes(story: PretendStory): PretendStory {
  story.party.with(ALDRIC, jon.id).with(LIA, people[2].account).with(TEA);
  story.party.evenings = [
    { account: jon.id, rolls: 14, twenties: 2, ones: 1, average: 11.4 },
    { account: nerea.id, rolls: 1, twenties: 0, ones: 0, average: 7 },
  ];
  return story;
}

/** Opens a page of the campaign, as its DM unless the test says otherwise. */
export async function openCampaign(
  page: Page,
  address = '',
  {
    me = nerea,
    story = lighthouse(me),
  }: { me?: { id: string; name: string }; story?: PretendStory } = {},
): Promise<OpenCampaign> {
  const here = `/campaigns/${campaign.id}`;
  const role = story.dm ? 'DM' : 'PLAYER';
  const answers: Answers = {
    'GET /session': { account: { ...me, email: 'one@example.com' }, firstAccount: false },
    [`GET ${here}`]: { ...campaign, role },
    [`GET ${here}/maps`]: [{ id: '5', name: 'La costa', image: '1' }],
    [`GET ${here}/maps/5`]: {
      ...{ id: '5', name: 'La costa', image: '1', width: 800, height: 500, version: 0 },
      grid: { kind: 'SQUARE', size: 100, x: 0, y: 0, visible: true, metres: 1.5 },
      ...{ tokens: [], drawings: [], stamp: 1 },
    },
    [`GET ${here}/token-images`]: [{ id: '3', name: 'Dragón' }],
    'GET /account/dice': { enamel: 'RED' },
    [`GET ${here}/secrets`]: [
      {
        id: 'dead',
        page: 'door',
        title: 'Murió la tercera noche',
        text: 'Está en la cala.',
        open: false,
      },
      { id: 'lie', page: 'tavern', title: 'La capitana miente', text: 'Eran catorce.', open: true },
    ],
  };
  await pretend(page, answers, story);
  await showPictures(page);
  const live = await connect(page, people);
  story.tell = live.says;
  await page.goto(`/campanas/${campaign.id}${address}`);
  await expect(page.locator('main h1')).toBeVisible();
  return { story, answers, live };
}
