import { Component, computed, effect, inject, input, output } from '@angular/core';
import { KnownSpellView, Payment } from '../../core/api/models';
import { Catalogue } from '../../core/catalogue/catalogue';
import { signed } from '../../core/catalogue/words';
import { Rolling } from '../../core/dice/rolling';
import { OwnHero } from '../../core/heroes/heroes';
import { EntrySheet } from '../catalogue/entry-sheet';
import { Trying } from './trying';

interface Way {
  payment: Payment;
  slot?: number;
  name: string;
  left?: number;
}

/** A spell with all of its text, and the ways that there are to cast it now. */
@Component({
  selector: 'app-spell-card',
  imports: [EntrySheet],
  template: `
    @let it = spell();
    <div class="ways" role="group" aria-label="Cómo lanzarlo">
      @for (way of ways(); track way.name) {
        <button type="button" [disabled]="way.left === 0" (click)="cast(way)">
          {{ way.name }}
          @if (way.left !== undefined) {
            <small>{{ way.left ? 'quedan ' + way.left : 'no quedan' }}</small>
          }
        </button>
      }
    </div>
    @if (it.attack !== undefined && it.dice.length) {
      <p class="after">
        Primero se tira el ataque, {{ signed(it.attack) }}. Si acierta:
        <button type="button" class="quiet" (click)="hurt()">tirar el daño</button>
      </p>
    }
    @if (entry(); as entry) {
      <app-entry-sheet [entry]="entry" [titled]="false" />
    } @else {
      <p class="soft">Buscándolo…</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.8rem;
    }

    .ways {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;

      button {
        flex: 1 1 11rem;
        flex-direction: column;
        min-height: 2.9rem;
        padding: 0.2rem 0.8rem;
        font-size: 1.1rem;
      }

      small {
        font-weight: 500;
      }
    }

    .after {
      display: block;
      font-size: 1.1rem;

      .quiet {
        display: inline;
        min-height: 0;
        font: inherit;
        font-weight: 700;
      }
    }

    .soft {
      color: var(--soft);
    }
  `,
})
export class SpellCard {
  readonly hero = input.required<OwnHero>();
  readonly spell = input.required<KnownSpellView>();
  readonly done = output();

  private readonly catalogue = inject(Catalogue);
  private readonly rolling = inject(Rolling);
  private readonly trying = inject(Trying);
  protected readonly signed = signed;
  protected readonly entry = computed(() => this.catalogue.entry(this.spell().entry));

  /** From the cheapest one. What is not here can also be cast, because the rules are not Taverna's business. */
  protected readonly ways = computed<Way[]>(() => {
    const { level, atWill, free, ritual } = this.spell();
    const { numbers, play } = this.hero().whole;
    const ways: Way[] = [];
    if (!level || atWill) {
      ways.push({ payment: 'NOTHING', name: 'Lanzarlo' });
    }
    const paid = numbers.resources.find(({ key }) => key === free);
    if (paid) {
      const left = paid.most - (play.used[paid.key] ?? 0);
      ways.push({ payment: 'FREE', name: 'Sin gastar espacio', left });
    }
    if (level && !atWill) {
      numbers.slots.forEach((most, i) => {
        if (most && i + 1 >= level) {
          const left = most - (play.slots[i + 1] ?? 0);
          ways.push({ payment: 'SLOT', slot: i + 1, name: `Con uno de nivel ${i + 1}`, left });
        }
      });
      const { pact } = numbers;
      if (pact && pact.level >= level) {
        const left = pact.slots - play.pactSlots;
        ways.push({ payment: 'PACT_SLOT', name: `Con uno del pacto, de ${pact.level}`, left });
      }
      if (ritual) {
        ways.push({ payment: 'NOTHING', name: 'Como ritual' });
      }
      if (!ways.length) {
        ways.push({ payment: 'NOTHING', name: 'Sin gastar nada' });
      }
    }
    return ways;
  });

  constructor() {
    effect(() => this.catalogue.bring(this.spell().entry));
  }

  private parts() {
    return this.spell().dice.map(({ formula, type }) => ({ dice: formula, type }));
  }

  protected async cast({ payment, slot }: Way): Promise<void> {
    const { key, name, attack } = this.spell();
    const ask = {
      slot,
      what: name,
      parts: attack === undefined ? this.parts() : [{ dice: '1d20' }],
    };
    this.rolling.casting.set({ spell: key, slot });
    this.done.emit();
    await this.trying.to(this.rolling.cast(this.hero().id, key, payment, ask));
  }

  protected hurt(): void {
    this.done.emit();
    void this.trying.to(this.rolling.hurtWith(this.hero().id, this.spell(), this.parts()));
  }
}
