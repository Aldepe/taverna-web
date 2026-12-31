import { Component, computed, effect, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PageKind } from '../../../core/api/models';
import { Thing, Things } from '../../../core/story/things';
import { Ties } from '../../../core/story/ties';
import { Icon } from '../../../shared/codex/icon';
import { Portrait } from '../../../shared/codex/portrait';
import { address } from '../../../shared/images/address';
import { Emblem } from '../../../shared/story/emblem';
import { MARKS } from '../../../shared/world/marks';
import { Marked } from '../../../shared/writing/marked';
import { World } from '../world';

/** Something of the campaign that has to do with this place, and how. */
interface Here extends Thing {
  words: string;
}

interface Group {
  name: string;
  faces: boolean;
  things: readonly Here[];
}

const GROUPS: readonly { name: string; kinds: readonly (PageKind | 'CHARACTER')[] }[] = [
  { name: 'Quién está aquí', kinds: ['PERSON', 'CHARACTER', 'CREATURE'] },
  { name: 'Facciones', kinds: ['FACTION'] },
  { name: 'Misiones', kinds: ['QUEST'] },
  { name: 'Escenas', kinds: ['SCENE', 'CHAPTER', 'ACT', 'ENCOUNTER', 'SESSION'] },
  { name: 'Dentro', kinds: ['PLACE'] },
  { name: 'Además', kinds: ['ITEM', 'DOCUMENT', 'LORE'] },
];
const MOST = 8;

/** What is known of the place that is open: it unrolls next to it, like a parchment. */
@Component({
  selector: 'app-place-sheet',
  imports: [RouterLink, Emblem, Icon, Marked, Portrait],
  templateUrl: './place-sheet.html',
  styleUrl: './place-sheet.scss',
})
export class PlaceSheet {
  protected readonly world = inject(World);
  private readonly ties = inject(Ties);
  private readonly things = inject(Things);
  private readonly router = inject(Router);

  protected readonly address = address;
  protected readonly names = MARKS;
  protected readonly spot = this.world.spot;
  protected readonly parent = computed(() =>
    this.world.story.known().get(this.spot()?.cover.parent ?? ''),
  );
  /** The first thing that is written in its page. For the DM too, it is something that can be read aloud. */
  protected readonly text = computed(() => {
    const pieces = this.world.story.page(this.world.open() ?? '')?.page.pieces ?? [];
    return pieces.find(({ kind, text }) => kind === 'TEXT' && text)?.text;
  });
  protected readonly inner = computed(() => this.world.atlas.mapOf(this.world.open() ?? ''));
  protected readonly isHere = computed(
    () => !!this.world.open() && this.world.map()?.banner?.place === this.world.open(),
  );
  protected readonly journey = computed(() => {
    const trip = this.world.trip();
    return trip && this.world.measure(trip);
  });
  protected readonly why = computed(() => {
    const { cover, pin } = this.spot()!;
    const { everybody, players } = cover.backstage!.readers;
    const isKnown = everybody || players.length;
    const { explored } = this.world.map()!;
    return !isKnown
      ? 'Los jugadores no conocen este lugar.'
      : explored && !explored.has(pin.x, pin.y)
        ? 'Para los jugadores está bajo la niebla.'
        : '';
  });

  protected readonly groups = computed<readonly Group[]>(() => {
    const id = this.world.open();
    if (!id) {
      return [];
    }
    const here = new Map<string, Here>();
    const add = (other: string, words: string) => {
      const thing = this.things.of(other);
      if (thing && other !== id && !here.get(other)?.words) {
        here.set(other, { ...thing, words });
      }
    };
    this.world.story
      .covers()
      .filter(({ parent }) => parent === id)
      .forEach((inside) => add(inside.id, ''));
    // Elvira "vive en" this place, which is how somebody would say it here.
    this.ties.of(id).forEach(({ other, theirs }) => add(other, theirs));
    this.ties.mentionsOf(id).forEach((other) => add(other, ''));
    here.delete(this.spot()?.cover.parent ?? '');
    return GROUPS.map(({ name, kinds }) => ({
      ...{ name, faces: kinds.includes('PERSON') },
      things: [...here.values()].filter(({ kind }) => kinds.includes(kind)).slice(0, MOST),
    })).filter(({ things }) => things.length);
  });

  constructor() {
    effect(() => this.world.story.bring(this.world.open()));
    effect(() => {
      if (this.world.open()) {
        this.ties.freshen();
      }
    });
  }

  protected lead(): void {
    void this.world.try(this.world.lead(this.world.open()!));
  }

  protected enter(map: string): void {
    this.world.open.set(undefined);
    this.world.wanted.set(map);
  }

  /** The battle map of this place is the one that everybody sees from now on. */
  protected async play(map: string): Promise<void> {
    const { campaign } = this.world.atlas;
    if (await this.world.try(this.world.atlas.putOnTheTable(map))) {
      await this.router.navigate(['/campanas', campaign, 'mesa']);
    }
  }
}
