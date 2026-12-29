import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { CoverView } from '../../../core/api/models';
import { address } from '../../../shared/images/address';
import { NewMedal } from '../../../shared/images/new-medal';
import { FromTheTable } from '../from-the-table';
import { Notice } from '../notice';

/** The portrait of somebody, which is also the one of their token on the map. */
@Component({
  selector: 'app-face-chooser',
  imports: [NewMedal],
  template: `
    @if (isNew()) {
      <app-new-medal [name]="cover().title" [save]="add" (cancelled)="back()" />
    } @else {
      <p>Es la misma imagen que tendrá su ficha en el mapa.</p>
      <ul>
        @for (face of faces(); track face.id) {
          <li>
            <button
              type="button"
              [attr.aria-label]="face.name"
              [attr.aria-pressed]="face.id === cover().picture"
              (click)="choose(face.id)"
            >
              <img [src]="address(face.id)" alt="" loading="lazy" />
            </button>
            <span aria-hidden="true">{{ face.name }}</span>
          </li>
        }
      </ul>
      <div class="actions">
        <button type="button" (click)="isNew.set(true)">Subir otra</button>
        <button type="button" class="quiet" (click)="cancelled.emit()">Mejor no</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.9rem;
    }

    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(5.4rem, 1fr));
      gap: 0.8rem 0.5rem;
      max-height: 19rem;
      margin: 0;
      padding: 0.4rem;
      overflow: auto;
      list-style: none;
    }

    li {
      display: grid;
      justify-items: center;
      gap: 0.2rem;
      min-width: 0;
      line-height: 1.15;
      text-align: center;

      span {
        max-width: 100%;
        overflow: hidden;
        font-size: 1rem;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }

    li button {
      width: 4.4rem;
      height: 4.4rem;
      min-height: 0;
      padding: 0;
      border-radius: 50%;

      &[aria-pressed='true'] {
        border-color: var(--red);
      }
    }

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
})
export class FaceChooser {
  readonly cover = input.required<CoverView>();
  readonly save = input.required<(image: string) => Promise<void>>();
  readonly cancelled = output();

  private readonly table = inject(FromTheTable);
  private readonly notice = inject(Notice);
  protected readonly address = address;
  protected readonly faces = computed(() => this.table.faces.value() ?? []);
  /** If there is none to choose from, it has to be a new one. */
  protected readonly isNew = linkedSignal(
    () => this.table.faces.hasValue() && !this.faces().length,
  );

  protected back(): void {
    if (this.faces().length) {
      this.isNew.set(false);
    } else {
      this.cancelled.emit();
    }
  }

  protected choose(image: string): void {
    void this.notice.try(this.save()(image));
  }

  protected readonly add = async (name: string, image: Blob): Promise<void> =>
    this.save()(await this.table.addFace(name, image));
}
