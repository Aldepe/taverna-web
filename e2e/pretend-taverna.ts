import { Page } from '@playwright/test';

export type Answers = Record<string, unknown>;

/** What the server says when a rule does not allow something. */
export class Refusal {
  constructor(
    readonly status: number,
    readonly reason?: string,
  ) {}
}

export const nerea = {
  id: '11111111-0000-4000-8000-000000000001',
  email: 'nerea@example.com',
  name: 'Nerea',
};
export const lucia = {
  id: '22222222-0000-4000-8000-000000000002',
  email: 'lucia@example.com',
  name: 'Lucía',
};

const joinedAt = '2026-12-01T18:00:00Z';

export const campaign = {
  id: '77777777-0000-4000-8000-000000000007',
  name: 'La sombra del faro',
  description: 'Hace tres noches que el faro alumbra hacia tierra.',
  version: 0,
  role: 'DM',
  members: [{ account: nerea.id, name: 'Nerea', role: 'DM', joinedAt, me: true }],
};

export const jon = {
  account: '33333333-0000-4000-8000-000000000003',
  name: 'Jon',
  role: 'PLAYER',
  joinedAt,
  me: false,
};

export const invitation = {
  link: 'http://192.168.1.20:8100/unirse#secreto',
  expiresAt: '2099-01-01T00:00:00Z',
  maxUses: 5,
  uses: 0,
  works: true,
};

/** The page talks to this instead of a server. The answers can change while the test goes on. */
export async function pretend(page: Page, answers: Answers): Promise<void> {
  let knowsTheSession = false;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const what = `${request.method()} ${new URL(request.url()).pathname.replace('/api/v1', '')}`;
    knowsTheSession ||= what === 'GET /session';
    if (request.method() !== 'GET' && !knowsTheSession) {
      // The real one does the same: that answer brings the cookie that every change has to show.
      await route.fulfill({ status: 403, json: { status: 403 } });
      return;
    }
    if (!(what in answers)) {
      throw new Error(`The test did not expect ${what}`);
    }
    const answer = answers[what];
    if (answer instanceof Refusal) {
      const { status, reason } = answer;
      await route.fulfill({ status, json: { status, reason } });
    } else {
      await route.fulfill({ status: answer === null ? 204 : 200, json: answer ?? undefined });
    }
  });
}
