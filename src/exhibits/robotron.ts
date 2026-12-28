import { chain, type Step } from '../engines/chain.ts';
import { POWER_ON_SEED } from '../engines/dac.ts';
import { bleeps, buzz, clicks, crackle, drop, hum, retriggered, risingSquare, rumble, siren, stairs, storm, trio, wavetable } from '../engines/index.ts';
import type { RumbleParams } from '../engines/noise.ts';
import type { Engine } from '../engines/types.ts';
import { BLEEPS, BUZZ, CLICKS, DROP, HUM, ROBOTRON_GWAVE, SIREN, STAIRS, STORM, TRIO } from './robotron-data.ts';
import { stargate } from './stargate.ts';
import { files, SOUND_SOURCE, WILLIAMS_BOARD, type Exhibit, type Params, type Sound } from './types.ts';

const seed = POWER_ON_SEED;

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P, frames?: number, repeats = 1): Sound {
  const { slug, picture, icon } = files('robotron', name, !name.startsWith('Sound '));
  // The coin sounds share a picture of the title screen, with its border of Williams coins.
  return { name, note, slug, picture: name.startsWith('Coin ') ? 'robotron/coin.png' : picture, icon, engine: engine as unknown as Engine<Params>, params: params as unknown as Params, slot: frames ? { frames, repeats } : undefined,
    recipes: (p) => [engine.recipe(p as unknown as P)] };
}

/** Robotron's board still holds Stargate's sounds, and the game reuses many of them for something new. */
function reused(name: string, note: string, from: string, frames?: number, repeats?: number): Sound {
  const { engine, params } = stargate.sounds.find((s) => s.name === from)!;
  return sound(name, note, engine, params, frames, repeats);
}

/** The part of a chain that plays one of Stargate's sounds. */
function step(label: string, from: string, repeats?: number): Step {
  const { engine, params } = stargate.sounds.find((s) => s.name === from)!;
  return { label, engine: engine as unknown as Engine<never>, params, repeats };
}

/** Stargate's explosion. Robotron's version of the program can also set a slowest speed, which costs a little time. */
const EXPLOSION: RumbleParams = { speed: 255, randomSpeed: 1, slows: 1, segment: 1000, slowShift: 3, slowest: 0, hold: 20, seed };
const LONG_RUMBLE: RumbleParams = { ...EXPLOSION, speed: 64, segment: 4096, slowest: 1 };
const explode = (repeats?: number): Step => ({ label: 'Explosion', engine: rumble as unknown as Engine<never>, params: EXPLOSION, repeats });
const own = <P extends object>(label: string, engine: Engine<P>, params: P, repeats?: number): Step => ({ label, engine: engine as unknown as Engine<never>, params, repeats });

const LASER_NOISE = 'Laser noise', HISS = 'Rising hiss', CRACKLE = 'Crackle';
const UNUSED = 'This is one of the sounds added for Robotron, but we haven’t found anything in the game that plays it.';

export const robotron: Exhibit = {
  id: 'robotron',
  title: 'Robotron: 2084',
  logo: { moving: 'robotron/title.webp', still: 'robotron/title.png' },
  credit: 'Williams Electronics',
  year: 1982,
  clock: stargate.clock,
  groups: [
    ['Game', ['1 Player Start', '2 Player Start', 'Wave start', 'Extra man', 'High score']],
    ['Coins', ['Coin 1', 'Coin 2', 'Coin 3', 'Coin 4', 'Coin 5', 'Coin 6', 'Coin 7', 'Coin 8']],
    ['You and the family', ['Fire', 'Player death', 'Human saved', 'Human killed', 'Human reprogrammed']],
    ['Robotrons appear and fire', ['Grunts march', 'Enforcer appears', 'Enforcer shot', 'Prog appears', 'Brain missile', 'Tank appears', 'Tank shot', 'Shell bounce']],
    ['Robotrons hit', ['Grunt hit', 'Electrode hit', 'Hulk hit', 'Spheroid hit', 'Enforcer hit', 'Spark hit', 'Brain hit', 'Prog hit', 'Missile hit', 'Quark hit', 'Tank hit', 'Shell hit']],
    ['Unassigned', ['21', '22', '23', '26', '29', '2A', '2B', '2C', '2E', '2F', '30', '31', '32', '33', '34', '37', '38', '39', '3B'].map((c) => `Sound ${c}`)],
  ],
  notes: {
    text: [
      'There’s no sound chip. A small computer on its own board works out every point of the waveform and sends it straight to the speaker circuit, one number at a time. Pitch comes from how long the program waits between numbers, so every instruction affects the sound.',
      'Robotron uses the same sound hardware as Defender and Stargate, but its ROM is twice the size: 4 KB instead of 2. The first half of the command list is Stargate’s, with the same waveforms and settings. Nearly all the rest is new, and brings the total from 31 commands to 63.',
      'The new sounds do things the older ones couldn’t. One adds three sliding square waves together with noise on top. Another repeats itself more quietly each time, like an echo. The High score sound strings together a swooping staircase wave, a slow buzz, a fading hum, two crackles and a long rumble.',
      'The game gets many of its effects by reusing old sounds. The laser from Stargate is now the start of a Grunt blowing up, the Stargate Warp is a human being reprogrammed, and a sound we couldn’t place in Stargate turned out to be a Tank firing. Your own shots often drown that one out, because the game gives them a higher priority.',
      'The board can play one sound at a time, so each new command cuts off the last. Insert a coin and the game picks one of eight sounds at random.',
    ],
    specs: WILLIAMS_BOARD.map(([name, value]): [string, string] => (name === 'Sound ROM' ? [name, '4 KB, holding every sound in the game'] : [name, value])),
  },
  makers: {
    text: [
      'Robotron’s sound program is dated March 1982 and names seven people, “and a cast of thousands”. It doesn’t say who made which sound.',
      'Eugene Jarvis and Larry DeMar designed and programmed the game as their own company, Vid Kidz.',
    ],
    people: [
      ['Eugene Jarvis', 'Sound program, game design', 'https://en.wikipedia.org/wiki/Eugene_Jarvis'],
      ['Sam Dicker', 'Sound program', 'https://theretrohour.com/?p=6496'],
      ['Tim Murphy', 'Sound program'],
      ['John Kotlarik', 'Sound program'],
      ['Randy Pfeiffer', 'Sound program'],
      ['Paul Dussault', 'Sound program'],
      ['Cary Kolker', 'Sound program'],
      ['Larry DeMar', 'Game design and program', 'https://en.wikipedia.org/wiki/Larry_DeMar'],
    ],
    sources: [['Robotron on Wikipedia', 'https://en.wikipedia.org/wiki/Robotron:_2084'], SOUND_SOURCE],
  },
  sounds: [
    sound('1 Player Start', 'Pressing 1 Player Start. Fourteen notes jump between high and low and close in on each other, fifteen times over, fading as they go.', wavetable, ROBOTRON_GWAVE[0x28], 16),
    sound('2 Player Start', 'Pressing 2 Player Start. Three falling notes, repeated quickly as they fade.', wavetable, ROBOTRON_GWAVE[0x25], 16),
    sound('Wave start', 'Played at the start of every wave, and when you return after losing a life. The game restarts a buzzing sweep 29 times, four video frames apart, higher each time. Stargate uses the same sweep when a Lander absorbs a human.', risingSquare, { triggers: 29, frames: 4, secondStep: 24, secondEnd: 65, hold: 1152 }),
    reused('Extra man', 'Earning another life, every 25,000 points. Forty quick sweeps, each starting slightly higher than the last. In Defender and Stargate this is a free ship.', 'Free ship', 32),
    sound('High score', 'Taking first place on the high score table. It runs for about 25 seconds in seven parts, starting with a stepped wave that swoops up and falls away, and ending with a long rumble.', chain([
      { ...own('Staircase swoop', stairs, STAIRS), most: 750 }, { ...own('Slow buzz', buzz, { ...BUZZ, hold: 100 }), most: 480 }, { ...own('Fading hum', hum, HUM), most: 130 }, step(CRACKLE, 'Human killed', 2), { ...own('Long rumble', rumble, LONG_RUMBLE, 2), most: 240 },
    ]), { frames1: 542, frames2: 192, frames3: 96, frames4: 10, frames5: 64, seed }),

    reused('Coin 1', 'The game picks one of eight sounds at random when you insert a coin. This one is the Swarmer’s shot from Defender.', 'Swarmer shot', 32),
    sound('Coin 2', 'One of the eight coin sounds. A square wave falls through fourteen pitches in a seventh of a second.', wavetable, ROBOTRON_GWAVE[0x20], 32),
    sound('Coin 3', 'One of the eight coin sounds. Three pitches repeat over and over as the wave breaks up. The game plays it three times.', wavetable, ROBOTRON_GWAVE[0x24], 16, 3),
    sound('Coin 4', 'One of the eight coin sounds. A quick run of falling notes. Left alone, it keeps going for six seconds and changes a little each time.', wavetable, ROBOTRON_GWAVE[0x27], 32),
    sound('Coin 5', 'One of the eight coin sounds. A steady buzz and a hiss played together, halving in volume every so often.', trio, TRIO[0x2d], 32),
    sound('Coin 6', 'One of the eight coin sounds. A square wave steps down in pitch, spending the same time on each step. The game plays it twice.', drop, DROP, 16, 2),
    sound('Coin 7', 'One of the eight coin sounds. Noise swells, and a tone joins in when it’s loud enough. The game usually cuts it off early, but the whole thing lasts almost eight seconds: the noise rises, falls away, and the tone swoops several times on the way.', storm, STORM, 32),
    sound('Coin 8', 'One of the eight coin sounds. A long, deep rumble that slowly dies away. It also ends the High score sound.', rumble, LONG_RUMBLE, 32),

    reused('Fire', 'Your laser. A square wave runs down through 22 pitches, and fades over eight passes. It lasts for eight video frames, so in play you only hear the start. Defender and Stargate use it for hitting a Bomber.', 'Bomber hit', 8),
    sound('Player death', 'Losing a life. Two crackles, eight video frames apart, then an explosion that slows down until it stops.', chain([step(CRACKLE, 'Human killed', 2), explode()]), { frames1: 8, seed }, 48),
    reused('Human saved', 'Rescuing a member of the last human family. In Stargate, this is the rare Bonus catch.', 'Bonus catch', 32),
    reused('Human killed', 'A Hulk crushing one of the family. This is the falling human’s scream from Defender: a square wave slides down, joined by up to three echoes.', 'Human scream', 24),
    sound('Human reprogrammed', 'A Brain turning a human into a Prog. The game restarts one short sound about forty times, a little higher each time. It’s the Warp from Stargate.', retriggered,
      { ...(stargate.sounds.find((s) => s.name === 'Warp')!.params as never as Parameters<typeof retriggered.render>[0]), slowHits: 40, slowFrames: 2, fastHits: 0, fastFrames: 1 }),

    reused('Grunts march', 'The footsteps of the Grunts as they close in. They step more often as the wave goes on. Defender uses the same sound for hitting a Lander.', 'Lander hit', 10),
    reused('Enforcer appears', 'A Spheroid releasing an Enforcer. One short waveform plays faster and faster. In play, the next sound usually cuts it off early.', 'Munchie launch', 8),
    reused('Enforcer shot', 'An Enforcer firing a spark at you. A quick set of rising sweeps. Its settings are on Defender’s and Stargate’s boards too, though we haven’t found where Stargate plays it.', 'Sound 1D', 8),
    reused('Prog appears', 'A reprogrammed human setting off as a Prog. One quick falling crackle.', 'Human killed', 8),
    sound('Brain missile', 'A Brain launching a cruise missile. Random clicks that speed up, cut off by laser noise.', chain([step(HISS, 'Appear'), step(LASER_NOISE, 'Fire')]), { frames1: 8, seed }, 16),
    reused('Tank appears', 'A Quark releasing a Tank. A steady note whose tone sweeps from thin to full and back, because the flip in each wave comes one count later than in the last. This is the coin sound from Defender and Stargate.', 'Coin', 8),
    reused('Tank shot', 'A Tank firing a bouncing shell. Your own shots have a higher priority, so you will rarely hear it while firing. It’s on Defender’s and Stargate’s boards too, though we haven’t found where Stargate plays it.', 'Sound 04', 8),
    sound('Shell bounce', 'A Tank’s shell bouncing off a wall. Four video frames of laser noise, then silence.', chain([step(LASER_NOISE, 'Fire')], false), { frames1: 4, seed }),

    sound('Grunt hit', 'Shooting a Grunt. Twelve video frames of laser noise, then the explosion cuts in.', chain([step(LASER_NOISE, 'Fire'), explode()]), { frames1: 12, seed }, 20),
    sound('Electrode hit', 'Shooting an Electrode. Glides between random levels, slower and slower until they stop.', rumble, EXPLOSION, 8),
    reused('Hulk hit', 'Shooting a Hulk, which pushes it back but never destroys it. The same sound as the Grunts’ footsteps.', 'Lander hit', 16),
    reused('Spheroid hit', 'Shooting a Spheroid for 1,000 points. Defender uses the same sound for catching a falling human.', 'Human caught', 8),
    sound('Enforcer hit', 'Shooting an Enforcer. The game starts the explosion three times, four video frames apart.', chain([explode(3)]), { frames1: 4, seed }, 12),
    sound('Spark hit', 'Shooting an Enforcer’s spark. Random clicks for four video frames, then laser noise.', chain([step(HISS, 'Appear'), step(LASER_NOISE, 'Fire')]), { frames1: 4, seed }, 12),
    sound('Brain hit', 'Shooting a Brain. Laser noise for four video frames, then a falling crackle.', chain([step(LASER_NOISE, 'Fire'), step(CRACKLE, 'Human killed')]), { frames1: 4, seed }, 12),
    sound('Prog hit', 'Shooting a Prog. Laser noise for four video frames, then the explosion, started twice.', chain([step(LASER_NOISE, 'Fire'), explode(2)]), { frames1: 4, frames2: 4, seed }, 12),
    sound('Missile hit', 'Shooting a cruise missile. The game starts the explosion twice, four video frames apart.', chain([explode(2)]), { frames1: 4, seed }, 8),
    sound('Quark hit', 'Shooting a Quark. Random clicks for four video frames, then a falling crackle.', chain([step(HISS, 'Appear'), step(CRACKLE, 'Human killed')]), { frames1: 4, seed }, 12),
    reused('Tank hit', 'Shooting a Tank. One quick falling crackle, the same as a Prog setting off.', 'Human killed', 8),
    sound('Shell hit', 'Shooting a Tank’s shell. The start of your laser, a few clicks, then silence.', chain([step('Laser', 'Bomber hit'), step(HISS, 'Appear')], false), { frames1: 3, frames2: 4, seed }),

    sound('Sound 21', `${UNUSED} It sounds like another coin, and it’s a close relative: the same falling pitches as Coin 2 with a different wave, repeated fifteen times as it fades. But it’s not among the eight sounds the game picks from when you insert one.`, wavetable, ROBOTRON_GWAVE[0x21]),
    sound('Sound 22', `${UNUSED} A falling chirp that drops a little farther with each repeat.`, wavetable, ROBOTRON_GWAVE[0x22]),
    sound('Sound 23', `${UNUSED} It jumps between high and low notes that close in on each other.`, wavetable, ROBOTRON_GWAVE[0x23]),
    sound('Sound 26', `${UNUSED} Two falling lines of notes, one high and one low, taking turns.`, wavetable, ROBOTRON_GWAVE[0x26]),
    sound('Sound 29', `${UNUSED} Three rising notes, repeated and sinking lower for over half a minute.`, wavetable, ROBOTRON_GWAVE[0x29]),
    sound('Sound 2A', `${UNUSED} A dive and climb through the same kind of pitches as Stargate’s Yllabian shot.`, wavetable, ROBOTRON_GWAVE[0x2a]),
    sound('Sound 2B', `${UNUSED} A falling run of notes on a smooth wave that slowly breaks up. Left alone, it goes on for over 40 seconds.`, wavetable, ROBOTRON_GWAVE[0x2b]),
    sound('Sound 2C', `${UNUSED} Two square waves added together. One jumps to a new pitch at every flip while the other slides down.`, trio, TRIO[0x2c]),
    sound('Sound 2E', `${UNUSED} Rough noise that halves in volume as it goes, with a random wait before every step. The three square waves underneath are almost silent.`, trio, TRIO[0x2e]),
    sound('Sound 2F', `${UNUSED} A square wave slides up, sixteen times, each quieter than the last, like an echo.`, siren, SIREN[0x2f]),
    sound('Sound 30', `${UNUSED} One quick slide down. A slip in the original program stretches the first few steps.`, siren, SIREN[0x30]),
    sound('Sound 31', `${UNUSED} A siren that slides down and back up 255 times.`, siren, SIREN[0x31]),
    sound('Sound 32', `${UNUSED} One long slide from a low growl up to a squeal.`, siren, SIREN[0x32]),
    sound('Sound 33', `${UNUSED} Sixteen quick slides up, each quieter than the last, like an echo.`, siren, SIREN[0x33]),
    sound('Sound 34', `${UNUSED} A string of 48 beeps at random pitches, like a movie computer thinking.`, bleeps, BLEEPS),
    sound('Sound 37', `${UNUSED} Two square waves, one held steady while the other slides down.`, trio, TRIO[0x37]),
    sound('Sound 38', `${UNUSED} Two sliding square waves under a layer of noise, halving in volume as it goes.`, trio, TRIO[0x38]),
    sound('Sound 39', `${UNUSED} The crackle from Appear, slowed right down. It takes nine seconds to speed up to a hiss.`, crackle, { startDelay: 96, delayStep: -1, count: 255, seed }),
    sound('Sound 3B', `${UNUSED} A few square pulses at each of fourteen pitches, over in a tenth of a second.`, clicks, CLICKS),
  ],
};
