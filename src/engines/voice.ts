import { explainVoice } from '../analysis/voice.ts';
import { bitsPerSecond, BIT_TICKS, BYTE_TICKS, encode, SpeechChip } from './cvsd.ts';
import type { DacStream, Engine, SliderDef } from './types.ts';
import { evenOut, resample } from '../lib/voice.ts';
import { loadRecording, RECORDING_RATE } from '../lib/recording.ts';
import { speechRecipe } from '../recipes/speech.ts';

// A recorded voice, sent through the speech chip: even out the volume, squeeze it into bits, then decode them.

export interface VoiceParams {
  /** How much to even out the volume, as a percentage. */
  even: number;
  /** How much of the chip's range to use, as a percentage. */
  volume: number;
  /** Ticks between bits. */
  ticks: number;
}

/** What the speech page does to a recording. */
export const VOICE: VoiceParams = { even: 60, volume: 35, ticks: BIT_TICKS };

const SLIDERS: SliderDef<VoiceParams>[] = [
  { key: 'even', label: 'Evening out', hint: 'How much to lift the soft parts and hold back the loud ones, before the chip', min: 0, max: 100, format: (v) => `${v}%` },
  { key: 'volume', label: 'Volume into the chip', hint: 'Too loud, and the voice moves faster than the chip can follow. Too quiet, and it hisses', min: 5, max: 100, format: (v) => `${v}%` },
  { key: 'ticks', label: 'Ticks between bits', hint: 'More ticks make the voice slower and deeper', min: 28, max: 112 },
];

/** One recorded line. It has nothing to say until its file has been loaded. */
export function voice(file: string): Engine<VoiceParams> {
  let source = new Float32Array(0);
  let loading: Promise<void> | undefined;
  let made: { from: Float32Array; even: number; volume: number; sound: Float32Array<ArrayBuffer>; bits: Uint8Array<ArrayBuffer> } | undefined;

  /** Evening out takes a moment, so keep the last result for as long as it still applies. */
  const make = (p: VoiceParams, clock: number) => {
    if (made?.from !== source || made.even !== p.even || made.volume !== p.volume) {
      const sound = evenOut(source, RECORDING_RATE, p.even / 100);
      made = { from: source, even: p.even, volume: p.volume, sound, bits: encode(resample(sound, RECORDING_RATE, bitsPerSecond(clock)), p.volume / 100) };
    }
    return made;
  };

  const player: Engine<VoiceParams> = {
    sliders: SLIDERS,
    recording: {
      load: () => loading ??= loadRecording(file).then((sound) => { source = sound; }, (error) => { loading = undefined; throw error; }),
      use: (sound) => { source = Float32Array.from(sound); },
      stages: (p, clock) => ({ before: source, even: make(p, clock).sound }),
      bits: (p, clock) => make(p, clock).bits,
    },
    render(p, maxCycles, clock): DacStream {
      const chip = new SpeechChip();
      const out: DacStream = { times: [], values: [], length: 0, truncated: false };
      for (const [i, bit] of make(p, clock).bits.entries()) {
        out.times.push(out.length);
        out.values.push(128 + chip.step(bit) / 4);
        out.length += p.ticks + (i % 8 === 7 ? BYTE_TICKS : 0);
        if (out.length > maxCycles) { out.truncated = true; break; }
      }
      return out;
    },
    recipe: (p) => ({ name: 'Original algorithm', code: speechRecipe(p.ticks) }),
    explain: (p, clock) => explainVoice(source, make(p, clock).sound, make(p, clock).bits.length, clock, (max, c) => player.render(p, max, c)),
  };
  return player;
}
