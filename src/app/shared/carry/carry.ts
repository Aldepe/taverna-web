import { DestroyRef, Directive, inject, input, output } from '@angular/core';
import { Carrying, Medallion, Spot } from './carrying';

/** How far it has to go to be carried and not only touched, in pixels. */
const OUT = 8;
/** It leans towards where it goes, up to this many degrees. */
const MOST_TILT = 20;

/**
 * Something that can be taken from a list and left in another place. A tap is not that, and the click that comes after
 * letting go is not a tap either.
 */
@Directive({
  selector: '[appCarry]',
  host: {
    '(pointerdown)': 'grab($event)',
    '(click)': 'tap()',
    '(dragstart)': '$event.preventDefault()',
  },
})
export class Carry {
  readonly appCarry = input.required<Medallion>();
  /** With false, it stays where it is. */
  readonly loose = input(true);
  readonly tapped = output();
  readonly letGo = output<Spot>();

  private readonly carrying = inject(Carrying);
  private stop?: AbortController;
  private justLetGo = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.end());
  }

  protected tap(): void {
    if (!this.justLetGo) {
      this.tapped.emit();
    }
    this.justLetGo = false;
  }

  protected grab(event: PointerEvent): void {
    this.justLetGo = false;
    if (event.button || !this.loose()) {
      return;
    }
    const it = event.currentTarget as HTMLElement;
    // A quick hand is out of it before the first step arrives.
    it.setPointerCapture(event.pointerId);
    const { signal } = (this.stop = new AbortController());
    let last = event.clientX;
    const move = ({ clientX: x, clientY: y }: PointerEvent) => {
      const before = this.carrying.now();
      if (before || Math.hypot(x - event.clientX, y - event.clientY) > OUT) {
        const lean = Math.max(-MOST_TILT, Math.min(MOST_TILT, (x - last) * 1.6));
        const tilt = (before?.tilt ?? 0) * 0.8 + lean * 0.2;
        this.carrying.now.set({ what: this.appCarry(), at: { x, y }, tilt });
      }
      last = x;
    };
    const drop = () => {
      const now = this.carrying.now();
      this.end();
      if (now) {
        this.justLetGo = true;
        setTimeout(() => (this.justLetGo = false));
        this.letGo.emit(now.at);
      }
    };
    it.addEventListener('pointermove', move, { signal });
    it.addEventListener('pointerup', drop, { signal });
    it.addEventListener('pointercancel', () => this.end(), { signal });
    addEventListener('keydown', ({ key }) => key === 'Escape' && this.end(), { signal });
  }

  private end(): void {
    if (this.stop) {
      this.stop.abort();
      this.stop = undefined;
      this.carrying.now.set(undefined);
    }
  }
}
