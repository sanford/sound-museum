const COLS = 96, ROWS = 46;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], t: number, alpha: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')} / ${alpha.toFixed(3)})`;

/** A landscape that rolls toward you, in the colors of the page around it. Its horizon is just above the foot of `front`. */
export function createGrid(canvas: HTMLCanvasElement, front: HTMLElement) {
  const g = canvas.getContext('2d')!;
  const style = getComputedStyle(canvas), near = rgb(style.getPropertyValue('--near').trim()), far = rgb(style.getPropertyValue('--far').trim());
  const rows: Float32Array[] = [];
  const sky = Array.from({ length: 130 }, () => ({ x: Math.random(), y: Math.random() ** 1.4, r: Math.random() < 0.12 ? 1.6 : 0.9, a: 0.25 + Math.random() * 0.6 }));
  let seed = 0, travel = 0, last = 0, seen = true, seenW = 0, seenH = 0, top = 0;

  const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const smooth = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = (a: number, b: number) => hash(a + b * 57);
    const e = (t: number) => t * t * (3 - 2 * t);
    const top = k(i, j) + (k(i + 1, j) - k(i, j)) * e(u), low = k(i, j + 1) + (k(i + 1, j + 1) - k(i, j + 1)) * e(u);
    return top + (low - top) * e(v);
  };
  /** A new row at the horizon, flat in the middle with hills at the sides. */
  const grow = () => {
    const row = new Float32Array(COLS + 1);
    for (let c = 0; c <= COLS; c++) {
      const u = Math.abs(c / COLS - 0.5) * 2, valley = Math.min(1, Math.max(0, (u - 0.1) / 0.55)) ** 1.5;
      row[c] = valley * (smooth(c * 0.16, seed * 0.13) * 0.85 + smooth(c * 0.5, seed * 0.4) * 0.28);
    }
    seed++;
    return row;
  };
  for (let r = 0; r < ROWS; r++) rows.unshift(grow());

  function frame(now: number) {
    if (seen) paint(Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!still.matches) requestAnimationFrame(frame);
  }

  function paint(dt: number) {
    const scale = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (seenW !== w || seenH !== h) { canvas.width = w * scale; canvas.height = h * scale; seenW = w; seenH = h; }
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, w, h);
    travel += dt * 1.6;
    while (travel >= 1) { travel -= 1; rows.pop(); rows.unshift(grow()); }

    const deep = h - top, wide = Math.max(w, 900);
    for (const s of sky) { g.fillStyle = `rgb(226 220 255 / ${s.a * (1 - s.y * 0.7)})`; g.fillRect(s.x * w, s.y * top, s.r, s.r); }

    // Solid ground right up to the horizon, under the far hills
    const floor = g.createLinearGradient(0, top, 0, top + deep * 0.3);
    floor.addColorStop(0, mix(far, [20, 10, 46], 0.72, 1)); floor.addColorStop(1, 'rgb(12 7 30)');
    g.fillStyle = floor; g.fillRect(0, top, w, deep);

    // From the horizon toward the viewer, so that near hills hide far ones
    const at = (r: number, c: number): [number, number] => {
      const z = 0.72 + ((ROWS - r - travel) / ROWS) ** 1.25 * 15, y = top + (deep * 1.02) / z;
      return [w / 2 + ((c / COLS - 0.5) * wide * 2.6) / z ** 0.93, y - (rows[r][c] * deep * 0.72) / z ** 0.86];
    };
    let before = Array.from({ length: COLS + 1 }, (_, c) => at(0, c));
    for (let r = 1; r < ROWS; r++) {
      const line = Array.from({ length: COLS + 1 }, (_, c) => at(r, c)), t = r / ROWS, haze = Math.min(1, t * 2.6);
      g.beginPath();
      before.forEach(([x, y]) => g.lineTo(x, y));
      for (let c = COLS; c >= 0; c--) g.lineTo(...line[c]);
      g.closePath();
      g.fillStyle = `rgb(${Math.round(20 - t * 12)} ${Math.round(10 - t * 5)} ${Math.round(46 - t * 24)})`;
      g.fill();
      g.beginPath();
      for (let c = 0; c <= COLS; c += 3) { g.moveTo(...before[c]); g.lineTo(...line[c]); }
      g.strokeStyle = mix(far, near, t ** 0.8, haze * 0.3); g.lineWidth = 1; g.stroke();
      g.beginPath();
      line.forEach(([x, y]) => g.lineTo(x, y));
      g.strokeStyle = mix(far, near, t ** 0.8, haze * 0.55); g.lineWidth = 1 + t * 0.9; g.stroke();
      before = line;
    }

    g.fillStyle = mix(far, [255, 255, 255], 0.55, 0.9);
    g.fillRect(0, top - 1, w, 2);
  }

  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
  const measure = new ResizeObserver(() => {
    top = Math.round(front.offsetHeight * 0.72);
    canvas.style.setProperty('--horizon', `${top}px`);
    paint(0);
  });
  measure.observe(canvas);
  measure.observe(front);
  requestAnimationFrame(frame);
}
