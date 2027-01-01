import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal, viewChild } from '@angular/core';
import { CopiedCampaignResponse, CopiesResponse, CopyResponse } from '../../../core/api/models';
import { Wax } from '../../../shared/codex/wax';
import { Confirmation } from '../../../shared/dialog/confirmation';
import { Dialog } from '../../../shared/dialog/dialog';
import { sizeInWords } from '../../../shared/size';
import { REASONS } from './words';

const DAYS = 14;

/** One day, with the best copy that there is of it. */
interface Mark {
  day: Date;
  kind: 'both' | 'one' | 'none' | 'before';
  words: string;
}

/** The copies: a seal for each of the last days, and all of them for whoever wants to see them. */
@Component({
  selector: 'app-copies-shelf',
  imports: [DatePipe, Wax, Dialog, Confirmation],
  templateUrl: './copies-shelf.html',
  styleUrl: './copies-shelf.scss',
})
export class CopiesShelf {
  readonly copies = input.required<CopiesResponse>();
  readonly now = input(new Date());
  /** Whether what is being done now is bringing back only one campaign. */
  readonly recovering = input(false);
  readonly recover = input.required<(copy: string, campaign: string) => Promise<void>>();
  readonly asked = output();

  protected readonly reasons = REASONS;
  protected readonly last = computed(() => this.copies().copies.at(0));
  private readonly question = viewChild.required<Dialog>('question');
  /** The campaign that is about to come back, and the copy where it is. */
  protected readonly chosen = signal<
    { copy: CopyResponse; campaign: CopiedCampaignResponse } | undefined
  >(undefined);

  protected ask(copy: CopyResponse, campaign: CopiedCampaignResponse): void {
    this.chosen.set({ copy, campaign });
    this.question().open();
  }

  protected readonly bringBack = async (): Promise<void> => {
    const { copy, campaign } = this.chosen()!;
    await this.recover()(copy.id, campaign.id);
    this.question().close();
  };

  /** Where the other ones are, said as people say it. */
  protected readonly other = computed(() =>
    /onedrive/i.test(this.copies().otherPlace ?? '') ? 'en OneDrive' : 'en el otro sitio',
  );

  protected readonly days = computed((): Mark[] => {
    const { copies, otherPlace } = this.copies();
    const today = new Date(this.now());
    const first = copies.at(-1);
    return Array.from({ length: DAYS }, (_, i) => {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (DAYS - 1 - i));
      const mine = copies.filter(({ madeAt }) => isSameDay(new Date(madeAt), day));
      const isBefore = !first || day.getTime() < new Date(first.madeAt).setHours(0, 0, 0, 0);
      const kind = mine.some(({ away }) => away || !otherPlace)
        ? 'both'
        : mine.length
          ? 'one'
          : isBefore
            ? 'before'
            : 'none';
      return { day, kind, words: this.wordsOf(kind) };
    });
  });

  private wordsOf(kind: Mark['kind']): string {
    switch (kind) {
      case 'both':
        return this.copies().otherPlace ? `con copia aquí y ${this.other()}` : 'con copia';
      case 'one':
        return 'con copia solo aquí';
      case 'none':
        return 'sin copia';
      case 'before':
        return 'antes de la primera copia';
    }
  }

  protected readonly size = ({ bytes }: CopyResponse): string => sizeInWords(bytes);

  protected where({ here, away }: CopyResponse): string {
    return here && away ? `Aquí y ${this.other()}` : here ? 'Solo aquí' : `Solo ${this.other()}`;
  }
}

const isSameDay = (one: Date, other: Date) => one.toDateString() === other.toDateString();
