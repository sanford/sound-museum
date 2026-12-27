import type { GWaveParams } from '../engines/gwave.ts';
import { STARGATE_GWAVE } from './stargate-data.ts';

export interface Sound { command: number; name: string; note: string; params: GWaveParams }

/**
 * Names are only given where we have watched the running game send the command for that event.
 * The rest stay numbered until they are traced.
 */
const TRACED: Record<number, { name: string; note: string }> = {
  0x0a: {
    name: 'Start',
    note: 'Pressing 1 Player Start. One 72-sample sine wave plays 256 times. After every pass each sample loses a sixteenth of its original value and wraps round below zero, so the smooth wave breaks into jagged harmonics as it goes.',
  },
};

export const stargate = {
  title: 'Stargate',
  credit: 'Williams Electronics, 1981',
  clock: 3579545 / 4,
  sounds: STARGATE_GWAVE.map(({ command, params }): Sound => ({
    command,
    params,
    ...(TRACED[command] ?? {
      name: `Sound ${command.toString(16).toUpperCase().padStart(2, '0')}`,
      note: 'Decoded from the sound board. We have not yet confirmed which game event triggers it.',
    }),
  })).sort((a, b) => Number(b.command in TRACED) - Number(a.command in TRACED)),
};
