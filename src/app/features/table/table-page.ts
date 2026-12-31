import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { HeroRequestView, RollView } from '../../core/api/models';
import { Hearth } from '../../core/live/hearth';
import { Live } from '../../core/live/live';
import { explain } from '../../core/problems/problems';
import { GUIDE } from '../../shared/catalogue/guide';
import { Asked } from '../../shared/dice/asked';
import { ByHand } from '../../shared/dice/by-hand';
import { DiceOverlay } from '../../shared/dice/dice-overlay';
import { GiftNotice } from '../../shared/hero/gift-notice';
import { SAY, Trying } from '../../shared/hero/trying';
import { Heading } from './around/heading';
import { People } from './around/people';
import { FOG_KEY, Toolbar, TOOLS } from './around/toolbar';
import { ViewRail } from './around/view-rail';
import { Board } from './board/board';
import { Catalogue } from '../../core/catalogue/catalogue';
import { Encounters } from '../../core/encounters/encounters';
import { CampaignInfo } from '../../core/story/campaign-info';
import { Story } from '../../core/story/story';
import { titleForThePlayers } from '../../core/story/story-state';
import { Cinema } from './cinema/cinema';
import { HeldUp } from './cinema/held';
import { Showing } from './cinema/showing';
import { Arrivals, Newcomer } from './arrivals';
import { Ambush, BringEncounter, eachOf } from './encounter/bring-encounter';
import { Wanted } from './margin/look-up';
import { LookingUp } from './margin/looking-up';
import { Margin } from './margin/margin';
import { Blow, Combat } from './combat/combat';
import { CombatPanel } from './combat/combat-panel';
import { Frieze } from './combat/frieze';
import { SeveralPanel } from './combat/several-panel';
import { YourTurn } from './combat/your-turn';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { Following } from '../../core/dice/following';
import { Rolling } from '../../core/dice/rolling';
import { Rolls } from '../../core/dice/rolls';
import { Waiting } from './creature/waiting';
import { Creatures } from './creature/creatures';
import { MonsterDice } from './creature/monster-dice';
import { CreatureSheet } from './creature/sheet';
import { Covering } from './covering';
import { Maps } from './maps';
import { BagPanel, Pick } from './panels/bag-panel';
import { EraserPanel } from './panels/eraser-panel';
import { FogPanel } from './panels/fog-panel';
import { GridPanel } from './panels/grid-panel';
import { InkPanel } from './panels/ink-panel';
import { MapsPanel } from './panels/maps-panel';
import { Table } from './table';
import { TokenImages } from './token-images';
import { Tools } from './tools';

/** How long the short notices are on the screen. */
const NOTICE = 5_000;
/** Where the map does not get too small with the margin at its side. */
const ROOMY = '(min-width: 64rem) and (min-height: 36rem)';

/** Where a campaign is played. */
@Component({
  selector: 'app-table-page',
  imports: [
    Hearth,
    ...[RouterLink, Heading, Board, Toolbar, People, ViewRail],
    ...[InkPanel, EraserPanel, FogPanel, BagPanel, MapsPanel, GridPanel, CreatureSheet],
    ...[Frieze, YourTurn, CombatPanel, SeveralPanel],
    ...[Cinema, HeldUp, Margin, BringEncounter],
    ...[Asked, ByHand, DiceOverlay, GiftNotice],
  ],
  templateUrl: './table-page.html',
  styleUrl: './table-page.scss',
  providers: [
    ...[Live, Table, Tools, Creatures, Waiting, Combat, Story, Showing],
    ...[Characters, Heroes, Rolls, Rolling, Following, MonsterDice],
    ...[Maps, Covering, TokenImages, CampaignInfo],
    ...[Catalogue, Encounters, Arrivals, LookingUp, Trying],
    {
      provide: SAY,
      useFactory:
        (table = inject(Table)) =>
        (text: string) =>
          table.say(text),
    },
    // The name of a spell is not a way out of the table.
    { provide: GUIDE, useExisting: LookingUp },
  ],
  host: {
    '[class.tilted]': 'tools.tilted()',
    '[class.dm]': 'table.dm()',
    '[class.open]': '!!tools.panel()',
    '[class.fighting]': 'combat.on()',
    '[class.turn]': 'combat.isMyTurn()',
    '[class.annotated]': 'hasMargin()',
    '(keydown)': 'press($event)',
  },
})
export class TablePage {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly combat = inject(Combat);
  protected readonly maps = inject(Maps);
  protected readonly campaign = inject(CampaignInfo);
  protected readonly showing = inject(Showing);
  private readonly arrivals = inject(Arrivals);
  private readonly creatures = inject(Creatures);
  private readonly dice = inject(MonsterDice);
  private readonly trying = inject(Trying);
  /** All of them listen from the beginning, because nobody says twice that the table is open. */
  private readonly heroes = inject(Heroes);
  private readonly board = viewChild(Board);
  /** While there is a scene, the script is the only way that the DM has to go on. */
  protected readonly hasMargin = computed(
    () => !!this.tools.margin() || (this.table.dm() && !!this.showing.scene()),
  );

  protected readonly explain = explain;
  protected readonly notice = signal('');
  protected readonly name = computed(() => this.table.map()?.name ?? 'La mesa');
  /** For whoever does not see how the scene comes in. */
  protected readonly onScreen = computed(() => {
    const scene = this.showing.scene();
    return scene ? `En pantalla: ${titleForThePlayers(scene)}` : '';
  });
  private readonly heading = computed(() => this.showing.scene()?.title ?? this.name());
  /** Where the players are while the DM looks at another map. */
  protected readonly theirs = computed(
    () => this.maps.all.value()?.find(({ id }) => id === this.table.onTable())?.name,
  );

  constructor() {
    inject(Live).hasAMap.set(true);
    inject(Rolls);
    effect(() => {
      const hasTheirs = this.table.ready() && !this.table.dm() && this.heroes.mine().length;
      if (hasTheirs && matchMedia(ROOMY).matches) {
        untracked(() => this.tools.offerMargin('sheet'));
      }
    });
    const title = inject(Title);
    effect(() => {
      const turn = this.combat.isMyTurn() ? '● Te toca · ' : '';
      title.setTitle(`${turn}${this.heading()} · Taverna`);
    });
    effect((onCleanup) => {
      const notice = this.table.notice();
      if (notice) {
        this.notice.set(notice.text);
        const gone = setTimeout(() => this.notice.set(''), NOTICE);
        onCleanup(() => clearTimeout(gone));
      }
    });
  }

  // The dice

  protected follow(roll: RollView): void {
    void this.trying.to(this.dice.follow(roll));
  }

  /** What has been rolled can be resisted, and the DM says by whom. */
  protected resist({ id, against, total = 0, label = '', pieces }: RollView): void {
    this.strikeSeveral({
      label,
      save: against && { key: against.save, difficulty: against.difficulty },
      damage: { amount: total, type: pieces?.[0]?.type, half: !!against?.half, roll: id },
    });
  }

  protected strikeSeveral(blow: Blow): void {
    if (this.tools.panel() !== 'several') {
      this.tools.toggle('several');
    }
    this.combat.blow.set(blow);
  }

  /** Whoever has not resisted it gets all of it. The others, half of it or nothing. */
  protected async apply({ id, whole }: HeroRequestView): Promise<void> {
    const { damage, asked = [] } = whole ?? {};
    const there = this.table.tokens();
    const targets = asked.flatMap(({ token, passed }) =>
      token && there.has(token) && (!passed || damage?.half) ? [{ token, half: !!passed }] : [],
    );
    if (damage && targets.length) {
      await this.creatures.strike('HURT', damage.amount, targets);
    }
    await this.trying.to(this.heroes.close(id));
  }

  protected put(what: Pick): void {
    const board = untracked(this.board);
    if (what.at && !board?.has(what.at)) {
      return;
    }
    board?.put(what, what.at);
  }

  /** A monster straight from the bestiary. If it is let go out of the map, it does not come. */
  protected async bring({ monster, size, at }: Wanted): Promise<void> {
    const board = untracked(this.board);
    if (!this.table.map()) {
      this.table.say('Pon antes un mapa en la mesa.');
      return;
    }
    if (!board || (at && !board.has(at))) {
      return;
    }
    const place = board.placeFor(size, at);
    const [token] = await this.arrivals.bring('MONSTER', [{ who: monster, ...place }]);
    this.tools.choose(token);
  }

  /** Somebody of the story who was only going to talk. */
  protected async summon(person: string): Promise<void> {
    const board = untracked(this.board);
    if (board && this.table.map()) {
      const [token] = await this.arrivals.bring('PERSON', [{ who: person, ...board.placeFor(1) }]);
      this.tools.choose(token);
    } else {
      this.table.say('Pon antes un mapa en la mesa.');
    }
  }

  /** All the enemies of an encounter, each one in its place or where there is room. */
  protected async ambush({ encounter, hidden, fight, isItsMap }: Ambush): Promise<void> {
    const board = untracked(this.board);
    if (!board || !this.table.map()) {
      this.table.say('Pon antes un mapa en la mesa.');
      return;
    }
    const all = encounter.enemies.flatMap(eachOf);
    const newcomers: (Newcomer & { size: number })[] = all.flatMap(({ who, size, spot }) =>
      isItsMap && spot ? [{ who, size, ...spot }] : [],
    );
    // The ones without a place look for one among the others. The big ones first, because the rest fit anywhere.
    for (const { who, size } of all
      .filter(({ spot }) => !isItsMap || !spot)
      .sort((one, other) => other.size - one.size)) {
      newcomers.push({ who, size, ...board.placeFor(size, undefined, newcomers) });
    }
    this.tools.close();
    const options = { hidden, encounter: encounter.page };
    const tokens = await this.arrivals.bring('ENEMY', newcomers, options);
    if (fight && tokens.length) {
      const standing = [...this.table.tokens().values()].filter(
        ({ id, creature }) => !tokens.includes(id) && !creature.fallen,
      );
      const others = this.combat.on() ? [] : standing.map(({ id }) => id);
      await this.combat.join([...others, ...tokens]);
      this.tools.openMargin('sheet');
    }
  }

  protected showOnTheTable(): void {
    this.maps
      .show(this.table.map()?.id)
      .catch((problem: unknown) => this.table.say(explain(problem)));
  }

  /** In there, the turn can pass and the margin can go away. Everything else is for reading. */
  private pressInTheMargin(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (key === 'g' && this.tools.margin()) {
      event.preventDefault();
      this.tools.closeMargin();
      this.board()?.focus();
    } else if (key === 't' && this.combat.on() && this.combat.canPass()) {
      event.preventDefault();
      void this.combat.next();
    }
  }

  /** The letters only mean something on the map and on the tools, and never while somebody writes. */
  protected press(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || target.closest('input, textarea, select, dialog')) {
      return;
    }
    if (target.closest('app-margin')) {
      this.pressInTheMargin(event);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        void (key === 'y' || event.shiftKey ? this.table.redo() : this.table.undo());
      }
      return;
    }
    if (event.altKey || !target.closest('app-board, app-toolbar, app-frieze')) {
      return;
    }
    if (event.key.toLowerCase() === 't' && this.combat.on() && this.combat.canPass()) {
      event.preventDefault();
      void this.combat.next();
      return;
    }
    // The others are for the token that is chosen, which may not be the one of the arch.
    if (target.closest('app-frieze')) {
      return;
    }
    if (event.key.toLowerCase() === 'g') {
      event.preventDefault();
      this.tools.toggleMargin();
      return;
    }
    const key = event.key.toUpperCase();
    const tool = TOOLS.find((each) => each.key === key)?.tool;
    if (tool || (key === FOG_KEY && this.table.dm())) {
      event.preventDefault();
      this.tools.use(tool ?? 'fog');
    } else if (this.board()?.press(event)) {
      event.preventDefault();
    } else if (event.key === 'Escape') {
      this.tools.close();
    }
  }
}
