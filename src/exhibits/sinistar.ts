import { chain, type Step } from '../engines/chain.ts';
import { POWER_ON_SEED } from '../engines/dac.ts';
import { bellow, crackling, drone, fanfare, organ, rumble, wavetable } from '../engines/index.ts';
import { voice, VOICE } from '../engines/voice.ts';
import { LINES } from '../lib/recording.ts';
import type { Engine } from '../engines/types.ts';
import { SINISTAR_BELLOW, SINISTAR_DRONE, SINISTAR_FANFARE, SINISTAR_GWAVE, SINISTAR_ORGAN, SINISTAR_RUMBLE, SINISTAR_STATIC } from './sinistar-data.ts';
import { stargate } from './stargate.ts';
import { files, WILLIAMS_BOARD, type Exhibit, type Params, type Sound } from './types.ts';

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P, frames?: number): Sound {
  const { slug, picture, icon } = files('sinistar', name, !name.startsWith('Sound '));
  return { name, note, slug, picture, icon, engine: engine as unknown as Engine<Params>, params: params as unknown as Params, slot: frames ? { frames, repeats: 1 } : undefined,
    recipes: (p) => [engine.recipe(p as unknown as P)] };
}

const step = <P extends object>(label: string, engine: Engine<P>, params: P): Step => ({ label, engine: engine as unknown as Engine<never>, params });

/** A spoken line, in our own actor's voice. */
function spoken(name: string, note: string): Sound {
  const [, file] = LINES.find(([text]) => text === name)!;
  return { ...sound(name, note, voice(file), VOICE), slug: file, picture: `sinistar/${file}.png`, icon: `sinistar/icon-${file}.png`, recreated: true,
    links: ['* Re-created by our own actor to avoid any copyright issues. ', ['Hear the originals on YouTube', 'https://www.youtube.com/watch?v=S-XEINagmaU'], '.'] };
}

const MISSING = 'The program looks for the speech board before every line. If the board is missing, the program covers for it.';

const UNUSED = 'This sound is on Sinistar’s board, but we haven’t found anything in the game that plays it.';

export const sinistar: Exhibit = {
  id: 'sinistar',
  title: 'Sinistar',
  logo: { moving: 'sinistar/title.webp', still: 'sinistar/title.png' },
  credit: 'Williams Electronics',
  year: 1982,
  clock: stargate.clock,
  groups: [
    ['Sinistar’s voice', LINES.map(([text]) => text)],
    ['Without the speech board', ['Stand-in roar', 'Stand-in speech']],
    ['Game', ['Player start', 'Message', 'Extra ship', 'Game over']],
    ['Your ship', ['Fire', 'Sinibomb launched', 'Explosion', 'Bounce', 'Player death']],
    ['Crystals', ['Crystal flashes', 'Crystal picked up', 'Bomb bay full']],
    ['Workers and Warriors', ['Worker grabs crystal', 'Sinistar grows', 'Warrior fire']],
    ['Unassigned', ['05', '09', '0A', '16', '1A'].map((c) => `Sound ${c}`)],
  ],
  notes: {
    text: [
      'Sinistar’s sound effects come from the same small computer as those in Defender, Stargate, Robotron and Joust. It works out every point of the waveform and sends it straight to the speaker circuit, one number at a time.',
      'The wavetable player at its heart had been in use since Defender. In Sinistar it halves every number on its way out, so these sounds are half as loud as they would be in the older games.',
      'Sinistar’s taunts are recordings, played by a separate chip on a board of its own. The program checks for that board each time. If it’s missing, you hear a stand-in: a string of notes for the words, and a scream made from pure math for the roar. You can play both here.',
      'Most cabinets have one sound board. The rare sit-down cockpit has a second one behind you, with a slightly different program. A reconstruction of it shows that it waits about a twenty-fifth of a second before each wavetable sound, so the sound seems to pass from front to back. It leaves out the extra ship tune.',
      'The board can play one sound at a time, so each new command cuts off the last. The game also gives every sound a priority and a length, and silences it when the time is up. That matters here: left alone, the tune that starts your turn would go on for minutes.',
    ],
    more: ['The speech chip has its own exhibit.', 'Record yourself and hear it through the chip', 'speech/'],
    specs: [
      ...WILLIAMS_BOARD.map(([name, value]): [string, string] => [name,
        name === 'Sound ROM' ? '4 KB for the sound effects, plus 16 KB of speech' : name === 'Screen' ? '240 by 292 pixels, a wide screen turned on its side, 60.1 frames a second' : value]),
      ['Speech chip', 'Harris HC-55516, which turns single bits into a voice'],
    ],
  },
  makers: {
    text: [
      'Mike Metz designed Sinistar’s sounds and programmed its sound ROM, building on a program that had been growing since Defender and on the Walsh function sound machine that Tim Murphy wrote for Joust. John Kotlarik wrote the program that plays the speech.',
      'The Chicago radio announcer John Doremus is the voice of Sinistar. The roar is said to be a stock recording of a gorilla.',
      'Synamax rebuilt the lost source code of this sound program and worked out who made it. Those notes helped us name several of the sounds here.',
    ],
    people: [
      ['Mike Metz', 'Sound design, sound program'],
      ['John Kotlarik', 'Speech program, sound program'],
      ['Tim Murphy', 'Walsh function sound machine'],
      ['Eugene Jarvis', 'Sound program', 'https://en.wikipedia.org/wiki/Eugene_Jarvis'],
      ['Sam Dicker', 'Sound program, main game program', 'https://theretrohour.com/?p=6496'],
      ['Randy Pfeiffer', 'Sound program'],
      ['Paul Dussault', 'Sound program'],
      ['Cary Kolker', 'Sound program'],
      ['John Doremus', 'Voice', 'https://en.wikipedia.org/wiki/John_Doremus'],
      ['Noah Falstein', 'Game design and program', 'https://en.wikipedia.org/wiki/Noah_Falstein'],
      ['John Newcomer', 'Original concept', 'https://en.wikipedia.org/wiki/John_Newcomer'],
      ['RJ Mical', 'Game program', 'https://en.wikipedia.org/wiki/RJ_Mical'],
      ['Richard Witt', 'Game program'],
      ['Jack Haeger', 'Art'],
    ],
    sources: [
      ['Sinistar on Wikipedia', 'https://en.wikipedia.org/wiki/Sinistar'],
      ['Sinistar source code', 'https://github.com/historicalsource/sinistar'],
      ['Synamax’s rebuilt source code', 'https://github.com/synamaxmusic/sinistar'],
    ],
  },
  sounds: [
    spoken('Beware! I live!', 'Sinistar has all its pieces. This is the only line that can reach you from far away, and you hear it again at the start of a turn if Sinistar is already alive.'),
    spoken('I hunger!', 'Sinistar is close. It’s also what you hear when you put in a coin, before you have any idea what it means.'),
    spoken('Run, coward!', 'One of Sinistar’s taunts. It only talks to you once it’s alive and near.'),
    spoken('Beware, coward!', 'Another taunt. The game never lets one line interrupt another. Only a roar can do that.'),
    spoken('I am Sinistar!', 'Sinistar introduces itself. Its mouth moves along with every line.'),
    spoken('Run! Run! Run!', 'Good advice.'),

    { ...sound('Player start', 'The start of your turn, while the screen counts your Sinibombs. Four notes repeat at a low, lumpy buzz. It would sink lower and lower for minutes, but the game stops it after three seconds.', wavetable, SINISTAR_GWAVE[0x1b], 188), seconds: 12 },
    sound('Message', 'A message appearing beside the scanner. Three organ notes, each made of two square waves an octave apart.', organ, SINISTAR_ORGAN, 48),
    sound('Extra ship', 'Earning another ship, first at 30,000 points. One wavering note whose tone keeps changing. The game plays about a second of it.', fanfare, SINISTAR_FANFARE, 64),
    sound('Game over', 'Losing your last ship. Two quick notes and a long one clang over and over, getting lower. It’s the same sound as Sinistar gaining a piece, but the game lets it run for four seconds.', wavetable, SINISTAR_GWAVE[0x19], 255),

    sound('Fire', 'Firing your gun. Three pitches run downhill together, 31 steps in a third of a second. Hold the button and each shot cuts off the last.', wavetable, SINISTAR_GWAVE[0x11], 16),
    sound('Sinibomb launched', 'Letting go of a Sinibomb, the only thing that can hurt Sinistar. A sine wave jumps between a high and a low note, seven times over, fading as it goes.', wavetable, SINISTAR_GWAVE[0x10]),
    sound('Explosion', 'Shooting a Worker or a Warrior. The noise slides between random levels, slower and slower. Defender and Stargate use it for hitting a Mutant.', rumble, SINISTAR_RUMBLE[0x0c], 48),
    sound('Bounce', 'Bumping into something and bouncing off. One quick high note and three low ones, all in a twentieth of a second.', wavetable, SINISTAR_GWAVE[0x14], 3),
    sound('Player death', 'Losing a ship. A short thud as you are hit, then a long explosion made the same way.',
      chain([step('Hit', rumble, SINISTAR_RUMBLE[0x07]), { ...step('Explosion', rumble, SINISTAR_RUMBLE[0x08]), most: 600 }], false), { frames1: 14, frames2: 139, seed: POWER_ON_SEED }),

    sound('Crystal flashes', 'A crystal that you have shot loose from a planetoid, flashing as it drifts. Falling notes and rising notes take turns, closing in on each other.', wavetable, SINISTAR_GWAVE[0x18]),
    sound('Crystal picked up', 'Catching a crystal, which becomes a Sinibomb. Twenty short notes that skip all over the place.', wavetable, SINISTAR_GWAVE[0x1c]),
    sound('Bomb bay full', 'Catching a crystal when you can’t carry any more Sinibombs. The game says the crystal is saved for your warp engines. Four rising notes, but the game stops it after a fifth of a second.', wavetable, SINISTAR_GWAVE[0x17], 12),

    sound('Worker grabs crystal', 'A Worker beating you to a crystal. Low and high notes take turns so quickly that they blur into a chirp.', wavetable, SINISTAR_GWAVE[0x15]),
    sound('Sinistar grows', 'A Worker delivering a crystal, which adds a piece to Sinistar. You hear only the first clang, about a seventh of a second.', wavetable, SINISTAR_GWAVE[0x19], 9),
    sound('Warrior fire', 'A Warrior shooting at you. The same idea as your own gun, with four pitches in place of three and a square wave in place of a rough one.', wavetable, SINISTAR_GWAVE[0x12]),

    sound('Stand-in roar', `${MISSING} In place of the roar you get this scream, made from pure math: a rough wave climbs in pitch and falls back while it heaves up and down.`, bellow, SINISTAR_BELLOW),
    sound('Stand-in speech', `${MISSING} In place of the words you get high notes that fall and low notes that rise, meeting in the middle, seven times over.`, wavetable, SINISTAR_GWAVE[0x1d]),

    sound('Sound 05', `${UNUSED} A hum that breathes in and out forever. We play it at its lowest pitch, because on the board its pitch depends on what the last sound left behind.`, drone, SINISTAR_DRONE),
    sound('Sound 09', `${UNUSED} Twelve bursts of crackling noise at different volumes.`, crackling, SINISTAR_STATIC[0x09]),
    sound('Sound 0A', `${UNUSED} Crackling noise that comes, goes and comes again.`, crackling, SINISTAR_STATIC[0x0a]),
    sound('Sound 16', `${UNUSED} It’s the Lander or Baiter shot from Defender and Stargate.`, wavetable, SINISTAR_GWAVE[0x16]),
    sound('Sound 1A', `${UNUSED} Two notes, one low and one high, that go back and forth like an alarm. According to Synamax, it’s a warning from another Williams game, Blaster.`, wavetable, SINISTAR_GWAVE[0x1a]),
  ],
};
