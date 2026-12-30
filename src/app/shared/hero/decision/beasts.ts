import { Component, input, output } from '@angular/core';
import { DecisionView } from '../../../core/api/models';
import { BeastList } from '../beast-list';
import { toggled } from './chips';

/** Which animals somebody knows how to turn into. */
@Component({
  selector: 'app-beasts',
  imports: [BeastList],
  template: `
    <app-beast-list
      [isToChoose]="true"
      [picked]="decision().picked"
      [upTo]="decision().upTo ?? 1"
      (chosen)="changed.emit(toggled(decision().picked, $event.id, decision().amount))"
    />
  `,
})
export class Beasts {
  readonly decision = input.required<DecisionView>();
  readonly changed = output<string[]>();
  protected readonly toggled = toggled;
}
