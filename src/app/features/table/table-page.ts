import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Live } from '../../core/live/live';
import { ThemeSwitch } from '../../core/layout/theme-switch';
import { explain } from '../../core/problems/problems';
import { People } from './around/people';
import { Toolbar, TOOLS } from './around/toolbar';
import { ViewRail } from './around/view-rail';
import { Board } from './board/board';
import { CampaignName } from './campaign-name';
import { Maps } from './maps';
import { BagPanel, Pick } from './panels/bag-panel';
import { EraserPanel } from './panels/eraser-panel';
import { GridPanel } from './panels/grid-panel';
import { InkPanel } from './panels/ink-panel';
import { MapsPanel } from './panels/maps-panel';
import { TokenCard } from './panels/token-card';
import { Table } from './table';
import { TokenImages } from './token-images';
import { Tools } from './tools';

/** How long the short notices are on the screen. */
const NOTICE = 5_000;

/** Where a campaign is played. */
@Component({
  selector: 'app-table-page',
  imports: [
    ...[RouterLink, ThemeSwitch, Board, Toolbar, People, ViewRail],
    ...[InkPanel, EraserPanel, BagPanel, MapsPanel, GridPanel, TokenCard],
  ],
  templateUrl: './table-page.html',
  styleUrl: './table-page.scss',
  providers: [Live, Table, Tools, Maps, TokenImages, CampaignName],
  host: {
    '[class.tilted]': 'tools.tilted()',
    '[class.dm]': 'table.dm()',
    '[class.open]': '!!tools.panel()',
    '(keydown)': 'press($event)',
  },
})
export class TablePage {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly maps = inject(Maps);
  protected readonly campaign = inject(CampaignName);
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
    effect(() => title.setTitle(`${this.name()} · Taverna`));
    effect((onCleanup) => {
      const notice = this.table.notice();
      if (notice) {
        this.notice.set(notice.text);
        const gone = setTimeout(() => this.notice.set(''), NOTICE);
        onCleanup(() => clearTimeout(gone));
      }
    });
  }

  protected put({ name, image, at }: Pick): void {
    const board = untracked(this.board);
    if (at && !board?.has(at)) {
      return;
    }
    board?.put({ name, image }, at);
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
    if (event.altKey || !target.closest('app-board, app-toolbar')) {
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
