import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  resource,
} from '@angular/core';
import { BelongingView } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { ABILITY_KEYS, ABILITY_NAMES, AbilityKey } from '../../core/heroes/words';
import { EntrySheet } from '../catalogue/entry-sheet';
import { Figure } from '../forms/figure';

/** Something that a character has: what it is, how many there are and what is special about this one. */
@Component({
  selector: 'app-thing-form',
  imports: [EntrySheet, Figure],
  template: `
    @let it = now();
    <form (submit)="$event.preventDefault(); saved.emit(it)">
      <div class="grid">
        <label for="thing-name">Nombre</label>
        <input
          #name
          id="thing-name"
          class="plain"
          maxlength="80"
          required
          data-first
          [value]="it.name"
          (input)="write({ name: name.value })"
        />
        <span>Cuántos</span>
        <app-figure
          label="Cuántos"
          [value]="it.count"
          [least]="1"
          [most]="9999"
          (changed)="write({ count: $event ?? 1 })"
        />
        @if (isAWeapon() || isAnArmor() || magic()) {
          <span>Bonificador mágico</span>
          <app-figure
            label="Bonificador mágico"
            [value]="it.bonus"
            [least]="-9"
            [most]="9"
            [signed]="true"
            (changed)="write({ bonus: $event ?? 0 })"
          />
        }
        @if (magic()) {
          <label for="thing-base">Qué arma o armadura es</label>
          <select #base id="thing-base" (change)="write({ base: base.value || undefined })">
            <option value="">Ninguna</option>
            @for (each of bases.value() ?? []; track each.id) {
              <option [value]="each.id" [selected]="each.id === it.base">{{ each.name }}</option>
            }
          </select>
        }
        @if (isAWeapon()) {
          <label for="thing-ability">Ataca con</label>
          <select
            #ability
            id="thing-ability"
            (change)="write({ ability: asAbility(ability.value) })"
          >
            <option value="">La de siempre</option>
            @for (each of abilities; track each) {
              <option [value]="each" [selected]="each === it.ability">
                {{ names[each].name }}
              </option>
            }
          </select>
        }
        <label for="thing-notes">Notas</label>
        <textarea
          #notes
          id="thing-notes"
          class="plain"
          rows="2"
          maxlength="500"
          [value]="it.notes ?? ''"
          (input)="write({ notes: notes.value || undefined })"
        ></textarea>
      </div>
      <p class="checks">
        <label class="check">
          <input
            #use
            type="checkbox"
            [checked]="it.inUse"
            (change)="write({ inUse: use.checked })"
          />
          Lo lleva puesto o en la mano
        </label>
        @if (magic()) {
          <label class="check">
            <input
              #attuned
              type="checkbox"
              [checked]="it.attuned"
              (change)="write({ attuned: attuned.checked })"
            />
            Está sintonizado
          </label>
        }
      </p>
      <div class="actions">
        <button type="submit" [disabled]="!it.name.trim()">Guardar</button>
        <button type="button" class="quiet danger" (click)="removed.emit()">Ya no lo tiene</button>
      </div>
    </form>
    @if (entry(); as entry) {
      <app-entry-sheet [entry]="entry" [titled]="false" />
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1.2rem;
    }

    .grid {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 0.5rem 0.9rem;

      :is(label, span) {
        font-weight: 600;
      }

      app-figure {
        justify-self: start;
        font: 750 1.4rem/1.2 var(--title-font);
      }
    }

    .plain {
      width: 100%;
      min-width: 0;
      padding: 0.3rem 0.6rem;
      border: 2px solid var(--line);
      border-radius: 2px;
      color: var(--ink);
      background: var(--field);
      font: 500 1.2rem/1.3 var(--text-font);
    }

    textarea {
      resize: vertical;
    }

    .checks {
      display: flex;
      flex-wrap: wrap;
      gap: 0 1.4rem;
    }
  `,
})
export class ThingForm {
  readonly thing = input.required<BelongingView>();
  readonly saved = output<BelongingView>();
  readonly removed = output();

  private readonly catalogue = inject(Catalogue);
  protected readonly abilities = ABILITY_KEYS;
  protected readonly names = ABILITY_NAMES;
  protected readonly now = linkedSignal(() => this.thing());
  protected readonly entry = computed(() => this.catalogue.entry(this.now().entry ?? ''));
  private readonly category = computed(() => this.entry()?.equipment?.category ?? '');
  protected readonly magic = computed(() => !!this.entry()?.magicItem);
  protected readonly isAWeapon = computed(
    () => /MELEE|RANGED/.test(this.category()) || !!this.now().weapon || !!this.now().base,
  );
  protected readonly isAnArmor = computed(() => /ARMOR|SHIELD/.test(this.category()));
  /** All the weapons and armours, because the entry is only its magic. */
  protected readonly bases = resource({
    params: () => (this.magic() ? {} : undefined),
    loader: async () =>
      (await this.catalogue.look({ kinds: ['EQUIPMENT'] })).filter(({ equipment }) =>
        /MELEE|RANGED|ARMOR|SHIELD/.test(equipment?.category ?? ''),
      ),
  });

  constructor() {
    effect(() => this.catalogue.bring(this.thing().entry));
  }

  protected readonly asAbility = (value: string) => (value || undefined) as AbilityKey | undefined;

  protected write(change: Partial<BelongingView>): void {
    this.now.update((now) => ({ ...now, ...change }));
  }
}
