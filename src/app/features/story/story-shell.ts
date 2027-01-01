import { Component, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Atlas } from '../../core/atlas/atlas';
import { Header } from '../../core/layout/header';
import { Catalogue } from '../../core/catalogue/catalogue';
import { Following } from '../../core/dice/following';
import { Rolling } from '../../core/dice/rolling';
import { Rolls } from '../../core/dice/rolls';
import { Encounters } from '../../core/encounters/encounters';
import { Characters } from '../../core/heroes/characters';
import { Heroes } from '../../core/heroes/heroes';
import { Hearth } from '../../core/live/hearth';
import { Live } from '../../core/live/live';
import { explain } from '../../core/problems/problems';
import { CampaignInfo } from '../../core/story/campaign-info';
import { Story } from '../../core/story/story';
import { Things } from '../../core/story/things';
import { Ties } from '../../core/story/ties';
import { RollView } from '../../core/api/models';
import { Icon } from '../../shared/codex/icon';
import { Asked } from '../../shared/dice/asked';
import { ByHand } from '../../shared/dice/by-hand';
import { DiceOverlay } from '../../shared/dice/dice-overlay';
import { GiftNotice } from '../../shared/hero/gift-notice';
import { SAY, Trying } from '../../shared/hero/trying';
import { Draft } from '../../shared/writing/draft';
import { Contents } from './contents';
import { FromTheTable } from './from-the-table';
import { Notes } from './notes/notes';
import { Notice } from './notice';
import { SearchDialog } from './search-dialog';

/** A campaign: its index on one side, and one of its pages. It is the same for the DM and for the players. */
@Component({
  selector: 'app-story-shell',
  imports: [
    Hearth,
    ...[RouterLink, RouterOutlet, Asked, ByHand, DiceOverlay, GiftNotice],
    ...[Header, Icon, Contents, SearchDialog],
  ],
  templateUrl: './story-shell.html',
  styleUrl: './story-shell.scss',
  providers: [
    ...[Live, Story, Atlas, Ties, Things, Catalogue, Encounters],
    ...[Characters, Heroes, Rolls, Rolling, Following],
    ...[Notes, Notice, CampaignInfo, FromTheTable, Trying],
    {
      provide: SAY,
      useFactory:
        (notice = inject(Notice)) =>
        (text: string) =>
          notice.say(text),
    },
  ],
  host: {
    '(document:keydown)': 'press($event)',
    '(document:visibilitychange)': 'save()',
    '(window:beforeunload)': 'leave($event)',
  },
})
export class StoryShell {
  protected readonly story = inject(Story);
  private readonly live = inject(Live);
  private readonly following = inject(Following);
  private readonly trying = inject(Trying);
  private readonly search = viewChild(SearchDialog);

  protected readonly notice = inject(Notice).text;
  protected readonly explain = explain;
  protected readonly status = this.live.status;
  /** In a narrow screen the index is out of sight until somebody asks for it. */
  protected readonly unfolded = signal(false);
  protected readonly scene = computed(() => this.story.known().get(this.story.stage().scene ?? ''));

  constructor() {
    // It has to be listening before going in, although nobody looks at the relations until later.
    inject(Ties);
    const router = inject(Router);
    const address = toSignal(inject(ActivatedRoute).params.pipe(map(({ id }) => id as string)));
    this.live.enter(this.story.campaign);
    router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => {
      this.unfolded.set(false);
    });
    effect(() => {
      // The history can go straight to another campaign, and nothing of this one is any good for it.
      if (address() !== this.story.campaign) {
        const { url } = router;
        void router
          .navigateByUrl('/campanas', { skipLocationChange: true })
          .then(() => router.navigateByUrl(url));
      }
    });
  }

  protected hurt(roll: RollView): void {
    void this.trying.to(this.following.hurt(roll));
  }

  protected readonly save = () => Draft.flushAll();

  /** The last words may be on their way. */
  protected leave(event: BeforeUnloadEvent): void {
    this.save();
    if (this.story.saving() !== 'saved') {
      event.preventDefault();
    }
  }

  protected press(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.search()?.open();
    } else if (event.key === 'Escape' && this.unfolded()) {
      this.unfolded.set(false);
    }
  }
}
