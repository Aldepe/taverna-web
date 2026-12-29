import { signal } from '@angular/core';

/** How long somebody has to stop before it is saved, in milliseconds. */
const PAUSE = 700;

/**
 * Something that somebody is writing on top of a version of what is saved. It is saved by itself after a pause, and
 * each time over the version that the last one left. If somebody else has changed it meanwhile, it stops and asks.
 */
export class Draft<T> {
  /** The ones that have something that is not saved yet, in any part of the page. */
  private static readonly open = new Set<{ flush(): Promise<void> }>();

  /** Somebody is about to close the window. */
  static flushAll(): void {
    Draft.open.forEach((draft) => void draft.flush());
  }

  private readonly clashing = signal(false);
  private version = 0;
  private pending?: T;
  /** What is on its way to the server. */
  private sending = 0;
  private timer?: ReturnType<typeof setTimeout>;

  /** Somebody else has saved something in between. */
  readonly clash = this.clashing.asReadonly();

  /** What saves it says whether it could, or that somebody was quicker. */
  constructor(
    private readonly save: (value: T, version: number) => Promise<'done' | 'clash' | 'failed'>,
  ) {}

  /** Whether what is on the screen may not be saved yet. */
  get isDirty(): boolean {
    return this.pending !== undefined || this.sending > 0 || this.clashing();
  }

  /** What is saved is this version now. While somebody is writing, that is for later. */
  rest(version: number): void {
    if (!this.isDirty) {
      this.version = version;
    }
  }

  write(value: T): void {
    this.pending = value;
    Draft.open.add(this);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), PAUSE);
  }

  /** Now, because somebody has finished or is leaving. */
  async flush(): Promise<void> {
    clearTimeout(this.timer);
    // The next one needs the version that this one leaves.
    if (this.pending === undefined || this.sending || this.clashing()) {
      return;
    }
    const value = this.pending;
    this.pending = undefined;
    this.sending++;
    const result = await this.save(value, this.version);
    this.sending--;
    if (result === 'done') {
      this.version++;
    } else if (result === 'clash') {
      this.pending ??= value;
      this.clashing.set(true);
      return;
    }
    if (this.pending !== undefined) {
      await this.flush();
    } else {
      Draft.open.delete(this);
    }
  }

  /** On top of what the other person has saved. */
  keepMine(version: number): void {
    this.version = version;
    this.clashing.set(false);
    void this.flush();
  }

  keepTheirs(version: number): void {
    this.version = version;
    this.pending = undefined;
    this.clashing.set(false);
    Draft.open.delete(this);
  }
}
