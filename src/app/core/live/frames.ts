const A_SECOND = 1_000;

/**
 * How many pictures this browser draws in a second, with everything that it has to do now. It only looks for a second,
 * because asking all the time would also make it slower. Nothing, when the page is behind another one.
 */
export function framesInASecond(): Promise<number | undefined> {
  return new Promise((done) => {
    if (document.hidden) {
      done(undefined);
      return;
    }
    const began = performance.now();
    let frames = 0;
    const count = (now: number) => {
      frames++;
      if (now - began < A_SECOND) {
        requestAnimationFrame(count);
      } else {
        done(document.hidden ? undefined : Math.round((frames * A_SECOND) / (now - began)));
      }
    };
    requestAnimationFrame(count);
    // If the page goes behind in the middle, nobody draws anything, and nobody would ever answer.
    setTimeout(done, 4 * A_SECOND, undefined);
  });
}
