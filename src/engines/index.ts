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
import {
  BLEEPS_SLIDERS, BUZZ_SLIDERS, CLICKS_SLIDERS, DROP_SLIDERS, HUM_SLIDERS, SIREN_SLIDERS, STAIRS_SLIDERS, STORM_SLIDERS, TRIO_SLIDERS,
  renderBleeps, renderBuzz, renderClicks, renderDrop, renderHum, renderSiren, renderStairs, renderStorm, renderTrio,
  type BleepsParams, type BuzzParams, type ClicksParams, type DropParams, type HumParams, type SirenParams, type StairsParams, type StormParams, type TrioParams,
} from './robot.ts';
import {
  bleepsRecipe, buzzRecipe, clicksRecipe, dropRecipe, humRecipe, sirenRecipe, stairsRecipe, stormRecipe, trioRecipe,
} from '../recipes/robot.ts';
import { FLAP_SLIDERS, FLUTTER_SLIDERS, renderFlap, renderFlutter, type FlapParams, type FlutterParams } from './flutter.ts';
import { BELLOW_SLIDERS, FANFARE_SLIDERS, SCREECH_SLIDERS, SKID_SLIDERS, renderBellow, renderFanfare, renderScreech, renderSkid, type BellowParams, type FanfareParams, type ScreechParams, type SkidParams } from './walsh.ts';
import { DRONE_SLIDERS, ORGAN_SLIDERS, STATIC_SLIDERS, renderDrone, renderOrgan, renderStatic, type DroneParams, type OrganParams, type StaticParams } from './sinistar.ts';
import { bellowRecipe, droneRecipe, fanfareRecipe, organRecipe, staticRecipe } from '../recipes/sinistar.ts';
import { flapRecipe, flutterRecipe, screechRecipe, skidRecipe } from '../recipes/joust.ts';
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
export const siren: Engine<SirenParams> = { sliders: SIREN_SLIDERS, render: renderSiren, recipe: sirenRecipe };
export const bleeps: Engine<BleepsParams> = { sliders: BLEEPS_SLIDERS, render: renderBleeps, recipe: bleepsRecipe };
export const drop: Engine<DropParams> = { sliders: DROP_SLIDERS, render: renderDrop, recipe: dropRecipe };
export const buzz: Engine<BuzzParams> = { sliders: BUZZ_SLIDERS, render: renderBuzz, recipe: buzzRecipe };
export const clicks: Engine<ClicksParams> = { sliders: CLICKS_SLIDERS, render: renderClicks, recipe: clicksRecipe };
export const stairs: Engine<StairsParams> = { sliders: STAIRS_SLIDERS, render: renderStairs, recipe: stairsRecipe };
export const hum: Engine<HumParams> = { sliders: HUM_SLIDERS, render: renderHum, recipe: humRecipe };
export const trio: Engine<TrioParams> = { sliders: TRIO_SLIDERS, render: renderTrio, recipe: trioRecipe };
export const storm: Engine<StormParams> = { sliders: STORM_SLIDERS, render: renderStorm, recipe: stormRecipe };
export const flutter: Engine<FlutterParams> = { sliders: FLUTTER_SLIDERS, render: renderFlutter, recipe: flutterRecipe };
export const flap: Engine<FlapParams> = { sliders: FLAP_SLIDERS, render: renderFlap, recipe: flapRecipe };
export const screech: Engine<ScreechParams> = { sliders: SCREECH_SLIDERS, render: renderScreech, recipe: screechRecipe };
export const skid: Engine<SkidParams> = { sliders: SKID_SLIDERS, render: renderSkid, recipe: skidRecipe };
export const organ: Engine<OrganParams> = { sliders: ORGAN_SLIDERS, render: renderOrgan, recipe: organRecipe };
export const drone: Engine<DroneParams> = { sliders: DRONE_SLIDERS, render: renderDrone, recipe: droneRecipe };
export const crackling: Engine<StaticParams> = { sliders: STATIC_SLIDERS, render: renderStatic, recipe: staticRecipe };
export const fanfare: Engine<FanfareParams> = { sliders: FANFARE_SLIDERS, render: renderFanfare, recipe: fanfareRecipe };
export const bellow: Engine<BellowParams> = { sliders: BELLOW_SLIDERS, render: renderBellow, recipe: bellowRecipe };
