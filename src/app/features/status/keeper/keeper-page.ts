import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { StatusResponse } from '../../../core/api/models';
import { explain } from '../../../core/problems/problems';
import { Trouble, Troubles } from '../../../core/status/troubles';
import { Wax } from '../../../shared/codex/wax';
import { sizeOf } from '../../../shared/size';
import { Care } from './care';
import { CopiesShelf } from './copies-shelf';
import { DayChart } from './day-chart';
import { FailureList } from './failure-list';
import { Log } from './log';
import { PeopleIn } from './people-in';

/** What each thing that needs them says on the first line. */
const WORRIES: Record<Trouble, string> = {
  FAILURES: 'Algo ha fallado',
  NO_COPY: 'Falta una copia',
  LITTLE_DISK: 'Queda poco sitio en el disco',
  NOT_FROM_OUTSIDE: 'No se puede entrar desde Internet',
};

/** The accounts of the day, for whoever has Taverna in their PC. */
@Component({
  selector: 'app-keeper-page',
  imports: [DatePipe, Wax, DayChart, PeopleIn, CopiesShelf, FailureList, Log],
  providers: [Care],
  templateUrl: './keeper-page.html',
  styleUrl: './keeper-page.scss',
})
export class KeeperPage {
  readonly status = input.required<StatusResponse>();

  protected readonly care = inject(Care);
  private readonly troubles = inject(Troubles);
  protected readonly explain = explain;

  protected readonly worries = computed(() =>
    this.troubles.now()?.map((trouble) => WORRIES[trouble]),
  );
  protected readonly memory = computed(() => sizeOf(this.care.details.value()!.now.memory));
  protected readonly mostMemory = computed(() => sizeOf(this.care.details.value()!.now.mostMemory));
  protected readonly disk = computed(() => sizeOf(this.care.details.value()!.now.freeDisk));

  protected readonly recover = (copy: string, campaign: string): Promise<void> =>
    this.care.recover(copy, campaign);

  /** Under ten milliseconds, the decimals are half of what there is to say. */
  protected short(milliseconds: number): string {
    return milliseconds.toLocaleString('es', {
      maximumFractionDigits: milliseconds < 10 ? 1 : 0,
    });
  }

  protected part(of: number, all: number): number {
    return all ? Math.min(100, (of / all) * 100) : 0;
  }
}
