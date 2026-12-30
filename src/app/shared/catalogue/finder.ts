import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  resource,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { EmblemView, EntryKind, EntryRowView, Rarity } from '../../core/api/models';
import { Catalogue, Question } from '../../core/catalogue/catalogue';
import { emblemOf } from '../../core/catalogue/emblems';
import { detailOf, Shelf, SHELVES } from '../../core/catalogue/shelves';
import {
  CharacterClass,
  CLASSES,
  EQUIPMENT,
  FAMILIES,
  ITEMS,
  levelOf,
  OPTIONS,
  RARITIES,
  SCHOOLS,
  thousands,
  TYPES,
  valueOf,
} from '../../core/catalogue/words';
import { explain } from '../../core/problems/problems';
import { Story } from '../../core/story/story';
import { Carry } from '../carry/carry';
import { Medallion, Spot } from '../carry/carrying';
import { Icon } from '../codex/icon';
import { Portrait } from '../codex/portrait';

/** How long to wait for the next letter, in milliseconds. */
const PAUSE = 140;

const CHALLENGES = ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => `${i + 1}`)];
/** How many the server gives. */
const MOST = 1000;
const HARDEST = 30;
const HIGHEST = 9;

/** What a list can be made shorter with. */
interface Filters {
  categories: ReadonlySet<string>;
  from?: number;
  to?: number;
  rarity?: Rarity;
  forClass?: CharacterClass;
  /** Only one of the kinds of the shelf. */
  kind?: EntryKind;
  books?: Books;
}

/** The ones that come from other books can be in English, or be of the old rules. */
type Books = 'spanish' | 'new' | 'own';
const BOOKS: readonly { books: Books; name: string }[] = [
  { books: 'spanish', name: 'Solo en español' },
  { books: 'new', name: 'Solo de las reglas de 2024' },
];

const NONE: Filters = { categories: new Set() };

interface Medal {
  key: string;
  name: string;
  emblem: EmblemView;
}

const medals = <K extends string>(names: Record<K, string>, emblem: (key: K) => EmblemView) =>
  (Object.entries(names) as [K, string][]).map(([key, name]) => ({
    key,
    name,
    emblem: emblem(key),
  }));

/** The colour of each type is the one that most of them have. */
const ENAMEL_OF_TYPE: Record<keyof typeof TYPES, EmblemView['enamel']> = {
  ...({ ABERRATION: 'PURPLE', CONSTRUCT: 'IRON', BEAST: 'GREEN', CELESTIAL: 'SKY' } as const),
  ...({ OOZE: 'OLIVE', DRAGON: 'RED', ELEMENTAL: 'ORANGE', FEY: 'TEAL', GIANT: 'BROWN' } as const),
  ...({ HUMANOID: 'BLUE', FIEND: 'RED', MONSTROSITY: 'WINE', UNDEAD: 'BLACK' } as const),
  PLANT: 'MOSS',
};

const CHOICES: Partial<Record<Shelf, readonly Medal[]>> = {
  MONSTERS: Object.entries(TYPES).map(([key, { many, drawing }]) => ({
    ...{ key, name: many },
    emblem: { drawing, enamel: ENAMEL_OF_TYPE[key as keyof typeof TYPES] },
  })),
  SPELLS: medals(SCHOOLS, (school) => emblemOf({ spell: { school } })),
  RULES: medals(FAMILIES, (family) => emblemOf({ rule: { family } })),
};

/** Looks for something in one of the parts of the catalogue. The server does it, with each change of the filters. */
@Component({
  selector: 'app-finder',
  imports: [Carry, Icon, Portrait],
  templateUrl: './finder.html',
  styleUrl: './finder.scss',
})
export class Finder {
  readonly shelf = input.required<Shelf>();
  /** The one that is open. */
  readonly chosen = input<string>();
  /** Whether what is in the list can be taken to another place. */
  readonly loose = input(false);
  readonly picked = output<EntryRowView>();
  readonly letGo = output<{ row: EntryRowView; at: Spot }>();

  private readonly catalogue = inject(Catalogue);
  private readonly dm = inject(Story).dm;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  protected readonly explain = explain;
  protected readonly emblemOf = emblemOf;
  protected readonly detailOf = detailOf;
  protected readonly about = computed(() => SHELVES[this.shelf()]);
  protected readonly medals = computed(() => CHOICES[this.shelf()] ?? []);
  protected readonly things = [
    { name: 'Del mundo', all: Object.entries(EQUIPMENT) },
    { name: 'Mágicos', all: Object.entries(ITEMS) },
  ];
  protected readonly rarities = Object.entries(RARITIES);
  protected readonly classes = Object.entries(CLASSES);
  protected readonly options = OPTIONS;
  protected readonly books = computed(() =>
    this.dm() ? [...BOOKS, { books: 'own' as const, name: 'Solo lo que has escrito tú' }] : BOOKS,
  );
  /** From the lowest to the highest, for the monsters and for the spells. */
  protected readonly levels = computed(() =>
    this.shelf() === 'MONSTERS'
      ? CHALLENGES.map((name) => ({ name, value: valueOf(name) }))
      : Array.from({ length: HIGHEST + 1 }, (_, value) => ({ name: levelOf(value), value })),
  );
  protected readonly highest = computed(() => (this.shelf() === 'MONSTERS' ? HARDEST : HIGHEST));

  protected readonly words = signal('');
  /** The ones of a shelf are not good for another. */
  protected readonly filters = linkedSignal<Shelf, Filters>({
    source: this.shelf,
    computation: () => NONE,
  });
  private timer?: ReturnType<typeof setTimeout>;

  private readonly question = computed<Question>(() => {
    const { categories, from, to, rarity, forClass, kind, books } = this.filters();
    return {
      kinds: kind ? [kind] : this.about().kinds,
      ...{ categories: [...categories], from, to, rarity, forClass },
      text: this.words() || undefined,
      language: books === 'spanish' ? 'SPANISH' : undefined,
      ruleset: books === 'new' ? '2024' : undefined,
      own: books === 'own' || undefined,
    };
  });
  protected readonly answer = resource({
    params: () => ({ question: this.question(), edition: this.catalogue.edition() }),
    loader: ({ params }) => this.catalogue.look(params.question),
  });
  /** While the next ones are on their way, the ones before stay. */
  protected readonly rows = linkedSignal<
    { shelf: Shelf; rows?: EntryRowView[] },
    readonly EntryRowView[] | undefined
  >({
    source: () => ({
      shelf: this.shelf(),
      rows: this.answer.hasValue() ? this.answer.value() : undefined,
    }),
    computation: ({ shelf, rows }, before) =>
      rows ?? (before?.source.shelf === shelf ? before.value : undefined),
  });
  protected readonly count = computed(() => {
    const rows = this.rows();
    const { one, many } = this.about();
    if (!rows) {
      return '';
    }
    // There can be thousands of them, and the server only gives the first ones.
    return rows.length === MOST
      ? `Los ${thousands(MOST)} primeros. Busca un nombre o elige menos`
      : `${rows.length} ${rows.length === 1 ? one : many}`;
  });
  /** What the medals that are pressed mean, for whoever does not know them yet. */
  protected readonly names = computed(() =>
    this.medals()
      .filter(({ key }) => this.filters().categories.has(key))
      .map(({ name }) => name.toLowerCase())
      .join(', '),
  );
  /** Only one of them is reached with the tabulator, and from there with the arrows. */
  protected readonly reachable = computed(() => {
    const rows = this.rows() ?? [];
    return rows.find(({ id }) => id === this.chosen())?.id ?? rows[0]?.id;
  });

  focus(): void {
    this.box().nativeElement.focus({ preventScroll: true });
  }

  protected medallion(row: EntryRowView): Medallion {
    return { name: row.name, image: row.monster?.face, emblem: emblemOf(row) };
  }

  protected write(words: string): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.words.set(words.trim()), PAUSE);
  }

  protected filter(change: Partial<Filters>): void {
    this.filters.update((filters) => {
      const next = { ...filters, ...change };
      // If one of them goes over the other, it takes it along.
      if (next.from !== undefined && next.to !== undefined && next.from > next.to) {
        return change.from === undefined ? { ...next, from: next.to } : { ...next, to: next.from };
      }
      return next;
    });
  }

  protected toggle(category: string): void {
    const categories = new Set(this.filters().categories);
    if (!categories.delete(category)) {
      categories.add(category);
    }
    this.filter({ categories });
  }

  protected only(category: string): void {
    this.filter({ categories: new Set(category ? [category] : []) });
  }

  protected readonly asKind = (value: string) => (value || undefined) as EntryKind | undefined;
  protected readonly asBooks = (value: string) => (value || undefined) as Books | undefined;
  protected readonly asRarity = (value: string) => (value || undefined) as Rarity | undefined;
  protected readonly asClass = (value: string) =>
    (value || undefined) as CharacterClass | undefined;

  /** With the arrows, going to another one is opening it. */
  protected step(event: Event, by: 1 | -1): void {
    const rows = [...this.host.querySelectorAll<HTMLElement>('.rows button')];
    const now = rows.indexOf(event.target as HTMLElement);
    event.preventDefault();
    if (now === 0 && by < 0) {
      this.focus();
      return;
    }
    const next = rows[now + by];
    next?.focus();
    const row = untracked(this.rows)?.[now + by];
    if (next && row) {
      this.picked.emit(row);
    }
  }
}
