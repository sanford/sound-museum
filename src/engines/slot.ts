import { FRAMES_PER_SECOND } from './dac.ts';
import type { DacStream, Engine } from './types.ts';

/**
 * How the game schedules a sound: started `repeats` times, `frames` video frames apart.
 * Until the slot is over, lower-priority sounds can't cut in.
 */
export interface Slot { repeats: number; frames: number }

export const slotSeconds = (slot: Slot) => (slot.repeats * slot.frames) / FRAMES_PER_SECOND;

/** Render a sound the way the game starts it, stopping when its slot ends. */
export function renderSlot<P>(engine: Engine<P>, params: P, slot: Slot, clock: number): DacStream {
  const length = (slot.frames * clock) / FRAMES_PER_SECOND;
  const one = engine.render(params, length, clock);
  const count = one.times.findIndex((t) => t > length);
  const times = count < 0 ? one.times : one.times.slice(0, count);
  const values = one.values.slice(0, times.length);
  const out: DacStream = { times: [], values: [], length: slot.repeats * length, truncated: false };
  for (let i = 0; i < slot.repeats; i++) {
    for (const t of times) out.times.push(t + i * length);
    for (const v of values) out.values.push(v);
  }
  return out;
}
