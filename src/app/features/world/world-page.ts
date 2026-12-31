import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Atlas, WorldMap } from '../../core/atlas/atlas';
import { Following } from '../../core/dice/following';
import { Rolling } from '../../core/dice/rolling';
import { Rolls } from '../../core/dice/rolls';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { ThemeSwitch } from '../../core/layout/theme-switch';
import { Hearth } from '../../core/live/hearth';
import { Live } from '../../core/live/live';
import { explain } from '../../core/problems/problems';
import { CampaignInfo } from '../../core/story/campaign-info';
import { Story } from '../../core/story/story';
import { Things } from '../../core/story/things';
import { Ties } from '../../core/story/ties';
import { Icon } from '../../shared/codex/icon';
import { Asked } from '../../shared/dice/asked';
import { ByHand } from '../../shared/dice/by-hand';
import { DiceOverlay } from '../../shared/dice/dice-overlay';
import { SAY, Trying } from '../../shared/hero/trying';
import { Menu } from '../../shared/menu';
import { toolOf, WorldTools } from './around/world-tools';
import { WorldBoard } from './board/world-board';
import { LandsPanel } from './panels/lands-panel';
import { MapForm } from './panels/map-form';
import { NewWorldMap } from './panels/new-world-map';
import { PinForm } from './panels/pin-form';
import { PlaceSheet } from './panels/place-sheet';
import { PlacesList } from './panels/places-list';
import { RoadCard } from './panels/road-card';
import { Slip } from './panels/slip';
import { World } from './world';

/** Where a letter is a letter, and not a tool. */
const WRITTEN = 'select, textarea, input:not([type="radio"], [type="checkbox"], [type="range"])';

/** Where the places of a campaign are. It is apart from the table: here nobody fights. */
@Component({
  selector: 'app-world-page',
  imports: [
    Hearth,
    ...[RouterLink, Icon, Menu, ThemeSwitch, Asked, ByHand, DiceOverlay],
    ...[WorldBoard, WorldTools, PlacesList, PlaceSheet, Slip],
    ...[PinForm, RoadCard, LandsPanel, MapForm, NewWorldMap],
  ],
  templateUrl: './world-page.html',
  styleUrl: './world-page.scss',
  providers: [
    ...[Live, Story, Atlas, Ties, Things, World, CampaignInfo],
    ...[Characters, Heroes, Rolls, Rolling, Following, Trying],
    {
      provide: SAY,
      useFactory:
        (world = inject(World)) =>
        (text: string) =>
          world.say(text),
    },
  ],
  host: {
    '[class.tilted]': 'world.tilted()',
    '[class.open]': '!!world.spot()',
    '[class.dm]': 'world.dm()',
    '(document:keydown)': 'press($event)',
  },
})
export class WorldPage {
  /** From the address: which map, and which place of it. */
  readonly mapa = input<string>();
  readonly lugar = input<string>();

  protected readonly world = inject(World);
  protected readonly story = inject(Story);
  protected readonly atlas = inject(Atlas);
  protected readonly campaign = inject(CampaignInfo);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly live = inject(Live);

  protected readonly explain = explain;
  protected readonly status = this.live.status;

  /** The maps that this one is inside of, from the biggest one. */
  protected readonly above = computed<readonly WorldMap[]>(() => {
    const above: WorldMap[] = [];
    let here = this.world.map();
    while (here?.place && above.length < 6) {
      const [bigger] = this.atlas.where(here.place);
      if (!bigger || bigger.id === here.id || above.includes(bigger)) {
        break;
      }
      above.unshift(bigger);
      here = bigger;
    }
    return above;
  });
  protected readonly others = computed(() => {
    const here = new Set([this.world.map(), ...this.above()]);
    return this.atlas.maps().filter((map) => !here.has(map));
  });

  constructor() {
    inject(Live).hasAMap.set(true);
    // Everybody has to be listening before going in, because what is said meanwhile is not said again.
    inject(Ties);
    inject(Heroes);
    this.live.enter(this.story.campaign);
    const title = inject(Title);
    effect(() => title.setTitle(`${this.world.map()?.name ?? 'El mapa'} · Taverna`));
    effect(() => {
      const [map, place] = [this.mapa(), this.lugar()];
      untracked(() => {
        this.world.wanted.set(map);
        this.world.open.set(place);
      });
    });
    effect(() => {
      // So that going back from the page of a place comes back here.
      const [mapa, lugar] = [this.world.wanted(), this.world.open()];
      const { queryParamMap: now } = this.route.snapshot;
      if ((now.get('mapa') ?? undefined) !== mapa || (now.get('lugar') ?? undefined) !== lugar) {
        void this.router.navigate([], {
          ...{ relativeTo: this.route, queryParams: { mapa, lugar }, replaceUrl: true },
        });
      }
    });
  }

  protected go(map?: string): void {
    this.world.use('look');
    this.world.close();
    this.world.open.set(undefined);
    this.world.wanted.set(map);
  }

  protected arrive(map: string): void {
    this.go(map);
    this.world.say('Ya está. De momento solo lo ves tú.');
  }

  protected press(event: KeyboardEvent): void {
    const { world } = this;
    const { target, key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (key === 'Escape') {
      if (world.placing() || world.panel()) {
        world.close();
      } else if (world.tool() !== 'look') {
        world.use('look');
      } else {
        world.open.set(undefined);
      }
      return;
    }
    const isWriting = target instanceof HTMLElement && target.matches(WRITTEN);
    const tool = world.dm() && !isWriting ? toolOf(key) : undefined;
    if (tool) {
      world.use(tool);
    }
  }
}
