/** What a frame of STOMP has inside. */
interface Frame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

export interface Command {
  type?: string;
  [field: string]: unknown;
}

/** Says why a command is refused, or nothing when it is done. */
export type Judge = (command: Command, destination: string) => string | undefined;

/**
 * The live part of the server, for the tests. It speaks real STOMP, so the connection of the web is the real one, and
 * what is behind it is whatever the test wants.
 */
export class PretendStomp {
  readonly commands: Command[] = [];
  /** How it goes for the device. It says it by itself from time to time, so it is not among what somebody has done. */
  readonly reports: Command[] = [];
  /** The headers that the web has introduced itself with. */
  introduction?: Record<string, string>;
  private readonly subscriptions = new Map<string, string>();
  private messages = 0;

  constructor(
    private readonly send: (text: string) => void,
    private readonly judge: Judge,
    private readonly entered: () => void = () => undefined,
  ) {}

  receive(text: string): void {
    if (!text.trim()) {
      return;
    }
    const { command, headers, body } = read(text);
    switch (command) {
      case 'CONNECT':
        this.introduction = headers;
        this.write('CONNECTED', { version: '1.2', 'heart-beat': '0,0' });
        break;
      case 'SUBSCRIBE':
        this.subscriptions.set(headers['destination'], headers['id']);
        break;
      case 'SEND':
        this.answer(headers, body);
    }
  }

  /** Something that happens at the table. */
  says(message: object): void {
    this.deliver('/user/queue/news', message);
  }

  private answer(headers: Record<string, string>, body: string): void {
    const command = JSON.parse(body) as Command;
    const { destination } = headers;
    const entering = destination.endsWith('/enter');
    if (destination === '/app/comfort') {
      this.reports.push(command);
    } else if (!entering) {
      this.commands.push(command);
    }
    const reason = this.judge(command, destination);
    if (headers['command-id']) {
      this.deliver('/user/queue/answers', {
        command: headers['command-id'],
        done: !reason,
        reason,
      });
    }
    if (entering && !reason) {
      this.entered();
    }
  }

  private deliver(destination: string, body: object): void {
    const subscription = this.subscriptions.get(destination);
    if (subscription) {
      const headers = { destination, subscription, 'message-id': `${++this.messages}` };
      this.write('MESSAGE', headers, JSON.stringify(body));
    }
  }

  private write(command: string, headers: Record<string, string>, body = ''): void {
    const lines = Object.entries(headers).map(([name, value]) => `${name}:${value}`);
    this.send(`${[command, ...lines].join('\n')}\n\n${body}\0`);
  }
}

function read(text: string): Frame {
  const [head, ...rest] = text.replace(/\0$/, '').split('\n\n');
  const [command, ...lines] = head.split('\n');
  const headers = lines.map((line) => {
    const colon = line.indexOf(':');
    return [line.slice(0, colon), line.slice(colon + 1)];
  });
  return {
    command,
    headers: Object.fromEntries(headers) as Record<string, string>,
    body: rest.join('\n\n'),
  };
}
