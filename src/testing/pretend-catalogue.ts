import {
  AddMonsterRequest,
  EditMonsterRequest,
  EntryRowView,
  EntryView,
  SourceResponse,
} from '../app/core/api/models';
import some from './entries.json' with { type: 'json' };
import { type Answered } from './pretend-story';

/** Some entries of the real catalogue, just as the server gives them. */
export const ENTRIES = some as unknown as readonly EntryView[];

export const entryOf = (name: string): EntryView => ENTRIES.find((entry) => entry.name === name)!;

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

const NOT_FOUND: Answered = { refused: { status: 404, reason: 'ENTRY_NOT_FOUND' } };

/** The catalogue of the server, with a few things in it. As the real one, the monsters are only for the DM. */
export class PretendCatalogue {
  readonly entries: EntryView[] = [...ENTRIES];
  sources: SourceResponse[] = [
    {
      ...{ source: 'PUBLIC_API', state: 'DONE', added: 2 },
      ...{ beganAt: '2026-12-20T18:00:00Z', succeededAt: '2026-12-20T18:01:00Z' },
    },
  ];

  constructor(private readonly dm: boolean) {}

  entry(id: string): EntryView | undefined {
    return this.entries.find((entry) => entry.id === id);
  }

  /** What is asked to it, such as "GET /catalogue" and what is being looked for. */
  answer(method: string, id: string, query: URLSearchParams): Answered {
    if (method === 'POST') {
      this.sources = this.sources.map((source) => ({ ...source, state: 'RUNNING' }));
      return {};
    }
    if (id === 'sources') {
      return { body: this.sources };
    }
    if (id) {
      const entry = this.entry(id);
      return entry && (this.dm || !entry.monster) ? { body: entry } : NOT_FOUND;
    }
    return { body: this.look(query) };
  }

  /** The monsters that the DM writes. */
  answerAboutMonsters(method: string, id: string, part: string, body: unknown): Answered {
    if (method === 'POST' && !id) {
      const { id: added, name, monster, basedOn } = body as AddMonsterRequest;
      const own = { version: 0, basedOn };
      this.entries.push({ id: added, kind: 'MONSTER', name, english: '', monster, own });
      return {};
    }
    const at = this.entries.findIndex((entry) => entry.id === id);
    const entry = this.entries[at];
    if (!entry?.own) {
      return NOT_FOUND;
    }
    if (part === 'face') {
      const face = method === 'POST' ? 'face' : undefined;
      this.entries[at] = { ...entry, own: { ...entry.own, face } };
      return { body: method === 'POST' ? { id: 'face' } : undefined };
    }
    if (method === 'DELETE') {
      this.entries.splice(at, 1);
      return {};
    }
    const { name, monster, version } = body as EditMonsterRequest;
    if (version !== entry.own.version) {
      return { refused: { status: 409, reason: 'ENTRY_CHANGED' } };
    }
    this.entries[at] = { ...entry, name, monster, own: { ...entry.own, version: version + 1 } };
    return {};
  }

  private look(query: URLSearchParams): EntryRowView[] {
    const [kinds, categories] = [query.getAll('kinds'), query.getAll('categories')];
    const words = plain(query.get('text') ?? '').split(/\s+/);
    const [from, to] = [Number(query.get('from') ?? 0), Number(query.get('to') ?? 99)];
    return this.entries
      .filter((entry) => {
        const { kind, name, english, monster, spell, equipment, magicItem, rule, own } = entry;
        const { level = 0 } = spell ?? {};
        const [one, other = 1] = (monster?.challenge ?? `${level}`).split('/').map(Number);
        const category =
          monster?.type ??
          spell?.school ??
          equipment?.category ??
          magicItem?.category ??
          rule?.family;
        const forClass = query.get('forClass');
        return (
          kinds.includes(kind) &&
          (this.dm || !monster) &&
          words.every((word) => plain(`${name} ${english}`).includes(word)) &&
          (!categories.length || categories.includes(category!)) &&
          one / other >= from &&
          one / other <= to &&
          (!forClass || !!spell?.classes.some((each) => each === forClass)) &&
          (!query.has('rarity') || magicItem?.rarity === query.get('rarity')) &&
          (query.get('own') !== 'true' || !!own)
        );
      })
      .sort((one, other) => one.name.localeCompare(other.name, 'es'))
      .map(rowOf);
  }
}

function rowOf(entry: EntryView): EntryRowView {
  const { id, kind, name, english, monster, spell, equipment, magicItem, rule, own } = entry;
  return {
    ...{ id, kind, name, english, spell, equipment, rule },
    ...{ own: !!own, inEnglish: entry.published?.language === 'ENGLISH' },
    monster: monster && { ...monster, face: own?.face },
    magicItem: magicItem && { ...magicItem, attunement: !!magicItem.attunement },
  };
}
