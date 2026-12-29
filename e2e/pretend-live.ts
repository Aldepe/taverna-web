import { Page } from '@playwright/test';
import { Judge, PretendStomp } from '../src/testing/stomp';

export interface PretendCable {
  /** Something that happens in the campaign. */
  says: (message: object) => void;
  cut: () => Promise<void>;
}

/** The live connection of a page. Each time that somebody enters they are told who is there. */
export async function connect(
  page: Page,
  people: readonly object[],
  judge: Judge = () => undefined,
): Promise<PretendCable> {
  let stomp: PretendStomp | undefined;
  let cable: { close: (options: { code: number }) => Promise<void> } | undefined;
  await page.routeWebSocket('**/api/v1/live', (socket) => {
    cable = socket;
    const mine = new PretendStomp(
      (text) => socket.send(text),
      judge,
      () => mine.says({ type: 'PEOPLE', people }),
    );
    stomp = mine;
    socket.onMessage((text) => mine.receive(String(text)));
  });
  return {
    says: (message) => stomp?.says(message),
    cut: () => cable!.close({ code: 1011 }),
  };
}
