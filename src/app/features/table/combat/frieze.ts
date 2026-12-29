import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Icon } from '../../../shared/codex/icon';
import { Table } from '../table';
import { Tools } from '../tools';
import { Arch } from './arch';
import { Combat, Fighter } from './combat';
import { EndCombat } from './end-combat';
import { Initiative } from './initiative';
import { along, move, TURNED } from './moves';
import { MovesWith } from './moves-with';
import { QuickSheet } from './quick-sheet';

/** During a combat it takes the place of the header: who is fighting, how they are and whose turn it is. */
@Component({
  selector: 'app-frieze',
  imports: [Arch, Icon, QuickSheet, Initiative, EndCombat, MovesWith],
  templateUrl: './frieze.html',
  styleUrl: './frieze.scss',
  host: {
    '[class.tilted]': 'tools.tilted()',
    '(document:pointerdown)': 'touch($event)',
    '(window:resize)': 'place()',
    '(keydown.escape)': 'close()',
  },
})
export class Frieze {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly combat = inject(Combat);
  /** Somebody wants to see where this token is. */
  readonly sought = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly items = viewChildren<ElementRef<HTMLElement>>('item');
  private readonly sheet = viewChild<QuickSheet, ElementRef<HTMLElement>>(QuickSheet, {
    read: ElementRef,
  });
  /** Where each one was, to go from there to their new place. */
  private places = new Map<string, number>();

  protected readonly turned = TURNED;
  protected readonly open = signal<string | undefined>(undefined);
  protected readonly opened = computed(() =>
    this.combat.targets()
      ? undefined
      : this.combat.order().find(({ token }) => token.id === this.open()),
  );
  /** With the tabulator one gets to whoever is playing, or to the last one who was looked at. */
  protected readonly focused = signal<string | undefined>(undefined);
  protected readonly reachable = computed(() => {
    const order = this.combat.order();
    const found =
      order.find(({ token }) => token.id === this.focused()) ??
      order.find(({ playing }) => playing) ??
      order[0];
    return found?.token.id;
  });

  /** The one who plays before whoever is open, if they tie. */
  protected readonly before = computed(() => {
    const [order, opened] = [this.combat.order(), this.opened()];
    return opened?.ties ? order[order.indexOf(opened) - 1]?.token : undefined;
  });

  protected readonly said = computed(() => {
    const [round, playing] = [this.combat.round(), this.combat.playing()];
    if (!round) {
      return 'Empieza un combate.';
    }
    const { name } = playing?.creature ?? {};
    const who = !name ? '' : this.combat.isMyTurn() ? `Te toca, ${name}.` : `Le toca a ${name}.`;
    return `Asalto ${round}. ${who}`;
  });

  constructor() {
    afterRenderEffect(() => {
      const items = this.items();
      this.combat.order();
      this.slide(items);
    });
    // Only with another turn, so that nobody loses what they were looking at each time that something else changes.
    const playing = computed(() => this.combat.playing()?.id);
    afterRenderEffect(() => {
      const arch = `arch-${playing()}`;
      const item = untracked(this.items).find(
        ({ nativeElement: { id } }) => id === arch,
      )?.nativeElement;
      if (item) {
        const list = this.list().nativeElement;
        const left = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
        list.scrollTo({ left, behavior: 'smooth' });
      }
    });
    afterRenderEffect(() => {
      this.opened();
      this.place();
    });
    inject(DestroyRef).onDestroy(() => this.combat.forget());
  }

  protected pick({ token }: Fighter): void {
    if (this.combat.targets()) {
      this.combat.tap(token.id);
    } else if (this.table.obeys(token)) {
      this.open.update((open) => (open === token.id ? undefined : token.id));
    } else {
      this.tools.choose(token.id);
      this.sought.emit(token.id);
    }
  }

  /** From one to the next, as in a list. */
  protected walk(event: KeyboardEvent): void {
    const order = this.combat.order();
    const now = order.findIndex(({ token }) => token.id === this.reachable());
    const places: Record<string, number> = {
      ...{ ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: order.length - 1 },
    };
    if (event.key in places) {
      // Also at the ends, or the map would move instead.
      event.preventDefault();
      this.focus(order[places[event.key]]?.token.id);
    }
  }

  private focus(token?: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`#arch-${token} button`)?.focus();
  }

  protected showSheet({ token }: Fighter): void {
    this.open.set(undefined);
    this.tools.choose(token.id);
    this.sought.emit(token.id);
  }

  protected close(): void {
    const open = this.open();
    if (open) {
      this.open.set(undefined);
      this.focus(open);
    }
  }

  protected several(): void {
    this.open.set(undefined);
    this.tools.toggle('several');
  }

  /** The quick sheet goes away when somebody touches anything else. */
  protected touch({ target }: Event): void {
    if (this.open() && !this.host.nativeElement.contains(target as Node)) {
      this.open.set(undefined);
    }
  }

  /** The quick sheet hangs from its arch, but it does not go out of the window. */
  protected place(): void {
    const sheet = this.sheet()?.nativeElement;
    const arch = this.host.nativeElement.querySelector(`#arch-${this.open()}`);
    if (sheet && arch) {
      const { left, width } = arch.getBoundingClientRect();
      const most = innerWidth - sheet.offsetWidth - 10;
      const wanted = left + width / 2 - sheet.offsetWidth / 2;
      sheet.style.left = `${Math.max(10, Math.min(most, wanted))}px`;
    }
  }

  private slide(items: readonly ElementRef<HTMLElement>[]): void {
    const now = new Map(items.map(({ nativeElement: it }) => [it.id, it.offsetLeft]));
    for (const item of items) {
      const { id } = item.nativeElement;
      const from = (this.places.get(id) ?? now.get(id)!) - now.get(id)!;
      if (from) {
        move(item, along(from));
      }
    }
    this.places = now;
  }
}
