import { explainBurst, explainCrackle, explainExplosion, explainFlap, explainFlutter, explainRumble } from '../analysis/noise.ts';
import { explainEffect, explainMunch, explainWilt } from '../analysis/pacman.ts';
import { explainChime, explainHop, explainOctaves, explainPing, explainRide, explainScramble, explainSplat, explainSpring, explainSwoop, explainThwack, explainTwinkle, explainUnwind, explainWhistle } from '../analysis/qbert.ts';
import { explainBleeps, explainBuzz, explainClicks, explainDrop, explainHum, explainSiren, explainStairs, explainStorm, explainTrio } from '../analysis/robot.ts';
import { explainDrone, explainOrgan, explainStatic } from '../analysis/sinistar.ts';
import { explainPulse, explainRiser, explainRisingSquare, explainScream, explainSquare } from '../analysis/tones.ts';
import { explainBellow, explainFanfare, explainScreech, explainSkid } from '../analysis/walsh.ts';
import { explainRetriggered, explainWavetable } from '../analysis/wavetable.ts';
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
import * as c from './pacman.ts';
import * as cr from '../recipes/pacman.ts';
import { explainChatter, explainYell } from '../analysis/voicebox.ts';
import { chatterRecipe, yellRecipe } from '../recipes/voicebox.ts';
import { CHATTER_SLIDERS, renderChatter, renderYell, YELL_SLIDERS, type ChatterParams, type YellParams } from './voicebox.ts';
import * as q from './qbert.ts';
import * as qr from '../recipes/qbert.ts';
import type { Engine } from './types.ts';

export const wavetable: Engine<GWaveParams> = { sliders: GWAVE_SLIDERS, render: renderGWave, recipe: wavetableRecipe, explain: explainWavetable };
export const retriggered: Engine<RetriggerParams> = { sliders: RETRIGGER_SLIDERS, render: renderRetriggered, recipe: warpRecipe, explain: explainRetriggered };
export const crackle: Engine<CrackleParams> = { sliders: CRACKLE_SLIDERS, render: renderCrackle, recipe: crackleRecipe, explain: explainCrackle };
export const burst: Engine<BurstParams> = { sliders: BURST_SLIDERS, render: renderBurst, recipe: burstRecipe, explain: explainBurst };
export const rumble: Engine<RumbleParams> = { sliders: RUMBLE_SLIDERS, render: renderRumble, recipe: rumbleRecipe, explain: explainRumble };
export const explosion: Engine<ExplosionParams> = { sliders: EXPLOSION_SLIDERS, render: renderExplosion, recipe: explosionRecipe, explain: explainExplosion };
export const pulse: Engine<PulseParams> = { sliders: PULSE_SLIDERS, render: renderPulse, recipe: pulseRecipe, explain: explainPulse };
export const square: Engine<SquareParams> = { sliders: SQUARE_SLIDERS, render: renderSquare, recipe: squareRecipe, explain: explainSquare };
export const risingSquare: Engine<RisingSquareParams> = { sliders: RISING_SQUARE_SLIDERS, render: renderRisingSquare, recipe: risingSquareRecipe, explain: explainRisingSquare };
export const riser: Engine<RiserParams> = { sliders: RISER_SLIDERS, render: renderRiser, recipe: riserRecipe, explain: explainRiser };
export const scream: Engine<ScreamParams> = { sliders: SCREAM_SLIDERS, render: renderScream, recipe: screamRecipe, explain: explainScream };
export const siren: Engine<SirenParams> = { sliders: SIREN_SLIDERS, render: renderSiren, recipe: sirenRecipe, explain: explainSiren };
export const bleeps: Engine<BleepsParams> = { sliders: BLEEPS_SLIDERS, render: renderBleeps, recipe: bleepsRecipe, explain: explainBleeps };
export const drop: Engine<DropParams> = { sliders: DROP_SLIDERS, render: renderDrop, recipe: dropRecipe, explain: explainDrop };
export const buzz: Engine<BuzzParams> = { sliders: BUZZ_SLIDERS, render: renderBuzz, recipe: buzzRecipe, explain: explainBuzz };
export const clicks: Engine<ClicksParams> = { sliders: CLICKS_SLIDERS, render: renderClicks, recipe: clicksRecipe, explain: explainClicks };
export const stairs: Engine<StairsParams> = { sliders: STAIRS_SLIDERS, render: renderStairs, recipe: stairsRecipe, explain: explainStairs };
export const hum: Engine<HumParams> = { sliders: HUM_SLIDERS, render: renderHum, recipe: humRecipe, explain: explainHum };
export const trio: Engine<TrioParams> = { sliders: TRIO_SLIDERS, render: renderTrio, recipe: trioRecipe, explain: explainTrio };
export const storm: Engine<StormParams> = { sliders: STORM_SLIDERS, render: renderStorm, recipe: stormRecipe, explain: explainStorm };
export const flutter: Engine<FlutterParams> = { sliders: FLUTTER_SLIDERS, render: renderFlutter, recipe: flutterRecipe, explain: explainFlutter };
export const flap: Engine<FlapParams> = { sliders: FLAP_SLIDERS, render: renderFlap, recipe: flapRecipe, explain: explainFlap };
export const screech: Engine<ScreechParams> = { sliders: SCREECH_SLIDERS, render: renderScreech, recipe: screechRecipe, explain: explainScreech };
export const skid: Engine<SkidParams> = { sliders: SKID_SLIDERS, render: renderSkid, recipe: skidRecipe, explain: explainSkid };
export const organ: Engine<OrganParams> = { sliders: ORGAN_SLIDERS, render: renderOrgan, recipe: organRecipe, explain: explainOrgan };
export const drone: Engine<DroneParams> = { sliders: DRONE_SLIDERS, render: renderDrone, recipe: droneRecipe, explain: explainDrone };
export const crackling: Engine<StaticParams> = { sliders: STATIC_SLIDERS, render: renderStatic, recipe: staticRecipe, explain: explainStatic };
export const fanfare: Engine<FanfareParams> = { sliders: FANFARE_SLIDERS, render: renderFanfare, recipe: fanfareRecipe, explain: explainFanfare };
export const bellow: Engine<BellowParams> = { sliders: BELLOW_SLIDERS, render: renderBellow, recipe: bellowRecipe, explain: explainBellow };
export const hop: Engine<q.HopParams> = { sliders: q.HOP_SLIDERS, render: q.renderHop, recipe: qr.hopRecipe, explain: explainHop };
export const spring: Engine<q.SpringParams> = { sliders: q.SPRING_SLIDERS, render: q.renderSpring, recipe: qr.springRecipe, explain: explainSpring };
export const swoop: Engine<q.SwoopParams> = { sliders: q.SWOOP_SLIDERS, render: q.renderSwoop, recipe: qr.swoopRecipe, explain: explainSwoop };
export const ping: Engine<q.PingParams> = { sliders: q.PING_SLIDERS, render: q.renderPing, recipe: qr.pingRecipe, explain: explainPing };
export const thwack: Engine<q.ThwackParams> = { sliders: q.THWACK_SLIDERS, render: q.renderThwack, recipe: qr.thwackRecipe, explain: explainThwack };
export const scramble: Engine<q.ScrambleParams> = { sliders: q.SCRAMBLE_SLIDERS, render: q.renderScramble, recipe: qr.scrambleRecipe, explain: explainScramble };
export const splat: Engine<q.SplatParams> = { sliders: q.SPLAT_SLIDERS, render: q.renderSplat, recipe: qr.splatRecipe, explain: explainSplat };
export const chatter: Engine<ChatterParams> = { sliders: CHATTER_SLIDERS, render: renderChatter, recipe: chatterRecipe, explain: explainChatter };
export const yell: Engine<YellParams> = { sliders: YELL_SLIDERS, render: renderYell, recipe: yellRecipe, explain: explainYell };
export const whistle: Engine<q.WhistleParams> = { sliders: q.WHISTLE_SLIDERS, render: q.renderWhistle, recipe: qr.whistleRecipe, explain: explainWhistle };
export const chime: Engine<q.ChimeParams> = { sliders: q.CHIME_SLIDERS, render: q.renderChime, recipe: qr.chimeRecipe, explain: explainChime };
export const ride: Engine<q.RideParams> = { sliders: q.RIDE_SLIDERS, render: q.renderRide, recipe: qr.rideRecipe, explain: explainRide };
export const twinkle: Engine<q.TwinkleParams> = { sliders: q.TWINKLE_SLIDERS, render: q.renderTwinkle, recipe: qr.twinkleRecipe, explain: explainTwinkle };
export const unwind: Engine<q.UnwindParams> = { sliders: q.UNWIND_SLIDERS, render: q.renderUnwind, recipe: qr.unwindRecipe, explain: explainUnwind };
export const octaves: Engine<q.OctavesParams> = { sliders: q.OCTAVES_SLIDERS, render: q.renderOctaves, recipe: qr.octavesRecipe, explain: explainOctaves };
const waves = { top: 15, presets: { Smooth: c.CHIP_WAVES.smooth, Bumpy: c.CHIP_WAVES.bumpy, 'Two hills': c.CHIP_WAVES.hills, Jagged: c.CHIP_WAVES.jagged, Shiver: c.CHIP_WAVES.shiver, Buzz: c.CHIP_WAVES.buzz, Triangle: c.CHIP_WAVES.triangle } };
export const effect: Engine<c.EffectParams> = { sliders: c.EFFECT_SLIDERS, render: c.renderEffect, recipe: cr.effectRecipe, explain: explainEffect, waves };
export const munch: Engine<c.MunchParams> = { sliders: c.MUNCH_SLIDERS, render: c.renderMunch, recipe: cr.munchRecipe, explain: explainMunch, waves };
export const wilt: Engine<c.WiltParams> = { sliders: c.WILT_SLIDERS, render: c.renderWilt, recipe: cr.wiltRecipe, explain: explainWilt, waves };
