import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { FailureResponse, FallResponse } from '../../../core/api/models';
import { browserName } from '../../../shared/browser-name';
import { Wax } from '../../../shared/codex/wax';
import { Dialog } from '../../../shared/dialog/dialog';
import { whatFailed } from './words';

const FEW = 4;

/** What has failed, each thing once. The rest of it only matters to whoever is going to fix it. */
@Component({
  selector: 'app-failure-list',
  imports: [DatePipe, Wax, Dialog],
  templateUrl: './failure-list.html',
  styleUrl: './failure-list.scss',
})
export class FailureList {
  readonly failures = input.required<readonly FailureResponse[]>();
  readonly falls = input.required<readonly FallResponse[]>();
  readonly seen = output();

  protected readonly all = signal(false);
  protected readonly shown = computed(() =>
    this.all() ? this.failures() : this.failures().slice(0, FEW),
  );
  protected readonly isNew = computed(() => this.failures().some(({ seen }) => !seen));
  protected readonly chosen = signal<FailureResponse | undefined>(undefined);
  protected readonly isCopied = signal(false);
  protected readonly whatFailed = whatFailed;
  protected readonly browserName = browserName;

  /** All of it, to send it to somebody or to look for it in the log. */
  protected async copy(failure: FailureResponse): Promise<void> {
    const { code, side, doing, message, browser, times, lastAt, trace } = failure;
    const lines = [
      `${code} (${side}, ${times}x, ${lastAt})`,
      doing,
      message,
      ...(browser ? [browser] : []),
      '',
      trace,
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    this.isCopied.set(true);
  }
}
