/** Two notes, from low to high. In hertz. */
const NOTES = [587.33, 880];
/** In seconds. */
const BETWEEN = 0.13;
const FADING = 0.9;

let audio: AudioContext | undefined;

/** Something short, as if somebody plucked two strings. It is made here, so there is no file to bring. */
export function ring(): void {
  // Until somebody touches the page, the browser does not let it sound, and later would be too late.
  if (!navigator.userActivation?.hasBeenActive || !('AudioContext' in window)) {
    return;
  }
  audio ??= new AudioContext();
  void audio.resume();
  NOTES.forEach((note, i) => pluck(audio!, note, audio!.currentTime + i * BETWEEN));
}

function pluck(where: AudioContext, note: number, when: number): void {
  const [string, volume] = [where.createOscillator(), where.createGain()];
  string.type = 'triangle';
  string.frequency.value = note;
  volume.gain.setValueAtTime(0.0001, when);
  volume.gain.exponentialRampToValueAtTime(0.22, when + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, when + FADING);
  string.connect(volume).connect(where.destination);
  string.start(when);
  string.stop(when + FADING);
}
