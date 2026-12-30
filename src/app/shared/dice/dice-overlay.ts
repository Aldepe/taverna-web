import {
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Portion, RollView } from '../../core/api/models';
import { Rolls } from '../../core/dice/rolls';
import { detailOf, isAHit, isAProposal, outcomeOf, purposeOf } from '../../core/dice/telling';
import { Session } from '../../core/session/session';
import { Story } from '../../core/story/story';
import { Icon } from '../codex/icon';
import { Trying } from '../hero/trying';
import { ENAMELS } from '../medal/enamels';
import { asDice } from './solids';
import type { DiceStage } from './stage';

/** How long a result is there to be read, in milliseconds. If somebody else is waiting, it goes sooner. */
const TO_READ = 5_000;
const IN_A_HURRY = 1_300;
/** Nobody can read more than these at once, and the total is written anyway. */
const MOST_DICE = 12;
const [BIG, SMALL] = [34, 25];
const NARROW = 700;

const wait = (time: number) => new Promise<void>((done) => setTimeout(done, time));

/**
 * The dice that anybody rolls, over whatever is on the screen of everybody. The server has already decided what comes
 * out, and they roll until they show it. Without a graphics card, or for whoever does not want movement, only the
 * result arrives.
 */
@Component({
  selector: 'app-dice-overlay',
  imports: [Icon],
  template: `
    <canvas #canvas [class.shown]="hasDice()" aria-hidden="true"></canvas>
    @if (told(); as roll) {
      <div
        class="told"
        [class.bad]="roll.aim?.outcome === 'MISS' || roll.aim?.outcome === 'FUMBLE'"
      >
        <p class="ribbon">
          <span>
            <b>{{ roll.name || 'Alguien' }}</b>
            {{ purposeOf(roll) }}
          </span>
          <strong [class]="tone(roll)">{{ roll.covered ? '?' : roll.total }}</strong>
          <span>{{ detailOf(roll) }}</span>
        </p>
        @if (outcomeOf(roll) || canAsk(roll)) {
          <p class="then">
            <span>{{ outcomeOf(roll) }}</span>
            @if (isMine(roll) && isAHit(roll)) {
              <button type="button" class="small" (click)="follow(roll)">Tirar el daño</button>
            }
            @if (story.dm() && isAProposal(roll)) {
              @if (canAsk(roll)) {
                <button type="button" class="small" (click)="ask(roll)">Pedir salvaciones</button>
              } @else {
                <button type="button" class="small" (click)="settle(roll, 'ALL')">Todo</button>
                <button type="button" class="small" (click)="settle(roll, 'HALF')">Mitad</button>
                <button type="button" class="small" (click)="settle(roll, 'NOTHING')">Nada</button>
              }
            } @else if (canAsk(roll)) {
              <button type="button" class="small" (click)="ask(roll)">Pedir salvaciones</button>
            }
          </p>
        }
        <button type="button" class="close" aria-label="Quitar" (click)="leave()">
          <app-icon name="close" />
        </button>
      </div>
    }
    <p class="spoken" role="status">{{ spoken() }}</p>
  `,
  styles: `
    :host {
      position: absolute;
      z-index: 6;
      inset: 0;
      display: block;
      width: auto;
      height: auto;
      margin: 0;
      padding: 0;
      overflow: hidden;
      border: 0;
      color: inherit;
      background: none;
      pointer-events: none;
    }

    // Over a dialog, which is over everything else.
    :host(:popover-open) {
      position: fixed;
      inset: 0;
    }

    canvas {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      transition: opacity 0.35s;

      &.shown {
        opacity: 1;
        transition: none;
      }
    }

    .told {
      position: absolute;
      right: 0;
      bottom: clamp(0.8rem, 9%, 6rem);
      left: 0;
      display: grid;
      justify-items: center;
      width: fit-content;
      max-width: calc(100% - 1rem);
      margin: 0 auto;
      pointer-events: auto;
      animation: unroll 0.45s cubic-bezier(0.2, 0.9, 0.3, 1);
    }

    .ribbon {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 0.8rem;
      width: min(38rem, 100%);
      min-height: 3.4rem;
      padding: 0.2rem clamp(1.3rem, 5vw, 2.3rem);
      color: #fff8e2;
      background: linear-gradient(#b9291f, #8f1d15);
      clip-path: polygon(0 0, 100% 0, calc(100% - 1rem) 50%, 100% 100%, 0 100%, 1rem 50%);
      font-size: 1.12rem;
      font-weight: 600;
      line-height: 1.12;
      text-align: center;
      text-shadow: 0 1px 2px #4a0c08;
      font-variant-numeric: lining-nums;

      b {
        display: block;
        font-weight: 500;
      }
    }

    .bad .ribbon {
      background: linear-gradient(#5d5a66, #3c3a44);
      text-shadow: 0 1px 2px #000;
    }

    // It is bigger than the ribbon, so it cannot be cut with it.
    strong {
      display: grid;
      place-items: center;
      min-width: 3.3rem;
      height: 3.3rem;
      padding: 0 0.6rem;
      border: 3px solid #e3b448;
      border-radius: 99px;
      background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 50%), #1e3f90;
      font: 800 1.9rem/1 var(--title-font);

      &.best {
        color: #3a2606;
        background: radial-gradient(circle at 36% 26%, #fff, #fff0 50%), #e3b448;
        text-shadow: none;
      }

      &.worst {
        background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 50%), #26222c;
      }

      &.heal {
        background: radial-gradient(circle at 36% 26%, #ffffff44, #fff0 50%), #24602f;
      }
    }

    .then {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 0.4rem 0.9rem;
      margin-top: 0.4rem;
      padding: 0.35rem 1.1rem;
      border: 2px solid #1f1a14;
      color: #1f1a14;
      background: #fffdf5;
      box-shadow:
        inset 0 0 0 2.5px #fffdf5,
        inset 0 0 0 4px #d9a634,
        0 6px 16px #0008;
      font-size: 1.15rem;
      font-weight: 650;

      button {
        border-width: 2.5px;
      }
    }

    .close {
      position: absolute;
      top: -0.6rem;
      right: 0.4rem;
      width: 1.8rem;
      min-height: 1.8rem;
      padding: 0.3rem;
      border-width: 2px;
      border-radius: 50%;
      background: #1e3f90;

      &::after {
        display: none;
      }

      app-icon {
        width: 100%;
      }
    }

    @keyframes unroll {
      from {
        opacity: 0;
        clip-path: inset(0 50%);
      }

      to {
        clip-path: inset(-1rem 0);
      }
    }
  `,
  host: { popover: 'manual', role: 'region', 'aria-label': 'La última tirada' },
})
export class DiceOverlay {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly rolls = inject(Rolls);
  private readonly me = inject(Session).account;
  private readonly trying = inject(Trying);
  protected readonly story = inject(Story);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  /** Whoever has hit wants to know how much it hurts. */
  readonly followed = output<RollView>();
  /** The DM wants to know who resists it. */
  readonly asked = output<RollView>();

  protected readonly detailOf = detailOf;
  protected readonly outcomeOf = outcomeOf;
  protected readonly purposeOf = purposeOf;
  protected readonly isAHit = isAHit;
  protected readonly isAProposal = isAProposal;
  protected readonly told = signal<RollView | undefined>(undefined);
  protected readonly hasDice = signal(false);
  protected readonly spoken = signal('');

  private readonly waiting: RollView[] = [];
  private isBusy = false;
  private stage?: DiceStage | null;
  private leaving?: () => void;
  private closed = false;

  constructor() {
    this.rolls.news.pipe(takeUntilDestroyed()).subscribe((roll) => {
      this.rolls.hide(roll.id);
      this.waiting.push(roll);
      // Whoever is being read does not make the others wait.
      this.leaving?.();
      void this.next();
    });
    inject(DestroyRef).onDestroy(() => {
      this.closed = true;
      this.stage?.dispose();
      this.waiting.forEach(({ id }) => this.rolls.reveal(id));
    });
  }

  private async next(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    for (let roll = this.waiting.shift(); roll && !this.closed; roll = this.waiting.shift()) {
      this.told.set(undefined);
      this.rise();
      await this.play(roll);
      this.rolls.reveal(roll.id);
      this.told.set(roll);
      this.spoken.set(this.wordsOf(roll));
      await this.read(roll);
    }
    this.isBusy = false;
  }

  /**
   * Whatever has been opened last is on top, so it has to be opened again. In an old browser they roll behind the dialog.
   */
  private rise(): void {
    if ('togglePopover' in this.host) {
      this.host.togglePopover(false);
      this.host.togglePopover(!!document.querySelector('dialog[open]'));
    }
  }

  private async play(roll: RollView): Promise<void> {
    const dice = asDice((roll.pieces ?? []).flatMap((piece) => piece.dice)).slice(0, MOST_DICE);
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!dice.length || isStill || document.hidden || roll.byHand) {
      return;
    }
    const stage = await this.open();
    if (stage && !this.closed) {
      this.hasDice.set(true);
      await stage.roll(dice, ENAMELS[roll.enamel]);
    }
  }

  /** It is a big file, so it only comes with the first roll. */
  private async open(): Promise<DiceStage | null> {
    if (this.stage === undefined) {
      try {
        const [{ DiceStage: Stage }] = await Promise.all([
          import('./stage'),
          document.fonts?.load('800 40px "Texturina Variable"'),
        ]);
        const { nativeElement } = this.canvas();
        this.stage = new Stage(nativeElement, nativeElement.clientWidth < NARROW ? SMALL : BIG);
      } catch {
        this.stage = null;
      }
    }
    return this.stage;
  }

  /** Something that waits for an answer stays until somebody gives it, or until the next one comes. */
  private async read(roll: RollView): Promise<void> {
    const needsMe =
      (this.isMine(roll) && isAHit(roll)) ||
      (this.story.dm() && (isAProposal(roll) || this.canAsk(roll)));
    const over = new Promise<void>((done) => (this.leaving = done));
    const late = this.waiting.length ? wait(IN_A_HURRY) : needsMe ? over : wait(TO_READ);
    await Promise.race([late, over]);
    this.leaving = undefined;
    // The last ones to arrive have interrupted it, and this one still has to be read.
    if (this.waiting.length) {
      await wait(IN_A_HURRY);
    }
    if (!this.closed) {
      this.hasDice.set(false);
      this.told.set(undefined);
      await wait(this.waiting.length ? 0 : 350);
      if (!this.waiting.length) {
        this.stage?.clear();
      }
    }
  }

  private wordsOf(roll: RollView): string {
    const result = roll.covered ? 'una tirada a ciegas' : `${roll.total}`;
    return [`${roll.name || 'Alguien'}, ${purposeOf(roll)}: ${result}`, outcomeOf(roll)]
      .filter(Boolean)
      .join('. ');
  }

  protected isMine({ by }: RollView): boolean {
    return by === this.me()?.id;
  }

  /** Something that several may have to resist. */
  protected canAsk({ against, kind }: RollView): boolean {
    return this.story.dm() && !!against && kind === 'DAMAGE';
  }

  protected tone({ natural, kind }: RollView): string {
    if (natural === 20) {
      return 'best';
    }
    return natural === 1 ? 'worst' : kind === 'HEALING' ? 'heal' : '';
  }

  protected leave(): void {
    this.leaving?.();
  }

  protected follow(roll: RollView): void {
    this.leave();
    this.followed.emit(roll);
  }

  protected ask(roll: RollView): void {
    this.leave();
    this.asked.emit(roll);
  }

  protected settle(roll: RollView, portion: Portion): void {
    this.leave();
    void this.trying.to(this.rolls.settle(roll.id, portion));
  }
}
