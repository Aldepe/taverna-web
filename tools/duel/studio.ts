import { DuelScene, loadModels, type Models } from '../../src/app/shared/duel/scene/duel-scene';
import { OPENING } from '../../src/app/shared/duel/scene/open-duel';

export interface Order {
  models: Record<keyof Models, string>;
  width: number;
  height: number;
  night: boolean;
}

/** Runs inside a browser: takes one picture of the duel, drawn at twice its size to get finer lines. */
export async function picture({ models, width, height, night }: Order): Promise<string> {
  const canvas = document.createElement('canvas');
  const scene = new DuelScene(canvas, await loadModels(models));
  scene.resize(width, height, 2);
  scene.hour(night ? 1 : 0);
  scene.start(OPENING - 2);
  for (let time = 0; time < 2; time += 1 / 60) {
    scene.advance(1 / 60);
  }
  scene.render();
  const paper = Object.assign(document.createElement('canvas'), { width, height });
  const pen = paper.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(canvas, 0, 0, width, height);
  return paper.toDataURL('image/webp', 0.84);
}
