import { Component, input, output, signal } from '@angular/core';

/** To choose an image of this device, or to let it go here. */
@Component({
  selector: 'app-file-button',
  template: `
    <label
      class="button"
      [class.here]="over()"
      (dragover)="$event.preventDefault(); over.set(true)"
      (dragleave)="over.set(false)"
      (drop)="drop($event)"
    >
      Elegir una imagen
      <input
        #file
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="spoken"
        [attr.aria-describedby]="problem() ? 'file-problem' : null"
        (change)="choose(file.files); file.value = ''"
      />
    </label>
    @if (problem()) {
      <p id="file-problem" role="alert">{{ problem() }}</p>
    }
  `,
  styles: `
    .button {
      width: 100%;
      min-height: 6rem;

      &:has(:focus-visible) {
        outline: 3px solid var(--red);
        outline-offset: 3px;
      }
    }

    .here {
      filter: brightness(1.25);
    }

    p {
      margin-top: 0.7rem;
      color: var(--red);
      font-weight: 700;
    }
  `,
})
export class FileButton {
  readonly problem = input('');
  readonly chosen = output<File>();
  protected readonly over = signal(false);

  protected choose(files?: FileList | null): void {
    if (files?.length) {
      this.chosen.emit(files[0]);
    }
  }

  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.over.set(false);
    this.choose(event.dataTransfer?.files);
  }
}
