import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  resource,
  signal,
  untracked,
} from '@angular/core';
import {
  EmblemView,
  EntryKind,
  EntryRowView,
  EntryView,
  EquipmentView,
  FeatView,
  MagicItemView,
  SpellView,
  TraitView,
  WrittenSheetView,
} from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import {
  backgroundIn,
  featIn,
  magicItemIn,
  speciesIn,
  spellIn,
  subclassIn,
  withKeys,
} from '../../../core/catalogue/pasted';
import { Shelf, SHELVES } from '../../../core/catalogue/shelves';
import { deedOfSpell } from '../../../core/catalogue/spell-deed';
import {
  CharacterClass,
  CLASSES,
  EQUIPMENT,
  FEATS,
  ITEMS,
  RARITIES,
  SCHOOLS,
} from '../../../core/catalogue/words';
import { ABILITY_KEYS, ABILITY_NAMES, SKILL_KEYS, SKILL_NAMES } from '../../../core/heroes/words';
import { newId } from '../../../core/new-id';
import { EntrySheet } from '../../../shared/catalogue/entry-sheet';
import { Icon } from '../../../shared/codex/icon';
import { Portrait } from '../../../shared/codex/portrait';
import { Dialog } from '../../../shared/dialog/dialog';
import { Figure } from '../../../shared/forms/figure';
import { Chip, Chips, toggled } from '../../../shared/hero/decision/chips';
import { EmblemChooser } from '../../../shared/medal/emblem-chooser';
import { Notice } from '../notice';

type OwnKind = Exclude<EntryKind, 'MONSTER' | 'RULE' | 'CLASS'>;

const KINDS: Record<OwnKind, string> = {
  SUBCLASS: 'Una subclase',
  SPECIES: 'Una especie',
  BACKGROUND: 'Un trasfondo',
  FEAT: 'Una dote',
  SPELL: 'Un conjuro',
  MAGIC_ITEM: 'Un objeto mágico',
  EQUIPMENT: 'Algo de equipo',
};
const EMBLEMS: Partial<Record<OwnKind, EmblemView>> = {
  SPECIES: { drawing: 'person', enamel: 'BROWN' },
  BACKGROUND: { drawing: 'knapsack', enamel: 'BLUE' },
  FEAT: { drawing: 'fist', enamel: 'GREEN' },
};

const EMPTY: Record<OwnKind, WrittenSheetView> = {
  SUBCLASS: { subclass: { class: '', features: [], text: '' } },
  SPECIES: {
    species: {
      ...{ creatureType: 'Humanoide', size: 'Mediano', sizes: ['MEDIUM'], speed: 9 },
      ...{ features: [], emblem: EMBLEMS.SPECIES! },
    },
  },
  BACKGROUND: {
    background: {
      ...{ abilities: [], skills: [], tools: '', equipment: '', kits: [], features: [] },
      emblem: EMBLEMS.BACKGROUND!,
    },
  },
  FEAT: {
    feat: {
      ...{ category: 'GENERAL', repeatable: false, requirements: '', text: '' },
      emblem: EMBLEMS.FEAT!,
    },
  },
  SPELL: {
    spell: {
      ...{ level: 1, school: 'EVOCATION', classes: [], castingTime: 'Acción', range: '' },
      ...{ components: 'V, S', duration: 'Instantáneo', concentration: false, ritual: false },
      text: '',
    },
  },
  MAGIC_ITEM: { magicItem: { category: 'WONDROUS', rarity: 'UNCOMMON', text: '' } },
  EQUIPMENT: { equipment: { category: 'GEAR', cost: '', facts: {}, text: '' } },
};

const pairs = <K extends string>(names: Record<K, string>) =>
  (Object.entries(names) as [K, string][]).map(([key, name]) => ({ key, name }));

/**
 * Where a DM writes something of their own, or pastes it from one of their books. What is pasted is cut by itself into
 * features and levels, and everything can be corrected before it is saved. At the side it is seen as it will be.
 */
@Component({
  selector: 'app-own-desk',
  imports: [Chips, Dialog, EmblemChooser, EntrySheet, Figure, Icon, Portrait],
  templateUrl: './own-desk.html',
  styleUrl: './own-desk.scss',
})
export class OwnDesk {
  /** From the shelf where somebody has asked for a new one. */
  readonly shelf = input<Shelf>('HEROES');
  /** The one that is being changed. Without it, it is a new one. */
  readonly entry = input<EntryView>();
  readonly saved = output<{ id: string; kind: EntryKind }>();
  readonly cancelled = output();

  private readonly catalogue = inject(Catalogue);
  private readonly notice = inject(Notice);

  protected readonly names = KINDS;
  protected readonly classes = pairs(CLASSES);
  protected readonly schools = pairs(SCHOOLS);
  protected readonly categories = pairs(FEATS);
  protected readonly items = pairs(ITEMS);
  protected readonly rarities = pairs(RARITIES);
  protected readonly equipment = pairs(EQUIPMENT);
  protected readonly levels = Array.from({ length: 20 }, (_, i) => i + 1);
  protected readonly spellLevels = Array.from({ length: 10 }, (_, i) => i);
  protected readonly toggled = toggled;
  protected readonly abilityChips: Chip[] = ABILITY_KEYS.map((key) => ({
    key,
    name: ABILITY_NAMES[key].name,
  }));
  protected readonly skillChips: Chip[] = SKILL_KEYS.map((key) => ({
    key,
    name: SKILL_NAMES[key],
  }));
  protected readonly classChips: Chip[] = this.classes;

  protected readonly kinds = computed(() =>
    SHELVES[this.shelf()].kinds.filter((kind): kind is OwnKind => kind in KINDS),
  );
  protected readonly kind = signal<OwnKind>('SUBCLASS');
  protected readonly name = signal('');
  protected readonly pasted = signal('');
  protected readonly sheet = signal<WrittenSheetView>(EMPTY.SUBCLASS);
  protected readonly isPasting = signal(true);
  protected readonly busy = signal(false);

  /** To say which class a subclass is of. */
  protected readonly heroClasses = resource({
    loader: () => this.catalogue.look({ kinds: ['CLASS'] }),
  });
  protected readonly feats = resource({
    params: () => (this.kind() === 'BACKGROUND' ? {} : undefined),
    loader: () => this.catalogue.look({ kinds: ['FEAT'], categories: ['ORIGIN'] }),
  });

  protected readonly features = computed<readonly TraitView[]>(() => {
    const { subclass, species, background } = this.sheet();
    return (subclass ?? species ?? background)?.features ?? [];
  });
  protected readonly hasFeatures = computed(() =>
    ['SUBCLASS', 'SPECIES', 'BACKGROUND'].includes(this.kind()),
  );
  protected readonly emblem = computed(() => {
    const { species, background, feat } = this.sheet();
    return (species ?? background ?? feat)?.emblem;
  });
  /** As everybody will read it. */
  protected readonly preview = computed<EntryView>(() => ({
    ...{ id: 'preview', kind: this.kind(), name: this.name() || 'Sin nombre', english: '' },
    ...{ own: { version: 0 } },
    ...this.sheet(),
  }));
  protected readonly missing = computed(() => {
    if (!this.name().trim()) {
      return 'Ponle un nombre.';
    }
    return this.sheet().subclass?.class === '' ? 'Di de qué clase es.' : '';
  });

  constructor() {
    effect(() => {
      const entry = this.entry();
      const [first] = this.kinds();
      untracked(() => {
        if (entry) {
          this.open(entry);
        } else if (!this.kinds().includes(this.kind())) {
          this.choose(first);
        }
      });
    });
  }

  private open({ kind, name, subclass, species, background, feat, ...rest }: EntryView): void {
    const { spell, magicItem, equipment } = rest;
    this.kind.set(kind as OwnKind);
    this.name.set(name);
    this.sheet.set({ subclass, species, background, feat, spell, magicItem, equipment });
    this.isPasting.set(false);
  }

  /** The text is the same, and it is read in another way. */
  protected choose(kind: OwnKind): void {
    this.kind.set(kind);
    this.sheet.set(EMPTY[kind]);
    if (this.pasted()) {
      this.read(this.pasted());
    }
  }

  protected read(text: string): void {
    this.pasted.set(text);
    const [name, sheet] = this.understood(text);
    this.sheet.set(sheet);
    if (name) {
      this.name.set(name);
    }
  }

  private understood(text: string): [string | undefined, WrittenSheetView] {
    const emblem = this.emblem() ?? EMBLEMS[this.kind()]!;
    switch (this.kind()) {
      case 'SUBCLASS': {
        const { name, sheet } = subclassIn(text);
        return [name, { subclass: { ...sheet, class: this.sheet().subclass?.class ?? '' } }];
      }
      case 'SPECIES': {
        const { name, sheet } = speciesIn(text);
        return [name, { species: { ...sheet, emblem } }];
      }
      case 'BACKGROUND': {
        const { name, sheet, feat } = backgroundIn(text);
        const known = this.feats.value()?.find((each) => isCalled(each, feat));
        return [name, { background: { ...sheet, emblem, feat: known?.id } }];
      }
      case 'FEAT': {
        const { name, sheet } = featIn(text);
        return [name, { feat: { ...sheet, emblem } }];
      }
      case 'SPELL': {
        const { name, sheet } = spellIn(text);
        return [name, { spell: sheet }];
      }
      case 'MAGIC_ITEM': {
        const { name, sheet } = magicItemIn(text);
        return [name, { magicItem: sheet }];
      }
      case 'EQUIPMENT':
        return [undefined, { equipment: { ...this.sheet().equipment!, text } }];
    }
  }

  // Each kind has its own parts, and only one of them is there

  protected change<K extends keyof WrittenSheetView>(
    part: K,
    change: Partial<NonNullable<WrittenSheetView[K]>>,
  ): void {
    this.sheet.update((sheet) => ({ ...sheet, [part]: { ...sheet[part], ...change } }));
  }

  protected feat(change: Partial<FeatView>): void {
    this.change('feat', change);
  }

  protected spell(change: Partial<SpellView>): void {
    this.change('spell', change);
  }

  protected item(change: Partial<MagicItemView>): void {
    this.change('magicItem', change);
  }

  protected thing(change: Partial<EquipmentView>): void {
    this.change('equipment', change);
  }

  protected size(size: 'SMALL' | 'MEDIUM', isSo: boolean): void {
    const now = this.sheet().species!.sizes.filter((each) => each !== size);
    const sizes = [...now, ...(isSo ? [size] : [])].sort().reverse();
    if (sizes.length) {
      const names = sizes.map((each) => (each === 'SMALL' ? 'Pequeño' : 'Mediano'));
      this.change('species', { sizes: sizes.reverse(), size: names.reverse().join(' o ') });
    }
  }

  protected draw(emblem: EmblemView): void {
    const { species, background } = this.sheet();
    this.change(species ? 'species' : background ? 'background' : 'feat', { emblem });
  }

  private write(features: readonly TraitView[]): void {
    const part = this.sheet().subclass
      ? 'subclass'
      : this.sheet().species
        ? 'species'
        : 'background';
    this.change(part, { features: [...features] });
  }

  protected trait(place: number, change: Partial<TraitView>): void {
    this.write(this.features().map((it, i) => (i === place ? { ...it, ...change } : it)));
  }

  protected add(): void {
    const level = this.features().at(-1)?.level ?? (this.kind() === 'SUBCLASS' ? 3 : 1);
    this.write([...this.features(), { key: newId(), name: '', level, text: '' }]);
  }

  protected remove(place: number): void {
    this.write(this.features().filter((_, i) => i !== place));
  }

  /** When it has been cut where it should not. */
  protected join(place: number): void {
    const { name, text } = this.features()[place];
    const before = this.features()[place - 1];
    const together = [before.text, `**${name}**`, text].filter(Boolean).join('\n\n');
    this.write(
      this.features()
        .map((it, i) => (i === place - 1 ? { ...it, text: together } : it))
        .filter((_, i) => i !== place),
    );
  }

  /** The names of the features may have changed, and their keys go with them only the first time. */
  private finished(): WrittenSheetView {
    const { subclass, species, background, spell, ...others } = this.sheet();
    const isNew = !this.entry();
    const named = (features: readonly TraitView[]) => {
      const written = features
        .filter(({ name }) => name.trim())
        .sort((one, other) => one.level - other.level);
      return isNew ? withKeys(written) : written;
    };
    return {
      ...others,
      subclass: subclass && { ...subclass, features: named(subclass.features) },
      species: species && { ...species, features: named(species.features) },
      background: background && { ...background, features: named(background.features ?? []) },
      spell: spell && { ...spell, deed: deedOfSpell(spell.text, spell.level) },
    };
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    const [entry, name, kind] = [this.entry(), this.name().trim(), this.kind()];
    const work = entry
      ? this.catalogue.edit(entry, name, this.finished()).then(() => entry.id)
      : this.catalogue.add(name, this.finished());
    if (await this.notice.try(work)) {
      this.saved.emit({ id: await work, kind });
    }
    this.busy.set(false);
  }

  protected readonly asClasses = (keys: string[]) => keys as CharacterClass[];
}

const isCalled = ({ name, english }: EntryRowView, called = '') =>
  [name, english].some((each) => each.toLowerCase() === called.toLowerCase());
