import { GWAVE_SLIDERS, RETRIGGER_SLIDERS, renderGWave, renderRetriggered, type GWaveParams, type RetriggerParams } from './gwave.ts';
import {
  EXPLOSION_SLIDERS, BURST_SLIDERS, CRACKLE_SLIDERS, RUMBLE_SLIDERS, renderExplosion, renderBurst, renderCrackle, renderRumble,
  type ExplosionParams, type BurstParams, type CrackleParams, type RumbleParams,
} from './noise.ts';
import { PULSE_SLIDERS, renderPulse, type PulseParams } from './pulse.ts';
import {
  RISER_SLIDERS, RISING_SQUARE_SLIDERS, SCREAM_SLIDERS, SQUARE_SLIDERS, renderRiser, renderRisingSquare, renderScream, renderSquare,
  type RiserParams, type RisingSquareParams, type ScreamParams, type SquareParams,
} from './tones.ts';
import {
  burstRecipe, crackleRecipe, explosionRecipe, pulseRecipe, riserRecipe, risingSquareRecipe, rumbleRecipe, screamRecipe, squareRecipe, warpRecipe, wavetableRecipe,
} from '../recipes/templates.ts';
import type { Engine } from './types.ts';

export const wavetable: Engine<GWaveParams> = { sliders: GWAVE_SLIDERS, render: renderGWave, recipe: wavetableRecipe };
export const retriggered: Engine<RetriggerParams> = { sliders: RETRIGGER_SLIDERS, render: renderRetriggered, recipe: warpRecipe };
export const crackle: Engine<CrackleParams> = { sliders: CRACKLE_SLIDERS, render: renderCrackle, recipe: crackleRecipe };
export const burst: Engine<BurstParams> = { sliders: BURST_SLIDERS, render: renderBurst, recipe: burstRecipe };
export const rumble: Engine<RumbleParams> = { sliders: RUMBLE_SLIDERS, render: renderRumble, recipe: rumbleRecipe };
export const explosion: Engine<ExplosionParams> = { sliders: EXPLOSION_SLIDERS, render: renderExplosion, recipe: explosionRecipe };
export const pulse: Engine<PulseParams> = { sliders: PULSE_SLIDERS, render: renderPulse, recipe: pulseRecipe };
export const square: Engine<SquareParams> = { sliders: SQUARE_SLIDERS, render: renderSquare, recipe: squareRecipe };
export const risingSquare: Engine<RisingSquareParams> = { sliders: RISING_SQUARE_SLIDERS, render: renderRisingSquare, recipe: risingSquareRecipe };
export const riser: Engine<RiserParams> = { sliders: RISER_SLIDERS, render: renderRiser, recipe: riserRecipe };
export const scream: Engine<ScreamParams> = { sliders: SCREAM_SLIDERS, render: renderScream, recipe: screamRecipe };
