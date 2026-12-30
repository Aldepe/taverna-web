import { Component, computed, effect, inject, linkedSignal, untracked } from '@angular/core';
import { FeatureView, PowerView, TokenView } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { deedOf, isADeed } from '../../../core/catalogue/deeds';
import {
  descriptionOf,
  DETAILS,
  legendaryOf,
  Section,
  SECTIONS,
  signed,
  usesOf,
} from '../../../core/catalogue/words';
import { Challenge } from '../../../shared/catalogue/challenge';
import { RulesText } from '../../../shared/catalogue/rules-text';
import { Scores } from '../../../shared/catalogue/scores';
import { Portrait } from '../../../shared/codex/portrait';
import { Combat } from '../combat/combat';
import { CONDITIONS } from '../creature/conditions';
import { Creatures } from '../creature/creatures';
import { healthOf, partOf } from '../creature/health';
import { Life } from '../creature/life';
import { Seal } from '../creature/seal';
import { Strike } from '../creature/strike';
import { Table } from '../table';
import { Tools } from '../tools';
import { Medals } from './medals';
import { Uses } from './uses';

/** Something that is counted, and its place in the list of the server. */
interface Counted extends PowerView {
  index: number;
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
 * The sheet of the monster that plays, or of the one that the DM has touched. It changes by itself with the turn. What
 * it can only do a few times is counted here.
 */
@Component({
  selector: 'app-fighting',
  imports: [Challenge, Life, Medals, Portrait, RulesText, Scores, Seal, Strike, Uses],
  templateUrl: './fighting.html',
  styleUrl: './fighting.scss',
})
export class Fighting {
  protected readonly table = inject(Table);
  protected readonly combat = inject(Combat);
  protected readonly creatures = inject(Creatures);
  private readonly tools = inject(Tools);
  private readonly catalogue = inject(Catalogue);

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
    return tokens.filter((token) => !!natureOf(token));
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
      const has = untracked(() => natureOf(this.table.tokens().get(next ?? '')));
      return has ? next : before?.value;
    },
  });
  protected readonly token = computed(() => {
    const token = this.table.tokens().get(this.chosen() ?? '');
    return token && natureOf(token) ? token : this.all()[0];
  });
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
