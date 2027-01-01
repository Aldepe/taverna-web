import { DOCUMENT } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { Session } from '../session/session';
import { Live } from './live';
import { Silence, whoIsSilent } from './silence';

/** A cut of the network usually lasts less. */
const UNTIL_IT_IS_LOOKED_AT = 5_000;
/** If it has not come back by then, somebody has to do something. */
const UNTIL_IT_IS_STRANGE = 5 * 60_000;
const UNTIL_IT_IS_NEW = 2_500;

/**
 * What people see when Taverna closes: before, how much is left; after, that it is not their connection, if that can be
 * known. When it comes back, the page goes on where it was, or is loaded again if there is a new version.
 */
@Component({
  selector: 'app-hearth',
  templateUrl: './hearth.html',
  styleUrl: './hearth.scss',
})
export class Hearth {
  protected readonly live = inject(Live);
  protected readonly session = inject(Session);
  private readonly document = inject(DOCUMENT);

  private readonly now = signal(Date.now());
  protected readonly isOut = signal(false);
  private readonly outSince = signal(0);
  protected readonly silent = signal<Silence>('unknown');

  protected readonly secondsLeft = computed(() => {
    const at = this.live.closing()?.at.getTime();
    return at === undefined ? undefined : Math.max(0, Math.ceil((at - this.now()) / 1000));
  });
  protected readonly isStrange = computed(() => this.now() - this.outSince() > UNTIL_IT_IS_STRANGE);

  constructor() {
    effect((clean) => {
      if (this.live.closing() || this.isOut()) {
        this.now.set(Date.now());
        const clock = setInterval(() => this.now.set(Date.now()), 1_000);
        clean(() => clearInterval(clock));
      }
    });
    effect((clean) => {
      if (this.live.status() === 'lost') {
        const clock = setInterval(() => void this.look(), UNTIL_IT_IS_LOOKED_AT);
        clean(() => clearInterval(clock));
      } else {
        this.isOut.set(false);
      }
    });
    effect(() => {
      if (this.session.isOld() && !this.isWriting()) {
        setTimeout(() => this.reload(), UNTIL_IT_IS_NEW);
      }
    });
  }

  private async look(): Promise<void> {
    try {
      await this.session.isStillOpen();
    } catch (error) {
      if (this.live.status() === 'lost') {
        this.goOut(error);
      }
    }
  }

  /** Without a connection there is already a notice, and nobody knows anything about Taverna. */
  private goOut(error: unknown): void {
    const window = this.document.defaultView;
    const silent = whoIsSilent(
      error,
      window?.navigator.onLine ?? true,
      this.document.location.hostname,
    );
    this.silent.set(silent);
    if (silent === 'connection') {
      this.isOut.set(false);
    } else if (!this.isOut()) {
      this.outSince.set(Date.now());
      this.isOut.set(true);
    }
  }

  /** Whoever has half a sentence written decides when. */
  private isWriting(): boolean {
    return !!this.document.activeElement?.matches('input, textarea, [contenteditable="true"]');
  }

  protected reload(): void {
    this.document.defaultView?.location.reload();
  }
}
