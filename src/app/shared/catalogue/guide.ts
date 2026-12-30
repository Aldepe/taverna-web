import { InjectionToken } from '@angular/core';

/**
 * Where the name of a spell or of a thing leads when it is in a text. Without one it leads to its page in the campaign.
 * At the table it is opened there, because nobody wants to leave the map for that.
 */
export interface Guide {
  open(entry: string): void;
}

export const GUIDE = new InjectionToken<Guide>('GUIDE');
