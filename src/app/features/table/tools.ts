import { computed, inject, Injectable, signal } from '@angular/core';
import { Colour, DrawingKind, GridView, Thickness } from '../../core/api/models';
import { Area } from '../../shared/geometry/area';
import { Table } from './table';

export type Tool = 'move' | 'draw' | 'erase' | 'measure' | 'point' | 'fog' | 'wall';
/** With what the DM opens the fog: rubbing it, or marking a part of the map. */
export type FogShape = 'BRUSH' | 'BOX' | 'OUTLINE';
/** What the DM does with the walls. A room is four of them at once. */
export type WallWork = 'WALL' | 'ROOM' | 'DOOR' | 'DEMOLISH';
/** What is open next to the tools. Only one at a time, because they share the place. */
export type Panel = 'ink' | 'eraser' | 'fog' | 'bag' | 'maps' | 'grid' | 'combat' | 'several';

const PANEL_OF: Partial<Record<Tool, Panel>> = {
  draw: 'ink',
  erase: 'eraser',
  fog: 'fog',
  wall: 'fog',
};

const TILTED = 'table-tilted';
const QUIET = 'table-quiet';
const MARGIN = 'table-margin';

/** What there can be next to the map. Only the DM has a script. */
export type MarginPart = 'script' | 'sheet' | 'rolls' | 'rules';
const PARTS: readonly MarginPart[] = ['script', 'sheet', 'rolls', 'rules'];
const CLOSED = 'closed';

/** What this person is using. The server does not need to know any of it. */
@Injectable()
export class Tools {
  private readonly table = inject(Table);
  private readonly wanted = signal<Tool>('move');
  private readonly opened = signal<Panel | undefined>(undefined);
  private readonly picked = signal<string | undefined>(undefined);

  readonly panel = computed(() =>
    this.opened() === 'ink' && !this.table.canDraw() ? undefined : this.opened(),
  );
  /** If the DM stops the players while one is drawing, the pen falls from the hand. */
  readonly tool = computed<Tool>(() =>
    this.wanted() === 'draw' && !this.table.canDraw() ? 'move' : this.wanted(),
  );

  readonly kind = signal<DrawingKind>('FREEHAND');
  readonly colour = signal<Colour>('RED');
  readonly thickness = signal<Thickness>('MEDIUM');
  readonly filled = signal(false);
  /** Only the DM can draw something that the others do not see. */
  readonly secret = signal(false);

  readonly fogShape = signal<FogShape>('BRUSH');
  /** Opening it, or covering it again. */
  readonly fogOpens = signal(true);
  /** How far the brush reaches, in squares. */
  readonly fogReach = signal(1.5);
  /** The only player who sees what is opened. Without anybody, all of them. */
  readonly fogFor = signal<string | undefined>(undefined);
  /** What is being opened or covered now. It is only sent when the finger is lifted. */
  readonly fogStroke = signal<Area | undefined>(undefined);
  readonly wallWork = signal<WallWork>('WALL');

  /** The grid while the DM adjusts it. Nobody else sees it until it is saved. */
  readonly trial = signal<GridView | undefined>(undefined);
  /** The next finger marks on the map where its squares are. */
  readonly marking = signal(false);

  /** A token that has just been made up, and still has to get its name. */
  readonly unnamed = signal<string | undefined>(undefined);

  /** The token that is chosen, for as long as it is on the map. */
  readonly chosen = computed(() => {
    const id = this.picked();
    return id === undefined ? undefined : this.table.tokens().get(id);
  });

  /** Whether this person looks at the table from the chair. Their browser remembers it. */
  readonly tilted = signal(isRemembered(TILTED));
  /** Whether nothing sounds when it is their turn. */
  readonly quiet = signal(isRemembered(QUIET));
  /** What is open in the margin, next to the map. */
  readonly margin = signal(rememberedPart());
  /** What was open in it the last time, to go back to it. */
  private lastPart?: MarginPart = this.margin();

  use(tool: Tool): void {
    if (tool === 'draw' && !this.table.canDraw()) {
      this.table.say('Ahora solo dibuja tu DM.');
      return;
    }
    this.wanted.set(tool);
    this.opened.set(PANEL_OF[tool]);
    if (tool !== 'move') {
      this.picked.set(undefined);
    }
  }

  toggle(panel: Panel): void {
    const open = this.panel() !== panel;
    this.wanted.set('move');
    this.opened.set(open ? panel : undefined);
  }

  /** The tool stays in the hand. */
  close(): void {
    this.opened.set(undefined);
  }

  choose(token?: string): void {
    this.picked.set(token);
  }

  tilt(): void {
    this.tilted.update((tilted) => !tilted);
    remember(TILTED, this.tilted());
  }

  openMargin(part: MarginPart): void {
    this.lastPart = part;
    this.margin.set(part);
    rememberPart(part);
  }

  closeMargin(): void {
    this.margin.set(undefined);
    rememberPart();
  }

  toggleMargin(): void {
    if (this.margin()) {
      this.closeMargin();
    } else {
      this.openMargin(this.lastPart ?? (this.table.dm() ? 'script' : 'sheet'));
    }
  }

  /** Until somebody closes it for the first time, whoever has a sheet has it at hand. */
  offerMargin(part: MarginPart): void {
    if (!this.margin() && !hasChosenPart()) {
      this.lastPart = part;
      this.margin.set(part);
    }
  }

  hush(): void {
    this.quiet.update((quiet) => !quiet);
    remember(QUIET, this.quiet());
  }
}

function isRemembered(what: string): boolean {
  try {
    return localStorage.getItem(what) !== null;
  } catch {
    return false;
  }
}

function rememberedPart(): MarginPart | undefined {
  try {
    return PARTS.find((part) => part === localStorage.getItem(MARGIN));
  } catch {
    return undefined;
  }
}

function hasChosenPart(): boolean {
  return isRemembered(MARGIN);
}

function rememberPart(part?: MarginPart): void {
  try {
    localStorage.setItem(MARGIN, part ?? CLOSED);
  } catch {
    // It lasts until the page is closed.
  }
}

function remember(what: string, yes: boolean): void {
  try {
    if (yes) {
      localStorage.setItem(what, 'yes');
    } else {
      localStorage.removeItem(what);
    }
  } catch {
    // It lasts until the page is closed.
  }
}
