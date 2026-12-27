import { defender } from './exhibits/defender.ts';
import type { DacStream } from './engines/types.ts';
import { byId, choices, curve, GREEN, line, listen, picture, slider, words } from './lib/lesson.ts';
import { CORNERS, current, follow, GAIN, PARTS, ROOM, SHARE, voltage } from './lib/circuit.ts';
import { RATE } from './lib/player.ts';
import { surface } from './lib/scope.ts';

// ---- the drawing, once, so that each stop can show its own part of it

const wire = (d: string, way = false) => `<path${way ? ' class="way"' : ''} d="${d}"/>`;
const label = (x: number, y: number, text: string, small = '') => `<text x="${x}" y="${y}">${text}</text>${small ? `<text class="small" x="${x}" y="${y + 19}">${small}</text>` : ''}`;
/** A resistor 60 long, across or down from its first end. */
const resistor = (x: number, y: number, down = false) => { let d = `M${x} ${y}`; for (let i = 0; i < 6; i++) { const a = 5 + i * 10, b = i % 2 ? 9 : -9; d += down ? `L${x + b} ${y + a}` : `L${x + a} ${y + b}`; } return wire(d + (down ? `L${x} ${y + 60}` : `L${x + 60} ${y}`)); };
/** A capacitor 14 wide, on a wire going across. */
const capacitor = (x: number, y: number) => wire(`M${x} ${y - 20}v40M${x + 14} ${y - 20}v40`);
const ground = (x: number, y: number) => `<path class="bar" d="M${x} ${y}v12M${x - 14} ${y + 12}h28M${x - 8} ${y + 18}h16M${x - 3} ${y + 24}h6"/>`;
const joint = (x: number, y: number) => `<circle class="full" cx="${x}" cy="${y}" r="3"/>`;
const supply = (x: number, y: number, volts: string) => `<path class="bar" d="M${x} ${y}v-10M${x - 7} ${y - 4}l7 -8l7 8"/><text class="small" x="${x}" y="${y - 20}">${volts}</text>`;
const Y = 150;
const DRAWING = [
  `<rect x="20" y="90" width="130" height="120" rx="8"/>`, label(85, 145, 'Computer', '6808'), ...Array.from({ length: 8 }, (_, i) => wire(`M150 ${108 + i * 12}h90`, true)), label(195, 84, '8 wires'),
  `<rect x="240" y="90" width="130" height="120" rx="8"/>`, label(305, 145, 'Converter', '1408'), wire(`M370 ${Y}h190`, true), joint(450, Y), wire(`M450 ${Y}v-22`), resistor(450, 68, true), supply(450, 68, '5 volts'), label(503, 94, 'R26', '3,300 Ω'),
  capacitor(560, Y), label(567, 104, 'C29', '10 µF'), wire(`M574 ${Y}h66`, true),
  resistor(640, Y), label(670, 112, 'R11', '5,600 Ω'), wire(`M700 ${Y}h60v20`, true), resistor(760, 170, true), wire('M760 230v14'), ground(760, 244), label(712, 206, 'Volume'),
  wire(`M820 200h-46M784 192l-10 8l10 8M820 200V${Y}h10`, true), resistor(830, Y), label(860, 112, 'R12', '1,000 Ω'), wire(`M890 ${Y}h100`, true), joint(925, Y), wire(`M925 ${Y}v20`), resistor(925, 170, true), wire('M925 230v14'), ground(925, 244), label(878, 200, 'R15', '1,000 Ω'),
  capacitor(990, Y), label(997, 104, 'C12', '1 µF'), wire(`M1004 ${Y}h56`, true),
  wire('M1060 100v116l110 -58z'), `<text x="1096" y="154">IC1</text><text class="small" x="1100" y="172">TDA2002V</text>`, supply(1090, 114, '12 volts'),
  wire('M1170 158h70', true), joint(1205, 158), wire('M1205 158v32'), resistor(1205, 190, true), joint(1205, 262), wire('M1205 250v30'), resistor(1205, 280, true), ground(1205, 340), label(1252, 218, 'R17', '220 Ω'), label(1252, 306, 'R16', '2.2 Ω'),
  wire('M1205 262h-90M1101 262H1040V196h20'), capacitor(1101, 262), label(1108, 306, 'C15', '500 µF'),
  capacitor(1240, 158), label(1247, 112, 'C14', '800 µF'), wire('M1254 158h76', true),
  '<rect x="1330" y="146" width="20" height="50"/><path d="M1350 146l34 -26v102l-34 -26"/>', wire('M1330 184h-12v60'), ground(1318, 244), label(1362, 250, 'Speaker', '8 Ω'),
].join('');
const drawing = (name: string, [x, y, w, h]: number[]) => `<svg class="circuit" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="${name}">${DRAWING}</svg>`;
byId('whole').innerHTML = drawing('The whole circuit: computer, converter, capacitor, volume knob, amplifier and speaker', [0, 30, 1410, 345]);
for (const [id, name, view] of [
  ['number', 'The computer, with eight wires to the converter', [10, 60, 370, 165]],
  ['chip', 'The converter, with a resistor to the 5-volt supply', [150, 22, 392, 200]],
  ['cap', 'The capacitor in the way of the wave', [538, 76, 205, 104]],
  ['knob', 'The volume knob and the resistors around it', [600, 80, 374, 200]],
  ['amp', 'The amplifier, the capacitor after it, and the speaker', [970, 64, 440, 315]],
] as [string, string, number[]][]) { const part = byId(id).querySelector<HTMLElement>('.part')!; part.innerHTML = drawing(name, view); part.style.maxWidth = `${view[2] * 1.35}px`; }

// ---- the sounds

const clock = defender.clock;
/** The plainest sound there is: all the way up, all the way down. */
const beep: DacStream = (() => { const half = clock / 880, times: number[] = [], values: number[] = []; for (let i = 0; i < 700; i++) { times.push(Math.round(i * half)); values.push(i % 2 ? 0 : 255); } return { times, values, length: Math.round(700 * half), truncated: false }; })();
const render = (slug: string) => { const s = defender.sounds.find((o) => o.slug === slug)!; return s.engine.render(s.params, 3 * clock, clock); };
let stream = beep;
const find = (slug: string) => defender.sounds.find((o) => o.slug === slug);
const picked = ['fire', 'human-scream', 'lander-pick-up'].map(find).filter((s) => !!s);
choices<string>(byId('sounds'), 'Sound to follow', [['A plain beep', ''], ...picked.map((s): [string, string] => [s.name, s.slug])], '', (slug) => { stream = slug ? render(slug) : beep; change(true); if (!play.on) play.button.click(); });

// ---- the stops

let at = follow(stream, clock, RATE, 0.2);
const WINDOW = 0.012 * RATE;
/** Where to look: a little way in, once the sound is well under way. */
const from = () => Math.max(0, Math.min(at.numbers.length - WINDOW, Math.round(0.06 * RATE)));
const say = (id: string, text: string) => { byId(id).querySelector('.hint')!.textContent = text; };
function stop(id: string, wave: () => Float32Array, low: number, high: number, unit: string) {
  const c = byId(id).querySelector('canvas')!;
  return picture(c, () => {
    const { g, w, h } = surface(c), y = (v: number) => h - 22 - ((v - low) / (high - low)) * (h - 44), all = wave(), start = from(), left = 62;
    for (const v of low < 0 ? [low, 0, high] : [low, high]) { line(g, left, y(v), w, y(v), v === 0 ? '#ffffff60' : '#ffffff28'); words(g, `${v > 0 && low < 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}${unit}`, left - 8, y(v) + 4, 'right'); }
    curve(g, left, w, (x) => y(all[Math.min(all.length - 1, start + Math.floor(((x - left) / (w - left)) * WINDOW))]), GREEN);
  });
}
const stops = [stop('number', () => at.numbers, 0, 255, ''), stop('chip', () => at.volts, 0, 5, ' V'), stop('cap', () => at.centered, -5, 5, ' V'), stop('knob', () => at.turned, -0.25, 0.25, ' V'), stop('amp', () => at.speaker, -10, 10, ' V')];
const play = listen(byId('amp').querySelector('.controls')!, () => { const out = at.speaker.map((v) => v / 12), end = Math.min(480, out.length); for (let i = 0; i < end; i++) out[out.length - 1 - i] *= i / end; return out; }, { once: true });
const turn = (v: number) => { for (const k of knobs) k.set(v); change(); };
const knobs = ['knob', 'amp'].map((id) => slider(byId(id).querySelector<HTMLElement>('.controls')!, 'Volume knob', [0, 100, 1], 20, (v) => `${v}%`, turn));
const size = (all: Float32Array) => { let low = 0, high = 0; for (const v of all) { low = Math.min(low, v); high = Math.max(high, v); } return high - low; };
function change(over = false) {
  at = follow(stream, clock, RATE, knobs[0].value / 100);
  say('number', 'The numbers as they come, for about a hundredth of a second.');
  say('chip', `The same moment, in volts. The converter’s pull goes up to ${(current(255) * 1000).toFixed(1)} thousandths of an amp.`);
  say('cap', `The shape is the same, but now it’s centered. Only pitches below about ${CORNERS.C29.toFixed(1)} Hz, far too low to hear, are held back.`);
  say('knob', `At ${knobs[0].value}%, the wave is ${size(at.turned).toFixed(2)} volts from bottom to top.`);
  say('amp', `At the speaker, it’s ${size(at.speaker).toFixed(1)} volts from bottom to top. ${at.flat > 0.001 ? 'The amplifier has run out of room, so the wave is cut off flat.' : 'It fits.'}`);
  for (const s of stops) s.draw();
  play.again(over);
}
byId('parts').innerHTML = ([['Converter', `MC1408. 0 gives ${voltage(0)} volts, and 255 gives ${voltage(255).toFixed(2)}`], ['Knob all the way up', `Passes on ${(SHARE * 100).toFixed(0)}% of the wave`], ['Amplifier', `TDA2002V, ${GAIN.toFixed(0)} times (1 + ${PARTS.R17} ÷ ${PARTS.R16})`], ['Room for the loudest wave', `Up to about ${(ROOM * 100).toFixed(0)}% on the knob`], ['Speaker', `8 ohms. With C14, it holds back pitches below about ${CORNERS.C14.toFixed(0)} Hz`], ['Source', '<a href="https://archive.org/details/arcademanual_defender_2">Defender owner’s manual</a>, April 1981, pages 16 to 18']] as [string, string][]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
change();
