import { FogView, TableCommand, WallView } from '../app/core/api/models';
import { closed, Fog, opened } from '../app/features/table/fog';
import { Area, Mesh, meshOver } from '../app/shared/geometry/area';

interface Image {
  width: number;
  height: number;
}

/** The part of the server that keeps what covers a map. The characters do not look around here. */
export class PretendFog {
  readonly walls = new Map<string, WallView>();
  /** The same one that the web makes. */
  readonly mesh: Mesh;
  private fog?: Fog;
  constructor(
    image: Image,
    private readonly isDm: boolean,
  ) {
    this.mesh = meshOver(image);
  }

  get isThere(): boolean {
    return !!this.fog;
  }

  /** What somebody has asked for by the other way, which is not the live one. */
  cover({ eyes, dark }: { eyes: boolean; dark: boolean }): void {
    const { fog } = this;
    const nothing = Area.none(this.mesh);
    this.fog = {
      clear: fog?.clear ?? nothing,
      dim: fog?.dim ?? nothing,
      backstage: { open: nothing, asides: new Map(), ...fog?.backstage, eyes, dark },
    };
  }

  takeAway(): void {
    this.fog = undefined;
  }

  /** What there is to tell after a command, or nothing if it is about something else. */
  obey(command: TableCommand): object | undefined {
    switch (command.type) {
      case 'UNCOVER':
      case 'COVER': {
        const area = Area.read(this.mesh, command.area);
        const how = command.type === 'UNCOVER' ? opened : closed;
        this.fog = this.fog && how(this.fog, area, command.only);
        return { type: 'FOG', fog: this.seen() };
      }
      case 'BUILD':
        command.walls.forEach((wall) => this.walls.set(wall.id, wall));
        return { type: 'WALLS', walls: command.walls };
      case 'DEMOLISH':
        command.walls.forEach((id) => this.walls.delete(id));
        return { type: 'WALLS_GONE', walls: command.walls };
      case 'OPEN_DOOR': {
        const door = { ...this.walls.get(command.door)!, open: command.open };
        this.walls.set(door.id, door);
        return { type: 'WALLS', walls: [door] };
      }
      default:
        return undefined;
    }
  }

  /** As it travels to whoever is sitting at the table. */
  seen(): FogView | undefined {
    if (!this.fog) {
      return undefined;
    }
    const { clear, dim, backstage } = this.fog;
    const { cell } = this.mesh;
    return {
      ...{ cell, clear: clear.toText(), dim: dim.isEmpty ? undefined : dim.toText() },
      backstage: this.isDm
        ? {
            ...{ open: backstage!.open.toText(), eyes: backstage!.eyes, dark: backstage!.dark },
            asides: [...backstage!.asides].map(([player, area]) => ({
              player,
              area: area.toText(),
            })),
          }
        : undefined,
    };
  }
}
