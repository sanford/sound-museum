import type { GWaveParams } from '../engines/gwave.ts';

/** Waveforms and settings for Stargate's 13 wavetable sounds, decoded from the original game. */
export const WAVES = {
  sine8: [127, 217, 255, 217, 127, 36, 0, 36],
  step8: [0, 64, 128, 0, 255, 0, 128, 64],
  sine16: [127, 176, 217, 245, 255, 245, 217, 176, 127, 78, 36, 9, 0, 9, 36, 78],
  bright16: [127, 197, 236, 231, 191, 141, 109, 106, 127, 148, 146, 113, 64, 23, 18, 57],
  square16: [255, 255, 255, 255, 0, 0, 0, 0, 255, 255, 255, 255, 0, 0, 0, 0],
  sine72: [138, 149, 160, 171, 181, 191, 200, 209, 218, 225, 232, 238, 243, 247, 251, 253, 254, 255, 254, 253, 251, 247, 243, 238, 232, 225, 218, 209, 200, 191, 181, 171, 160, 149, 138, 127, 117, 106, 95, 84, 74, 64, 55, 46, 37, 30, 23, 17, 12, 8, 4, 2, 1, 0, 1, 2, 4, 8, 12, 17, 23, 30, 37, 46, 55, 64, 74, 84, 95, 106, 117, 127],
  soft16: [89, 123, 152, 172, 179, 172, 152, 123, 89, 55, 25, 6, 0, 6, 25, 55],
};

export const STARGATE_GWAVE: { command: number; params: GWaveParams }[] = [
  { command: 0x01, params: { wave: WAVES.square16, cycles: 1, echoes: 8, echoDecay: 2, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 1, 2, 2, 4, 4, 8, 8, 16, 32, 40, 48, 56, 64, 72, 80, 96, 112, 128, 160, 176, 192] } },
  { command: 0x02, params: { wave: WAVES.sine72, cycles: 2, echoes: 1, echoDecay: 0, preDecay: 26, sweepStep: -1, sweepCount: 256, pattern: [1, 1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 48, 64, 80, 64, 48, 32, 16, 12, 10, 8, 7, 6, 5, 4, 3, 2, 2, 1, 1, 1] } },
  { command: 0x03, params: { wave: WAVES.sine72, cycles: 1, echoes: 1, echoDecay: 0, preDecay: 17, sweepStep: 1, sweepCount: 15, pattern: [8] } },
  { command: 0x04, params: { wave: WAVES.step8, cycles: 1, echoes: 1, echoDecay: 3, preDecay: 0, sweepStep: 1, sweepCount: 256, pattern: [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] } },
  { command: 0x05, params: { wave: WAVES.sine16, cycles: 4, echoes: 15, echoDecay: 1, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [8, 64, 8, 64, 8, 64, 8, 64, 8, 64, 8, 64, 8, 64, 8, 64, 8, 64, 8, 64] } },
  { command: 0x06, params: { wave: WAVES.sine72, cycles: 1, echoes: 4, echoDecay: 4, preDecay: 0, sweepStep: 0, sweepCount: 256, pattern: [1, 2, 4, 8, 9, 10, 11, 12, 14, 15, 16, 18, 20, 22, 64] } },
  { command: 0x07, params: { wave: WAVES.sine72, cycles: 1, echoes: 2, echoDecay: 3, preDecay: 17, sweepStep: -1, sweepCount: 256, pattern: [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12] } },
  { command: 0x08, params: { wave: WAVES.sine8, cycles: 5, echoes: 1, echoDecay: 0, preDecay: 0, sweepStep: -3, sweepCount: 256, pattern: [64] } },
  { command: 0x09, params: { wave: WAVES.step8, cycles: 1, echoes: 3, echoDecay: 1, preDecay: 0, sweepStep: 1, sweepCount: 256, pattern: [16, 8, 1] } },
  { command: 0x0a, params: { wave: WAVES.sine72, cycles: 1, echoes: 256, echoDecay: 1, preDecay: 1, sweepStep: 1, sweepCount: 1, pattern: [8] } },
  { command: 0x0b, params: { wave: WAVES.bright16, cycles: 6, echoes: 15, echoDecay: 5, preDecay: 3, sweepStep: 0, sweepCount: 2, pattern: [7, 8, 9, 10, 12, 8] } },
  { command: 0x0c, params: { wave: WAVES.sine8, cycles: 10, echoes: 6, echoDecay: 1, preDecay: 2, sweepStep: 0, sweepCount: 2, pattern: [23, 24, 25, 26, 27, 28] } },
  { command: 0x0d, params: { wave: WAVES.sine16, cycles: 15, echoes: 1, echoDecay: 1, preDecay: 0, sweepStep: -1, sweepCount: 16, pattern: [64, 16, 8, 1] } },
];

/** Preset 14 can't be played directly; only the retrigger command ($12) uses it. */
export const WARP_PRESET: GWaveParams = { wave: WAVES.step8, cycles: 1, echoes: 3, echoDecay: 1, preDecay: 0, sweepStep: -1, sweepCount: 256, pattern: [160, 152, 144, 136, 128, 120, 112, 104, 96, 88, 80, 68, 64] };
