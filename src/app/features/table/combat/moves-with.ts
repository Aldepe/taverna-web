import { afterRenderEffect, Directive, ElementRef, inject, input } from '@angular/core';
import { Move, move } from './moves';

/** Moves something each time that what it says is another thing. */
@Directive({ selector: '[appMovesWith]' })
export class MovesWith {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly what = input.required<unknown>({ alias: 'appMovesWith' });
  readonly how = input.required<Move>();

  constructor() {
    afterRenderEffect(() => {
      this.what();
      move(this.host, this.how());
    });
  }
}
