import './missing';
import {
  HttpBackend,
  HttpErrorResponse,
  HttpEvent,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { EnvironmentProviders, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, defer, delay, of, throwError } from 'rxjs';
import { appConfig } from '../app/app.config';
import { LIVE_SOCKET } from '../app/core/live/live';
import { Reason } from '../app/core/problems/problems';
import { PretendLive } from './pretend-live';
import { PretendStory } from './pretend-story';

type Answer = (body: unknown) => unknown;

/** What the server says when a rule does not allow something. */
export function refuses(status: number, reason?: Reason): Answer {
  return () => new HttpErrorResponse({ status, error: reason ? { status, reason } : null });
}

/** A server for the tests. It answers what they tell it, and everything else of the web is the real thing. */
export class PretendServer implements HttpBackend {
  readonly requests: { what: string; body: unknown }[] = [];
  /** What happens in the campaigns while they are open. */
  readonly live = new PretendLive();
  private readonly answers = new Map<string, Answer>();
  private story?: { of: string; it: PretendStory };

  readonly providers: (Provider | EnvironmentProviders)[] = [
    ...appConfig.providers,
    { provide: HttpBackend, useValue: this },
    { provide: LIVE_SOCKET, useValue: this.live.open },
  ];

  /** The address has to be exact: //api/v1/status would ask another host. */
  on(what: string, answer: unknown): this {
    this.answers.set(what, typeof answer === 'function' ? (answer as Answer) : () => answer);
    return this;
  }

  /** The story of a campaign, which is asked about whatever the test does not answer by itself. */
  tells(campaign: string, story: PretendStory): this {
    this.story = { of: `/api/v1/campaigns/${campaign}`, it: story };
    story.tell = (message) => this.live.says(message);
    return this;
  }

  private inTheStory(what: string, { body, params }: HttpRequest<unknown>): Answer | undefined {
    const { of = '?', it } = this.story ?? {};
    const query = new URLSearchParams(params.toString());
    const answer = what.includes(of) ? it?.answer(what.replace(of, ''), body, query) : undefined;
    const refused = answer?.refused;
    return (
      answer && (refused ? refuses(refused.status, refused.reason as Reason) : () => answer.body)
    );
  }

  handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    const what = `${request.method} ${request.url}`;
    return defer(() => {
      this.requests.push({ what, body: request.body });
      if (request.method !== 'GET' && !this.received('GET /api/v1/session').length) {
        // The real one does the same: that answer brings the cookie that every change has to show.
        return throwError(() => new HttpErrorResponse({ status: 403 }));
      }
      const answer = this.answers.get(what) ?? this.inTheStory(what, request);
      if (!answer) {
        throw new Error(`The test did not expect ${what}`);
      }
      const body = answer(request.body);
      return body instanceof HttpErrorResponse
        ? throwError(() => asItArrives(body, request))
        : of(new HttpResponse({ status: 200, body: body ?? null })).pipe(delay(0));
    });
  }

  /** The bodies of the requests of one kind, in order. */
  received(what: string): unknown[] {
    return this.requests.filter((request) => request.what === what).map(({ body }) => body);
  }
}

/** The requests that expect no answer do not read it either, so what went wrong arrives as plain text. */
function asItArrives(problem: HttpErrorResponse, request: HttpRequest<unknown>): HttpErrorResponse {
  return request.responseType === 'text'
    ? new HttpErrorResponse({ status: problem.status, error: JSON.stringify(problem.error) })
    : problem;
}

/** Opens an address, as if somebody had written it in the browser. */
export async function open(server: PretendServer, address: string) {
  TestBed.configureTestingModule({ providers: server.providers });
  const harness = await RouterTestingHarness.create(address);
  const page = harness.fixture.nativeElement as HTMLElement;

  const buttons = () => [...page.querySelectorAll('button')];
  const fields = () => [...page.querySelectorAll('label')];
  const settle = async () => {
    // One thing leads to another: a form, its answer, the next page and what that page asks for.
    for (let step = 0; step < 6; step++) {
      await new Promise((resolve) => setTimeout(resolve));
      await harness.fixture.whenStable();
    }
  };
  await settle();

  return {
    page,
    settle,
    address: () => TestBed.inject(Router).url,
    text: () => page.textContent.replace(/\s+/g, ' '),
    has: (button: string) => buttons().some((each) => nameOf(each) === button),
    async press(button: string): Promise<void> {
      const found = buttons().find((each) => nameOf(each) === button);
      if (!found) {
        throw new Error(`No button "${button}", only: ${buttons().map(nameOf).join(', ')}`);
      }
      found.click();
      await settle();
    },
    write(label: string, text: string): void {
      const found = fields().find((each) => each.textContent.trim() === label);
      const field = found && page.querySelector<HTMLInputElement>(`#${found.htmlFor}`);
      if (!field) {
        throw new Error(`No field "${label}"`);
      }
      field.value = text;
      field.dispatchEvent(new Event('input'));
    },
  };
}

function nameOf(button: HTMLElement): string {
  return (button.getAttribute('aria-label') ?? button.textContent).replace(/\s+/g, ' ').trim();
}
