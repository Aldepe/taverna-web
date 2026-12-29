import { mkdirSync, writeFileSync } from 'node:fs';
import { dragon } from './dragon.ts';
import { sculpt } from './figure.ts';
import { glbOf } from './glb.ts';
import { horse } from './horse.ts';
import { knight } from './knight.ts';
import { stretched } from './sheets.ts';

const figures = { horse, knight, dragon };
const [folder = 'src/app/shared/duel/models', ...only] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
for (const [name, figure] of Object.entries(figures)) {
  if (only.length && !only.includes(name)) {
    continue;
  }
  const start = Date.now();
  const sculpture = await sculpt(figure);
  const file = glbOf([
    sculpture,
    ...(figure.sheets ? [stretched(figure.bones, figure.sheets)] : []),
  ]);
  writeFileSync(`${folder}/${name}.glb`, file);
  const [points, triangles] = [sculpture.positions.length / 3, sculpture.indices.length / 3];
  console.log(
    `${name}: ${points} points, ${triangles} triangles, ${Math.round(file.length / 1024)} kB, ${Date.now() - start} ms`,
  );
}
