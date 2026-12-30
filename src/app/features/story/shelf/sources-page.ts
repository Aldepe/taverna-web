import { Component, computed, DestroyRef, inject, resource, signal } from '@angular/core';
import { SourceResponse, SourceTrouble } from '../../../core/api/models';
import { Catalogue } from '../../../core/catalogue/catalogue';
import { Story } from '../../../core/story/story';
import { Notice } from '../notice';
import { OpenBooks } from './open-books';

const WHEN = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeStyle: 'short' });

const TROUBLES: Record<SourceTrouble, string> = {
  UNREACHABLE: 'No contestó, o este servidor no tiene conexión.',
  REFUSED: 'Contestó que no.',
  NOT_UNDERSTOOD: 'Contestó algo que no se entiende. Puede que haya cambiado.',
  INTERRUPTED: 'Se cerró la aplicación a medias.',
};

/** Who drew the medals. Their licence asks for their names. */
const DRAWN_BY = [
  ...['Lorc', 'Delapouite', 'Skoll', 'Caro Asercion', 'Carl Olsen', 'Cathelineau', 'DarkZaitzev'],
  ...['sbed', 'Faithtoken', 'John Redman', 'Kier Heyl', 'Sparker', 'Willdabeast'],
];
const NAMES = new Intl.ListFormat('es').format(DRAWN_BY);

/** How often it looks while the public API is being asked, in milliseconds. */
const AGAIN = 1_500;

/** Where the catalogue comes from, under which licences, and how the last update went. */
@Component({
  selector: 'app-sources-page',
  imports: [OpenBooks],
  template: `
    <h1>Licencia y fuentes</h1>

    <section>
      <h2>El documento de las reglas</h2>
      <p>
        Los monstruos, los conjuros, el equipo, los objetos mágicos y las reglas vienen del
        documento de referencia de D&amp;D en español. Están guardados en este servidor, así que
        funcionan también sin conexión.
      </p>
      <blockquote>
        Esta obra incluye material procedente del documento de referencia del sistema 5.2.1 (“SRD
        5.2.1”) de Wizards of the Coast LLC, disponible en
        <a href="https://www.dndbeyond.com/srd" target="_blank" rel="noopener"
          >https://www.dndbeyond.com/srd</a
        >. El SRD 5.2.1 se cede de acuerdo con la licencia internacional de
        atribución/reconocimiento 4.0 de Creative Commons, disponible en
        <a
          href="https://creativecommons.org/licenses/by/4.0/legalcode"
          target="_blank"
          rel="noopener"
          >https://creativecommons.org/licenses/by/4.0/legalcode</a
        >.
      </blockquote>
      <p>
        Lo que solo estaba en el documento de 2014, como el semielfo o el orco de entonces, también
        está, y lo dice.
      </p>
      <blockquote>
        Esta obra incluye materiales extraídos del Documento de referencia del sistema 5.1 (“SRD
        5.1”) de Wizards of the Coast LLC, que está disponible en
        <a
          href="https://dnd.wizards.com/es/resources/systems-reference-document"
          target="_blank"
          rel="noopener"
          >https://dnd.wizards.com/es/resources/systems-reference-document</a
        >. El SRD 5.1 tiene la licencia Creative Commons Atribución/Reconocimiento 4.0 Licencia
        Pública Internacional, que está disponible en
        <a
          href="https://creativecommons.org/licenses/by/4.0/legalcode.es"
          target="_blank"
          rel="noopener"
          >https://creativecommons.org/licenses/by/4.0/legalcode.es</a
        >.
      </blockquote>
      <p>
        Los textos están divididos en fichas, y se han corregido algunas erratas. No traen todo lo
        de los libros: el contemplador y muchas subclases no son libres.
      </p>
    </section>

    <section>
      <h2>Libros abiertos</h2>
      <p>
        @if (story.dm()) {
          Otras editoriales sí dejan usar los suyos. Añade los que quieras, y
          <a href="https://open5e.com" target="_blank" rel="noopener">Open5e</a> los envía a este
          servidor. Valen para todas tus campañas. Están en inglés, casi todos con las reglas de
          2014, y en las listas se pueden dejar fuera.
        } @else {
          Son los que usa tu DM, además del documento. Están en inglés.
        }
      </p>
      <app-open-books />
    </section>

    <section>
      <h2>La API pública</h2>
      <p>
        Una vez a la semana se mira si
        <a href="https://www.dnd5eapi.co" target="_blank" rel="noopener">D&amp;D 5e API</a>
        tiene algo que no esté en el documento. Lo nuevo llega en inglés y con su licencia.
      </p>
      @if (story.dm()) {
        @if (api(); as it) {
          <p role="status">
            @switch (it.state) {
              @case ('RUNNING') {
                Buscando…
              }
              @case ('DONE') {
                La última vez, el {{ when(it.beganAt) }}, fue bien:
                {{ it.added ? 'llegaron ' + it.added + ' cosas nuevas' : 'no había nada nuevo' }}.
              }
              @case ('FAILED') {
                La última vez, el {{ when(it.beganAt) }}, no se pudo.
                {{ it.trouble && troubles[it.trouble] }}
                {{
                  it.succeededAt
                    ? 'La anterior que fue bien es del ' + when(it.succeededAt) + '.'
                    : ''
                }}
                Lo que ya había sigue funcionando.
              }
            }
          </p>
        } @else if (sources.hasValue()) {
          <p>Todavía no se ha mirado ninguna vez.</p>
        }
        <button type="button" [disabled]="api()?.state === 'RUNNING' || busy()" (click)="update()">
          Mirar ahora
        </button>
      }
    </section>

    <section>
      <h2>Los dibujos</h2>
      <p>
        Los de las medallas son de
        <a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, de
        {{ names }}, con licencia
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener"
          >CC BY 3.0</a
        >. Aquí van en oro, y con los trazos simplificados.
      </p>
    </section>
  `,
  styles: `
    :host {
      display: block;
      max-width: 46rem;
      margin: 0 auto;
      padding: 1.7rem max(3vw, 1.2rem) 4rem;
      font-size: 1.22rem;
      line-height: 1.4;
    }

    section {
      display: grid;
      justify-items: start;
      gap: 0.7rem;
      margin-top: 1.6rem;
    }

    h2 {
      font-size: 1.45rem;
    }

    blockquote {
      margin: 0;
      padding: 0.6rem 1.1rem 0.7rem;
      border-left: 5px solid var(--gold);
      background: color-mix(in srgb, var(--field) 75%, transparent);
      font-size: 1.12rem;
      overflow-wrap: anywhere;
    }
  `,
})
export class SourcesPage {
  protected readonly story = inject(Story);
  private readonly catalogue = inject(Catalogue);
  private readonly notice = inject(Notice);

  protected readonly names = NAMES;
  protected readonly troubles = TROUBLES;
  protected readonly busy = signal(false);
  protected readonly sources = resource({
    params: () => (this.story.dm() ? {} : undefined),
    loader: () => this.catalogue.sources(),
  });
  protected readonly api = computed<SourceResponse | undefined>(() =>
    this.sources.hasValue()
      ? this.sources.value().find(({ source }) => source === 'PUBLIC_API')
      : undefined,
  );
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected readonly when = (time: string) => WHEN.format(new Date(time));

  protected async update(): Promise<void> {
    this.busy.set(true);
    if (await this.notice.try(this.catalogue.update())) {
      const running = { source: 'PUBLIC_API', state: 'RUNNING', added: 0 } as const;
      const others = (this.sources.value() ?? []).filter(({ source }) => source !== running.source);
      this.sources.set([...others, { ...running, beganAt: new Date().toISOString() }]);
      this.follow();
    }
    this.busy.set(false);
  }

  /** It goes on by itself in the server, so the page looks until it has finished. */
  private follow(): void {
    this.timer = setTimeout(() => {
      void this.catalogue.sources().then((sources) => {
        this.sources.set(sources);
        if (this.api()?.state === 'RUNNING') {
          this.follow();
        }
      });
    }, AGAIN);
  }
}
