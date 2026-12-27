import type { Explanation } from '../analysis/kit.ts';
import type { Recipe } from '../recipes/templates.ts';

/** A stream of writes to a DAC. `times` are in CPU cycles, `values` are raw DAC codes (0-255). */
export interface DacStream {
  times: number[];
  values: number[];
  /** Total length in cycles. */
  length: number;
  /** True if the sound was still going when it hit the time limit. */
  truncated: boolean;
}

export interface SliderDef<P> {
  key: keyof P & string;
  label: string;
  hint: string;
  min: number;
  max: number;
  /** Show a checkbox; the value is 0 or 1. */
  toggle?: boolean;
  /** Text for the value readout; defaults to the number itself. */
  format?: (value: number) => string;
}

/** A synthesis routine plus everything the page needs to show controls for it. */
export interface Engine<P> {
  sliders: SliderDef<P>[];
  /** `level` is where the output was before this sound; some start from there. */
  render(params: P, maxCycles: number, clock: number, level?: number): DacStream;
  /** The same sound as an editable recipe, written from these settings. */
  recipe(params: P): Recipe;
  /** How the sound is made, step by step, in plain words written from these settings. */
  explain(params: P, clock: number): Explanation;
  /** The highest number its wave can hold, and waves to start from, if they are not the Williams ones. */
  waves?: { top: number; presets: Record<string, number[]> };
  /** For a sound that starts from a recording, which has to be fetched first. */
  recording?: {
    load(): Promise<void>;
    /** Use this sound in place of the file. */
    use(sound: ArrayLike<number>): void;
    /** The recording on its way to the chip. */
    stages(params: P, clock: number): { before: Float32Array; even: Float32Array };
    /** What the chip is sent, for the recipe to decode. */
    bits(params: P, clock: number): Uint8Array;
  };
}
