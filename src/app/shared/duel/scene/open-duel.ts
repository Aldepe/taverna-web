import { DuelScene, loadModels, type Models } from './duel-scene';
import { Player } from './player';

/** The moment of the picture that is shown while everything loads, so that it seems to come alive. */
export const OPENING = 9;
const WARM_UP = 1.4;

/** Gets everything ready to move, and draws the first picture. */
export async function openDuel(
  canvas: HTMLCanvasElement,
  files: Record<keyof Models, string>,
  night: boolean,
  giveUp: () => void,
): Promise<{ player: Player; close: () => void }> {
  const scene = new DuelScene(canvas, await loadModels(files));
  await scene.prepare();
  const player = new Player(scene, night, giveUp);
  scene.start(OPENING - WARM_UP);
  for (let time = 0; time < WARM_UP; time += 1 / 60) {
    scene.advance(1 / 60);
  }
  const fit = () => player.resize(canvas.clientWidth, canvas.clientHeight);
  fit();
  const size = new ResizeObserver(fit);
  size.observe(canvas);
  canvas.addEventListener('webglcontextlost', giveUp);
  const close = () => {
    canvas.removeEventListener('webglcontextlost', giveUp);
    size.disconnect();
    player.stop();
    scene.dispose();
  };
  return { player, close };
}
