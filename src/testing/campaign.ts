import { open, PretendServer } from './pretend-server';
import { PretendStory } from './pretend-story';

const here = '/api/v1/campaigns/7';
export const PEOPLE = [
  { account: 'nerea', name: 'Nerea', dm: true, here: true },
  { account: 'jon', name: 'Jon', dm: false, here: true },
  { account: 'lucia', name: 'Lucía', dm: false, here: true },
];

/** What somebody reads in a part of the page, with a space between one thing and the next. */
export function wordsOf(part: HTMLElement): string {
  const words: string[] = [];
  const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    words.push(texts.currentNode.nodeValue ?? '');
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

/** Opens a page of a campaign where Nerea is the DM, as whoever the test says. */
export async function openIn(
  address: string,
  { me = 'jon', prepare = () => 0 }: { me?: string; prepare?: (story: PretendStory) => void } = {},
) {
  const story = new PretendStory(me, me === 'nerea');
  prepare(story);
  const account = { id: me, email: 'one@example.com', name: me };
  const server = new PretendServer()
    .on('GET /api/v1/session', { account, firstAccount: false })
    .on('GET /api/v1/account/dice', { enamel: 'TEAL' })
    .on('PUT /api/v1/account/dice', null)
    .on(`GET ${here}`, { id: '7', name: 'La sombra del faro', description: '' })
    .on(`GET ${here}/maps`, [])
    .on(`GET ${here}/token-images`, [])
    .tells('7', story);
  const web = await open(server, `/campanas/7${address}`);
  for (let i = 0; i < 40 && web.text().includes('Abriendo la campaña'); i++) {
    await web.settle();
  }
  server.live.says({ type: 'PEOPLE', people: PEOPLE });
  await web.settle();
  const all = (what: string) => [...web.page.querySelectorAll<HTMLElement>(what)];
  return {
    ...{ ...web, server, story, party: story.party, all },
    find: <E extends HTMLElement>(what: string) => web.page.querySelector<E>(what)!,
    /** What has been asked for, by its address inside of the campaign. */
    sent: (what: string) => server.received(what.replace(' ', ` ${here}`)),
    async click(what: string | HTMLElement): Promise<void> {
      const element = typeof what === 'string' ? all(what)[0] : what;
      if (!element) {
        throw new Error(`There is no ${what as string}`);
      }
      element.click();
      await web.settle();
    },
    async fill(label: string, text: string): Promise<void> {
      const box = web.page.querySelector<HTMLInputElement>(`[aria-label="${label}"]`)!;
      box.value = text;
      box.dispatchEvent(new Event('input'));
      box.dispatchEvent(new Event('change'));
      await web.settle();
    },
  };
}
