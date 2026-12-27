import { fillSlot, renderSlot, slotCycles, slotSeconds } from './engines/slot.ts';
import type { DacStream } from './engines/types.ts';
import { WAVES } from './exhibits/stargate-data.ts';
import type { Exhibit, Params, Sound } from './exhibits/types.ts';
import { encodeWav, streamToAudio } from './lib/audio.ts';
import { createPlayer, RATE } from './lib/player.ts';
import { surface } from './lib/scope.ts';
import { run } from './recipes/client.ts';
import { WORDS, type RecipeSlider } from './recipes/runtime.ts';

/** The most to play of a sound, in seconds. */
export const LONGEST = 30;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const WAVE_NAMES: Record<keyof typeof WAVES, string> = {
  sine72: 'Sine, 72 samples', sine16: 'Sine, 16 samples', sine8: 'Sine, 8 samples', soft16: 'Soft sine, 16 samples',
  bright16: 'Bright, 16 samples', square16: 'Square, 16 samples', step8: 'Steps, 8 samples',
};

/** Every control of a sound, and its programs written from those controls, in tabs that share one player. */
export function createWorkshop(game: Exhibit) {
  const { clock } = game;
  let sound: Sound = game.sounds[0], params: Params = {}, tab = 0, code = '', audio: Float32Array<ArrayBuffer> = new Float32Array(1);
  let drafts = new Map<number, string>(), draftsFor = '', shape = '', typing = 0;
  let ready: Promise<boolean> = Promise.resolve(true);
  const codeBox = $<HTMLTextAreaElement>('code'), player = createPlayer($('work-player'), { small: true, label: 'Your version', ready: () => ready });
  /** A voice passes through three stages on its way into the chip, with a player each. */
  const stages = { before: 'The source recording', even: 'The evened-out voice', after: 'What the chip says' };
  const chain = (Object.keys(stages) as (keyof typeof stages)[]).map((stage) => ({ stage, player: createPlayer($(stage), { small: true, label: stages[stage] }) }));
  const list = (key: 'wave' | 'pattern') => (params[key] as number[] | undefined) ?? [];
  const longest = () => (sound.seconds ?? LONGEST) * clock;
  const slot = () => ($<HTMLInputElement>('slot').checked ? sound.slot : undefined);
  const recipe = (from: Params, t = tab) => sound.recipes(from)[Math.max(0, t - 1)].code;

  function range(label: string, hint = '') {
    const div = document.createElement('div');
    div.className = 'knob';
    div.innerHTML = '<label><b></b><output></output><input class="big-range" type="range"></label><p class="hint"></p>';
    div.querySelector('b')!.textContent = label;
    div.querySelector('p')!.textContent = hint;
    const input = div.querySelector('input')!, output = div.querySelector('output')!;
    const put = (value: number, text = String(value)) => {
      if (document.activeElement !== input || +input.value !== value) input.value = String(value);
      output.textContent = text;
      input.style.setProperty('--at', String((value - +input.min) / (+input.max - +input.min || 1)));
    };
    return { div, input, put };
  }

  function bars(id: string, values: number[], middle: boolean) {
    const c = $<HTMLCanvasElement>(id);
    if (!c.clientWidth || !values.length) return;
    const { g, w, h } = surface(c), step = w / values.length, base = middle ? h / 2 : h;
    g.fillStyle = '#78dc00';
    values.forEach((v, i) => { const y = h - (v / 255) * h; g.fillRect(i * step, Math.min(y, base), Math.max(1, step - 1), Math.max(2, Math.abs(base - y))); });
  }
  const drawEditors = () => { bars('wave', list('wave'), true); bars('pattern', list('pattern'), false); };

  function drawable(id: 'wave' | 'pattern') {
    const c = $<HTMLCanvasElement>(id);
    let last: { i: number; v: number } | undefined;
    const move = (e: PointerEvent) => {
      const values = list(id), r = c.getBoundingClientRect(), keep = (n: number, max: number) => Math.max(0, Math.min(max, n));
      const i = keep(Math.floor(((e.clientX - r.left) / r.width) * values.length), values.length - 1), v = Math.round(keep(1 - (e.clientY - r.top) / r.height, 1) * 255);
      const from = last ?? { i, v }, span = Math.abs(i - from.i);
      for (let k = 0; k <= span; k++) values[from.i + Math.sign(i - from.i) * k] = span ? Math.round(from.v + ((v - from.v) * k) / span) : v;
      last = { i, v };
      update();
    };
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); move(e); };
    c.onpointermove = (e) => { if (last) move(e); };
    c.onpointerup = c.onpointercancel = () => { if (last) { last = undefined; void changed(); } };
  }

  /** The sound as the game plays it, to compare with. */
  let first: { key: string; audio: Float32Array<ArrayBuffer> } | undefined;
  function show(stream: DacStream, original: boolean) {
    audio = streamToAudio(stream, clock, RATE);
    const cut = stream.truncated ? `Cut off at ${sound.seconds ?? LONGEST} seconds` : '';
    $<HTMLButtonElement>('reset').disabled = original;
    if (original) { player.load(audio, { caption: cut || sound.name }); return; }
    const s = slot(), key = `${sound.slug} ${!!s}`;
    if (first?.key !== key) first = { key, audio: streamToAudio(s ? renderSlot(sound.engine, sound.params, s, clock) : sound.engine.render(sound.params, longest(), clock), clock, RATE) };
    player.load(audio, { caption: `${cut && `${cut}. `}The original is in pink`, before: first.audio, above: true });
  }
  const same = () => JSON.stringify(params) === JSON.stringify(sound.params);

  let knobs: (() => void)[] = [];
  function update() {
    if (tab) { ready = runRecipe(); return; }
    const now = JSON.stringify(params), s = slot();
    if (now !== draftsFor) { drafts = new Map(); draftsFor = now; }
    show(s ? renderSlot(sound.engine, params, s, clock) : sound.engine.render(params, longest(), clock), same());
    $('code-error').textContent = '';
    const voice = sound.engine.recording?.stages(params, clock);
    if (voice) for (const { stage, player } of chain) player.load(stage === 'after' ? audio : voice[stage].map((v) => v * 0.95));
    // One number is not a pattern to draw, so the box waits until there are more
    const one = list('pattern').length < 2;
    $('pattern').hidden = one;
    $('pattern-hint').textContent = one ? 'One number holds one pitch. Type more, with spaces between them, to make a pattern.' : 'Drag the bars, or type numbers from 0 to 255. Longer delays sound lower.';
    drawEditors();
    if (document.activeElement !== $('pattern-text')) $<HTMLInputElement>('pattern-text').value = list('pattern').join(' ');
    const wave = list('wave');
    $<HTMLSelectElement>('wave-preset').value = (Object.keys(WAVES) as (keyof typeof WAVES)[]).find((k) => WAVES[k].length === wave.length && WAVES[k].every((v, i) => v === wave[i])) ?? 'custom';
    knobs.forEach((k) => k());
    ready = Promise.resolve(true);
  }

  async function runRecipe(): Promise<boolean> {
    const current = code, s = slot();
    const reply = await run({ code, clock, maxCycles: s ? slotCycles(s, clock) : longest(), bits: sound.engine.recording?.bits(params, clock) });
    if (!reply || code !== current || !tab) return false;
    const silent = reply.error === undefined && !reply.result.stream.times.length;
    if (reply.error !== undefined || silent) {
      const { error, line } = reply.error !== undefined ? reply : { error: 'This recipe makes no sound yet.' };
      $('code-error').textContent = line ? `Line ${line}: ${error}` : error;
      $<HTMLButtonElement>('reset').disabled = false;
      return false;
    }
    $('code-error').textContent = '';
    const { stream, sliders } = reply.result;
    recipeKnobs(sliders);
    show(s ? fillSlot(stream, s, clock) : stream, code === recipe(sound.params) && (!sound.engine.recording || same()));
    return true;
  }

  let puts: ReturnType<typeof range>[] = [];
  function recipeKnobs(sliders: RecipeSlider[]) {
    const next = JSON.stringify(sliders.map(({ value: _, ...rest }) => rest));
    if (next !== shape) {
      shape = next;
      puts = sliders.map((s) => {
        const knob = range(s.label);
        Object.assign(knob.input, { min: String(s.min), max: String(s.max), step: String(s.step) });
        knob.input.oninput = () => { edit(setSlider(code, s.label, knob.input.value)); knob.put(+knob.input.value); update(); };
        knob.input.onchange = () => void changed();
        return knob;
      });
      $('recipe-settings').hidden = !sliders.length;
      $('recipe-sliders').replaceChildren(...puts.map((p) => p.div));
    }
    sliders.forEach((s, i) => puts[i].put(s.value));
  }
  function setSlider(source: string, label: string, value: string) {
    const start = source.indexOf(`slider('${label}',`);
    if (start < 0) return source;
    const from = start + `slider('${label}',`.length;
    return source.slice(0, from) + source.slice(from).replace(/^\s*[^,)]+/, ` ${value}`);
  }
  function edit(next: string) { code = next; drafts.set(tab, next); if (codeBox.value !== next) codeBox.value = next; }

  async function changed() {
    const latest = ready;
    if ((await latest) && latest === ready && $<HTMLInputElement>('auto').checked) player.play();
  }

  function view(next: number) {
    tab = next;
    document.querySelectorAll('#views button').forEach((b, i) => { b.ariaPressed = String(i === tab); });
    $('control-panel').hidden = tab > 0;
    $('recipe-panel').hidden = !tab;
    if (tab) { code = drafts.get(tab) ?? recipe(params); codeBox.value = code; }
    update();
  }

  function open(next: Sound) {
    sound = next;
    params = structuredClone(next.params);
    drafts = new Map(); draftsFor = ''; shape = '';
    player.reset();
    for (const { player } of chain) player.reset();
    $('chain').hidden = !next.engine.recording;
    $('views').replaceChildren(...['All controls', ...next.recipes(params).map((r) => r.name)].map((name, i) => {
      const b = document.createElement('button');
      b.textContent = name;
      b.onclick = () => view(i);
      return b;
    }));
    $('wave-editor').hidden = !params.wave;
    $('pattern-editor').hidden = !params.pattern;
    $('slot-label').hidden = !next.slot;
    if (next.slot) $('slot-text').textContent = `Stop where the game would (${slotSeconds(next.slot).toFixed(2)} s${next.slot.repeats > 1 ? `, ${next.slot.repeats} plays` : ''})`;
    else $<HTMLInputElement>('slot').checked = false;
    knobs = [];
    $('sliders').replaceChildren(...next.engine.sliders.map((s) => {
      if (s.toggle) {
        const div = document.createElement('div');
        div.className = 'knob';
        div.innerHTML = '<label class="check"><input type="checkbox"> <b></b></label><p class="hint"></p>';
        div.querySelector('b')!.textContent = s.label; div.querySelector('p')!.textContent = s.hint;
        const input = div.querySelector('input')!;
        input.setAttribute('aria-describedby', div.querySelector('p')!.id = `h-${s.key}`);
        input.onchange = () => { if (input.checked) params[s.key] = 1; else if (s.key in sound.params) params[s.key] = 0; else delete params[s.key]; update(); void changed(); };
        knobs.push(() => { input.checked = params[s.key] === 1; });
        return div;
      }
      const knob = range(s.label, s.hint);
      Object.assign(knob.input, { min: String(s.min), max: String(s.max) });
      knob.input.setAttribute('aria-describedby', knob.div.querySelector('p')!.id = `h-${s.key}`);
      knob.input.oninput = () => { params[s.key] = knob.input.valueAsNumber; update(); };
      knob.input.onchange = () => void changed();
      knobs.push(() => { const v = (params[s.key] as number | undefined) ?? 0; knob.put(v, s.format ? s.format(v) : String(v)); });
      return knob.div;
    }));
    view(0);
  }

  const waves = $<HTMLSelectElement>('wave-preset');
  for (const [value, name] of Object.entries(WAVE_NAMES)) waves.add(new Option(name, value));
  waves.add(Object.assign(new Option('Custom', 'custom'), { disabled: true }));
  waves.onchange = () => { params.wave = [...WAVES[waves.value as keyof typeof WAVES]]; update(); void changed(); };
  const text = $<HTMLInputElement>('pattern-text');
  text.oninput = () => {
    const values = text.value.split(/[\s,]+/).filter(Boolean).map(Number), ok = values.length > 0 && values.length <= 64 && values.every((v) => Number.isInteger(v) && v >= 0 && v <= 255);
    text.setCustomValidity(ok ? '' : 'Enter 1 to 64 whole numbers from 0 to 255');
    if (ok) { params.pattern = values; update(); }
  };
  text.onchange = () => { if (text.reportValidity()) void changed(); };
  drawable('wave'); drawable('pattern');
  codeBox.oninput = () => {
    edit(codeBox.value);
    clearTimeout(typing);
    typing = window.setTimeout(() => { if (tab) { update(); void changed(); } }, 500);
  };
  for (const [example, meaning] of WORDS) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = example; dd.textContent = meaning; $('words').append(dt, dd); }
  $('slot').onchange = () => { update(); void changed(); };
  $('reset').onclick = () => { params = structuredClone(sound.params); text.setCustomValidity(''); drafts = new Map(); view(tab); void changed(); };
  $('download').onclick = () => {
    const url = URL.createObjectURL(new Blob([encodeWav(audio, RATE)], { type: 'audio/wav' })), a = document.createElement('a');
    a.href = url;
    a.download = `${game.title}-${sound.name}${tab > 1 ? '-modern' : ''}${$<HTMLButtonElement>('reset').disabled ? '' : '-tweaked'}${slot() ? '-slot' : ''}.wav`.toLowerCase().replace(/[!,:]/g, '').replaceAll(' ', '-');
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  new ResizeObserver(drawEditors).observe($('control-panel'));
  return { open };
}
