import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Atlas } from '../../../core/atlas/atlas';
import { Story } from '../../../core/story/story';
import { Thing, Things } from '../../../core/story/things';
import { TIE_KINDS, Ties } from '../../../core/story/ties';
import { Icon } from '../../../shared/codex/icon';
import { Dialog } from '../../../shared/dialog/dialog';
import { around, Knot, Thread, threadsOf } from '../../../shared/ties/threads';
import { TieForm } from '../../../shared/ties/tie-form';
import { TiesWeb } from './ties-web';

const GROUPS: readonly { name: string; kinds: readonly Thing['kind'][] }[] = [
  { name: 'El grupo', kinds: ['CHARACTER'] },
  { name: 'Personajes', kinds: ['PERSON', 'CREATURE'] },
  { name: 'Facciones', kinds: ['FACTION'] },
  { name: 'Lugares', kinds: ['PLACE'] },
  { name: 'Misiones', kinds: ['QUEST'] },
  { name: 'Objetos', kinds: ['ITEM'] },
  { name: 'Historia', kinds: ['ACT', 'CHAPTER', 'SCENE', 'ENCOUNTER', 'SESSION'] },
  { name: 'Textos', kinds: ['DOCUMENT', 'LORE'] },
];
const MENTIONS = 'Menciones';
/** What the DM has written for themselves is usually too much to begin with. */
const AT_FIRST = ['Historia', 'Textos'];

/** Who has to do with whom in the campaign: around one of them, or all of them in the sky. */
@Component({
  selector: 'app-ties-page',
  imports: [RouterLink, Dialog, Icon, TieForm, TiesWeb],
  templateUrl: './ties-page.html',
  styleUrl: './ties-page.scss',
})
export class TiesPage {
  /** From the address: who is in the middle, and whether it is the sky. */
  readonly de = input<string>();
  readonly cielo = input<string>();

  protected readonly story = inject(Story);
  protected readonly things = inject(Things);
  private readonly ties = inject(Ties);
  private readonly atlas = inject(Atlas);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly writing = viewChild.required<Dialog>('writing');

  protected readonly sky = computed(() => this.cielo() !== undefined);
  protected readonly hidden = signal<ReadonlySet<string>>(new Set(AT_FIRST));
  protected readonly picked = signal<string | undefined>(undefined);
  protected readonly editing = signal<Thread | undefined>(undefined);

  private readonly every = computed(() =>
    threadsOf(this.ties.all(), this.ties.mentions(), this.things.all()),
  );
  /** Only the groups that somebody is in, and the mentions if there are any. */
  protected readonly groups = computed(() => {
    const kinds = new Set([...this.things.all().values()].map(({ kind }) => kind));
    const groups = GROUPS.filter(({ kinds: some }) => some.some((kind) => kinds.has(kind)));
    const hasMentions = this.every().some(({ tie }) => !tie);
    return [...groups, ...(hasMentions ? [{ name: MENTIONS, kinds: [] }] : [])];
  });
  protected readonly threads = computed(() => {
    const [hidden, all, centre] = [this.hidden(), this.things.all(), this.centre()];
    const out = new Set(
      GROUPS.filter(({ name }) => hidden.has(name)).flatMap(({ kinds }) => kinds),
    );
    const isOut = (id: string) => id !== centre && out.has(all.get(id)!.kind);
    return this.every().filter(
      ({ from, to, tie }) => !isOut(from) && !isOut(to) && (!!tie || !hidden.has(MENTIONS)),
    );
  });
  protected readonly everything = computed(() =>
    [...this.things.all().values()].sort((a, b) => a.name.localeCompare(b.name, 'es')),
  );

  /** Whoever the address says. If it does not: their character, or whoever has most to do with everybody. */
  protected readonly centre = computed(() => {
    const all = this.things.all();
    const asked = this.de();
    if (asked && all.has(asked)) {
      return asked;
    }
    const many = new Map<string, number>();
    this.ties.all().forEach(({ from, to }) =>
      [from, to].forEach(({ page, character }) => {
        const id = (page ?? character)!;
        many.set(id, (many.get(id) ?? 0) + 1);
      }),
    );
    const [busiest] = [...many].filter(([id]) => all.has(id)).sort(([, a], [, b]) => b - a);
    const mine = this.story.dm()
      ? undefined
      : this.things.mine().find(({ id }) => many.has(id))?.id;
    const anybody = this.everything().find(({ kind }) => kind === 'PERSON');
    const first = this.things.mine().at(0) ?? anybody ?? this.everything().at(0);
    return mine ?? busiest?.[0] ?? first?.id;
  });

  /** In the sky, only the ones that have to do with somebody. */
  protected readonly knots = computed<readonly Knot[]>(() => {
    const here = new Set(this.threads().flatMap(({ from, to }) => [from, to]));
    const centre = this.centre();
    if (centre && !this.sky()) {
      here.add(centre);
    }
    return [...here].map((id) => ({
      ...{ id, thing: this.things.of(id)! },
      mark: this.atlas.where(id).at(0)?.pins.get(id)?.mark,
    }));
  });

  protected readonly focus = computed(() =>
    this.things.of(this.sky() ? this.picked() : this.centre()),
  );
  protected readonly near = computed(() => {
    const id = this.focus()?.id;
    return id ? around(this.threads(), id) : [];
  });
  /** Each player writes about their character, and the DM about everything. */
  protected readonly canWrite = computed(() => {
    const id = this.focus()?.id;
    return this.story.dm() || this.things.mine().some((mine) => mine.id === id);
  });

  constructor() {
    effect(() => this.ties.freshen());
  }

  protected toneOf({ kind }: Thread): string {
    const tone = kind && TIE_KINDS[kind];
    return tone ? `light-dark(${tone.day}, ${tone.night})` : 'var(--soft)';
  }

  protected toggle(name: string): void {
    this.hidden.update((hidden) => {
      const next = new Set(hidden);
      if (!next.delete(name)) {
        next.add(name);
      }
      return next;
    });
  }

  protected look(): void {
    const id = this.sky() ? (this.picked() ?? this.de()) : this.de();
    this.picked.set(undefined);
    this.go(id, !this.sky());
  }

  protected choose(id?: string): void {
    if (this.sky()) {
      this.picked.set(id);
    } else if (id) {
      this.go(id, false);
    }
  }

  protected goTo(id: string): void {
    this.picked.set(undefined);
    this.go(id, false);
  }

  /** Whether there was somebody called like that. */
  protected find(name: string): boolean {
    const found = this.everything().find((each) => each.name === name);
    if (found) {
      this.go(found.id, false);
    }
    return !!found;
  }

  protected edit(thread?: Thread): void {
    this.editing.set(thread);
    this.writing().open();
  }

  private go(de: string | undefined, sky: boolean): void {
    void this.router.navigate([], {
      ...{ relativeTo: this.route, queryParams: { de, cielo: sky ? '' : undefined } },
    });
  }
}
