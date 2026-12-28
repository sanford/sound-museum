import { stargate } from './stargate.ts';
import { files, SOUND_SOURCE, WILLIAMS_BOARD, type Exhibit, type Sound } from './types.ts';

/** Sounds we have not caught on screen. */
const NO_PICTURE = new Set(['Free ship', 'Sound 02', 'Sound 04', 'Sound 0D', 'Sound 18', 'Sound 1D']);

/**
 * Stargate reused Defender's sound program, so the two games share their code and settings. Each
 * sound here was checked against Defender's own ROM. Only the names and notes differ.
 */
function shared(name: string, note: string, from = name, inGame = true): Sound {
  const original = stargate.sounds.find((s) => s.name === from)!;
  return { ...original, name, note, ...files('defender', name, !NO_PICTURE.has(name)), slot: inGame ? original.slot : undefined };
}

export const defender: Exhibit = {
  id: 'defender',
  title: 'Defender',
  logo: { moving: 'defender/title.webp', still: 'defender/title.png' },
  credit: 'Williams Electronics',
  year: 1980,
  clock: stargate.clock,
  groups: [
    ['Game', ['Start', 'Coin', 'Free ship']],
    ['Your ship', ['Fire', 'Thrust', 'Thrust released', 'Smart Bomb', 'Player death']],
    ['Humans', ['Lander pick-up', 'Lander absorbs human', 'Human scream', 'Human caught', 'Human lands', 'Human killed', 'Planet explodes']],
    ['Enemies', ['Appear', 'Lander or Baiter shot', 'Mutant shot', 'Swarmer shot', 'Lander hit', 'Mutant hit', 'Baiter or Swarmer hit', 'Bomber hit', 'Pod hit']],
    ['Unassigned', ['Sound 02', 'Sound 04', 'Sound 0D', 'Sound 18', 'Sound 1D']],
  ],
  notes: {
    text: [
      'There’s no sound chip. A small computer on its own board works out every point of the waveform and sends it straight to the speaker circuit, one number at a time. Pitch comes from how long the program waits between numbers, so every instruction affects the sound. While it stops to calculate something, the output holds still, and you can hear those pauses.',
      'The main game only sends a command number from 1 to 31. The board can play one sound at a time, so each new command cuts off the last. The game gives every sound a priority and a length in video frames, and a less important sound can’t interrupt until that time is up.',
      'With only 2 KB for the program and all its sounds, there’s no room for recordings. Everything is made from a few short waveforms, square waves and a random number generator, bent by changing the speed, the volume or the wave itself as it plays.',
      'Stargate, released the next year, uses the same hardware and nearly the same sound program. The two ROMs aren’t identical, because the code was moved around in memory, but the waveforms, pitch patterns and settings match exactly. What changed is which sounds the game plays. Five that Defender never seems to use are listed under Unassigned, and Stargate uses at least three of them.',
    ],
    more: ['The sound board has its own exhibit.', 'Follow a sound from a number to the speaker', 'board/'],
    specs: WILLIAMS_BOARD,
  },
  makers: {
    text: [
      'Sam Dicker signed Defender’s sound program in October 1980. Dicker joined Eugene Jarvis’s small team as the deadline closed in, and worked on the program, the sounds and the visual effects.',
      'Jarvis had been programming sounds for Williams pinball machines before starting on Defender.',
    ],
    people: [
      ['Sam Dicker', 'Sound program', 'https://theretrohour.com/?p=6496'],
      ['Eugene Jarvis', 'Game design and program', 'https://en.wikipedia.org/wiki/Eugene_Jarvis'],
      ['Larry DeMar', 'Game program', 'https://en.wikipedia.org/wiki/Larry_DeMar'],
      ['Paul Dussault', 'Game program'],
    ],
    sources: [['Defender on Wikipedia', 'https://en.wikipedia.org/wiki/Defender_(1981_video_game)'], ['Sam Dicker on The Retro Hour', 'https://theretrohour.com/?p=6496'], ['Eugene Jarvis interview', 'https://dadgum.com/halcyon/BOOK/JARVIS.HTM'], SOUND_SOURCE],
  },
  sounds: [
    shared('Start', 'Pressing 1 Player Start. One smooth wave, a list of 72 numbers, plays 256 times. After every pass, each number loses about a sixteenth of what it started with. A number that drops below zero rolls around to the top, so the smooth wave breaks up into something jagged and bright. Stargate starts with the same sound.'),
    shared('Coin', 'Inserting a coin. A steady note. In each wave, the flip from low to high comes one count later than in the last, so the tone sweeps from thin to full and back to thin without changing pitch.'),
    shared('Free ship', 'Earning an extra ship. Forty quick sweeps, each starting slightly higher than the last.'),
    shared('Fire', 'The laser. Random on/off noise that starts fast and loud, then gets slower and quieter with every step. In play, the next sound usually cuts it off early.'),
    shared('Thrust', 'Holding Thrust. The output glides from one random level to the next, slowly enough to dull the noise into a roar. It runs until the game sends another sound.'),
    shared('Thrust released', 'Letting go of Thrust. The same roar at a third of the speed, which leaves a low background rumble.'),
    shared('Smart Bomb', 'The game fires six crackles, four video frames apart, each cutting off the last. Then a burst of noise slows down until it stops.'),
    shared('Player death', 'Losing your ship. Two crackles, eight video frames apart, then the same explosion as the Smart Bomb.'),
    shared('Lander pick-up', 'A Lander grabbing a human. The same sound plays when you press 2 Players Start.'),
    shared('Lander absorbs human', 'A Lander reaching the top with its human and becoming a Mutant. The game restarts a buzzing sweep on every video frame, higher each time.'),
    shared('Human scream', 'A human falling. A square wave slides down, joined by up to three echoes, each half as loud as the last.'),
    shared('Human caught', 'Catching a falling human for 500 points. The game plays it three times, ten video frames apart.'),
    shared('Human lands', 'A human who fell only a short way landing safely, for 250 points. A square wave whose second half keeps shrinking.'),
    shared('Human killed', 'A human dying, whether shot, dropped too far or turned into a Mutant. One quick falling crackle. The same crackle plays when you destroy an enemy shot.'),
    shared('Planet explodes', 'Losing the last human blows up the planet. A flash of laser noise and two crackles, then the explosion starts, and starts again ten video frames later.'),
    shared('Appear', 'Enemies materializing, and your ship coming out of Hyperspace. Random clicks that speed up into a hiss.'),
    shared('Lander or Baiter shot', 'A Lander or Baiter firing at you.'),
    shared('Mutant shot', 'A Mutant firing at you.'),
    shared('Swarmer shot', 'A Swarmer firing at you.'),
    shared('Lander hit', 'Shooting a Lander.'),
    shared('Mutant hit', 'Shooting a Mutant. This is the explosion from the Smart Bomb on its own.'),
    shared('Baiter or Swarmer hit', 'Shooting a Baiter or a Swarmer.'),
    shared('Bomber hit', 'Shooting a Bomber.'),
    shared('Pod hit', 'Shooting a Pod.'),
    shared('Sound 02', 'This is on the sound board, but we haven’t found anything in Defender that plays it. Stargate uses it for the Yllabian shot.', 'Yllabian shot', false),
    shared('Sound 04', 'This is on the sound board, but we haven’t found anything in Defender that plays it.', 'Sound 04', false),
    shared('Sound 0D', 'This is on the sound board, but we haven’t found anything in Defender that plays it. Stargate uses it for the 2,000-point Bonus catch.', 'Bonus catch', false),
    shared('Sound 18', 'Defender lists this sound, but we haven’t found anything that plays it. Stargate uses it when a Munchie is launched.', 'Munchie launch', false),
    shared('Sound 1D', 'A faster version of Free ship. Its settings are on the sound board, but we haven’t found anything in Defender that plays it.', 'Sound 1D', false),
  ],
};
