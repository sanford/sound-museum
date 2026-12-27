import type { GWaveParams } from '../engines/gwave.ts';
import type { RumbleParams } from '../engines/noise.ts';
import type { DroneParams, OrganParams, StaticParams } from '../engines/sinistar.ts';
import type { BellowParams, FanfareParams } from '../engines/walsh.ts';
import { WAVES } from './stargate-data.ts';

/** Settings for Sinistar's sounds, decoded from the original game. Keys are the game's command numbers. */

// Waveforms that Defender and Stargate do not have
const wave1 = [0, 80, 96, 176, 32, 32, 240, 144, 128, 192, 80, 112];
const wave2 = [128, 64, 41, 27, 16, 9, 6, 4, 7, 12, 18, 30, 48, 73, 164, 201, 223, 235, 246, 251, 255, 255, 251, 245, 234, 221, 199, 155];
const wave3 = [64, 9, 53, 12, 41, 15, 32];

export const SINISTAR_GWAVE: Record<number, GWaveParams> = {
  0x10: { wave: WAVES.sine16, cycles: 4, echoes: 7, echoDecay: 1, preDecay: 9, sweepStep: 0, sweepCount: 256, pattern: [8, 64, 8, 64, 8, 64, 8, 64, 8, 64], half: 1 },
  0x11: { wave: wave1, cycles: 1, echoes: 1, echoDecay: 0, preDecay: 6, sweepStep: 2, sweepCount: 32, pattern: [1, 2, 3], half: 1, quickShift: 7 },
  0x12: { wave: WAVES.square16, cycles: 1, echoes: 1, echoDecay: 0, preDecay: 11, sweepStep: 1, sweepCount: 32, pattern: [1, 2, 3, 4], half: 1, quickShift: 7 },
  0x14: { wave: wave2, cycles: 2, echoes: 1, echoDecay: 0, preDecay: 9, sweepStep: 0, sweepCount: 256, pattern: [1, 48, 40, 48], half: 1 },
  0x15: { wave: WAVES.sine8, cycles: 6, echoes: 1, echoDecay: 0, preDecay: 9, sweepStep: 0, sweepCount: 256, pattern: [30, 2, 27, 4, 35, 7, 29, 1, 34, 3, 25, 9, 31, 6, 26, 5, 28, 11, 33, 8, 32, 10], half: 1 },
  0x16: { wave: WAVES.sine72, cycles: 1, echoes: 1, echoDecay: 0, preDecay: 17, sweepStep: 1, sweepCount: 15, pattern: [8], half: 1, quickShift: 7 },
  0x17: { wave: WAVES.sine16, cycles: 15, echoes: 1, echoDecay: 1, preDecay: 9, sweepStep: -1, sweepCount: 5, pattern: [64, 16, 8, 1], half: 1, quickShift: 7 },
  0x18: { wave: wave3, cycles: 1, echoes: 15, echoDecay: 0, preDecay: 9, sweepStep: 0, sweepCount: 256, pattern: [8, 128, 16, 120, 24, 112, 32, 96, 40, 88, 48, 80, 64, 72], half: 1 },
  0x19: { wave: WAVES.sine8, cycles: 8, echoes: 6, echoDecay: 2, preDecay: 0, sweepStep: 2, sweepCount: 38, pattern: [3, 4, 36], half: 1, quickShift: 7 },
  0x1a: { wave: wave3, cycles: 8, echoes: 256, echoDecay: 4, preDecay: 11, sweepStep: 64, sweepCount: 1, pattern: [38, 3], half: 1 },
  0x1b: { wave: wave2, cycles: 8, echoes: 8, echoDecay: 15, preDecay: 144, sweepStep: 19, sweepCount: 183, pattern: [40, 1, 2, 38], half: 1, quickShift: 7 },
  0x1c: { wave: WAVES.step8, cycles: 8, echoes: 1, echoDecay: 1, preDecay: 9, sweepStep: 0, sweepCount: 256, pattern: [8, 64, 1, 2, 3, 4, 32, 24, 32, 1, 1, 48, 40, 48, 30, 2, 27, 4, 35, 7], half: 1 },
  0x1d: { wave: WAVES.sine8, cycles: 4, echoes: 7, echoDecay: 0, preDecay: 9, sweepStep: 0, sweepCount: 256, pattern: [64, 1, 62, 3, 60, 5, 58, 7, 56, 9, 53, 12, 50, 15, 47, 18, 44, 21, 40, 25, 36, 29, 32, 33, 32, 33], half: 1 },
};

export const SINISTAR_RUMBLE: Record<number, RumbleParams> = {
  0x07: { speed: 192, randomSpeed: 0, slows: 1, segment: 128, slowShift: 3, hold: 20, seed: 15360 },
  0x08: { speed: 255, randomSpeed: 1, slows: 1, segment: 4000, slowShift: 3, hold: 20, seed: 15360 },
  0x0c: { speed: 255, randomSpeed: 1, slows: 1, segment: 1000, slowShift: 3, hold: 20, seed: 15360 },
};

export const SINISTAR_ORGAN: OrganParams = { voices: 3, delay1: 71, count1: 1532, delay2: 18, count2: 4592, delay3: 41, count3: 1822 };

export const SINISTAR_FANFARE: FanfareParams = { delay: 100, waver: 256, width: 4, wavers: 32, strength: 31, rounds: 31 };

export const SINISTAR_BELLOW: BellowParams = { delay: 150, slide: 512, width: 20, heave: 8, passes: 4, buzz: 16 };

export const SINISTAR_DRONE: DroneParams = { delay: 256, low: 96, high: 127, hold: 100 };

export const SINISTAR_STATIC: Record<number, StaticParams> = {
  0x09: { pattern: [0, 48, 24, 24, 72, 48, 48, 96, 72, 72, 120, 96], flips: 64, seed: 15360, rounds: 1 },
  0x0a: { pattern: [127, 192, 255, 127, 63], flips: 64, seed: 15360 },
};
