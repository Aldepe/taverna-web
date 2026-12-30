import { entryOf } from '../../../../testing/pretend-catalogue';
import { open, PretendServer } from '../../../../testing/pretend-server';
import { PretendStory } from '../../../../testing/pretend-story';
import { EditMonsterRequest } from '../../../core/api/models';

const here = '/api/v1/campaigns/7';
const people = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
];
const everybody = { everybody: true, players: [] };

async function come(me: string, address: string, prepare: (story: PretendStory) => void = () => 0) {
  const story = new PretendStory(me, me === 'nerea').add('ENCOUNTER', 'fight', 'Lo que sube');
  prepare(story);
  const account = { id: me, email: 'one@example.com', name: me };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', description: '' })
    .on(`GET ${here}/maps`, [])
    .on(`GET ${here}/token-images`, [])
    .tells('7', story);
  const web = await open(server, `/campanas/7${address}`);
  await vi.waitFor(() => expect(web.text()).not.toContain('Abriendo la campaña'));
  server.live.says({ type: 'PEOPLE', people });
  await web.settle();
  const find = <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!;
  const all = (what: string) => [...web.page.querySelectorAll<HTMLElement>(what)];
  return {
    ...{ ...web, server, story, find, all },
    names: () => all('app-finder .name b').map((each) => each.textContent.trim()),
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    async pick(name: string) {
      all('app-finder .rows button')
        .find((each) => each.querySelector('b')!.textContent.trim() === name)!
        .click();
      await web.settle();
    },
    async look(words: string) {
      const box = find<HTMLInputElement>('app-finder input[type=search]');
      box.value = words;
      box.dispatchEvent(new Event('input'));
      await new Promise((done) => setTimeout(done, 200));
      await web.settle();
    },
    async choose(what: string, value: string) {
      const box = find<HTMLSelectElement>(what);
      box.value = value;
      box.dispatchEvent(new Event('change'));
      await web.settle();
    },
    async key(on: HTMLElement, key: string) {
      on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await web.settle();
    },
    /** Writes over a line or a number, and does not wait for it to be saved by itself. */
    async over(label: string, text: string) {
      const box = find<HTMLInputElement>(`[aria-label="${label}"]`);
      box.value = text;
      for (const event of ['input', 'change', 'blur']) {
        box.dispatchEvent(new Event(event));
      }
      document.dispatchEvent(new Event('visibilitychange'));
      await web.settle();
    },
  };
}

beforeEach(() => localStorage.clear());

describe('the bestiary', () => {
  it('finds a monster by its name, by its type and by its challenge', async () => {
    const web = await come('nerea', '/bestiario');
    expect(web.names()).toHaveLength(6);

    await web.look('dragon');
    expect(web.names()).toEqual(['Dragón rojo adulto']);
    await web.look('');

    await web.press('Bestias');
    expect(web.names()).toEqual(['Enjambre de murciélagos']);
    expect(web.find('app-finder .count').textContent).toContain('1 monstruo · bestias');
    await web.press('Bestias');

    await web.choose('app-finder .line label:nth-child(2) select', '2');
    expect(web.names()).toEqual(['Enjambre de murciélagos', 'Guerrero sahuagin', 'Merrow']);
  });

  it('opens the sheet next to the list, and goes on with the arrows', async () => {
    const web = await come('nerea', '/bestiario');

    await web.pick('Aboleth');
    expect(web.address()).toBe(`/campanas/7/bestiario/${entryOf('Aboleth').id}`);
    expect(web.find('app-monster-sheet h2').textContent).toBe('Aboleth');
    expect(web.find('app-monster-sheet').textContent).toContain('Dominar la mente (2/día)');

    await web.key(web.find('app-finder .rows button'), 'ArrowDown');
    expect(web.find('app-monster-sheet h2').textContent).toBe('Dragón rojo adulto');
  });

  it('leads from a spell in a sheet to what it does', async () => {
    const web = await come('nerea', `/bestiario/${entryOf('Mago').id}`);

    await vi.waitFor(() => expect(web.all('app-rules-text a').length).toBeGreaterThan(0));
    const link = web.all('app-rules-text a').find((each) => each.textContent === 'bola de fuego')!;
    link.click();
    await web.settle();

    expect(web.address()).toBe(`/campanas/7/conjuros/${entryOf('Bola de fuego').id}`);
    expect(web.find('app-entry-sheet').textContent).toContain('8d6');
  });

  it('also leads there from what has come in English', async () => {
    const web = await come('nerea', '/bestiario', ({ catalogue }) => {
      const mage = entryOf('Mago');
      const actions = [{ name: 'Spellcasting', text: '- **1/Day Each:** *Fireball*, *Fly*' }];
      const monster = { ...mage.monster!, actions };
      catalogue.entries.push({ ...mage, id: 'mage', name: 'Mage', monster });
    });
    await web.pick('Mage');

    await vi.waitFor(() => expect(web.all('app-rules-text a')).toHaveLength(2));
    expect(web.all('app-rules-text a')[1].getAttribute('href')).toBe(
      `/campanas/7/conjuros/${entryOf('Volar').id}`,
    );
  });

  it('is only for the DM, but the spells and the rules are for everybody', async () => {
    const web = await come('jon', '/bestiario');
    expect(web.text()).toContain('El bestiario es de tu DM');
    expect(web.all('nav a').map((each) => each.textContent.trim())).not.toContain('Bestiario');
    expect(web.sent('GET /catalogue')).toEqual([]);

    web.find('nav a[href$=conjuros]').click();
    await web.settle();
    expect(web.names()).toEqual(['Bola de fuego', 'Luz', 'Volar']);
    await web.pick('Volar');
    expect(web.find('app-entry-sheet dl').textContent).toMatch(/Duración\s*Concentración, hasta/);
    expect(web.has('Enseñar')).toBe(false);
  });

  it('puts a monster in the encounter that is being prepared', async () => {
    const web = await come('nerea', `/bestiario/${entryOf('Merrow').id}`);

    // There is none yet, so it asks for one.
    await web.press('Añadir al encuentro');
    web.find('app-encounter-picker li button').click();
    await web.settle();
    expect(web.find('app-tray h2').textContent.trim()).toBe('Lo que sube');
    expect(web.find('app-tray').textContent).toContain('450 PX');

    await web.press('Añadir al encuentro');
    expect(web.find('app-tray em').textContent).toBe('×2');
    expect(web.find('app-weight b').textContent).toBe('Dificultad moderada');

    await web.press('Quién hay en el encuentro');
    expect(web.find('app-tray .brief').textContent).toBe('2 enemigos · Dificultad moderada');
    expect(web.has('Menos Merrow')).toBe(false);
    await web.press('Quién hay en el encuentro');

    await web.press('Menos Merrow');
    await web.press('Menos Merrow');
    expect(web.all('app-tray .foe')).toHaveLength(0);
    expect(web.story.encounters.of('fight').enemies).toEqual([]);
  });

  it('shows a monster to the players', async () => {
    const web = await come('nerea', `/bestiario/${entryOf('Merrow').id}`);

    await web.press('Enseñar');

    expect(web.sent('POST /shown-entries')).toMatchObject([
      { entry: entryOf('Merrow').id, readers: everybody },
    ]);
    expect(web.has('Enseñar otra vez')).toBe(true);
    expect(web.all('nav a').map((each) => each.textContent.trim())).toContain('Criaturas1');
  });
});

describe('a monster of the DM', () => {
  it('comes from another one, which stays as it was', async () => {
    const web = await come('nerea', `/bestiario/${entryOf('Merrow').id}`);

    await web.press('Hacer una variante');
    await vi.waitFor(() => expect(web.find('app-monster-desk h2')).not.toBeNull());
    expect(web.find<HTMLTextAreaElement>('h2 textarea').value).toBe('Merrow (variante)');
    expect(web.names()).toContain('Merrow (variante)');

    await web.over('Nombre', 'Merrow viejo');
    await web.over('Puntos de golpe', '80');
    await web.choose('select[aria-label=Tamaño]', 'HUGE');
    await web.over('Alineamiento', 'neutral malvado');
    const [last] = web.sent(`PUT ${web.address().replace('/campanas/7/bestiario', '/monsters')}`)
      .length
      ? [web.story.catalogue.entries.at(-1)!]
      : [];
    expect(last).toMatchObject({
      name: 'Merrow viejo',
      monster: { hitPoints: 80, sizes: ['HUGE'], alignment: 'neutral malvado' },
    });
    expect(web.story.catalogue.entry(entryOf('Merrow').id)).toEqual(entryOf('Merrow'));
  });

  it('gets the experience of its challenge, and saves itself better with a better ability', async () => {
    const web = await come('nerea', `/bestiario/${entryOf('Merrow').id}`);
    await web.press('Hacer una variante');
    await vi.waitFor(() => expect(web.find('app-monster-desk h2')).not.toBeNull());

    await web.choose('.challenge select', '5');
    await web.over('Fuerza', '20');
    // What is not a number changes nothing.
    await web.over('Clase de armadura', 'mucha');

    const { monster } = web.story.catalogue.entries.at(-1)!;
    expect(monster).toMatchObject({ challenge: '5', experience: 1800, armorClass: 13 });
    expect(monster!.abilities.strength).toEqual({ score: 20, save: 5 });
  });

  it('can do new things, a few times', async () => {
    const web = await come('nerea', '/bestiario');
    await web.press('+ Escribir uno');
    await vi.waitFor(() => expect(web.find('app-monster-desk h2')).not.toBeNull());

    await web.press('+ Acción');
    await web.over('Cómo se llama', 'Aliento');
    await web.choose('.row select', 'RECHARGE');
    await web.over('Desde qué número del dado se recarga', '6');
    await web.press('+ Acción legendaria');
    // Whoever closes the window does not wait for it to be saved by itself.
    document.dispatchEvent(new Event('visibilitychange'));
    await web.settle();

    const { monster } = web.story.catalogue.entries.at(-1)!;
    expect(monster!.actions).toMatchObject([
      { name: 'Aliento', uses: { per: 'RECHARGE', times: 1, from: 6 } },
    ]);
    expect(monster!.legendary).toEqual({ times: 3, timesInLair: 3 });
  });

  it('is not written over what another window has saved', async () => {
    const web = await come('nerea', `/bestiario/${entryOf('Merrow').id}`);
    await web.press('Hacer una variante');
    await vi.waitFor(() => expect(web.find('app-monster-desk h2')).not.toBeNull());
    const { id, monster } = web.story.catalogue.entries.at(-1)!;
    const other: EditMonsterRequest = { name: 'Merrow rey', monster: monster!, version: 0 };
    web.story.catalogue.answerAboutMonsters('PUT', id, '', other);

    await web.over('Puntos de golpe', '99');
    expect(web.text()).toContain('ha cambiado en otra ventana');
    await web.press('Ver lo que hay ahora');

    expect(web.find<HTMLTextAreaElement>('h2 textarea').value).toBe('Merrow rey');
    await web.over('Puntos de golpe', '70');
    expect(web.story.catalogue.entry(id)).toMatchObject({
      ...{ name: 'Merrow rey', monster: { hitPoints: 70 } },
    });
  });

  it('can be deleted', async () => {
    const web = await come('nerea', '/bestiario');
    await web.press('+ Escribir uno');
    await vi.waitFor(() => expect(web.has('Borrarlo…')).toBe(true));

    await web.press('Borrarlo…');
    await web.press('Borrarlo para siempre');

    expect(web.address()).toBe('/campanas/7/bestiario');
    expect(web.names()).toHaveLength(6);
  });
});

describe('the things and the rules', () => {
  it('have what each one needs', async () => {
    const web = await come('jon', `/equipo/${entryOf('Arco largo').id}`);

    await vi.waitFor(() => expect(web.all('app-entry-sheet dl a').length).toBeGreaterThan(0));
    expect(web.find('app-entry-sheet dl').textContent).toContain('50 po');
    // Its mastery is a rule, and it leads to it.
    web.all('app-entry-sheet dl a').at(-1)!.click();
    await web.settle();
    expect(web.address()).toBe(`/campanas/7/reglas/${entryOf('Ralentizar').id}`);
  });

  it('have their tables', async () => {
    const web = await come('jon', `/reglas/${entryOf('Ritmo de viaje').id}`);

    expect(web.all('app-rules-text table tbody tr').length).toBeGreaterThan(2);
  });
});

describe('where everything comes from', () => {
  it('says the licence to everybody, and how the last update went to the DM', async () => {
    const jon = await come('jon', '/fuentes');
    expect(jon.text()).toContain('licencia internacional de atribución/reconocimiento 4.0');
    expect(jon.has('Mirar ahora')).toBe(false);
  });

  it('looks for more when the DM asks for it', async () => {
    const web = await come('nerea', '/fuentes');
    expect(web.text()).toContain('llegaron 2 cosas nuevas');

    await web.press('Mirar ahora');

    expect(web.sent('POST /catalogue/updates')).toHaveLength(1);
    expect(web.text()).toContain('Buscando…');
    const [source] = web.story.catalogue.sources;
    web.story.catalogue.sources = [{ ...source, state: 'DONE', added: 0 }];
    await vi.waitFor(() => expect(web.text()).toContain('no había nada nuevo'), { timeout: 3000 });
  });
});
