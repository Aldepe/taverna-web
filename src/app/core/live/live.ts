import { HttpXsrfTokenExtractor } from '@angular/common/http';
import { DOCUMENT, inject, Injectable, InjectionToken, OnDestroy, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Client, IStompSocket, ReconnectionTimeMode } from '@stomp/stompjs';
import { Subject } from 'rxjs';
import {
  AnswerMessage,
  AtlasMessage,
  CharacterGoneMessage,
  CharacterMessage,
  EncounterMessage,
  HeroMessage,
  PersonView,
  PresenceMessage,
  RollMessage,
  StoryMessage,
  TableMessage,
} from '../api/models';
import { newId } from '../new-id';
import { ConnectionLost, Refusal } from '../problems/problems';
import { Session } from '../session/session';
import { askToSignIn } from '../session/session-ended';
import { framesInASecond } from './frames';

/** What happens in the campaign. Who comes and goes is not here: it is in the list of people. */
export type LiveMessage =
  TableMessage | StoryMessage | AtlasMessage | EncounterMessage | HeroMessage | RollMessage;
/** About somebody who plays, wherever they are. */
type AboutACharacter = CharacterMessage | CharacterGoneMessage;
/** About the map that is on the table, or about another one. */
export type MapMessage = Exclude<TableMessage, AboutACharacter>;

const ABOUT_THE_STORY: readonly string[] = [
  'PAGE',
  'PAGE_GONE',
  'STAGE',
  'NOTE',
  'NOTE_GONE',
  'TIE',
  'TIE_GONE',
] satisfies StoryMessage['type'][];

const ABOUT_THE_HEROES: readonly string[] = [
  ...(['HERO', 'HERO_GONE', 'COMPANION_GONE', 'PARTY_LEVEL', 'GIFT'] as const),
  ...(['REQUEST', 'REQUEST_GONE'] as const),
] satisfies HeroMessage['type'][];

export const isAboutTheStory = (message: LiveMessage): message is StoryMessage =>
  ABOUT_THE_STORY.includes(message.type);

export const isAboutTheAtlas = (message: LiveMessage): message is AtlasMessage =>
  message.type === 'WORLD_MAP' || message.type === 'WORLD_MAP_GONE';

export const isAboutAnEncounter = (message: LiveMessage): message is EncounterMessage =>
  message.type === 'ENCOUNTER';

export const isAboutTheHeroes = (message: LiveMessage): message is HeroMessage =>
  ABOUT_THE_HEROES.includes(message.type);

export const isARoll = (message: LiveMessage): message is RollMessage =>
  message.type === 'ROLL' || message.type === 'ROLL_SETTLED';

export const isAboutACharacter = (message: LiveMessage): message is AboutACharacter =>
  message.type === 'CHARACTER' || message.type === 'CHARACTER_GONE';

export const isAboutTheTable = (message: LiveMessage): message is MapMessage =>
  ![
    ...[isAboutTheStory, isAboutTheAtlas, isAboutAnEncounter],
    ...[isAboutTheHeroes, isARoll, isAboutACharacter],
  ].some((is) => is(message));

export type LiveStatus = 'connecting' | 'open' | 'lost';

/** The server closes with this one when the session has ended, for example from another device. */
const SIGNED_OUT = 4401;
/** The same as in the server, in milliseconds. */
const HEARTBEAT = 3_000;
const FIRST_RETRY = 400;
const LONGEST_RETRY = 6_000;
const BETWEEN_REPORTS = 30_000;
/** How long the question about the session can hold back the connection. */
const PATIENCE = 3_000;

/** Opens the connection. The tests put another one here. */
export const LIVE_SOCKET = new InjectionToken<() => IStompSocket>('LIVE_SOCKET', {
  factory: () => {
    const { protocol, host } = inject(DOCUMENT).location;
    const address = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/v1/live`;
    return () => answeringHeartbeats(new WebSocket(address, ['v12.stomp']));
  },
});

/**
 * The connection with what happens in a campaign. It comes back by itself after a cut, and each time that it is inside
 * it says so, because whatever was on the screen may be old.
 */
@Injectable()
export class Live implements OnDestroy {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly token = inject(HttpXsrfTokenExtractor);
  private readonly socket = inject(LIVE_SOCKET);
  private readonly now = signal<LiveStatus>('connecting');
  /** The commands without an answer yet. */
  private readonly waiting = new Map<string, (problem?: Error) => void>();
  private client?: Client;

  private readonly everybody = signal<readonly PersonView[]>([]);
  private readonly announced = signal<{ at: Date; comesBack: boolean } | undefined>(undefined);
  /** What the last command took, in milliseconds. */
  private delay = 0;
  private reports?: ReturnType<typeof setInterval>;

  readonly status = this.now.asReadonly();
  /** Everybody in the campaign, and whether they have it open now. */
  readonly people = this.everybody.asReadonly();
  /** When it is going to close, if whoever has it in their PC has said so. */
  readonly closing = this.announced.asReadonly();
  /** Whether there is a map to draw, which is what makes a device slow. */
  readonly hasAMap = signal(false);
  readonly messages = new Subject<LiveMessage>();
  readonly inside = new Subject<void>();
  /** It is not possible to enter: there is no such campaign, or they are not in it. */
  readonly refused = new Subject<Error>();

  enter(campaign: string): void {
    const client: Client = new Client({
      webSocketFactory: this.socket,
      heartbeatIncoming: HEARTBEAT,
      heartbeatOutgoing: HEARTBEAT,
      // If the network has gone, nobody answers the goodbye either, so there is no point in waiting for it.
      discardWebsocketOnCommFailure: true,
      reconnectDelay: FIRST_RETRY,
      maxReconnectDelay: LONGEST_RETRY,
      reconnectTimeMode: ReconnectionTimeMode.EXPONENTIAL,
      beforeConnect: () => this.introduce(client),
      onConnect: () => void this.go(client, campaign),
      onWebSocketClose: (event: CloseEvent) => this.cut(event.code),
    });
    this.client = client;
    client.activate();
  }

  /** Asks for something and waits until it is done. If it cannot be, the promise says why. */
  ask(destination: string, body: object): Promise<void> {
    // Being connected is not enough. Until it is inside, whoever asks does not know yet what has changed.
    return this.now() === 'open' && this.client?.connected
      ? this.send(this.client, destination, body)
      : Promise.reject(new ConnectionLost());
  }

  private send(client: Client, destination: string, body: object = {}): Promise<void> {
    return new Promise((done, failed) => {
      const command = newId();
      const asked = performance.now();
      this.waiting.set(command, (problem) => {
        this.delay = Math.round(performance.now() - asked);
        if (problem) {
          failed(problem);
        } else {
          done();
        }
      });
      client.publish({
        destination: `/app${destination}`,
        headers: { 'command-id': command, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    });
  }

  /** For what is only worth something now. If it gets lost, the next one will do. */
  tell(destination: string, body: object): void {
    if (this.client?.connected) {
      this.client.publish({
        destination: `/app${destination}`,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    }
  }

  ngOnDestroy(): void {
    clearInterval(this.reports);
    void this.client?.deactivate();
    this.client = undefined;
    this.forgetWhatWasAsked();
  }

  /** Connecting needs the same header as the forms. After a cut, the session may not be there any more. */
  private async introduce(client: Client): Promise<void> {
    if (this.now() === 'lost') {
      try {
        const unknown = new Promise<boolean>((done) => setTimeout(done, PATIENCE, true));
        if (!(await Promise.race([this.session.isStillOpen(), unknown]))) {
          this.signOut();
          return;
        }
      } catch {
        // The server does not answer yet. Trying to connect will say the same.
      }
    }
    client.connectHeaders = { 'X-XSRF-TOKEN': this.token.getToken() ?? '' };
  }

  private async go(client: Client, campaign: string): Promise<void> {
    client.subscribe('/user/queue/answers', ({ body }) => {
      const { command, done, reason, code } = JSON.parse(body) as AnswerMessage;
      const answer = this.waiting.get(command);
      this.waiting.delete(command);
      answer?.(done ? undefined : new Refusal(reason, code));
    });
    client.subscribe('/user/queue/news', ({ body }) =>
      this.hear(JSON.parse(body) as LiveMessage | PresenceMessage),
    );
    try {
      await this.send(client, `/campaigns/${campaign}/enter`);
      this.now.set('open');
      this.announced.set(undefined);
      this.inside.next();
      this.sayHowItGoes(client);
    } catch (problem) {
      if (problem instanceof Refusal) {
        void client.deactivate();
        this.refused.next(problem);
      }
    }
  }

  /** So that whoever looks after Taverna knows who has it slow. */
  private sayHowItGoes(client: Client): void {
    const say = async () => {
      const frames = this.hasAMap() ? await framesInASecond() : undefined;
      if (client.connected && this.now() === 'open') {
        await this.send(client, '/comfort', { frames, delay: this.delay }).catch(() => undefined);
      }
    };
    clearInterval(this.reports);
    this.reports = setInterval(() => void say(), BETWEEN_REPORTS);
    void say();
  }

  private hear(message: LiveMessage | PresenceMessage): void {
    switch (message.type) {
      case 'PEOPLE':
        this.everybody.set(message.people);
        break;
      case 'CLOSING':
        this.announced.set({ at: new Date(message.at), comesBack: message.comesBack });
        break;
      case 'AGAIN':
        // So much has changed at once that it is easier to look at everything again.
        this.inside.next();
        break;
      case 'OUT':
        void this.router.navigateByUrl('/campanas');
        break;
      default:
        this.messages.next(message);
    }
  }

  nameOf(account: string): string {
    return this.everybody().find((person) => person.account === account)?.name ?? 'Alguien';
  }

  private cut(code: number): void {
    this.forgetWhatWasAsked();
    if (code === SIGNED_OUT) {
      this.signOut();
    } else if (this.client) {
      this.now.set('lost');
    }
  }

  private signOut(): void {
    void this.client?.deactivate();
    this.client = undefined;
    askToSignIn(this.session, this.router);
  }

  private forgetWhatWasAsked(): void {
    for (const answer of this.waiting.values()) {
      answer(new ConnectionLost());
    }
    this.waiting.clear();
  }
}

/**
 * When a tab has been behind another one for a while, the browser slows down its clocks, and the server would think that
 * nobody is there. But it still delivers the messages, so each heartbeat of the server gets one back.
 */
function answeringHeartbeats(socket: WebSocket): IStompSocket {
  socket.addEventListener('message', ({ data }) => {
    if (data === '\n' && socket.readyState === WebSocket.OPEN) {
      socket.send('\n');
    }
  });
  return socket;
}
