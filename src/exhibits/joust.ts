import { chain, type Step } from '../engines/chain.ts';
import { POWER_ON_SEED } from '../engines/dac.ts';
import { bleeps, clicks, crackle, flap, flutter, hum, screech, siren, skid, trio, wavetable } from '../engines/index.ts';
import { medley, type Tune } from '../engines/medley.ts';
import type { Engine } from '../engines/types.ts';
import { JOUST_BLEEPS, JOUST_CLICKS, JOUST_FLAP, JOUST_FLUTTER, JOUST_GWAVE, JOUST_HUM, JOUST_SCREECH, JOUST_SIREN, JOUST_SKID, JOUST_TRIO } from './joust-data.ts';
import { stargate } from './stargate.ts';
import { files, SOUND_SOURCE, WILLIAMS_BOARD, type Exhibit, type Params, type Sound } from './types.ts';

const seed = POWER_ON_SEED;
const CRACKLE = { startDelay: 1, delayStep: 1, count: 3, seed };

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P, frames?: number): Sound {
  const { slug, picture, icon } = files('joust', name, !name.startsWith('Sound '));
  return { name, note, slug, picture, icon, engine: engine as unknown as Engine<Params>, params: params as unknown as Params, slot: frames ? { frames, repeats: 1 } : undefined,
    recipes: (p) => [engine.recipe(p as unknown as P)] };
}

const step = <P extends object>(label: string, engine: Engine<P>, params: P, repeats?: number): Step => ({ label, engine: engine as unknown as Engine<never>, params, repeats });

const FALL = 'Falling run', TRIPLETS = 'Triplets', SWOOP = 'Swoop', SLIDE = 'Slide', HISS = 'Buzz and hiss';
const TUNE: Tune = [
  [FALL, 60], [TRIPLETS, 20], [TRIPLETS, 30], [SWOOP, 120],
  [TRIPLETS, 60], [TRIPLETS, 100], [SWOOP, 240],
  [SLIDE, 20], [SLIDE, 100], [TRIPLETS, 60], [SWOOP, 240],
  [SLIDE, 30], [HISS, 240],
  [TRIPLETS, 80], [TRIPLETS, 60], [TRIPLETS, 20], [SWOOP, 240],
  [TRIPLETS, 20], [TRIPLETS, 60], [TRIPLETS, 80], [TRIPLETS, 60], [TRIPLETS, 20], [TRIPLETS, 60], [SWOOP, 240],
  [TRIPLETS, 20], [TRIPLETS, 60], [TRIPLETS, 80], [TRIPLETS, 60], [TRIPLETS, 20], [TRIPLETS, 60], [TRIPLETS, 80], [SWOOP, 120], [SWOOP, 240],
];

const UNUSED = 'This sound is on Joust’s board, but we have not found anything in the game that plays it.';

export const joust: Exhibit = {
  id: 'joust',
  title: 'Joust',
  logo: { moving: 'joust/title.webp', still: 'joust/title.png' },
  credit: 'Williams Electronics',
  year: 1982,
  clock: stargate.clock,
  groups: [
    ['Game', ['Coin', 'Game start', 'Player 1 appears', 'Player 2 appears', 'Extra man', 'Cliff destroyed', 'High score', 'Name entered']],
    ['Riding', ['Wing down', 'Wing up', 'Footstep 1', 'Footstep 2', 'Skid', 'Stop', 'Cliff bump']],
    ['Jousting', ['Riders collide', 'Player death', 'Bounty', 'Into the lava', 'Lava troll grabs']],
    ['Enemies and eggs', ['Enemy appears', 'Enemy unseated', 'Egg caught', 'Egg hatches', 'Enemy mounts']],
    ['Pterodactyl', ['Pterodactyl arrives', 'Pterodactyl scream', 'Pterodactyl hit']],
    ['Unassigned', ['01', '04', '05', '0E', '13', '17', '1D', '1E'].map((c) => `Sound ${c}`)],
  ],
  notes: {
    text: [
      'There is no sound chip. A small computer on its own board works out every point of the waveform and sends it straight to the speaker circuit, one number at a time. Pitch comes from how long the program waits between numbers, so every instruction affects the sound.',
      'Joust uses the same sound hardware as Defender, Stargate and Robotron, with a 4 KB ROM like Robotron’s. It has 38 sounds. Eighteen of them have the same settings as sounds in the earlier games, but often a new job: the Mutant’s shot from Stargate is on the board unused, and the sound of catching a falling human is now the sound of catching an egg.',
      'The wings and feet are bursts of random clicks. A wing going up is one burst, a wing going down is two, and each footstep lasts about a thirtieth of a second. The game has a separate sound for each foot.',
      'The Pterodactyl and the skidding feet come from something new, which its author called a Walsh function sound machine. Walsh functions are patterns that only ever switch between plus and minus. Add a few together and you can build any shape of wave, just as you can with sine waves, but without any multiplying. That suits a chip that has no fast way to multiply. While one small program bends the pitch, another uses the spare time between samples to reshape the wave.',
      'The board can play one sound at a time, so each new command cuts off the last. The game gives every sound a priority and a length, and a less important sound cannot interrupt until that time is up.',
    ],
    specs: WILLIAMS_BOARD.map(([name, value]): [string, string] => (name === 'Sound ROM' ? [name, '4 KB, holding every sound in the game'] : [name, value])),
  },
  makers: {
    text: [
      'Tim Murphy and John Kotlarik were Joust’s audio designers. John Newcomer, who designed the game, told them which sounds mattered most.',
      'Murphy signed the Walsh function sound machine, the program behind the Pterodactyl’s scream, in November 1981. The rest of the sound program had been growing since Defender, and its source code names seven people “and a cast of thousands”.',
    ],
    people: [
      ['Tim Murphy', 'Audio design, Walsh function sound machine'],
      ['John Kotlarik', 'Audio design'],
      ['Eugene Jarvis', 'Sound program', 'https://en.wikipedia.org/wiki/Eugene_Jarvis'],
      ['Sam Dicker', 'Sound program', 'https://theretrohour.com/?p=6496'],
      ['Randy Pfeiffer', 'Sound program'],
      ['Paul Dussault', 'Sound program'],
      ['Cary Kolker', 'Sound program, game program'],
      ['John Newcomer', 'Game design', 'https://en.wikipedia.org/wiki/John_Newcomer'],
      ['Bill Pfutzenreuter', 'Main game program'],
    ],
    sources: [['Joust on Wikipedia', 'https://en.wikipedia.org/wiki/Joust_(video_game)'], SOUND_SOURCE, ['Joust source code', 'https://github.com/historicalsource/joust']],
  },
  sounds: [
    sound('Coin', 'Inserting a coin. A soft wave runs down through sixteen pitches, five times over, fading as it goes.', wavetable, JOUST_GWAVE[0x0a], 40),
    sound('Game start', 'Starting a game. Sixteen quick slides up, each quieter than the last, like an echo. Robotron has the same sound, but we have not found where that game plays it.', siren, JOUST_SIREN[0x1b]),
    sound('Player 1 appears', 'The yellow rider arriving on a glowing platform. A short warble, then a long falling run that breaks up as it goes. It stops as soon as you move. Robotron uses the second part as one of its coin sounds.',
      chain([step('Warble', wavetable, JOUST_GWAVE[0x12]), step('Falling run', wavetable, JOUST_GWAVE[0x14])]), { frames1: 30 }, 450),
    sound('Player 2 appears', 'The blue rider arriving. The same warble as the yellow rider, held a little longer, then a rougher falling run.',
      chain([step('Warble', wavetable, JOUST_GWAVE[0x12]), step('Rough falling run', wavetable, JOUST_GWAVE[0x15])]), { frames1: 43 }, 450),
    sound('Extra man', 'Earning another rider, every 20,000 points. A buzzing wave dips and swoops up, seven times, each quieter than the last.', wavetable, JOUST_GWAVE[0x0b], 90),
    sound('Cliff destroyed', 'A platform crumbling away at the start of a wave. Rough noise that halves in volume as it goes, with a random wait before every step. Robotron has it too, but we have not found where that game plays it.', trio, JOUST_TRIO[0x19], 90),
    { ...sound('High score', 'The tune while you enter your name on the high score table. It is 33 notes long, but each note is a whole sound: a falling run, triplets, a swoop, a slide, and a buzz with a hiss.', medley({
      [FALL]: step(FALL, wavetable, JOUST_GWAVE[0x11]), [TRIPLETS]: step(TRIPLETS, wavetable, JOUST_GWAVE[0x10]), [SWOOP]: step(SWOOP, wavetable, JOUST_GWAVE[0x0f]),
      [SLIDE]: step(SLIDE, siren, JOUST_SIREN[0x1a]), [HISS]: step(HISS, trio, JOUST_TRIO[0x18]),
    }, TUNE), { speed: 100 }), seconds: 60 },
    sound('Name entered', 'Finishing your name on the high score table. A string of 48 beeps at random pitches, like a movie computer thinking. Robotron has it too, but we have not found where that game plays it.', bleeps, JOUST_BLEEPS),

    sound('Wing down', 'Pressing Flap. Two bursts of random clicks: the first gets louder, and the second starts loud and fades away.', flap, JOUST_FLAP, 20),
    sound('Wing up', 'Letting go of Flap. One short burst of random clicks that gets louder.', flutter, JOUST_FLUTTER[0x21], 90),
    sound('Footstep 1', 'Your bird running. The game takes turns between two footsteps. This one is a burst of random clicks that fades in about a twenty-fifth of a second.', flutter, JOUST_FLUTTER[0x22], 70),
    sound('Footstep 2', 'The other foot. The clicks are further apart and there are half as many, so it sounds lower and shorter.', flutter, JOUST_FLUTTER[0x23], 70),
    sound('Skid', 'Turning back while running. A short squeak plays four times, then the pitch climbs as it shakes.', skid, JOUST_SKID[0x26], 70),
    sound('Stop', 'The end of a skid. The same program as Skid, but the squeak plays just once and slides a little.', skid, JOUST_SKID[0x27], 40),
    sound('Cliff bump', 'Bumping into a cliff. A square wave falls through fourteen pitches in a seventh of a second. It is one of Robotron’s coin sounds.', wavetable, JOUST_GWAVE[0x06], 10),

    sound('Riders collide', 'Two riders meeting at the same height, so they bounce off each other. Two falling lines of notes, one high and one low, take turns. The game stops it after half a second, but on its own it lasts for three.',
      chain([step('Clash', wavetable, JOUST_GWAVE[0x08])], false), { frames1: 30 }),
    sound('Player death', 'Losing a joust because the other lance was higher. One quick crackle. Defender and Stargate use it when a human dies.', crackle, CRACKLE, 20),
    sound('Bounty', 'Unseating the other player for 3,000 points in a Gladiator wave. The start of the beeps you hear when you finish entering your name.', bleeps, JOUST_BLEEPS, 60),
    sound('Into the lava', 'You or an enemy falling into the lava. High and low notes take turns, closing in on each other.', wavetable, JOUST_GWAVE[0x0d], 30),
    sound('Lava troll grabs', 'The hand that reaches out of the lava when you fly too low. A wave dives and climbs back, four times over.', wavetable, JOUST_GWAVE[0x09], 30),

    sound('Enemy appears', 'An enemy rider arriving on a glowing platform. High and low notes close in on each other, over and over. The game stops it after a second and a half.',
      chain([step('Notes', wavetable, JOUST_GWAVE[0x07])], false), { frames1: 90 }),
    sound('Enemy unseated', 'Winning a joust because your lance was higher. The rider turns into an egg. It is the same crackle as losing one.', crackle, CRACKLE, 20),
    sound('Egg caught', 'Picking up an egg before it hatches. A sine wave that speeds up into a squeal. Defender and Stargate use it for catching a falling human.', wavetable, JOUST_GWAVE[0x03], 30),
    sound('Egg hatches', 'An egg cracking open. One smooth wave plays faster and faster, then starts again more quietly. Defender and Stargate use it for hitting a Baiter or a Swarmer.', wavetable, JOUST_GWAVE[0x02], 30),
    sound('Enemy mounts', 'A hatched rider climbing onto a new buzzard. Nine notes that dip and rise by a hair, nine times over, higher each time. All of it takes a quarter of a second.', wavetable, JOUST_GWAVE[0x0c], 30),

    sound('Pterodactyl arrives', 'The warning that you have taken too long. The Pterodactyl’s scream, cut short, then a second, higher scream.',
      chain([step('Scream', screech, JOUST_SCREECH[0x24]), step('Higher scream', screech, JOUST_SCREECH[0x25])]), { frames1: 30 }, 60),
    sound('Pterodactyl scream', 'The scream as it flies at you. The pitch sweeps up and holds, then falls as it shakes. All the while the wave changes shape, as eight square patterns swell and fade inside it.', screech, JOUST_SCREECH[0x24], 120),
    sound('Pterodactyl hit', 'Beating the “unbeatable” Pterodactyl with a lance straight into its open mouth. Five crackles, the last three closer together.',
      chain([step('Crackle', crackle, CRACKLE, 2), step('Quick crackle', crackle, CRACKLE, 3)]), { frames1: 15, frames2: 7, seed }, 134),

    sound('Sound 01', `${UNUSED} It is the Lander or Baiter shot from Defender and Stargate.`, wavetable, JOUST_GWAVE[0x01]),
    sound('Sound 04', `${UNUSED} It is the Mutant’s shot from Defender and Stargate.`, wavetable, JOUST_GWAVE[0x04]),
    sound('Sound 05', `${UNUSED} It is the Lander pick-up from Defender and Stargate.`, wavetable, JOUST_GWAVE[0x05]),
    sound('Sound 0E', `${UNUSED} Two falling runs of four notes, five times over, higher each time.`, wavetable, JOUST_GWAVE[0x0e]),
    sound('Sound 13', `${UNUSED} One quick falling chirp.`, wavetable, JOUST_GWAVE[0x13]),
    sound('Sound 17', `${UNUSED} A square wave that jumps between pitches faster than you can follow, so it turns into a buzz.`, trio, JOUST_TRIO[0x17]),
    sound('Sound 1D', `${UNUSED} A few square pulses at each of fourteen pitches, over in a tenth of a second. Robotron has it too, and we have not found where that game plays it either.`, clicks, JOUST_CLICKS),
    sound('Sound 1E', `${UNUSED} A smooth hum that fades away over two seconds.`, hum, JOUST_HUM),
  ],
};
