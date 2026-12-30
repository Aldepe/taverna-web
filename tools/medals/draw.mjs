// Writes the outlines of the drawings in names.json, and who made each one: npm run draw
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { optimize } from 'svgo';

const MEDALS = new URL('../../src/app/shared/medal/', import.meta.url);
const AUTHORS = 'https://api.github.com/repos/game-icons/icons/git/trees/master?recursive=1';

const { icons } = createRequire(import.meta.url)('@iconify-json/game-icons/icons.json');
/** Some monsters and some things have the same one. */
const names = [
  ...new Set(
    Object.values(JSON.parse(readFileSync(new URL('names.json', import.meta.url), 'utf8'))).flat(),
  ),
].sort();

/** Whole numbers are enough for a square of 512, and there is nothing to see in the difference. */
const lighter = {
  floatPrecision: 0,
  plugins: [{ name: 'convertPathData', params: { floatPrecision: 0, transformPrecision: 3 } }],
};
const outlineOf = (svg) => /<path[^>]* d="([^"]+)"/.exec(svg)[1];

const drawings = {};
for (const name of names) {
  const outline = outlineOf(icons[name].body);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path d="${outline}"/></svg>`;
  drawings[name] = outlineOf(optimize(svg, lighter).data);
}
const lines = Object.entries(drawings).map(
  (each) => `  ${each.map((it) => JSON.stringify(it)).join(': ')}`,
);
writeFileSync(new URL('drawings.json', MEDALS), `{\n${lines.join(',\n')}\n}\n`);

// In their repository, each author has a folder.
const { tree } = await (await fetch(AUTHORS)).json();
const authors = new Map();
for (const { path } of tree) {
  const [, author, name] = /^([^/]+)\/(?:.+\/)?([^/]+)\.svg$/.exec(path) ?? [];
  if (name in drawings) {
    authors.set(author, (authors.get(author) ?? 0) + 1);
  }
}
console.log(`${names.length} drawings, by`);
[...authors]
  .sort((one, other) => other[1] - one[1])
  .forEach(([who, many]) => console.log(`  ${who}: ${many}`));
