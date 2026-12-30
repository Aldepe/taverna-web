import { Component, computed, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CONDITIONS } from '../../../shared/health/conditions';
import { healthOf, partOf } from '../../../shared/health/health';
import { Life } from '../../../shared/health/life';
import { familyOf } from '../../../shared/codex/pick';
import { Portrait } from '../../../shared/codex/portrait';
import { Seal } from '../../../shared/health/seal';
import { Table } from '../table';
import { Fighter, Share } from './combat';
import { HEALED, LANDED, move, SPLASH, STRUCK } from './moves';
import { MovesWith } from './moves-with';

/** The letters that fit in one line of an arch. */
const SHORT = 11;

/** The place of somebody in the frieze: who they are, how they are and when they play. */
@Component({
  selector: 'app-arch',
  imports: [Portrait, Life, Seal, MovesWith],
  template: `
    <svg class="stone" viewBox="0 0 80 116" preserveAspectRatio="none" aria-hidden="true">
      <path d="M3 114V42Q3 13 40 3Q77 13 77 42V114Z" />
    </svg>
    @if (of().playing) {
      <i class="rays"></i>
    }
    <button
      type="button"
      [tabindex]="reachable() ? 0 : -1"
      [attr.aria-expanded]="opens() && !choosing() ? open() : null"
      [attr.aria-pressed]="choosing() ? pressed() : null"
      (click)="picked.emit()"
    >
      <span #face class="face" aria-hidden="true">
        <app-portrait [of]="creature()" />
        <svg class="cross" viewBox="0 0 100 100" aria-hidden="true">
          <path d="M14 20Q50 44 88 84" />
          <path d="M86 16Q52 52 12 82" />
        </svg>
        <i #blot class="blot"></i>
        @if (share(); as it) {
          <span class="share">{{ it === 'half' ? '½' : '✓' }}</span>
        }
      </span>
      <b class="name">
        <span>{{ family() }}</span>
        {{ number() }}
      </b>
      <span class="spoken">{{ inWords() }}</span>
      @if (part() !== undefined) {
        <app-life [part]="part()!" />
      }
      <span class="points" aria-hidden="true">
        @if (numbers(); as it) {
          {{ it.current }}<small>/{{ it.max }}</small>
          @if (it.temporary) {
            <em>+{{ it.temporary }}</em>
          }
        } @else if (creature().health?.type !== 'BAR') {
          <span class="word">{{ health() }}</span>
        }
      </span>
    </button>
    <span class="initiative" aria-hidden="true" [appMovesWith]="of().initiative" [how]="landed">{{
      of().initiative ?? '?'
    }}</span>
    <span class="seals" aria-hidden="true">
      @for (state of creature().states; track state.condition) {
        <app-seal
          [of]="state.condition"
          [level]="state.level"
          [title]="names[state.condition].name"
        />
      }
    </span>
  `,
  styleUrl: './arch.scss',
  host: {
    '[class.playing]': 'of().playing',
    '[class.done]': 'of().done',
    '[class.fallen]': 'creature().fallen',
    '[class.secret]': 'of().token.hidden',
    '[class.foe]': '!creature().owner',
    '[class.open]': 'open()',
    '[class.long]': 'isLong()',
  },
})
export class Arch {
  private readonly table = inject(Table);
  readonly of = input.required<Fighter>();
  /** Whether pressing it opens the quick sheet, and whether it is open. */
  readonly opens = input(false);
  readonly open = input(false);
  /** Only one of them is reached with the tabulator, so that nobody has to go through all of them. */
  readonly reachable = input(true);
  /** While somebody chooses who gets a blow. */
  readonly choosing = input(false);
  readonly share = input<Share>();
  readonly picked = output();

  private readonly face = viewChild.required<ElementRef<HTMLElement>>('face');
  private readonly blot = viewChild.required<ElementRef<HTMLElement>>('blot');
  protected readonly names = CONDITIONS;
  protected readonly landed = LANDED;
  protected readonly creature = computed(() => this.of().token.creature);
  /** The number at the end is what tells one goblin from another, so it is never cut. */
  protected readonly family = computed(() => familyOf(this.creature().name));
  protected readonly number = computed(() => this.creature().name.slice(this.family().length));
  /** With one word there is nowhere to break it. */
  protected readonly isLong = computed(
    () => this.creature().name.length > SHORT && this.family().includes(' '),
  );
  protected readonly part = computed(() => partOf(this.creature()));
  protected readonly health = computed(() => healthOf(this.creature()));
  protected readonly numbers = computed(() => {
    const { health } = this.creature();
    return health?.type === 'NUMBERS' ? health : undefined;
  });
  protected readonly pressed = computed(() =>
    this.share() === 'half' ? 'mixed' : String(!!this.share()),
  );

  constructor() {
    this.table.news.pipe(takeUntilDestroyed()).subscribe((news) => {
      if (news.type === 'TOKEN' && news.blow && news.token.id === this.of().token.id) {
        const hurt = news.blow.kind === 'HURT';
        move(this.face(), hurt ? STRUCK : HEALED);
        if (hurt) {
          move(this.blot(), SPLASH);
        }
      }
    });
  }

  /** The name is already there, for everybody. */
  protected inWords(): string {
    const { token, initiative, playing } = this.of();
    const { states } = token.creature;
    return [
      '',
      playing && 'le toca',
      initiative === undefined ? 'sin iniciativa todavía' : `iniciativa ${initiative}`,
      this.health(),
      ...states.map(({ condition }) => CONDITIONS[condition].name),
      token.hidden && 'oculta',
    ]
      .filter((each) => each !== undefined && each !== false)
      .join(', ');
  }
}
