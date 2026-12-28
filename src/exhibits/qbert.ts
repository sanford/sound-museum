import { chain, type Step } from '../engines/chain.ts';
import { chatter, chime, hop, octaves, ping, ride, scramble, splat, spring, swoop, thwack, twinkle, unwind, whistle, yell } from '../engines/index.ts';
import type { PingParams } from '../engines/qbert.ts';
import type { Engine } from '../engines/types.ts';
import { files, type Exhibit, type Params, type Sound } from './types.ts';

function sound<P extends object>(name: string, note: string, engine: Engine<P>, params: P): Sound {
  return { name, note, ...files('qbert', name, true), engine: engine as unknown as Engine<Params>, params: params as unknown as Params, recipes: (p) => [engine.recipe(p as unknown as P)] };
}

/** The program's part of a voice is the game's own. The chip's part is ours. */
const voice = <P extends object>(name: string, note: string, engine: Engine<P>, params: P): Sound => ({ ...sound(name, note, engine, params), links: ['We built this voice ourselves, the way the chip works. It won’t match the arcade exactly.'] });

/** The random numbers as they are just after the machine is switched on. In a game they go on from the last sound. */
const SEED = 0x7f00;

const bonus = ([stride, end, climb]: [number, number, number], i: number): Step => ({ label: `Note ${i + 1}`, engine: ping as unknown as Engine<never>, params: { stride, end, climb } satisfies PingParams });
const BONUS = ([[10, 96, 15], [63, 127, 16], [127, 192, 14], [192, 255, 12], [256, 383, 23], [383, 511, 28], [512, 720, 55], [768, 1023, 79]] as [number, number, number][]).map(bonus);

export const qbert: Exhibit = {
  id: 'qbert',
  title: 'Q*bert',
  logo: { moving: 'qbert/title.webp', still: 'qbert/title.png' },
  credit: 'Gottlieb',
  year: 1982,
  clock: 3579545 / 4,
  groups: [
    ['Q*bert', ['Q*bert hops', 'Q*bert falls', 'Q*bert lands', 'Q*bert hit', 'Caught by Coily']],
    ['Voices', ['Q*bert swears', 'Q*bert yells', 'Slick or Sam speaks', 'Ugg or Wrongway speaks']],
    ['Discs', ['Riding a disc', 'Off the disc', 'Disc bonus']],
    ['Creatures', ['Purple egg bounces', 'Red ball bounces', 'Coily hops', 'Ugg hops']],
    ['Game', ['Coin', 'Time stops', 'Time starts again', 'Extra life']],
  ],
  notes: {
    text: [
      'Q*bert’s sound effects come from a small computer of their own. Like the Williams boards in our other games, it works out each point of the wave and sends it to a converter, one number at a time. Both computers even run at the same speed.',
      'The ideas are different, though. Most of these sounds walk along one stored wave and change the size of the stride. The Williams programs mostly keep the stride the same and change how long they wait.',
      'Q*bert’s famous swearing comes from a separate voice chip, a Votrax. The program sends it random numbers, so nobody wrote those words. How many speech sounds each character says, and how fast the chip runs for them, come from the game.',
      'The voice itself is our own. We built it the way the chip works, with the lengths its maker published, but we chose the 64 mouth shapes ourselves instead of copying the numbers stored inside the chip. So it won’t sound exactly like the arcade. The chip’s real speed is a guess too, borrowed from the MAME emulator.',
      'The machine also says “Hello” when it’s switched on and “Bye-bye” when a game is over. Those words were written for the game, so we left them out. We also left out the tunes that open and close a round, because they’re pieces of music, and those belong to the people who wrote them.',
    ],
    specs: [
      ['Sound CPU', 'MOS 6502, an 8-bit chip running at 0.895 MHz (a 3.58 MHz crystal divided by 4)'],
      ['Sound output', 'MC1408 8-bit DAC, which turns a number from 0 to 255 into a voltage. One channel, mono'],
      ['Sound ROM', '4 KB, holding every sound in the game'],
      ['Sound memory', '128 bytes'],
      ['Speech chip', 'Votrax SC-01-A, which knows 64 speech sounds and says them one after another'],
      ['Main CPU', 'Intel 8088 at 5 MHz'],
      ['Screen', '240 by 256 pixels, a wide screen turned on its side, 61.4 frames a second'],
    ],
  },
  makers: {
    text: [
      'Three people made Q*bert. David Thiel made the sounds, Warren Davis designed and programmed the game, and Jeff Lee drew it and created its characters.',
      'David Thiel wanted the voice chip to say real words, but it never came out clearly. Then Chris Brewer, who worked with him, suggested sending it random sounds instead, and Q*bert learned to swear.',
    ],
    people: [
      ['David Thiel', 'Sound', 'https://gooddealgames.com/interviews/int_David%20Thiel.html'],
      ['Warren Davis', 'Game design and program', 'https://www.fullecirclemagazine.com/2011/11/creating-qbert-conversation-with-warren.html'],
      ['Jeff Lee', 'Art and characters'],
    ],
    sources: [
      ['Q*bert on Wikipedia', 'https://en.wikipedia.org/wiki/Q*bert'],
      ['Game Informer on the making of Q*bert', 'https://gameinformer.com/b/features/archive/2012/11/28/born-with-no-name-a-look-back-at-q-bert'],
      ['The voice chip’s data sheet', 'http://www.redcedar.com/sc01.htm'],
      ['How MAME describes the sound board', 'https://github.com/mamedev/mame/blob/master/src/mame/shared/gottlieb_a.cpp'],
    ],
  },
  sounds: [
    sound('Q*bert hops', 'Every hop from cube to cube. The pitch climbs, falls back and climbs again, all in about a tenth of a second.', hop, { size: 5, climb: 3 }),
    sound('Q*bert falls', 'Hopping off the edge of the pyramid. One long whistle, sinking for two and a half seconds. In the game, Q*bert yells at the same time.', whistle, { stride: 0x1717, fall: 0x27, floor: 0x90, count: 21446 }),
    sound('Q*bert lands', 'The end of a fall, somewhere below the screen. Random clicks jump between loud and soft, long and short.', splat, { leap: 60, seed: SEED }),
    sound('Q*bert hit', 'A ball or a creature runs into Q*bert, who then swears. It’s so short that it’s nearly a click.', thwack, { stride: 0xeae, end: 0xe00, fall: 0xf5 }),
    sound('Caught by Coily', 'The snake gets Q*bert. Hundreds of random notes, each with some of its bits switched off.', scramble, { notes: 402, high: 0x27, seed: SEED }),

    voice('Q*bert swears', 'Something bumped into Q*bert, who has a few things to say about it. No two bumps sound the same.', chatter, { sounds: 11, speed: 0xb0, seed: 331 }),
    voice('Q*bert yells', 'Q*bert goes over the edge. The game plays a long whistle with it.', yell, { start: 0xa0, rise: 10, sink: 3, end: 0x20 }),
    voice('Slick or Sam speaks', 'The two green pranksters drop in to undo your work, squeaking as they come.', chatter, { sounds: 16, speed: 0xff, seed: 451 }),
    voice('Ugg or Wrongway speaks', 'The purple pair show up to climb the sides of the cubes, grumbling.', chatter, { sounds: 7, speed: 0x60, seed: 23 }),

    sound('Riding a disc', 'A flying disc carries Q*bert back to the top. Climb after climb, each one higher than the last. The game cuts it off when the ride is over.', ride, { climb: 0xc7, low: 0x8f, high: 0x7f, top: 0x1f, fade: 0xbb }),
    sound('Off the disc', 'The disc is gone and Q*bert drops onto the top cube. The pitch dives, then pops back up.', swoop, { stride: 0x147, fall: 9, rise: 0x40, turn: 7 }),
    { ...sound('Disc bonus', 'You finished a round with discs to spare. The game plays one note for each of them, and each note is higher than the last. The program has eight ready.', chain(BONUS), Object.fromEntries(BONUS.slice(0, -1).map((_, i) => [`frames${i + 1}`, 24]))) },

    sound('Purple egg bounces', 'The purple egg bouncing down the pyramid. At the bottom it hatches into Coily. It’s the same sound as Q*bert’s hop, with less of it.', hop, { size: 4, climb: 3 }),
    sound('Red ball bounces', 'A red ball bouncing from cube to cube. The pitch dives and comes back up, like the ball.', swoop, { stride: 0x6a, fall: 0x1f, rise: 0x40, turn: 7 }),
    sound('Coily hops', 'The snake hopping after you. A thin buzz, cut out of a smooth wave.', spring, { stride: 0xe5f, start: 15, squeeze: 3 }),
    sound('Ugg hops', 'Ugg and Wrongway hop along the sides of the cubes. It’s Q*bert’s hop once more, cut down to a chirp.', hop, { size: 3, climb: 3 }),

    sound('Coin', 'Dropping in a coin. A bell rings sixteen times, softer and thinner every time.', chime, { stride: 0x2f99, thin: 10, fade: 0x3f, softer: 16 }),
    { ...sound('Time stops', 'Catching the green ball, which freezes everyone but Q*bert. Eight notes go round and round, faster and faster. The game cuts it off when time starts again.', twinkle, { pattern: [0x95, 0xd3, 0xa7, 0xfb, 0xbc, 0x11a, 0xdf, 0x1c0], fade: 0x27, hurry: 4, last: 0x7f }), seconds: 13 },
    sound('Time starts again', 'The freeze is over. The notes from before sink down in pairs, like a toy that needs winding.', unwind, { stride: 0x1c0, sink: 0x1f, last: 0x2f, fade: 0x73 }),
    sound('Extra life', 'You get one at 8,000 points. One note drops an octave, then leaps up seven times.', octaves, { stride: 0x320, fade: 0x14, jumps: 7 }),
  ],
};
