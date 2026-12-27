import type { Slot } from '../engines/slot.ts';
import type { Engine } from '../engines/types.ts';
import type { Recipe } from '../recipes/templates.ts';

/** Parameter values are numbers, or lists for a drawable `wave` and `pattern`. */
export type Params = Record<string, number | number[]>;

export interface Sound {
  name: string;
  /** The sound's place in the page address. */
  slug: string;
  note: string;
  picture?: string;
  icon?: string;
  /** Links to show with the note: some text, then a link, and so on. */
  links?: (string | [name: string, href: string])[];
  /** Marked with a star, because it is a new recording and not the game's own. */
  recreated?: boolean;
  params: Params;
  engine: Engine<Params>;
  slot?: Slot;
  /** The most to play, for the rare sound that needs longer than the usual limit. */
  seconds?: number;
  /** The sound as recipes, written from the settings given. */
  recipes(params: Params): Recipe[];
}

export interface Exhibit {
  /** The game's place in the page address, and its folder of pictures in public. */
  id: string;
  title: string;
  /** The game's own title, colors cycling as on screen, and a still for people who prefer less motion. */
  logo: { moving: string; still: string };
  credit: string;
  year: number;
  /** Cycles per second of the sound board's CPU. */
  clock: number;
  /** How the sound list is divided up. */
  groups: [name: string, sounds: string[]][];
  sounds: Sound[];
  /** About the hardware and how the sounds were made. */
  notes: { text: string[]; more?: [before: string, name: string, link: string]; specs: [name: string, value: string][] };
  /** Who made the sounds, and how we know. */
  makers: { text: string[]; people: [name: string, work: string, link?: string][]; sources: [name: string, link: string][] };
}

/** Williams used the same sound board in Defender, Stargate, Robotron, Joust and Sinistar. */
export const WILLIAMS_BOARD: [name: string, value: string][] = [
  ['Sound CPU', 'Motorola 6808, an 8-bit chip running at 0.895 MHz (a 3.58 MHz crystal divided by 4)'],
  ['Sound output', 'MC1408 8-bit DAC, which turns a number from 0 to 255 into a voltage. One channel, mono'],
  ['Sound ROM', '2 KB, holding every sound in the game'],
  ['Sound memory', '128 bytes'],
  ['Main CPU', 'Motorola 6809E at 1 MHz, on a separate board'],
  ['Screen', '292 by 240 pixels, 60.1 frames a second'],
];

/** The sound programs name the people who wrote them. */
export const SOUND_SOURCE: [name: string, link: string] = ['Williams sound source code', 'https://github.com/historicalsource/williams-soundroms'];

/** The address, picture and icon that go with a sound's name. */
export function files(game: string, name: string, hasPicture: boolean) {
  const slug = name.toLowerCase().replaceAll(' ', '-').replaceAll('*', '');
  return {
    slug,
    picture: hasPicture ? `${game}/${slug}.png` : undefined,
    icon: name.startsWith('Sound ') ? undefined : `${game}/icon-${slug}.png`,
  };
}
