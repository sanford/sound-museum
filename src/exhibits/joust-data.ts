import type { FlapParams, FlutterParams } from '../engines/flutter.ts';
import type { GWaveParams } from '../engines/gwave.ts';
import type { BleepsParams, ClicksParams, HumParams, SirenParams, TrioParams } from '../engines/robot.ts';
import type { ScreechParams, SkidParams } from '../engines/walsh.ts';
import { WAVES } from './stargate-data.ts';

/** Settings for Joust's sounds, decoded from the original game. Keys are the game's command numbers. */

// Waveforms that Defender and Stargate do not have
const wave1 = [255, 255, 255, 255, 0, 0, 0, 0];
const wave2 = [0, 244, 0, 232, 0, 220, 0, 226, 0, 220, 0, 232, 0, 244, 0, 0];
const wave3 = [127, 176, 214, 232, 227, 201, 163, 123, 94, 84, 94, 123, 163, 201, 227, 232, 214, 176, 127, 76, 38, 20, 25, 51, 90, 129, 158, 168, 158, 129, 90, 51, 25, 20, 38, 76];
const wave4 = [128, 140, 152, 165, 176, 188, 198, 208, 218, 226, 234, 240, 245, 250, 253, 254, 255, 254, 253, 250, 245, 240, 234, 226, 218, 208, 198, 188, 176, 165, 152, 140];

export const JOUST_GWAVE: Record<number, GWaveParams> = {
  0x01: { wave: WAVES.sine72, cycles: 1, echoes: 1, echoDecay: 0, preDecay: 17, sweepStep: 1, sweepCount: 15, pattern: [8], quickShift: 3 },
  0x02: { wave: WAVES.sine72, cycles: 1, echoes: 2, echoDecay: 3, preDecay: 17, sweepStep: -1, sweepCount: 256, pattern: [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], quickShift: 3 },
  0x03: { wave: WAVES.sine8, cycles: 5, echoes: 1, echoDecay: 0, preDecay: 0, sweepStep: -3, sweepCount: 256, pattern: [64], quickShift: 3 },
  0x04: { wave: WAVES.step8, cycles: 1, echoes: 3, echoDecay: 1, preDecay: 0, sweepStep: 1, sweepCount: 256, pattern: [16, 8, 1], quickShift: 3 },
  0x05: { wave: WAVES.bright16, cycles: 6, echoes: 15, echoDecay: 5, preDecay: 3, sweepStep: 0, sweepCount: 2, pattern: [7, 8, 9, 10, 12, 8] },
  0x06: { wave: wave1, cycles: 4, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 16, 48, 96, 192, 224] },
  0x07: { wave: WAVES.sine8, cycles: 3, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: -1, sweepCount: 256, pattern: [8, 128, 16, 120, 24, 112, 32, 96, 40], quickShift: 3 },
  0x08: { wave: wave2, cycles: 2, echoes: 15, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 64, 2, 66, 3, 67, 4, 68, 5, 69, 6, 70, 7, 71, 8, 72, 9, 73, 10, 74, 11, 75] },
  0x09: { wave: WAVES.sine16, cycles: 1, echoes: 4, echoDecay: 0, preDecay: 208, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 80, 64, 48, 32, 16, 12, 10, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1] },
  0x0a: { wave: WAVES.soft16, cycles: 2, echoes: 5, echoDecay: 3, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 32, 40, 48, 56, 64, 72, 80] },
  0x0b: { wave: wave2, cycles: 3, echoes: 7, echoDecay: 2, preDecay: 3, sweepStep: 0, sweepCount: 256, pattern: [20, 24, 32, 48, 64, 80, 64, 48, 32, 16, 12, 10, 8, 7, 6, 5] },
  0x0c: { wave: WAVES.sine8, cycles: 1, echoes: 1, echoDecay: 4, preDecay: 3, sweepStep: -19, sweepCount: 9, pattern: [128, 124, 120, 116, 112, 116, 120, 124, 128], quickShift: 3 },
  0x0d: { wave: WAVES.sine16, cycles: 6, echoes: 1, echoDecay: 8, preDecay: 3, sweepStep: 14, sweepCount: 1, pattern: [12, 8, 128, 16, 120, 24, 112, 32, 96, 40, 88, 48, 80, 64] },
  0x0e: { wave: wave2, cycles: 1, echoes: 1, echoDecay: 2, preDecay: 0, sweepStep: -16, sweepCount: 5, pattern: [204, 187, 96, 16, 238, 170, 80, 0], quickShift: 3 },
  0x0f: { wave: WAVES.soft16, cycles: 3, echoes: 6, echoDecay: 2, preDecay: 6, sweepStep: 0, sweepCount: 256, pattern: [20, 24, 32, 48, 64, 80, 64, 48, 32, 16, 12, 10, 8, 7, 6, 5] },
  0x10: { wave: WAVES.sine72, cycles: 1, echoes: 2, echoDecay: 2, preDecay: 0, sweepStep: 3, sweepCount: 10, pattern: [16, 8, 1], quickShift: 3 },
  0x11: { wave: wave3, cycles: 3, echoes: 4, echoDecay: 0, preDecay: 0, sweepStep: 4, sweepCount: 2, pattern: [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], quickShift: 3 },
  0x12: { wave: WAVES.sine16, cycles: 15, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: -1, sweepCount: 16, pattern: [64, 16, 8, 1], quickShift: 3 },
  0x13: { wave: WAVES.sine8, cycles: 1, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: 10, sweepCount: 256, pattern: [8], quickShift: 3 },
  0x14: { wave: WAVES.sine8, cycles: 1, echoes: 2, echoDecay: 3, preDecay: 0, sweepStep: -1, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 16, 48, 96, 192, 224, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], quickShift: 3 },
  0x15: { wave: WAVES.step8, cycles: 2, echoes: 2, echoDecay: 2, preDecay: 0, sweepStep: -2, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 16, 48, 96, 192, 224, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12], quickShift: 3 },
};

export const JOUST_TRIO: Record<number, TrioParams> = {
  0x17: { delay1: 48, level1: 127, every1: 1, slide1: 127, end1: 2, delay2: 0, level2: 0, every2: 0, slide2: 0, end2: 0, delay3: 0, level3: 0, every3: 0, slide3: 0, end3: 0, noiseDelay: 0, jitter: 0, noiseLevel: 0, fadeEvery: 0, firstDelay: [48, 0, 0, 0], firstSlide: [1, 0, 0, 0], seed: 0 },
  0x18: { delay1: 4, level1: 127, every1: 255, slide1: 0, end1: 0, delay2: 0, level2: 0, every2: 0, slide2: 0, end2: 0, delay3: 0, level3: 0, every3: 0, slide3: 0, end3: 0, noiseDelay: 4, jitter: 0, noiseLevel: 127, fadeEvery: 160, firstDelay: [4, 0, 0, 4], firstSlide: [255, 0, 0, 160], seed: 0 },
  0x19: { delay1: 255, level1: 255, every1: 255, slide1: -1, end1: 0, delay2: 255, level2: 255, every2: 255, slide2: -1, end2: 0, delay3: 255, level3: 255, every3: 255, slide3: -1, end3: 0, noiseDelay: 16, jitter: 1, noiseLevel: 127, fadeEvery: 255, firstDelay: [255, 255, 255, 144], firstSlide: [0, 0, 0, 0], seed: 0 },
};

export const JOUST_SIREN: Record<number, SirenParams> = {
  0x1a: { from: 1, to: 128, step: 1, cycles: 3, repeats: 1, back: 0, level: 175, fade: 0 },
  0x1b: { from: 72, to: 12, step: 1, cycles: 3, repeats: 16, back: 0, level: 255, fade: 8 },
};

export const JOUST_BLEEPS: BleepsParams = { count: 48, cycles: 96, lowest: 12, range: 64, seed: 0 };

export const JOUST_CLICKS: ClicksParams = { pattern: [1, 2, 3, 4, 6, 8, 12, 16, 32, 64, 96, 128, 160, 192], counts: [12, 12, 8, 8, 8, 4, 4, 4, 2, 1, 1, 1, 1, 1], level: 240 };

export const JOUST_HUM: HumParams = { wave: wave4, from: 128, to: 32, count: 128, delay: 18 };

export const JOUST_FLAP: FlapParams = { count: 4, level: 32, levelStep: 8, delayStep: -1, delay: 32, count2: 16, level2: 240, levelStep2: -16, delayStep2: 1, delay2: 1, seed: 55609 };

export const JOUST_FLUTTER: Record<number, FlutterParams> = {
  0x21: { count: 13, level: 64, levelStep: 16, delayStep: -1, delay: 18, seed: 55609 },
  0x22: { count: 8, level: 168, levelStep: -24, delayStep: 1, delay: 8, seed: 55609 },
  0x23: { count: 4, level: 168, levelStep: -24, delayStep: 1, delay: 16, seed: 55609 },
};

export const JOUST_SCREECH: Record<number, ScreechParams> = {
  0x24: { delay: 60, rise: 15, hold: 99, fall: 80, shakes: 13, fall2: 64, shakes2: 4, depth: 1, strength: 1, passes: 16 },
  0x25: { delay: 28, rise: 0, hold: 0, fall: 80, shakes: 13, fall2: 64, shakes2: 4, depth: 1, strength: 1, passes: 16 },
};

export const JOUST_SKID: Record<number, SkidParams> = {
  0x26: { delay: 48, stutters: 4, drift: 0, rise: 32, shakes: 8, depth: 2, fifth: 48, sixth: 32 },
  0x27: { delay: 49, stutters: 1, drift: 6, rise: 32, shakes: 8, depth: 2, fifth: 48, sixth: 32 },
};
