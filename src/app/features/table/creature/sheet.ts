import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HealthShown, Light, TokenView } from '../../../core/api/models';
import { Heroes } from '../../../core/heroes/heroes';
import { classesOf } from '../../../core/heroes/words';
import { newId } from '../../../core/new-id';
import { Icon } from '../../../shared/codex/icon';
import { Combat } from '../combat/combat';
import { freePlace, snap } from '../../../shared/geometry/grid';
import { Table } from '../table';
import { TokenImages } from '../token-images';
import { LIGHTS, nextName, SIZES, takenBy, twinOf } from '../token-look';
import { Tools } from '../tools';
import { ConditionPicker } from './condition-picker';
import { CONDITIONS } from '../../../shared/health/conditions';
import { Creatures, Look, Numbers, numbersOf } from './creatures';
import { healthOf, partOf, SHOWN } from '../../../shared/health/health';
import { Life } from '../../../shared/health/life';
import { Portrait } from '../../../shared/codex/portrait';
import { Seal } from '../../../shared/health/seal';
import { Strike } from '../../../shared/health/strike';

const EIGHTH = 45;
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** All that this person can know about the creature of the token that is chosen, and what they can change. */
@Component({
  selector: 'app-creature-sheet',
  imports: [Icon, Portrait, Life, Seal, Strike, ConditionPicker],
  templateUrl: './sheet.html',
  styleUrl: './sheet.scss',
  host: { '[class.tilted]': 'tools.tilted()', '[class.fighting]': 'combat.on()' },
})
export class CreatureSheet {
  protected readonly table = inject(Table);
  protected readonly tools = inject(Tools);
  protected readonly combat = inject(Combat);
  protected readonly creatures = inject(Creatures);
  protected readonly images = inject(TokenImages);

  private readonly heroes = inject(Heroes);

  protected readonly classesOf = classesOf;
  protected readonly sizes = SIZES;
  protected readonly shown = SHOWN;
  protected readonly lights = LIGHTS;
  protected readonly conditions = CONDITIONS;
  protected readonly eighth = EIGHTH;
  protected readonly players = computed(() => this.table.people().filter(({ dm }) => !dm));

  protected readonly token = this.tools.chosen;
  protected readonly health = computed(() => {
    const creature = this.token()?.creature;
    return creature && healthOf(creature);
  });
  /** In a small window there is no room for everything until somebody asks for it. */
  protected readonly whole = signal(false);
  protected readonly part = computed(() => {
    const creature = this.token()?.creature;
    return creature && partOf(creature);
  });
  protected readonly numbers = computed(() => numbersOf(this.token()?.creature));
  /** The numbers of a character come from their sheet, so here they can only be read. */
  protected readonly hero = computed(() => this.heroes.of(this.token()?.creature.id ?? ''));
  private readonly name = viewChild<ElementRef<HTMLInputElement>>('name');

  constructor() {
    // A token with a letter is nothing until it has a name.
    afterRenderEffect(() => {
      const input = this.name()?.nativeElement;
      if (input && this.tools.unnamed() && this.tools.unnamed() === this.tools.chosen()?.id) {
        this.tools.unnamed.set(undefined);
        input.focus({ preventScroll: true });
        input.select();
      }
    });
  }

  protected bearer({ creature: { owner } }: TokenView): string {
    if (!owner) {
      return this.table.dm() ? 'La llevas tú.' : 'La lleva quien dirige la campaña.';
    }
    return owner === this.table.me() ? 'Es tuya.' : `La lleva ${this.table.nameOf(owner)}.`;
  }

  protected look<K extends keyof Omit<Look, 'emblem'>>(
    { id }: TokenView,
    what: K,
    value: Look[K],
    control: Control,
  ): Promise<void> {
    const done = this.creatures.look(id, { [what]: value });
    return this.orAsItIs(done, control, () => this.now(id)?.creature[what]);
  }

  /** Empty is that nobody has written it down. What is not a number changes nothing. */
  protected write({ id }: TokenView, what: keyof Numbers, control: HTMLInputElement): void {
    const written = control.value.trim().replace('−', '-');
    const isEmpty = !written && what !== 'initiativeBonus';
    const value =
      what === 'speed' ? written : /^[+-]?\d+$/.test(written) ? Number(written) : undefined;
    const done =
      value !== undefined || isEmpty
        ? this.creatures.numbers(id, { [what]: value })
        : Promise.resolve(false);
    void this.orAsItIs(done, control, () => this.inBox(what, numbersOf(this.now(id)?.creature)));
  }

  protected carry({ id }: TokenView, control: HTMLSelectElement): void {
    void this.creatures.carry(id, (control.value || undefined) as Light | undefined);
  }

  /** A bonus always says its sign. */
  protected inBox(what: keyof Numbers, numbers: Numbers): string {
    const value = numbers[what];
    return what === 'initiativeBonus' && Number(value) >= 0 ? `+${value}` : String(value ?? '');
  }

  protected hide({ id }: TokenView, control: HTMLInputElement): Promise<void> {
    const done = this.creatures.hide(id, control.checked);
    return this.orAsItIs(done, control, () => this.now(id)?.hidden);
  }

  protected showHealth({ id }: TokenView, control: HTMLSelectElement): Promise<void> {
    const shown = (control.value || undefined) as HealthShown | undefined;
    const done = this.creatures.showHealth(id, shown);
    return this.orAsItIs(done, control, () => this.now(id)?.creature.sheet?.secrets?.shown);
  }

  protected note({ id }: TokenView, control: HTMLTextAreaElement): Promise<void> {
    const done = this.creatures.notes(id, control.value);
    return this.orAsItIs(done, control, () => this.now(id)?.creature.sheet?.secrets?.notes);
  }

  /** A big one goes between the squares, so it may have to move a little. */
  protected resize(token: TokenView, size: number, control: HTMLSelectElement): void {
    void this.look(token, 'size', size, control);
    const place = snap(this.table.map()!.grid, token, size);
    if (place.x !== token.x || place.y !== token.y) {
      void this.table.move(token.id, place);
    }
  }

  protected duplicate(token: TokenView): void {
    const { grid } = this.table.map()!;
    const all = [...this.table.tokens().values()];
    const { name, size } = token.creature;
    const beside = { x: token.x + size * grid.size, y: token.y };
    const place = freePlace(grid, beside, takenBy(all), size);
    const id = newId();
    const creature = twinOf(token.creature, nextName(name, all));
    this.table.put({ ...token, ...place, id, creature, version: 0 });
    this.tools.choose(id);
  }

  private now(id: string): TokenView | undefined {
    return this.table.tokens().get(id);
  }

  /** If it cannot be, the control has to say again how things are, and not what somebody wanted. */
  private async orAsItIs(
    done: Promise<boolean>,
    control: Control,
    now: () => string | number | boolean | undefined,
  ): Promise<void> {
    if (await done) {
      return;
    }
    if (control instanceof HTMLInputElement && control.type === 'checkbox') {
      control.checked = !!now();
    } else {
      control.value = String(now() ?? '');
    }
  }
}
