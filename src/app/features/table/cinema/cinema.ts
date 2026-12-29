import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CampaignInfo } from '../../../core/story/campaign-info';
import { Story } from '../../../core/story/story';
import { titleForThePlayers } from '../../../core/story/story-state';
import { address } from '../../../shared/images/address';
import { Air } from './air';
import { BreakingSeal } from './breaking-seal';
import { Cast } from './cast';
import { Kept } from './kept';
import { Said } from './said';
import { Showing } from './showing';

/** From how many letters the last text needs a smaller letter, and all the place for itself. */
const LONG = 320;
const LONGEST = 750;

/**
 * A scene in front of everybody. Its picture fills the screen, and what the DM shows comes in little by little: the
 * texts are written, the people rise from below and the secrets break their seal.
 */
@Component({
  selector: 'app-cinema',
  imports: [RouterLink, Air, BreakingSeal, Cast, Kept, Said],
  templateUrl: './cinema.html',
  styleUrl: './cinema.scss',
})
export class Cinema {
  protected readonly story = inject(Story);
  protected readonly info = inject(CampaignInfo);
  protected readonly showing = inject(Showing);

  protected readonly address = address;
  protected readonly theirTitle = titleForThePlayers;

  protected readonly size = computed(() => {
    const letters = this.showing.texts().at(-1)?.text.length ?? 0;
    return letters > LONGEST ? 'longest' : letters > LONG ? 'long' : '';
  });
  /** The last one, and the one before if there is room for both. */
  protected readonly texts = computed(() => {
    const [before, last] = this.showing.texts().slice(-2);
    return last && before.text.length + last.text.length > LONG
      ? [last]
      : this.showing.texts().slice(-2);
  });
  /** The secret that is being opened now, for the seal to break in front of everybody. */
  protected readonly breaking = computed(() => {
    const last = this.showing.texts().at(-1);
    return last?.kind === 'SECRET' && this.showing.isFresh(last.id) ? [last] : [];
  });
}
