import { GWAVE_SLIDERS, RETRIGGER_SLIDERS, renderGWave, renderRetriggered, type GWaveParams, type RetriggerParams } from './gwave.ts';
import {
  BOMB_SLIDERS, BURST_SLIDERS, CRACKLE_SLIDERS, RUMBLE_SLIDERS, renderBomb, renderBurst, renderCrackle, renderRumble,
  type BombParams, type BurstParams, type CrackleParams, type RumbleParams,
} from './noise.ts';
import { PULSE_SLIDERS, renderPulse, type PulseParams } from './pulse.ts';
import type { Engine } from './types.ts';

export const wavetable: Engine<GWaveParams> = { sliders: GWAVE_SLIDERS, render: renderGWave };
export const retriggered: Engine<RetriggerParams> = { sliders: RETRIGGER_SLIDERS, render: renderRetriggered };
export const crackle: Engine<CrackleParams> = { sliders: CRACKLE_SLIDERS, render: renderCrackle };
export const burst: Engine<BurstParams> = { sliders: BURST_SLIDERS, render: renderBurst };
export const rumble: Engine<RumbleParams> = { sliders: RUMBLE_SLIDERS, render: renderRumble };
export const bomb: Engine<BombParams> = { sliders: BOMB_SLIDERS, render: renderBomb };
export const pulse: Engine<PulseParams> = { sliders: PULSE_SLIDERS, render: renderPulse };
