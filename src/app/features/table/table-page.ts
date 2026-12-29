import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Live } from '../../core/live/live';
import { explain } from '../../core/problems/problems';
import { Heading } from './around/heading';
import { People } from './around/people';
import { Toolbar, TOOLS } from './around/toolbar';
import { ViewRail } from './around/view-rail';
import { Board } from './board/board';
import { CampaignInfo } from '../../core/story/campaign-info';
import { Combat } from './combat/combat';
import { CombatPanel } from './combat/combat-panel';
import { Frieze } from './combat/frieze';
import { SeveralPanel } from './combat/several-panel';
import { YourTurn } from './combat/your-turn';
import { Characters } from './creature/characters';
import { Creatures } from './creature/creatures';
import { CreatureSheet } from './creature/sheet';
import { Maps } from './maps';
import { BagPanel, Pick } from './panels/bag-panel';
import { EraserPanel } from './panels/eraser-panel';
import { GridPanel } from './panels/grid-panel';
import { InkPanel } from './panels/ink-panel';
import { MapsPanel } from './panels/maps-panel';
import { Table } from './table';
import { TokenImages } from './token-images';
import { Tools } from './tools';

/** How long the short notices are on the screen. */
const NOTICE = 5_000;

/** Where a campaign is played. */
@Component({
  selector: 'app-table-page',
  imports: [
    ...[RouterLink, Heading, Board, Toolbar, People, ViewRail],
    ...[InkPanel, EraserPanel, BagPanel, MapsPanel, GridPanel, CreatureSheet],
    ...[Frieze, YourTurn, CombatPanel, SeveralPanel],
  ],
  templateUrl: './table-page.html',
  styleUrl: './table-page.scss',
  providers: [
    ...[Live, Table, Tools, Creatures, Characters, Combat],
    ...[Maps, TokenImages, CampaignInfo],
  ],
  host: {
    '[class.tilted]': 'tools.tilted()',
    '[class.dm]': 'table.dm()',
    '[class.open]': '!!tools.panel()',
    '[class.fighting]': 'combat.on()',
    '[class.turn]': 'combat.isMyTurn()',
    '(keydown)': 'press($event)',
  },
})
export class TablePage {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly combat = inject(Combat);
  protected readonly maps = inject(Maps);
  protected readonly campaign = inject(CampaignInfo);
  private readonly board = viewChild(Board);

  protected readonly explain = explain;
  protected readonly notice = signal('');
  protected readonly name = computed(() => this.table.map()?.name ?? 'La mesa');
  /** Where the players are while the DM looks at another map. */
  protected readonly theirs = computed(
    () => this.maps.all.value()?.find(({ id }) => id === this.table.onTable())?.name,
  );

  constructor() {
    const title = inject(Title);
    effect(() => {
      const turn = this.combat.isMyTurn() ? '● Te toca · ' : '';
      title.setTitle(`${turn}${this.name()} · Taverna`);
    });
    effect((onCleanup) => {
      const notice = this.table.notice();
      if (notice) {
        this.notice.set(notice.text);
        const gone = setTimeout(() => this.notice.set(''), NOTICE);
        onCleanup(() => clearTimeout(gone));
      }
    });
  }

  protected put(what: Pick): void {
    const board = untracked(this.board);
    if (what.at && !board?.has(what.at)) {
      return;
    }
    board?.put(what, what.at);
  }

  protected showOnTheTable(): void {
    this.maps
      .show(this.table.map()?.id)
      .catch((problem: unknown) => this.table.say(explain(problem)));
  }

  /** The letters only mean something on the map and on the tools, and never while somebody writes. */
  protected press(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (event.defaultPrevented || target.closest('input, textarea, select, dialog')) {
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        void (key === 'y' || event.shiftKey ? this.table.redo() : this.table.undo());
      }
      return;
    }
    if (event.altKey || !target.closest('app-board, app-toolbar, app-frieze')) {
      return;
    }
    if (event.key.toLowerCase() === 't' && this.combat.on() && this.combat.canPass()) {
      event.preventDefault();
      void this.combat.next();
      return;
    }
    // The others are for the token that is chosen, which may not be the one of the arch.
    if (target.closest('app-frieze')) {
      return;
    }
    const tool = TOOLS.find(({ key }) => key === event.key.toUpperCase());
    if (tool) {
      event.preventDefault();
      this.tools.use(tool.tool);
    } else if (this.board()?.press(event)) {
      event.preventDefault();
    } else if (event.key === 'Escape') {
      this.tools.close();
    }
  }
}
