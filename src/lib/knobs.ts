import type { RecipeSlider } from '../recipes/runtime.ts';

/** A labeled slider, with its value beside it. */
export function range(label: string, hint = '') {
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

/** Write a slider's new value into the program that made it. */
export function setSlider(code: string, label: string, value: string): string {
  const at = [`slider('${label}',`, `slider("${label}",`].map((s) => [code.indexOf(s), s.length]).find(([i]) => i >= 0);
  if (!at) return code;
  const from = at[0] + at[1];
  return code.slice(0, from) + code.slice(from).replace(/^\s*[^,)]+/, ` ${value}`);
}

/** The sliders a program asks for. `box` is hidden while there are none. */
export function programKnobs(box: HTMLElement, host: HTMLElement, moved: (label: string, value: string) => void, released: () => void) {
  let shape = '', knobs: ReturnType<typeof range>[] = [];
  return {
    show(sliders: RecipeSlider[]) {
      const next = JSON.stringify(sliders.map(({ value: _, ...rest }) => rest));
      if (next !== shape) {
        shape = next;
        knobs = sliders.map((s) => {
          const knob = range(s.label);
          Object.assign(knob.input, { min: String(s.min), max: String(s.max), step: String(s.step) });
          knob.input.oninput = () => { knob.put(+knob.input.value); moved(s.label, knob.input.value); };
          knob.input.onchange = released;
          return knob;
        });
        box.hidden = !sliders.length;
        host.replaceChildren(...knobs.map((k) => k.div));
      }
      sliders.forEach((s, i) => knobs[i].put(s.value));
    },
    /** Build them afresh next time. */
    forget() { shape = ''; },
  };
}
