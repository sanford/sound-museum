import type { Sound } from '../exhibits/types.ts';
import { streamToAudio } from './audio.ts';
import { fadeOut, hush, RATE, sharedContext, source, takeTurn } from './player.ts';

const made = new Map<Sound, Promise<Float32Array<ArrayBuffer>>>();
/** The first few seconds of a sound. Some run for half a minute, and this is only a taste. */
export function clip(sound: Sound, clock: number, most = 3.5) {
  let audio = made.get(sound);
  if (!audio) made.set(sound, audio = (async () => {
    await sound.engine.recording?.load();
    const stream = sound.engine.render(sound.params, most * clock, clock), out = streamToAudio(stream, clock, RATE);
    if (stream.truncated) for (let k = 0; k < RATE / 2; k++) out[out.length - 1 - k] *= k / (RATE / 2);
    return out;
  })());
  return audio;
}

let turn = 0;
/** Play the clip, lighting up `el` meanwhile. */
export async function hear(sound: Sound, clock: number, el: HTMLElement) {
  const mine = ++turn;
  hush();
  const context = sharedContext(), audio = await clip(sound, clock);
  if (mine !== turn) return;
  const playing = source(context, audio);
  let over = false;
  const end = () => { if (over) return; over = true; fadeOut(playing); el.classList.remove('on'); };
  takeTurn(end);
  playing.node.onended = end;
  playing.node.start();
  el.classList.add('on');
}

/** A small picture of the whole wave. */
export function sketch(canvas: HTMLCanvasElement, audio: Float32Array) {
  const w = canvas.width = canvas.clientWidth * 2, h = canvas.height = canvas.clientHeight * 2, g = canvas.getContext('2d')!;
  let top = 0.01;
  for (const v of audio) top = Math.max(top, Math.abs(v));
  g.fillStyle = '#78dc00';
  for (let x = 0; x < w; x += 2) {
    let low = 1, high = -1;
    for (let i = Math.floor((x / w) * audio.length); i < ((x + 2) / w) * audio.length; i++) { low = Math.min(low, audio[i]); high = Math.max(high, audio[i]); }
    if (high >= low) g.fillRect(x, h / 2 - (high / top) * h * 0.46, 2, Math.max(2, ((high - low) / top) * h * 0.46));
  }
}
