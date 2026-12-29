import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build, type Rolldown } from 'vite';
import type { Order } from './studio.ts';

/** The still pictures that are shown before the duel starts to move. They need a browser with a graphics card. */
const FOLDER = 'src/app/shared/duel';
const SIZE = { width: 1440, height: 1000 };

const model = (name: string) =>
  `data:model/gltf-binary;base64,${readFileSync(`${FOLDER}/models/${name}.glb`, 'base64')}`;
const models = { horse: model('horse'), knight: model('knight'), dragon: model('dragon') };

const [{ output }] = (await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'tools/duel/studio.ts', formats: ['iife'], name: 'studio' },
  },
})) as Rolldown.RolldownOutput[];

const browser = await chromium.launch({ channel: process.env['BROWSER_CHANNEL'] });
const page = await browser.newPage();
page.on('pageerror', (error) => console.error(error));
await page.addScriptTag({ content: output[0].code });
for (const night of [false, true]) {
  const order: Order = { models, ...SIZE, night };
  const address = await page.evaluate((each) => {
    // The same flames every time.
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return (globalThis as unknown as { studio: typeof import('./studio.ts') }).studio.picture(each);
  }, order);
  const file = `${FOLDER}/pictures/${night ? 'night' : 'day'}.webp`;
  const bytes = Buffer.from(address.split(',')[1], 'base64');
  writeFileSync(file, bytes);
  console.log(`${file}: ${Math.round(bytes.length / 1024)} kB`);
}
await browser.close();
