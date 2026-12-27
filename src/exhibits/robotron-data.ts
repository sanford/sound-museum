import type { BleepsParams, BuzzParams, ClicksParams, DropParams, HumParams, SirenParams, StairsParams, StormParams, TrioParams } from '../engines/robot.ts';
import type { GWaveParams } from '../engines/gwave.ts';
import { WAVES } from './stargate-data.ts';

/** Settings for the sounds Williams added for Robotron, decoded from the original game. Keys are the game's command numbers. */

// Waveforms that Defender and Stargate do not have
const wave7 = [255, 255, 255, 255, 0, 0, 0, 0];
const wave8 = [118, 255, 184, 208, 157, 230, 106, 130, 118, 234, 129, 134, 78, 156, 50, 99];
const wave9 = [0, 244, 0, 232, 0, 220, 0, 226, 0, 220, 0, 232, 0, 244, 0, 0];

export const ROBOTRON_GWAVE: Record<number, GWaveParams> = {
  0x20: { wave: wave7, cycles: 4, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 16, 48, 96, 192, 224] },
  0x21: { wave: WAVES.step8, cycles: 4, echoes: 15, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 16, 48, 96, 192, 224] },
  0x22: { wave: WAVES.sine8, cycles: 1, echoes: 2, echoDecay: 3, preDecay: 0, sweepStep: 1, sweepCount: 256, pattern: [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] },
  0x23: { wave: WAVES.sine8, cycles: 3, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: -1, sweepCount: 256, pattern: [8, 128, 16, 120, 24, 112, 32, 96, 40] },
  0x24: { wave: wave8, cycles: 4, echoes: 15, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 8, 16, 1, 8, 16, 1, 8, 16, 1, 8, 16, 1, 8, 16, 1, 8, 16] },
  0x25: { wave: WAVES.sine16, cycles: 2, echoes: 8, echoDecay: 2, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [16, 32, 64, 16, 32, 64, 16, 32, 64, 16, 32, 64, 16, 32, 64, 16, 32, 64, 16, 32, 64, 16, 32, 64] },
  0x26: { wave: wave9, cycles: 2, echoes: 15, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 64, 2, 66, 3, 67, 4, 68, 5, 69, 6, 70, 7, 71, 8, 72, 9, 73, 10, 74, 11, 75] },
  0x27: { wave: WAVES.sine8, cycles: 1, echoes: 2, echoDecay: 3, preDecay: 0, sweepStep: -1, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 16, 48, 96, 192, 224, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] },
  0x28: { wave: wave9, cycles: 1, echoes: 15, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [8, 128, 16, 120, 24, 112, 32, 96, 40, 88, 48, 80, 64, 72] },
  0x29: { wave: wave9, cycles: 1, echoes: 3, echoDecay: 1, preDecay: 0, sweepStep: 1, sweepCount: 256, pattern: [16, 8, 1] },
  0x2a: { wave: WAVES.sine16, cycles: 1, echoes: 4, echoDecay: 0, preDecay: 208, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 80, 64, 48, 32, 16, 12, 10, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1] },
  0x2b: { wave: WAVES.sine72, cycles: 3, echoes: 256, echoDecay: 1, preDecay: 17, sweepStep: -1, sweepCount: 256, pattern: [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] },
};

export const TRIO: Record<number, TrioParams> = {
  0x2c: { delay1: 72, level1: 63, every1: 1, slide1: -127, end1: 1, delay2: 1, level2: 63, every2: 8, slide2: 1, end2: 255, delay3: 0, level3: 0, every3: 0, slide3: 0, end3: 0, noiseDelay: 0, jitter: 0, noiseLevel: 0, fadeEvery: 0, firstDelay: [72, 1, 0, 0], firstSlide: [1, 8, 0, 0], seed: 0 },
  0x2d: { delay1: 4, level1: 127, every1: 255, slide1: 0, end1: 0, delay2: 0, level2: 0, every2: 0, slide2: 0, end2: 0, delay3: 0, level3: 0, every3: 0, slide3: 0, end3: 0, noiseDelay: 4, jitter: 0, noiseLevel: 127, fadeEvery: 160, firstDelay: [4, 0, 0, 4], firstSlide: [255, 0, 0, 160], seed: 0 },
  0x2e: { delay1: 255, level1: 255, every1: 255, slide1: -1, end1: 0, delay2: 255, level2: 255, every2: 255, slide2: -1, end2: 0, delay3: 255, level3: 255, every3: 255, slide3: -1, end3: 0, noiseDelay: 16, jitter: 1, noiseLevel: 127, fadeEvery: 255, firstDelay: [255, 255, 255, 144], firstSlide: [0, 0, 0, 0], seed: 0 },
  0x37: { delay1: 1, level1: 63, every1: 5, slide1: 1, end1: 72, delay2: 4, level2: 127, every2: 255, slide2: 0, end2: 0, delay3: 0, level3: 0, every3: 0, slide3: 0, end3: 0, noiseDelay: 0, jitter: 0, noiseLevel: 0, fadeEvery: 0, firstDelay: [1, 4, 0, 0], firstSlide: [5, 255, 0, 0], seed: 0 },
  0x38: { delay1: 2, level1: 10, every1: 192, slide1: 1, end1: 192, delay2: 128, level2: 127, every2: 128, slide2: 16, end2: 16, delay3: 0, level3: 0, every3: 0, slide3: 0, end3: 0, noiseDelay: 48, jitter: 0, noiseLevel: 127, fadeEvery: 32, firstDelay: [2, 128, 0, 48], firstSlide: [192, 128, 0, 0], seed: 0 },
};

export const SIREN: Record<number, SirenParams> = {
  0x2f: { from: 224, to: 16, step: 2, cycles: 1, repeats: 16, back: 0, level: 255, fade: 8 },
  0x30: { from: 1, to: 128, step: 1, cycles: 3, repeats: 1, back: 0, level: 175, fade: 0 },
  0x31: { from: 32, to: 80, step: 1, cycles: 3, repeats: 255, back: 1, level: 255, fade: 0 },
  0x32: { from: 254, to: 4, step: 2, cycles: 4, repeats: 1, back: 0, level: 175, fade: 0 },
  0x33: { from: 72, to: 12, step: 1, cycles: 3, repeats: 16, back: 0, level: 255, fade: 8 },
};

export const BLEEPS: BleepsParams = { count: 48, cycles: 96, lowest: 12, range: 64, seed: 0 };

export const DROP: DropParams = { from: 17, step: 2, hold: 448 };

export const BUZZ: BuzzParams = { gap: 2, growth: 1, width: 896, hold: 380 };

export const STORM: StormParams = { interval: 48, swell: 4, fade: 1, seed: 42240, swoops: [[144, 16, 2, 20, 64], [180, 64, -1, 20, 48], [208, 50, 2, 16, 96], [238, 32, 2, 8, 84], [233, 84, -1, 32, 40], [192, 48, 2, 20, 88], [172, 32, 2, 8, 88], [166, 88, -1, 24, 34]] };

export const CLICKS: ClicksParams = { pattern: [1, 2, 3, 4, 6, 8, 12, 16, 32, 64, 96, 128, 160, 192], counts: [12, 12, 8, 8, 8, 4, 4, 4, 2, 1, 1, 1, 1, 1], level: 240 };

export const STAIRS: StairsParams = { delay: 255, speed: -320, rise: 32, turn: -32, fall: 1, end: 68 };

export const HUM: HumParams = { wave: [128, 140, 152, 165, 176, 188, 198, 208, 218, 226, 234, 240, 245, 250, 253, 254, 255, 254, 253, 250, 245, 240, 234, 226, 218, 208, 198, 188, 176, 165, 152, 140], from: 128, to: 32, count: 128, delay: 18 };
