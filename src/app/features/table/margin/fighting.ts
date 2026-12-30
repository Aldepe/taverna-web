import {
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  output,
  untracked,
} from '@angular/core';
import { FeatureView, PowerView, TokenView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { Deed, deedOf, isADeed } from '../../../core/catalogue/deeds';
import {
  descriptionOf,
  DETAILS,
  legendaryOf,
  Section,
  SECTIONS,
  signed,
  usesOf,
} from '../../../core/catalogue/words';
import { Heroes } from '../../../core/heroes/heroes';
import { abilityCalled } from '../../../core/heroes/words';
import { Challenge } from '../../../shared/catalogue/challenge';
import { RulesText } from '../../../shared/catalogue/rules-text';
import { Rolled, Scores } from '../../../shared/catalogue/scores';
import { Portrait } from '../../../shared/codex/portrait';
import { Trying } from '../../../shared/hero/trying';
import { Blow, Combat } from '../combat/combat';
import { CONDITIONS } from '../../../shared/health/conditions';
import { Creatures } from '../creature/creatures';
import { MonsterDice } from '../creature/monster-dice';
import { healthOf, partOf } from '../../../shared/health/health';
import { Life } from '../../../shared/health/life';
import { Seal } from '../../../shared/health/seal';
import { Strike } from '../../../shared/health/strike';
import { Table } from '../table';
import { Tools } from '../tools';
import { Aiming } from './aiming';
import { DeedChips } from './deed-chips';
import { HeroMargin } from './hero-margin';
import { Medals } from './medals';
import { Boxes } from '../../../shared/hero/boxes';

/** Something that is counted, and its place in the list of the server. */
interface Counted extends PowerView {
  index: number;
}

/** Something that it can do, with its numbers apart. */
interface Doing {
  feature: FeatureView;
  deed: Deed;
}

/** What is needed in a hurry goes first. */
const ORDER: readonly Section[] = [
  'actions',
  'bonusActions',
  'reactions',
  'legendaryActions',
  'traits',
];
const NAMES = new Map(SECTIONS);

/**
 * The sheet of whoever plays, or of the one that the DM has touched. It changes by itself with the turn. What a monster
 * can only do a few times is counted here, and touching one of its numbers rolls it.
 */
@Component({
  selector: 'app-fighting',
  imports: [
    ...[Aiming, Boxes, Challenge, DeedChips, HeroMargin, Life, Medals, Portrait, RulesText],
    ...[Scores, Seal, Strike],
  ],
  templateUrl: './fighting.html',
  styleUrl: './fighting.scss',
})
export class Fighting {
  protected readonly table = inject(Table);
  protected readonly combat = inject(Combat);
  protected readonly creatures = inject(Creatures);
  private readonly tools = inject(Tools);
  private readonly catalogue = inject(Catalogue);
  private readonly heroes = inject(Heroes);
  private readonly dice = inject(MonsterDice);
  private readonly trying = inject(Trying);
  /** Several have to resist something that is not in any roll. */
  readonly saves = output<Blow>();

  protected readonly signed = signed;
  protected readonly usesOf = usesOf;
  protected readonly conditions = CONDITIONS;

  /** The ones that have a sheet: whoever is in the combat, in its order, and without one all of the map. */
  protected readonly all = computed(() => {
    const tokens = this.combat.on()
      ? this.combat.order().map(({ token }) => token)
      : [...this.table.tokens().values()].sort((one, other) =>
          one.creature.name.localeCompare(other.creature.name, 'es', { numeric: true }),
        );
    return tokens.filter((token) => this.hasSheet(token));
  });

  /** Whoever begins to play, or whoever the DM touches: the last thing that has happened. */
  private readonly chosen = linkedSignal<
    { playing?: string; touched?: string },
    string | undefined
  >({
    source: () => ({ playing: this.combat.playing()?.id, touched: this.tools.chosen()?.id }),
    computation: ({ playing, touched }, before) => {
      const isTouch = touched !== before?.source.touched;
      const next = isTouch ? touched : playing !== before?.source.playing ? playing : undefined;
      const has = untracked(() => this.hasSheet(this.table.tokens().get(next ?? '')));
      return has ? next : before?.value;
    },
  });
  protected readonly token = computed(() => {
    const token = this.table.tokens().get(this.chosen() ?? '');
    return token && this.hasSheet(token) ? token : this.all()[0];
  });
  /** If it is a character, their sheet is another one. */
  protected readonly hero = computed(() => this.heroes.whole(this.token()?.creature.id ?? ''));
  private readonly nature = computed(() => natureOf(this.token()));
  protected readonly monster = computed(
    () => this.catalogue.entry(this.nature()?.monster ?? '')?.monster,
  );
  protected readonly isLost = computed(() => this.catalogue.isLost(this.nature()?.monster ?? ''));
  protected readonly description = computed(() => {
    const monster = this.monster();
    return monster && descriptionOf(monster);
  });
  protected readonly part = computed(() => {
    const creature = this.token()?.creature;
    return creature && partOf(creature);
  });
  protected readonly health = computed(() => {
    const creature = this.token()?.creature;
    return creature && healthOf(creature);
  });
  protected readonly lines = computed(() => {
    const { details } = this.monster() ?? {};
    return DETAILS.flatMap(([detail, name]) => {
      const text = details?.[detail];
      return text ? [{ name, text }] : [];
    });
  });
  /** What can be resisted, or not at all, matters each time that somebody hits it. */
  protected readonly defences = computed(() =>
    this.lines().filter(({ name }) => /^(Vuln|Resis|Inmun)/.test(name)),
  );
  protected readonly others = computed(() =>
    this.lines().filter(({ name }) => !/^(Vuln|Resis|Inmun)/.test(name)),
  );

  private readonly powers = computed<Counted[]>(() =>
    (this.nature()?.powers ?? []).map((power, index) => ({ ...power, index })),
  );
  protected readonly sections = computed(() => {
    const monster = this.monster();
    return ORDER.flatMap((section) => {
      const features = monster?.[section] ?? [];
      return features.length
        ? [
            {
              ...{ section, name: NAMES.get(section)! },
              intro: section === 'legendaryActions' ? legendaryOf(monster!) : '',
              counted: this.countedOf(section),
              deeds: features.map((feature) => this.asDeed(feature)),
            },
          ]
        : [];
    });
  });

  constructor() {
    effect(() => this.catalogue.bring(this.nature()?.monster));
  }

  private hasSheet(token?: TokenView): boolean {
    return !!token && (!!natureOf(token) || !!this.heroes.whole(token.creature.id));
  }

  protected attack({ feature, deed }: Doing): void {
    void this.trying.to(this.dice.attack(this.token(), feature.name, deed));
  }

  protected hurt({ feature, deed }: Doing): void {
    void this.trying.to(this.dice.hurt(this.token(), feature.name, deed));
  }

  protected check({ kind, key, bonus }: Rolled): void {
    void this.trying.to(this.dice.check(this.token(), kind, key, bonus));
  }

  /** Whatever hurts is rolled first, and then they resist it. The rest is only resisted. */
  protected resist({ feature, deed: { save } }: Doing): void {
    const key = save && abilityCalled(save.ability);
    if (key) {
      this.saves.emit({ label: feature.name, save: { key, difficulty: save.dc } });
    }
  }

  /** Its reaction and its legendary actions are counted for all of them together. */
  private countedOf(section: Section): Counted | undefined {
    const kind = { reactions: 'REACTION', legendaryActions: 'LEGENDARY_ACTIONS' }[
      section as string
    ];
    return this.powers().find((power) => power.kind === kind);
  }

  private asDeed(feature: FeatureView) {
    const deed = deedOf(feature.text);
    return {
      ...{ feature, deed },
      isADeed: isADeed(deed),
      counted: this.powers().find(({ kind, name }) => kind === 'FEATURE' && name === feature.name),
      spells: this.powers().filter(
        ({ kind, name }) => kind === 'SPELL' && feature.text.includes(`*${name}*`),
      ),
    };
  }

  protected look({ id }: TokenView): void {
    this.tools.choose(id);
  }

  protected use({ index }: Counted, used: number): void {
    void this.creatures.use(this.token().id, index, used);
  }

  protected strike({ kind, amount }: Parameters<Strike['struck']['emit']>[0]): void {
    void this.creatures.strike(kind, amount, [{ token: this.token().id, half: false }]);
  }
}

const natureOf = (token?: TokenView) => token?.creature.sheet?.secrets?.nature;
