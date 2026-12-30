import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { KINDS } from '../../../core/story/kinds';
import { Story } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';
import { EntrySheet } from '../../../shared/catalogue/entry-sheet';
import { Icon } from '../../../shared/codex/icon';
import { Wax } from '../../../shared/codex/wax';
import { address } from '../../../shared/images/address';
import { Emblem } from '../../../shared/story/emblem';
import { Marked } from '../../../shared/writing/marked';
import { Held, Showing } from './showing';

/** Something in front of whoever is looking: a letter, a picture, a place, a goal that they did not know about... */
@Component({
  selector: 'app-held',
  imports: [Emblem, EntrySheet, Icon, Marked, Wax],
  templateUrl: './held.html',
  styleUrl: './held.scss',
  host: {
    role: 'dialog',
    'aria-label': 'Lo que te enseñan',
    '(click)': 'tap($event)',
    '(document:keydown.escape)': 'put.emit()',
  },
})
export class HeldUp {
  readonly it = input.required<Held>();
  readonly put = output();

  protected readonly story = inject(Story);
  private readonly catalogue = inject(Catalogue);
  private readonly showing = inject(Showing);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly button = viewChild.required<ElementRef<HTMLElement>>('button');
  protected readonly address = address;
  protected readonly theirTitle = titleForThePlayers;

  protected readonly cover = computed(() => this.story.known().get(this.it().page));
  protected readonly kind = computed(() => KINDS[this.cover()?.kind ?? 'LORE']);
  private readonly pieces = computed(() => this.showing.piecesOf(this.it().page));
  protected readonly piece = computed(() => this.pieces().find(({ id }) => id === this.it().piece));
  /** A page has everything that can be read in it, and a part of it only has itself. */
  protected readonly texts = computed(() => {
    const [piece, all] = [this.piece(), this.pieces()];
    const texts = piece ? [piece].filter(({ kind }) => kind !== 'PICTURE') : all;
    return texts.filter(({ kind, text }) => kind === 'PICTURE' || (kind !== 'GOAL' && !!text));
  });
  protected readonly goals = computed(() =>
    this.piece() ? [] : this.pieces().filter(({ kind }) => kind === 'GOAL'),
  );
  /** A picture on its own, or the one of the page. The one of a person or a monster is already in their medal. */
  protected readonly picture = computed(() =>
    this.it().piece
      ? this.piece()?.picture
      : ['PERSON', 'CREATURE'].includes(this.cover()?.kind ?? '')
        ? undefined
        : this.cover()?.picture,
  );
  /** A spell, a thing or a rule, with everything that it says. */
  protected readonly entry = computed(() =>
    this.it().piece ? undefined : this.catalogue.entry(this.cover()?.entry ?? ''),
  );

  constructor() {
    // What is inside may not have come yet.
    effect(() => this.story.bring(this.it().page));
    effect(() => this.catalogue.bring(this.cover()?.entry));
    const before = document.activeElement;
    afterNextRender(() => this.button().nativeElement.focus({ preventScroll: true }));
    inject(DestroyRef).onDestroy(() => {
      if (before instanceof HTMLElement) {
        // What was behind cannot be reached until this has gone.
        setTimeout(() => before.focus({ preventScroll: true }));
      }
    });
  }

  /** Anywhere outside it, as when one leaves a paper on the table. */
  protected tap(event: Event): void {
    if (event.target === this.host) {
      this.put.emit();
    }
  }
}
