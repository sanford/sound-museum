import { range } from './knobs.ts';
import { fadeOut, RATE, sharedContext, source, takeTurn } from './player.ts';

/** The pieces that the primer and the sound board page are built from. */
type Audio = Float32Array<ArrayBuffer>;
export const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function slider(host: HTMLElement, label: string, [min, max, step]: [number, number, number], value: number, text: (v: number) => string, moved: (v: number) => void) {
  const { div, input, put } = range(label);
  div.querySelector('.hint')!.remove();
  Object.assign(input, { min: String(min), max: String(max), step: String(step) });
  const show = (v: number) => { input.value = String(v); put(v, text(v)); input.setAttribute('aria-valuetext', text(v)); };
  input.oninput = () => { show(+input.value); moved(+input.value); };
  show(value);
  host.append(div);
  return { get value() { return +input.value; }, set: show, input };
}

/** Buttons of which one is chosen. */
export function choices<T>(host: HTMLElement, label: string, all: [name: string, value: T][], first: T, picked: (value: T) => void) {
  const div = document.createElement('div');
  div.className = 'choices';
  div.setAttribute('role', 'group');
  div.setAttribute('aria-label', label);
  let now = first;
  const buttons = all.map(([name, value]) => {
    const b = document.createElement('button');
    b.textContent = name;
    b.ariaPressed = String(value === first);
    b.onclick = () => { now = value; buttons.forEach((o) => { o.ariaPressed = String(o === b); }); picked(value); };
    div.append(b);
    return b;
  });
  host.append(div);
  return { get value() { return now; } };
}

/** A button that plays a sound, on and on or once. `make` is asked again whenever a control moves, and the new sound takes over without a gap. */
export function listen(host: HTMLElement, make: () => Audio | Promise<Audio>, { once = false, changed = () => {} }: { once?: boolean; changed?: (on: boolean) => void } = {}) {
  const button = document.createElement('button');
  button.className = 'go';
  let now: (ReturnType<typeof source> & { began: number }) | undefined, turn = 0;
  const label = () => { button.textContent = now ? 'Stop' : 'Listen'; };
  const stop = () => { turn++; if (now) fadeOut(now); now = undefined; label(); changed(false); };
  const start = async (at = 0) => {
    const mine = ++turn, context = sharedContext();
    let audio: Audio;
    try { audio = await make(); } catch { button.textContent = 'It did not load. Try again?'; return; }
    if (mine !== turn) return;
    const next = source(context, audio), begin = context.currentTime;
    next.gain.gain.setValueAtTime(0, begin);
    next.gain.gain.linearRampToValueAtTime(0.4, begin + 0.012);
    next.node.loop = !once;
    if (at < audio.length / RATE || !once) next.node.start(begin, once ? at : at % (audio.length / RATE)); else { stop(); return; }
    if (once) next.node.onended = stop;
    if (now) fadeOut(now); else takeTurn(stop);
    now = { ...next, began: begin - at };
    label();
    changed(true);
  };
  button.onclick = () => { if (now) stop(); else void start(); };
  label();
  host.append(button);
  return { button, get on() { return !!now; }, /** Use the new sound from here on, or from its beginning. */
    again(over = false) { if (now) void start(over ? 0 : now.node.context.currentTime - now.began); } };
}

/** Draw now, again whenever the canvas changes size, and, while `run(true)`, on every frame. `t` is in seconds. */
export function picture(canvas: HTMLCanvasElement, draw: (t: number) => void) {
  let on = false, t = 0, last = 0;
  const frame = (now: number) => { if (!on) return; t += Math.min(0.05, (now - last) / 1000); last = now; draw(t); requestAnimationFrame(frame); };
  new ResizeObserver(() => draw(t)).observe(canvas);
  return { draw: () => draw(t), run(yes: boolean) { if (yes && !on && !still) { on = true; last = performance.now(); requestAnimationFrame(frame); } else if (!yes) on = false; } };
}

export const GREEN = '#78dc00', PINK = '#ff5cd6', BLUE = '#6cc5ff', GRAY = '#8f9aa3';
/** Draw a curve. `y` is given each x in pixels. */
export function curve(g: CanvasRenderingContext2D, from: number, to: number, y: (x: number) => number, color: string, wide = 2.5) {
  g.beginPath();
  for (let x = from; x <= to; x++) g.lineTo(x, y(x));
  g.strokeStyle = color; g.lineWidth = wide; g.lineJoin = 'round'; g.stroke();
}
export function dot(g: CanvasRenderingContext2D, x: number, y: number, r = 4, color = '#fff') { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
export function words(g: CanvasRenderingContext2D, text: string, x: number, y: number, align: CanvasTextAlign = 'left', color = '#aab4ba', size = 13) {
  g.fillStyle = color; g.font = `600 ${size}px "Avenir Next",Avenir,system-ui,sans-serif`; g.textAlign = align; g.fillText(text, x, y);
}
export function line(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color = '#ffffff30', wide = 1) { g.strokeStyle = color; g.lineWidth = wide; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
