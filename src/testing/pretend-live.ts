import { IStompSocket } from '@stomp/stompjs';
import { Command, Judge, PretendStomp } from './stomp';

/** Connections that go nowhere, for the unit tests. They can be cut at any moment. */
export class PretendLive {
  /** How many times the web has connected. */
  connections = 0;
  /** Whether it can be reached. */
  up = true;
  private socket?: PretendSocket;
  private readonly before: Command[] = [];

  /** Says why a command is refused. Nothing is, unless the test says so. */
  judge: Judge = () => undefined;

  readonly open = (): IStompSocket => {
    this.connections++;
    this.before.push(...(this.socket?.stomp.commands ?? []));
    this.socket = new PretendSocket(this.up, (command, destination) =>
      this.judge(command, destination),
    );
    return this.socket as unknown as IStompSocket;
  };

  /** Everything that has been asked, in order. */
  get commands(): Command[] {
    return [...this.before, ...(this.socket?.stomp.commands ?? [])];
  }

  get reports(): Command[] {
    return this.socket?.stomp.reports ?? [];
  }

  get introduction(): Record<string, string> | undefined {
    return this.socket?.stomp.introduction;
  }

  says(message: object): void {
    this.socket!.stomp.says(message);
  }

  cut(code = 1006): void {
    this.socket!.end(code);
  }
}

class PretendSocket {
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  onerror?: () => void;
  readyState = 0;
  readonly stomp: PretendStomp;

  constructor(up: boolean, judge: Judge) {
    this.stomp = new PretendStomp((data) => this.deliver(data), judge);
    queueMicrotask(() => {
      if (up) {
        this.readyState = 1;
        this.onopen?.();
      } else {
        this.end(1006);
      }
    });
  }

  send(text: string): void {
    this.stomp.receive(text);
  }

  close(): void {
    this.end(1000);
  }

  end(code: number): void {
    if (this.readyState < 3) {
      this.readyState = 3;
      this.onclose?.({ code });
    }
  }

  private deliver(data: string): void {
    queueMicrotask(() => this.readyState === 1 && this.onmessage?.({ data }));
  }
}
