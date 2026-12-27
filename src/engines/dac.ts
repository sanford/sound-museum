import type { DacStream } from './types.ts';

/** Records DAC writes against a running cycle count. */
export class Dac {
  t = 0;
  level = 0xff;
  /** When the next command will interrupt. Nothing is written after that. */
  until = Infinity;
  readonly times: number[] = [];
  readonly values: number[] = [];

  write(value: number) {
    if (this.t > this.until) return;
    this.level = value;
    this.times.push(this.t);
    this.values.push(value);
  }

  finish(truncated: boolean): DacStream {
    return { times: this.times, values: this.values, length: this.t, truncated };
  }
}

/** The state of the shift register just after the sound board powers up. */
export const POWER_ON_SEED = 0x3c00;

/** The sound board's 16-bit shift-register random generator. */
export class ShiftRegister {
  high: number;
  low: number;

  constructor(seed: number) {
    this.high = (seed >> 8) & 0xff;
    this.low = seed & 0xff;
  }

  /** Shift once and return the bit that falls out. `tap` supplies bit 3 of the feedback. */
  next(tap = this.low): number {
    const feedback = ((tap >> 3) ^ this.low) & 1;
    const out = this.low & 1;
    this.low = ((this.high & 1) << 7) | (this.low >> 1);
    this.high = (feedback << 7) | (this.high >> 1);
    return out;
  }
}

/** Stargate's video frame rate, which paces the game's sound commands. */
export const FRAMES_PER_SECOND = 60.096;
