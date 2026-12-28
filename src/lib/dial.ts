import { KNOBS, snap, type Knob } from './patch.ts';

/** How far a finger or the mouse travels to turn a knob all the way, in pixels. */
const TRAVEL = 170;
const ARC = 'M11.3 36.7A18 18 0 1 1 36.7 36.7';

export interface DialOptions {
  label: string;
  /** Its whole name, for a screen reader. */
  name: string;
  /** The same turn makes the same difference to the ear all the way round. */
  even?: boolean;
  /** Its value, in a few characters. */
  say: (v: number) => string;
  turned: (v: number, done: boolean) => void;
  /** Where a double click takes it. */
  rest: number;
}

/** A knob. Drag it up or down, use the arrow keys, or double-click to put it back. */
export function dial(k: Knob, { label, name, even = false, say, turned, rest }: DialOptions) {
  const [min, max, step] = KNOBS[k], el = document.createElement('div');
  el.className = 'dial';
  el.tabIndex = 0;
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-label', name);
  el.setAttribute('aria-valuemin', String(min));
  el.setAttribute('aria-valuemax', String(max));
  el.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><path class="track" d="${ARC}"/><path class="on" pathLength="100" d="${ARC}"/><circle cx="24" cy="24" r="12.5"/><path class="hand" d="M24 21V13"/></svg><b></b><span></span>`;
  el.querySelector('b')!.textContent = label;
  const on = el.querySelector('.on')!, hand = el.querySelector<SVGElement>('.hand')!, said = el.querySelector('span')!;
  const toTurn = (v: number) => (even ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
  const toValue = (t: number) => (even ? min * (max / min) ** t : min + (max - min) * t);
  // A knob that goes both ways lights up from its middle
  const middle = min < 0 ? 0.5 : 0;
  let value = rest, turn = 0;
  const put = (v: number) => {
    value = v;
    const t = toTurn(v), low = Math.min(t, middle) * 100, high = Math.max(t, middle) * 100;
    on.setAttribute('stroke-dasharray', `${high - low} 200`);
    on.setAttribute('stroke-dashoffset', String(-low));
    on.classList.toggle('none', high - low < 0.5);
    hand.style.transform = `rotate(${-135 + 270 * t}deg)`;
    said.textContent = say(v);
    el.setAttribute('aria-valuenow', String(v));
    el.setAttribute('aria-valuetext', say(v));
  };
  const go = (t: number, done: boolean) => { const v = snap(k, toValue(Math.max(0, Math.min(1, t)))); if (v !== value || done) turned(v, done); };

  let from: { x: number; y: number; moved: boolean } | undefined;
  el.onpointerdown = (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, moved: false }; turn = toTurn(value); el.classList.add('held'); };
  el.onpointermove = (e) => {
    if (!from) return;
    const by = from.y - e.clientY + (e.clientX - from.x);
    if (!by) return;
    from = { x: e.clientX, y: e.clientY, moved: true };
    turn = Math.max(0, Math.min(1, turn + by / (e.shiftKey ? TRAVEL * 6 : TRAVEL)));
    go(turn, false);
  };
  el.onpointerup = el.onpointercancel = () => { if (from?.moved) turned(value, true); from = undefined; el.classList.remove('held'); };
  el.ondblclick = () => turned(rest, true);
  el.onkeydown = (e) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    const to = e.key === 'Home' ? min : e.key === 'End' ? max : undefined;
    if (by === undefined && to === undefined) return;
    e.preventDefault();
    if (to !== undefined) { turned(to, true); return; }
    // At least one step, and enough to notice
    const next = snap(k, toValue(Math.max(0, Math.min(1, toTurn(value) + by! / 100))));
    turned(next === value ? snap(k, value + Math.sign(by!) * step) : next, true);
  };
  return { el, put };
}
