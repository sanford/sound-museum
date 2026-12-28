import { look } from './exhibits/index.ts';
import { streamToAudio } from './lib/audio.ts';
import { BY_HAND, excerpt } from './lib/by-hand.ts';
import { byId, BLUE, choices, curve, GRAY, GREEN, line, listen, picture, slider, words } from './lib/lesson.ts';
import { loudness, MIDDLE_C, OSC, PLAIN, through, WAVES, type Oscillator, type Patch } from './lib/patch.ts';
import { createPlayer, RATE } from './lib/player.ts';
import { surface } from './lib/scope.ts';

/** How a synth works, one stage at a time. Everything you hear here is made by the synth above, and can be put on it. */
type Audio = Float32Array<ArrayBuffer>;
export interface Bench {
  /** Work out a sound, unless it is no longer wanted by then. */
  render: (p: Patch, wanted: () => boolean) => Promise<Audio | undefined>;
  /** Put a sound on the synth. */
  load: (p: Patch) => void;
}

const tuned = (hz: number) => 12 * Math.log2(hz / MIDDLE_C), waves = (name: string) => WAVES.find(([n]) => n === name)![1];
/** One steady note from one oscillator, or two. */
const note = (one: Partial<Oscillator>, rest: Partial<Patch> = {}, two?: Partial<Oscillator>): Patch => ({
  ...PLAIN, sustain: 1, release: 0.05, hold: 1.4, ...rest, osc: [{ ...OSC, ...one }, { ...PLAIN.osc[1], on: !!two, ...two }],
});
const secs = (v: number) => `${v} seconds`;

/** One oscillator's wave, `turns` waves along. */
const shape = (o: Oscillator, turns: number, width: number) => (o.type === 'sine' ? Math.sin(2 * Math.PI * turns) : o.type === 'triangle' ? Math.abs(4 * (turns % 1) - 2) - 1 : turns % 1 < width ? 1 : -1);
/** Slow enough for the eye to follow. */
const slowly = (time: number) => time / 200;

/** A sound as a wave, from one time to another. Where there is more than one number to a pixel, it fills in between them. */
function trace(g: CanvasRenderingContext2D, audio: Audio, from: number, to: number, w: number, mid: number, tall: number, color: string) {
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.lineJoin = 'round';
  g.beginPath();
  const each = ((to - from) * RATE) / w;
  for (let x = 0; x < w; x++) {
    const a = Math.floor(from * RATE + x * each), b = Math.max(a + 1, Math.floor(from * RATE + (x + 1) * each));
    if (a >= audio.length) break;
    let low = Infinity, high = -Infinity;
    for (let i = a; i < b && i < audio.length; i++) { low = Math.min(low, audio[i]); high = Math.max(high, audio[i]); }
    g.lineTo(x, mid - high * tall);
    if (high !== low) g.lineTo(x, mid - low * tall);
  }
  g.stroke();
}

export function lessons(bench: Bench) {
  interface Demo {
    patch: () => Patch;
    /** Another sound to draw in gray behind this one, to compare. */
    before?: () => Patch;
    /** Draw this many seconds, close up, and move along with the sound. Leave it out to draw all of it. */
    close?: number;
    /** Draw something of its own on top, or instead. */
    paint?: (g: CanvasRenderingContext2D, w: number, h: number, p: Patch, time: number) => void;
    alone?: boolean;
    /** What it draws changes as the sound plays. */
    moves?: boolean;
    say: (p: Patch) => string;
  }
  /** One thing to try. `controls` adds its sliders, which call `moved`. */
  function demo(id: string, controls: (box: HTMLElement, moved: () => void) => Demo) {
    const host = byId(`how-${id}`), canvas = host.querySelector('canvas')!, box = host.querySelector<HTMLElement>('.controls')!, hint = host.querySelector('.hint')!;
    let audio: Audio | undefined, ghost: Audio | undefined, ready: Promise<Audio> | undefined, job = 0, began = 0;
    const update = () => {
      const mine = ++job, wanted = () => mine === job, p = d.patch();
      hint.textContent = d.say(p);
      if (d.alone) pic.draw();
      return ready = bench.render(p, wanted).then(async (made): Promise<Audio> => {
        const old = made && d.before ? await bench.render(d.before(), wanted) : undefined;
        // A slider has moved on since
        if (!wanted()) return ready!;
        if (!made) throw new Error('No sound');
        audio = made;
        ghost = old;
        pic.draw();
        return made;
      });
    };
    const pic = picture(canvas, () => {
      const { g, w, h } = surface(canvas), mid = h / 2, tall = h * 0.4, p = d.patch();
      line(g, 0, mid, w, mid);
      if (!d.alone && audio) {
        const long = audio.length / RATE, close = d.close, from = close ? (play.on ? Math.min(long - close, Math.max(0.1, (performance.now() - began) / 1000)) : 0.1) : 0, to = close ? from + close : long;
        if (ghost) trace(g, ghost, from, to, w, mid, tall, '#8f9aa3');
        trace(g, audio, from, to, w, mid, tall, GREEN);
      }
      d.paint?.(g, w, h, p, play.on ? (performance.now() - began) / 1000 : 0);
    });
    const play = listen(box, () => ready ?? update(), { once: true, changed: (on) => { began = performance.now(); if (d.close || d.moves) pic.run(on); if (!on) pic.draw(); } });
    const d = controls(box, () => { void update().catch(() => {}); play.again(true); });
    const put = Object.assign(document.createElement('button'), { className: 'go quiet', textContent: 'Put it on the synth' });
    put.onclick = () => bench.load(d.patch());
    const both = document.createElement('div');
    both.className = 'both';
    both.append(play.button, put);
    box.append(both);
    hint.textContent = d.say(d.patch());
    // The sound is worked out when the lesson comes near
    const near = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; near.disconnect(); if (!ready) void update().catch(() => {}); }, { rootMargin: '600px' });
    near.observe(host);
  }

  // ---- the stages

  demo('wave', (box, moved) => {
    const type = choices<Oscillator['type']>(box, 'Shape', [['Sine', 'sine'], ['Triangle', 'triangle'], ['Pulse', 'pulse']], 'pulse', moved);
    const hz = slider(box, 'Pitch', [80, 800, 10], 220, (v) => `${v} waves a second`, moved);
    return { patch: () => note({ type: type.value, tune: tuned(hz.value) }), alone: true, moves: true, paint: (g, w, h, p, time) => { curve(g, 0, w, (x) => h / 2 - shape(p.osc[0], hz.value * (slowly(time) + (x / w) * 0.025), 0.5) * h * 0.36, GREEN); }, say: () => `The picture shows a fortieth of a second, moving 200 times slower than the sound. ${{ sine: 'A sine is the smoothest wave there is. It hums.', triangle: 'A triangle has corners, so it’s a little brighter than a sine.', pulse: 'A pulse only knows two places, up and down. It buzzes.' }[type.value as 'sine' | 'triangle' | 'pulse']}` };
  });
  demo('width', (box, moved) => {
    const width = slider(box, 'Width', [5, 95, 1], 50, (v) => `up for ${v}% of the wave`, moved), pwm = slider(box, 'PWM', [0, 100, 5], 0, (v) => (v ? `moves ${v}%` : 'still'), moved);
    return { patch: () => note({ width: width.value / 100, pwm: pwm.value / 100, rate: 1.5, tune: tuned(150) }, { hold: 2 }), alone: true, moves: true, paint: (g, w, h, p, time) => { const o = p.osc[0], wide = Math.max(0.05, Math.min(0.95, o.width + 0.45 * o.pwm * Math.sin(2 * Math.PI * o.rate * time))); curve(g, 0, w, (x) => h / 2 - shape(o, (x / w) * 4, wide) * h * 0.36, GREEN); }, say: () => (pwm.value ? 'Press Play and watch the wave breathe. The pitch never changes.' : width.value === 50 ? 'Half up, half down. This one sounds hollow. Now make it thinner.' : Math.abs(width.value - 50) > 30 ? 'Thin and nasal, like a buzzing fly.' : 'Same pitch, different tone.') };
  });
  demo('table', (box, moved) => {
    const which = choices(box, 'Wave', ['smooth', 'bumpy', 'jagged', 'bricks', 'ramp'].map((n): [string, string] => [n, n]), 'bumpy', moved), hz = slider(box, 'Pitch', [80, 500, 10], 180, (v) => `${v} waves a second`, moved);
    return {
      patch: () => note({ type: 'wavetable', wave: waves(which.value), tune: tuned(hz.value) }), alone: true,
      paint: (g, w, h) => { const all = waves(which.value), wide = w / 32; all.forEach((v, i) => { const y = h - 14 - (v / 255) * (h - 28); g.fillStyle = GREEN; g.fillRect(i * wide + 1, Math.min(y, h / 2), wide - 2, Math.max(2, Math.abs(y - h / 2))); }); },
      say: () => `32 numbers, read ${hz.value} times every second. Put it on the synth to draw your own.`,
    };
  });
  demo('coins', (box, moved) => {
    const speed = slider(box, 'Coin flips', [9, 14, 0.25], 13, (v) => `${(Math.round(2 ** v / 10) * 10).toLocaleString('en-US')} a second`, moved);
    return { patch: () => note({ type: 'noise', tune: tuned(2 ** speed.value / 32) }), close: 0.02, say: () => (speed.value > 12.5 ? 'A hiss, like steam.' : speed.value > 10.5 ? 'A roar, like a waterfall.' : 'Now it’s slow enough to crackle.') };
  });
  demo('mix', (box, moved) => {
    const fine = slider(box, 'Out of tune', [0, 40, 1], 14, (v) => (v ? `${v} hundredths of a half step` : 'exactly together'), moved);
    return { patch: () => note({ type: 'triangle', level: 0.5, tune: tuned(220) }, { hold: 2.4 }, { type: 'triangle', level: 0.5, tune: tuned(220), fine: fine.value }), say: () => { const beats = 220 * (2 ** (fine.value / 1200) - 1); return beats < 0.2 ? 'Two waves in step just sound like one louder wave. Nudge one of them.' : `The waves drift in and out of step, so the sound swells and fades about ${beats < 0.95 ? 'once every ' + (1 / beats).toFixed(1) + ' seconds' : beats.toFixed(1) + ' times a second'}. Musicians call it beating.`; } };
  });
  demo('bend', (box, moved) => {
    const bend = slider(box, 'Bend', [-36, 48, 1], 40, (v) => (v ? `starts ${Math.abs(v)} half steps ${v > 0 ? 'higher' : 'lower'}` : 'none'), moved), glide = slider(box, 'Glide', [0.03, 0.8, 0.01], 0.3, (v) => `${v} seconds`, moved);
    const at = (p: Patch, t: number) => p.osc[0].tune + p.osc[0].bend * Math.max(0, 1 - t / p.osc[0].glide), LONG = 0.85;
    return {
      patch: () => note({ tune: tuned(140), bend: bend.value, glide: glide.value }, { hold: 0.8 }), alone: true,
      paint: (g, w, h, p) => { words(g, 'High', 8, 18); words(g, 'Low', 8, h - 8); curve(g, 0, w, (x) => h / 2 - ((at(p, (x / w) * LONG) + 5) / 50) * (h * 0.42), BLUE, 3); },
      say: () => (bend.value > 20 && glide.value < 0.5 ? 'Start high and drop fast. That’s a laser!' : bend.value < -8 ? 'Start low and climb. That’s a jump.' : bend.value ? 'The line shows the pitch as the note plays.' : 'No bend, so the pitch stays put.'),
    };
  });
  demo('envelope', (box, moved) => {
    const a = slider(box, 'Attack', [0.005, 0.5, 0.005], 0.05, secs, moved), d = slider(box, 'Decay', [0.02, 0.8, 0.01], 0.25, secs, moved), s = slider(box, 'Sustain', [0, 100, 5], 40, (v) => `${v}% loud`, moved), r = slider(box, 'Release', [0.02, 0.8, 0.01], 0.4, secs, moved);
    return {
      patch: () => note({ type: 'triangle', tune: tuned(330) }, { attack: a.value, decay: d.value, sustain: s.value / 100, release: r.value, hold: 0.9 }),
      paint: (g, w, h, p) => {
        const long = p.sustain ? p.hold + p.release : Math.min(p.attack + p.decay, p.hold + p.release), x = (t: number) => (t / long) * w, up = p.hold < long ? x(p.hold) : w;
        curve(g, 0, w, (px) => h / 2 - loudness(p, (px / w) * long) * h * 0.4, BLUE, 3);
        if (up < w) { line(g, up, 0, up, h, '#ffffff60'); words(g, 'Key comes up', up - 6, 16, 'right'); }
      },
      say: () => (s.value === 0 ? 'No sustain, so it dies away even if you hold the key. Like a plucked string.' : a.value > 0.25 ? 'A slow attack swells in, like a bow on a string.' : 'Blue: the envelope. Green: the sound, squeezed to fit it.'),
    };
  });
  demo('filter', (box, moved) => {
    const kind = choices<Patch['filter']>(box, 'Filter', [['Low-pass', 'low'], ['High-pass', 'high'], ['Band-pass', 'band'], ['Notch', 'notch']], 'low', moved), cut = slider(box, 'Cutoff', [6, 13, 0.1], 9, (v) => `${Math.round(2 ** v).toLocaleString('en-US')} waves a second`, moved), ring = slider(box, 'Resonance', [0, 100, 5], 20, (v) => `${v}%`, moved);
    const plain = () => note({ tune: tuned(130) });
    return {
      patch: () => ({ ...plain(), filter: kind.value, cutoff: Math.round(2 ** cut.value), resonance: ring.value / 100 }), alone: true,
      paint: (g, w, h, p) => {
        // A pulse is a stack of smooth waves: the first, then the third, the fifth and so on, each quieter
        const LOW = 60, HIGH = 12000, x = (hz: number) => (Math.log(hz / LOW) / Math.log(HIGH / LOW)) * w, y = (v: number) => h - 22 - Math.max(0, Math.min(1, (20 * Math.log10(Math.max(1e-6, v)) + 48) / 66)) * (h - 40);
        for (let n = 1; 130 * n < HIGH; n += 2) { const at = x(130 * n), all = 1 / n; line(g, at, h - 22, at, y(all), '#8f9aa370', 5); line(g, at, h - 22, at, y(all * through(p, 130 * n)), GREEN, 5); }
        curve(g, 0, w, (px) => y(through(p, LOW * (HIGH / LOW) ** (px / w))), BLUE);
        words(g, 'Low sounds', 4, h - 5, 'left', GRAY); words(g, 'High sounds', w - 4, h - 5, 'right', GRAY);
      },
      say: () => `Every bar is one of the smooth waves inside a pulse. Gray: before the filter. Green: what gets through. ${{ low: 'Low-pass lets the low ones pass.', high: 'High-pass lets the high ones pass.', band: 'Band-pass keeps only the ones near the cutoff.', notch: 'Notch cuts a hole at the cutoff.', off: '' }[kind.value]}`,
    };
  });
  demo('effects', (box, moved) => {
    const kind = choices(box, 'Effect', [['Echo', 'echo'], ['Repeat', 'repeat'], ['Crush', 'crush']], 'echo', moved), much = slider(box, 'How much', [0, 7, 1], 4, (v) => (v ? String(v) : 'none'), moved);
    const plain = (): Patch => note({ type: 'triangle', tune: tuned(520), bend: 7, glide: 0.1 }, { sustain: 0, decay: 0.14, hold: 0.14, release: 0.05 });
    return {
      patch: () => ({ ...plain(), ...(!much.value ? {} : kind.value === 'echo' ? { echo: much.value / 10, delay: 0.18 } : kind.value === 'repeat' ? { times: much.value + 1, step: 2 } : { crush: much.value }) }),
      say: () => (!much.value ? 'Just a short blip. Turn it up.' : kind.value === 'echo' ? 'Each echo is the sound from a moment ago, played again, a little quieter.' : kind.value === 'repeat' ? `Play it ${much.value + 1} times, a little higher each time. A blip becomes a power-up.` : `Only ${2 ** (8 - much.value) + 1} levels are left, so the smooth wave turns into stairs.`),
    };
  });
  demo('whole', (box, moved) => {
    const upTo = choices(box, 'Stages', [['Wave', 0], ['+ Bend', 1], ['+ Envelope', 2], ['+ Filter', 3], ['+ Echo', 4]], 0, moved);
    return {
      patch: () => {
        const n = upTo.value;
        return note({ tune: -12, ...(n > 0 ? { bend: 40, glide: 0.3 } : {}) }, { hold: 0.6, ...(n > 1 ? { sustain: 0, decay: 0.45, release: 0.2 } : {}), ...(n > 2 ? { filter: 'low', cutoff: 300, env: 5, resonance: 0.5 } : {}), ...(n > 3 ? { echo: 0.45, delay: 0.16 } : {}) }, { type: 'noise', level: 0.3 });
      },
      say: () => ['Two generators: a pulse and a little noise. Plain and flat.', 'The pitch drops. Now it’s going somewhere.', 'It hits hard and dies away, so it sounds like something really happened.', 'The filter closes as it fades, so it starts sharp and ends soft.', 'And now it’s somewhere, in a big empty room.'][upTo.value],
    };
  });

  // ---- how they did it in code

  for (const { id, game: from, sound: named, lines } of BY_HAND) {
    const { game, sound } = look(from, named), box = byId(`how-${id}`).querySelector<HTMLElement>('.old')!, code = document.createElement('pre'), more = document.createElement('p'), host = document.createElement('div');
    for (const l of excerpt(sound.recipes(sound.params)[0].code, lines)) {
      const [, text, remark = ''] = l.match(/^(.*?)(\/\/.*)?$/)!, row = document.createElement('span');
      row.append(text, Object.assign(document.createElement('i'), { textContent: remark }), '\n');
      code.append(row);
    }
    code.tabIndex = 0;
    code.setAttribute('aria-label', `Some of the program for ${sound.name}`);
    more.className = 'hint';
    more.append(`Some of the program for ${sound.name}, ${game.title}, ${game.year}. `, Object.assign(document.createElement('a'), { href: `../${game.id}/#${sound.slug}`, textContent: 'See all of it' }));
    box.append(host, code, more);
    const player = createPlayer(host, { small: true, label: sound.name });
    const near = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; near.disconnect(); player.load(streamToAudio(sound.engine.render(sound.params, 12 * game.clock, game.clock), game.clock, RATE), { name: sound.name, caption: game.title }); }, { rootMargin: '600px' });
    near.observe(host);
  }
}
