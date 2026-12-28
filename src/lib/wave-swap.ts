import { CHIP_CLOCK, CHIP_WAVES, readWave } from '../engines/pacman.ts';
import { streamToAudio } from './audio.ts';
import { BLUE, GREEN, listen, picture } from './lesson.ts';
import { RATE } from './player.ts';
import { surface } from './scope.ts';

const NAMES = Object.keys(CHIP_WAVES) as (keyof typeof CHIP_WAVES)[];
/** The chip stays on each number for this many of its ticks, so one wave is exactly 224 samples long. */
const STAY = 14, WAVE = (32 * STAY * RATE) / CHIP_CLOCK;

/** A second of the note, cut from the middle so that it holds whole waves and joins up with itself. */
function note(wave: number[]) {
  const audio = streamToAudio(readWave(wave, STAY, 1.5 * CHIP_CLOCK), CHIP_CLOCK, RATE);
  return audio.slice(100 * WAVE, 300 * WAVE);
}

/** Pick one of Pac-Man's waves, and hear the same note change its tone. */
export function waveSwap(host: HTMLElement) {
  host.className = 'swap';
  host.innerHTML = '<div class="shapes" role="group" aria-label="Wave"></div><canvas role="img"></canvas><div class="swap-bar"><p></p></div>';
  const canvas = host.querySelector('canvas')!, said = host.querySelector('p')!;
  let now = NAMES[0];
  const view = picture(canvas, (t) => {
    const { g, w, h } = surface(canvas), wave = CHIP_WAVES[now], wide = w / 32, at = player?.on ? Math.floor(t * 12) % 32 : -1;
    wave.forEach((level, i) => {
      const tall = ((level + 1) / 16) * (h - 8);
      g.fillStyle = i === at ? BLUE : GREEN;
      g.fillRect(i * wide + 1, h - tall, wide - 2, tall);
    });
  });
  const player = listen(host.querySelector('.swap-bar')!, () => note(CHIP_WAVES[now]), { changed: (on) => { view.run(on); view.draw(); } });
  const show = () => {
    for (const b of buttons) b.ariaPressed = String(b.dataset.wave === now);
    canvas.setAttribute('aria-label', `The ${now} wave, as 32 bars. Their heights are ${CHIP_WAVES[now].join(', ')}.`);
    said.textContent = 'One bar for each number. The blue one is being read, slowed down so you can see it. The real chip would read about 6,900 a second here.';
    view.draw();
  };
  const buttons = NAMES.map((name) => {
    const b = document.createElement('button'), wave = CHIP_WAVES[name];
    b.dataset.wave = name;
    b.innerHTML = `<svg viewBox="0 0 64 34" aria-hidden="true"><path d="M${wave.map((v, i) => `${i * 2} ${32 - v * 2}h2`).join('L')}"/></svg>${name}`;
    b.onclick = () => { now = name; show(); if (player.on) player.again(); else player.button.click(); };
    host.querySelector('.shapes')!.append(b);
    return b;
  });
  show();
}
