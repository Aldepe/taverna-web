import { CampaignContentsResponse } from '../../core/api/models';

/** Whoever was waiting does not have to go on. */
class Over extends Error {}

/** The time between one thing and the next one. If somebody closes what they are looking at, nothing else happens. */
export class Pace {
  private turn = 0;

  static isOver(error: unknown): boolean {
    return error instanceof Over;
  }

  start(): (milliseconds: number) => Promise<void> {
    const mine = ++this.turn;
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return async (milliseconds) => {
      await new Promise((done) => setTimeout(done, isStill ? 0 : milliseconds));
      if (mine !== this.turn) {
        throw new Over();
      }
    };
  }

  stop(): void {
    this.turn++;
  }
}

const wordFor = (count: number, one: string, many: string) => (count === 1 ? one : many);
const some = (count: number, one: string, many: string) => `${count} ${wordFor(count, one, many)}`;

/** How many there are of each thing, with its word. */
export const countsOf = (it: CampaignContentsResponse): [number, string][] => [
  [it.pages, wordFor(it.pages, 'página', 'páginas')],
  [it.maps, wordFor(it.maps, 'mapa', 'mapas')],
  [it.images, wordFor(it.images, 'imagen', 'imágenes')],
  [it.characters, wordFor(it.characters, 'personaje', 'personajes')],
  [it.ties, wordFor(it.ties, 'relación', 'relaciones')],
  [it.notes, wordFor(it.notes, 'nota', 'notas')],
];

/** What there is in a campaign, said in a few times. */
export function contentsOf(it: CampaignContentsResponse): string[] {
  return [
    some(it.pages, 'página', 'páginas'),
    `${some(it.maps, 'mapa', 'mapas')} y ${some(it.images, 'imagen', 'imágenes')}`,
    `${some(it.characters, 'personaje', 'personajes')} y ${some(it.ties, 'relación', 'relaciones')}`,
    'Los secretos y las notas',
  ];
}
