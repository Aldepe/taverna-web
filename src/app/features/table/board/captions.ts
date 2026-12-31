import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BlowKind } from '../../../core/api/models';
import { Combat } from '../combat/combat';
import { healthOf } from '../../../shared/health/health';
import { Place } from '../../../shared/geometry/grid';
import { Margins } from '../../../shared/scene/eye';
import { Stage } from '../scene/stage';
import { Table } from '../table';
import { colourOf, ringOf } from '../token-look';
import { Tools } from '../tools';
import { Measured } from './actions';

/** A name over the map, for as long as somebody is interested in it, or the points that somebody has just lost. */
interface Tag {
  key: string | number;
  name: string;
  colour?: string;
  /** Who has it in the hand. */
  by?: string;
  /** What is known of its health, or how much of a blow it gets. */
  health?: string;
  points?: BlowKind;
  /** It goes with a token, or it stays in a place. */
  token?: string;
  place?: Place;
}

/** What is free for the map, inside of what is seen. */
export interface Room {
  width: number;
  height: number;
  margins: Margins;
}

/** How long it is said who has pointed, in milliseconds. */
const POINTED = 2_100;
/** How long the points that somebody has lost or got back go up. */
const FLOATING = 1_500;

const SHARES = { whole: 'todo el daño', half: 'la mitad' };

/** What is written over the map: the names, who points, the ruler and the points of each blow. */
@Component({
  selector: 'app-captions',
  templateUrl: './captions.html',
  styleUrl: './captions.scss',
  host: { 'aria-hidden': 'true' },
})
export class Captions {
  private readonly table = inject(Table);
  private readonly combat = inject(Combat);
  private readonly tools = inject(Tools);
  readonly stage = input<Stage>();
  readonly room = input.required<() => Room>();
  /** The token that is under the mouse. */
  readonly hovered = input<string>();
  readonly measured = input<Measured>();

  private readonly labels = viewChildren<ElementRef<HTMLElement>>('label');
  private readonly ruler = viewChild<ElementRef<HTMLElement>>('ruler');
  /** The ones that are only there for a moment. */
  private readonly passing = signal<readonly Tag[]>([]);
  private passed = 0;

  protected readonly tags = computed<readonly Tag[]>(() => {
    const [hands, targets] = [this.table.hands(), this.combat.targets()];
    const chosen = targets?.keys() ?? [this.tools.chosen()?.id];
    const shown = new Set([...hands.keys(), ...chosen, this.hovered()]);
    // Whoever carries one knows which one it is, and the ruler goes there.
    shown.delete(this.table.mine()?.token);
    const names = [...this.table.tokens().values()]
      .filter(({ id }) => shown.has(id))
      .map((token): Tag => {
        const { id, creature } = token;
        const by = hands.get(id)?.by;
        const share = targets?.get(id);
        return {
          ...{ key: id, token: id, name: creature.name, colour: ringOf(token) },
          by: by && by !== this.table.me() ? this.table.nameOf(by) : undefined,
          health: share ? SHARES[share] : healthOf(creature),
        };
      });
    return [...names, ...this.passing()];
  });

  constructor() {
    afterRenderEffect(() => {
      this.tags();
      this.measured();
      untracked(() => this.follow());
    });
    this.table.news.pipe(takeUntilDestroyed()).subscribe((news) => {
      if (news.type === 'POINTED' && news.by !== this.table.me()) {
        const { by, x, y } = news;
        const tag = { name: this.table.nameOf(by), colour: colourOf(by), place: { x, y } };
        this.showFor(POINTED, tag);
      } else if (news.type === 'TOKEN' && news.blow?.amount !== undefined) {
        // The amount is only there for whoever sees the numbers of their health.
        const { kind, amount } = news.blow;
        const name = `${kind === 'HURT' ? '−' : '+'}${amount}`;
        this.showFor(FLOATING, { name, token: news.token.id, points: kind });
      }
    });
  }

  /** They go with what they are about, so they move each time that something is drawn. */
  follow(): void {
    const stage = this.stage();
    if (!stage) {
      return;
    }
    const tags = this.tags();
    this.labels().forEach(({ nativeElement }, i) => {
      const at = tags[i] && this.over(stage, tags[i]);
      nativeElement.hidden = !at;
      if (at) {
        nativeElement.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
      }
    });
    const [ruler, measured] = [this.ruler()?.nativeElement, this.measured()];
    if (ruler && measured) {
      const { x, y } = stage.eye.over(measured.at);
      ruler.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 26px))`;
    }
  }

  /** Where a name goes, on the screen. */
  private over(stage: Stage, { token, place }: Tag): Place | undefined {
    if (place) {
      // If somebody points out of what is seen, at least one knows to which side.
      const { width, height, margins } = this.room()();
      const { left, right, top, bottom } = margins;
      const { x, y } = stage.eye.over(place);
      return {
        x: Math.min(width - right - 40, Math.max(left + 40, x)),
        y: Math.min(height - bottom - 8, Math.max(top + 40, y - stage.eye.scaleAt(place) - 6)),
      };
    }
    const at = stage.placeOf(token!);
    return at && { x: at.x, y: at.y - ((1 - stage.amountStanding) * at.size) / 2 - 8 };
  }

  private showFor(milliseconds: number, what: Omit<Tag, 'key'>): void {
    const tag = { ...what, key: ++this.passed };
    this.passing.update((all) => [...all, tag]);
    setTimeout(
      () => this.passing.update((all) => all.filter((each) => each !== tag)),
      milliseconds,
    );
  }
}
