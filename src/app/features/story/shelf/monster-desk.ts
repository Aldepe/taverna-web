import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  DetailsView,
  EmblemView,
  EntryView,
  FeatureView,
  LegendaryView,
  MonsterType,
  MonsterView,
  UsesPer,
  UsesView,
} from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { CHALLENGES, withScore, worthOf } from '../../../core/catalogue/monsters';
import {
  ABILITIES,
  DETAILS,
  modifier,
  MonsterSize,
  Section,
  SECTIONS,
  signed,
  SIZES,
  TYPES,
} from '../../../core/catalogue/words';
import { explain, reasonOf } from '../../../core/problems/problems';
import { Story } from '../../../core/story/story';
import { Challenge } from '../../../shared/catalogue/challenge';
import { Icon } from '../../../shared/codex/icon';
import { Portrait } from '../../../shared/codex/portrait';
import { Dialog } from '../../../shared/dialog/dialog';
import { Figure } from '../../../shared/forms/figure';
import { Line } from '../../../shared/forms/line';
import { Menu } from '../../../shared/menu';
import { Draft } from '../../../shared/writing/draft';
import { Editor } from '../../../shared/writing/editor';
import { Notice } from '../notice';
import { Clash } from '../page/clash';
import { EmblemChooser } from '../../../shared/medal/emblem-chooser';

/** What it can do, with something to tell one from another while they change. */
type Row = FeatureView & { key: number };

interface Written {
  name: string;
  monster: MonsterView;
  rows: Record<Section, readonly Row[]>;
}

/** What to write in each part of the sheet. */
const HINTS: Record<Section, string> = {
  traits: 'Qué tiene de especial…',
  actions: '*Tirada de ataque cuerpo a cuerpo:* +4, alcance 1,5 m. *Acierto:* 5 (1d6 + 2) de daño…',
  bonusActions: 'Qué más hace en su turno…',
  reactions: 'Cuándo reacciona, y qué hace…',
  legendaryActions: 'Qué hace cuando no le toca…',
};
const ANOTHER: Record<Section, string> = {
  traits: 'Atributo',
  actions: 'Acción',
  bonusActions: 'Acción adicional',
  reactions: 'Reacción',
  legendaryActions: 'Acción legendaria',
};
const USUAL: LegendaryView = { times: 3, timesInLair: 3 };

let keys = 0;

/** One of the monsters of the DM: its own sheet, where everything can be written over and is saved by itself. */
@Component({
  selector: 'app-monster-desk',
  imports: [Challenge, Clash, Dialog, Editor, EmblemChooser, Figure, Icon, Line, Menu, Portrait],
  templateUrl: './monster-desk.html',
  styleUrl: './monster-desk.scss',
})
export class MonsterDesk {
  readonly entry = input.required<EntryView>();

  private readonly catalogue = inject(Catalogue);
  protected readonly story = inject(Story);
  private readonly notice = inject(Notice);
  private readonly faces = viewChild.required<Dialog>('faces');

  protected readonly signed = signed;
  protected readonly modifier = modifier;
  protected readonly challenges = CHALLENGES;
  protected readonly abilities = ABILITIES;
  protected readonly details = DETAILS;
  protected readonly parts = SECTIONS;
  protected readonly hints = HINTS;
  protected readonly another = ANOTHER;
  protected readonly types = Object.entries(TYPES).map(([key, { one }]) => ({ key, name: one }));
  protected readonly sizes = Object.entries(SIZES).map(([key, [name]]) => ({ key, name }));

  protected readonly now = signal<Written | undefined>(undefined);
  protected readonly face = computed(() => this.entry().own?.face);
  protected readonly draft = new Draft<Written>((it, version) => this.send(it, version));

  constructor() {
    effect(() => {
      const entry = this.entry();
      if (!this.draft.isDirty) {
        this.now.set(asWritten(entry));
      }
      this.draft.rest(entry.own?.version ?? 0);
    });
    inject(DestroyRef).onDestroy(() => {
      const { id } = this.entry();
      void this.draft.flush().finally(() => this.story.forget(`monster ${id}`));
    });
  }

  private async send(it: Written, version: number): Promise<'done' | 'clash' | 'failed'> {
    const { rows, name: called } = it;
    const features = Object.fromEntries(
      SECTIONS.map(([section]) => [
        section,
        rows[section].map(({ name, text, uses }) => ({ name, text, uses })),
      ]),
    );
    try {
      await this.catalogue.rewrite(
        this.entry().id,
        called,
        { ...it.monster, ...features },
        version,
      );
      return 'done';
    } catch (problem) {
      if (reasonOf(problem) === 'ENTRY_CHANGED') {
        await this.catalogue.again(this.entry().id);
        return 'clash';
      }
      this.notice.say(explain(problem));
      this.now.set(asWritten(this.entry()));
      return 'failed';
    }
  }

  protected takeTheirs(): void {
    this.draft.keepTheirs(this.entry().own?.version ?? 0);
    this.now.set(asWritten(this.entry()));
  }

  private change(how: (it: Written) => Written): void {
    this.now.update((it) => it && how(it));
    this.draft.write(this.now()!);
  }

  protected readonly rename = (name: string) => this.change((it) => ({ ...it, name }));

  protected write(change: Partial<MonsterView>): void {
    this.change((it) => ({ ...it, monster: { ...it.monster, ...change } }));
  }

  /** Each line of the sheet saves its own text. */
  protected readonly writer: Record<'tags' | 'alignment' | 'speed' | 'hitDice', Save> = {
    tags: (tags) => this.write({ tags }),
    alignment: (alignment) => this.write({ alignment }),
    speed: (speed) => this.write({ speed }),
    hitDice: (hitDice) => this.write({ hitDice: hitDice.replace(/\s*([+-])\s*/, ' $1 ') }),
  };
  protected readonly detailWriter = Object.fromEntries(
    DETAILS.map(([detail]) => [
      detail,
      (text: string) =>
        this.write({ details: { ...this.now()!.monster.details, [detail]: text || undefined } }),
    ]),
  ) as Record<keyof DetailsView, Save>;

  protected chooseType(type: string): void {
    this.write({ type: type as MonsterType });
  }

  protected chooseSize(size: string): void {
    if (size) {
      this.write({ sizes: [size as MonsterSize] });
    }
  }

  protected chooseChallenge(challenge: string): void {
    this.write(worthOf(challenge));
  }

  protected score(ability: (typeof ABILITIES)[number][0], score: number): void {
    this.write({ abilities: withScore(this.now()!.monster.abilities, ability, score) });
  }

  protected save(ability: (typeof ABILITIES)[number][0], save: number): void {
    const { abilities } = this.now()!.monster;
    this.write({ abilities: { ...abilities, [ability]: { ...abilities[ability], save } } });
  }

  protected chooseEmblem(emblem: EmblemView): void {
    this.write({ emblem });
  }

  protected readonly putFace = async (_name: string, image: Blob): Promise<void> => {
    await this.catalogue.putFace(this.entry().id, image);
    this.faces().close();
  };

  protected takeFaceAway(): void {
    void this.notice.try(this.catalogue.takeFaceAway(this.entry().id));
  }

  // What it can do

  private rows(section: Section, how: (rows: readonly Row[]) => readonly Row[]): void {
    this.change((it) => {
      const rows = how(it.rows[section]);
      // Without any of them, there is nothing to count.
      const legendary = rows.length ? (it.monster.legendary ?? USUAL) : undefined;
      const monster = section === 'legendaryActions' ? { ...it.monster, legendary } : it.monster;
      return { ...it, monster, rows: { ...it.rows, [section]: rows } };
    });
  }

  protected add(section: Section): void {
    const row = { key: ++keys, name: `${ANOTHER[section]} nueva`, text: 'Hace algo.' };
    if (section === 'traits') {
      row.name = 'Atributo nuevo';
    }
    this.rows(section, (rows) => [...rows, row]);
  }

  protected edit(section: Section, { key }: Row, change: Partial<FeatureView>): void {
    this.rows(section, (rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...change } : row)),
    );
  }

  /** The line asks for a function, and it always has to be the same one for the same row. */
  protected namer(section: Section, row: Row): Save {
    const { key } = row;
    let namer = this.namers.get(key);
    if (!namer) {
      namer = (name) => this.edit(section, row, { name });
      this.namers.set(key, namer);
    }
    return namer;
  }
  private readonly namers = new Map<number, Save>();

  protected rewrite(section: Section, row: Row, text: string): void {
    // A line that is being written is empty for a moment, and nothing can be left without a text.
    if (text.trim()) {
      this.edit(section, row, { text });
    }
  }

  protected use(section: Section, row: Row, per: string): void {
    const uses: UsesView | undefined = per
      ? { per: per as UsesPer, times: 1, ...(per === 'RECHARGE' && { from: 5 }) }
      : undefined;
    this.edit(section, row, { uses });
  }

  protected count(section: Section, row: Row, change: Partial<UsesView>): void {
    // In its lair it could do it some more times, and that is not true any more.
    const { per, times, from } = row.uses!;
    this.edit(section, row, { uses: { per, times, from, ...change } });
  }

  protected step(section: Section, { key }: Row, by: 1 | -1): void {
    this.rows(section, (rows) => {
      const [all, now] = [[...rows], rows.findIndex((row) => row.key === key)];
      all.splice(now + by, 0, ...all.splice(now, 1));
      return all;
    });
  }

  protected delete(section: Section, { key }: Row): void {
    this.rows(section, (rows) => rows.filter((row) => row.key !== key));
  }
}

type Save = (text: string) => void;

function asWritten({ name, monster }: EntryView): Written {
  const rows = Object.fromEntries(
    SECTIONS.map(([section]) => [
      section,
      (monster![section] ?? []).map((feature) => ({ ...feature, key: ++keys })),
    ]),
  ) as unknown as Written['rows'];
  return { name, monster: monster!, rows };
}
