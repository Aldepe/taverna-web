import { signal } from '@angular/core';
import { Api } from '../../../core/api/api';
import { readLogbook } from '../../../core/api/functions';
import { LogLineResponse } from '../../../core/api/models';

/** The log comes in pieces, the newest one first. */
export class LogReader {
  readonly lines = signal<readonly LogLineResponse[]>([]);
  readonly hasMore = signal(false);
  readonly error = signal<unknown>(undefined);

  constructor(private readonly api: Api) {
    void this.lookAgain();
  }

  /** What is new goes before everything that was already here. */
  lookAgain(): Promise<void> {
    return this.read(undefined, (lines, more) => {
      const older = this.lines().filter(({ id }) => id < (lines.at(-1)?.id ?? 0));
      this.lines.set([...lines, ...older]);
      this.hasMore.update((before) => (older.length ? before : more));
    });
  }

  goOn(): Promise<void> {
    return this.read(this.lines().at(-1)?.id, (lines, more) => {
      this.lines.update((before) => [...before, ...lines]);
      this.hasMore.set(more);
    });
  }

  private async read(
    before: number | undefined,
    done: (lines: LogLineResponse[], more: boolean) => void,
  ): Promise<void> {
    try {
      const { lines, more } = await this.api.invoke(readLogbook, { before });
      done(lines, more);
      this.error.set(undefined);
    } catch (error) {
      this.error.set(error);
    }
  }
}
