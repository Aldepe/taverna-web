import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, input, signal, viewChild } from '@angular/core';
import { heightOf, Moment, momentAt, PLOT, readDay } from './day';
import { PulseResponse } from '../../../core/api/models';

/** How the last day has gone. Below, how many people there were, because it explains nearly everything. */
@Component({
  selector: 'app-day-chart',
  imports: [DatePipe, DecimalPipe],
  templateUrl: './day-chart.html',
  styleUrl: './day-chart.scss',
})
export class DayChart {
  readonly pulses = input.required<readonly PulseResponse[]>();
  readonly now = input(new Date());

  protected readonly plot = PLOT;
  protected readonly day = computed(() => readDay(this.pulses(), this.now()));
  protected readonly last = computed(() =>
    this.day()
      .moments.filter(({ most }) => most !== undefined)
      .at(-1),
  );
  protected readonly failed = computed(() =>
    this.day().moments.filter(({ failures }) => failures > 0),
  );
  protected readonly under = signal<Moment | undefined>(undefined);
  private readonly drawing = viewChild.required<ElementRef<SVGSVGElement>>('drawing');

  protected heightOf(milliseconds: number): number {
    return heightOf(milliseconds, this.day());
  }

  protected look(event: PointerEvent): void {
    const box = this.drawing().nativeElement.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * PLOT.width;
    this.under.set(momentAt(this.day().moments, x));
  }

  /** With the arrows, one moment after the other. */
  protected step(by: number, event: Event): void {
    event.preventDefault();
    const { moments } = this.day();
    const from = this.under() ? moments.indexOf(this.under()!) : moments.length;
    this.under.set(moments[Math.max(0, Math.min(moments.length - 1, from + by))]);
  }
}
