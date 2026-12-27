import type { Step as Part } from '../engines/chain.ts';
import type { DacStream, Engine } from '../engines/types.ts';
import { count, frames, play, some, times, type Explanation, type Step } from './kit.ts';

/** Seconds of each part to play on its own. */
const LONGEST = 15;

/** Several sounds one after another. A chain made from one sound explains that sound first. */
export function explainChain(parts: Part[], p: Record<string, number>, clock: number, finish: boolean, settings: (part: Part) => never, whole: (max: number, clock: number) => DacStream): Explanation {
  const names = [...new Set(parts.map((x) => x.label))];
  const starts = parts.reduce((sum, x) => sum + (x.repeats ?? 1), 0);
  const steps: Step[] = [];
  const inside = names.map((name) => { const part = parts.find((x) => x.label === name)!; return { name, part, about: part.engine.explain(settings(part), clock) }; });
  if (inside.length === 1) steps.push(...inside[0].about.steps.map((s) => ({ ...s, render: (max: number, c: number) => s.render(Math.min(max, 8 * c), c) })));
  else for (const [i, { name, part, about }] of inside.entries()) steps.push({
    title: i ? `Then: ${name.charAt(0).toLowerCase()}${name.slice(1)}` : `First: ${name.charAt(0).toLowerCase()}${name.slice(1)}`,
    text: `Listen for ${about.gist}. ${about.how ?? ''}`.trim(),
    picture: about.steps[about.steps.length - 1].picture, render: play(part.engine.render, settings(part), LONGEST),
  });
  const total = whole(30 * clock, clock).length / clock;
  const cut = parts.flatMap((x, i) => {
    const n = x.repeats ?? 1, last = i === parts.length - 1;
    if (finish && last && n === 1) return [];
    return [`${names.length > 1 ? `the ${x.label.toLowerCase()}` : 'it'} gets ${frames(p[`frames${i + 1}`])}${n > 1 ? `, ${times(n)}` : ''}`];
  });
  const list = cut.length > 1 ? `${cut.slice(0, -1).join(', ')}, and ${cut[cut.length - 1]}` : cut[0] ?? '';
  if (starts === 1) steps.push({ title: 'Cut it off', text: `The game doesn’t wait for the end. It stops the sound after ${frames(p.frames1)}, so you never hear the rest while you play.`, picture: 'whole', render: whole });
  else steps.push({
    title: names.length === 1 ? `Start it ${times(starts)}` : 'Join them up',
    text: `The sound board can only play one sound at a time, and a new one always cuts off the last. The game uses that to build something new: ${list}.${finish ? ' Only the last one plays to its end.' : ' Then silence.'} ${names.length === 1 ? 'All those starts, so close together, give it extra punch.' : total < 4 ? 'It is over so quickly that your ear hears one event, not several sounds.' : ''}`.trim(),
    picture: 'whole', render: whole,
  });
  // Change the shortest part: it is where a few more moments make the most difference.
  const choices = parts.map((x, i) => ({ label: x.label, key: `frames${i + 1}`, most: x.most ?? 60 })).filter(({ key }) => key in p);
  const short = choices.reduce((a, b) => (b && p[b.key] < p[a.key] ? b : a), choices[0]);
  const tries: Explanation['tries'] = [];
  if (short) {
    const now = p[short.key];
    const longer = Math.min(short.most, now * 3);
    if (longer > now) tries.push({ text: `Leave more room. Raise “${short.label} length” and hear more of it before the cut.`, set: { [short.key]: longer } });
    if (now > 1) tries.push({ text: `Be ruthless. Bring “${short.label} length” down to 1 and see how little your ear needs.`, set: { [short.key]: 1 } });
  }
  return { gist: names.length === 1 ? inside[0].about.gist : `${some(names.length, 'sound')} cut together`, steps, tries };
}

/** A hit that is cut off by an explosion. */
export function explainHit(hit: Explanation, blast: Explanation, hitFrames: number, first: Step['render'], second: Step['render'], whole: Step['render']): Explanation {
  return {
    gist: `${hit.gist}, cut off by an explosion`,
    steps: [
      { title: 'First: the hit', text: `Listen for ${hit.gist}. The game lets it play for only ${frames(hitFrames)}.`, picture: 'whole', render: first },
      { ...blast.steps[blast.steps.length - 1], title: 'Then: the explosion', render: second, text: `Listen for ${blast.gist}. ${blast.how ?? ''}`.trim() },
      { title: 'Join them up', text: 'The sound board can only play one sound at a time, and a new one always cuts off the last. So the hit is chopped off as the explosion starts, and your ear hears a single event: got it!', picture: 'whole', render: whole },
    ],
    tries: [
      { text: 'Hear the whole hit. Raise “Hit length” to 60.', set: { hitFrames: hitFrames === 60 ? 40 : 60 } },
      { text: 'Make a bigger bang. Raise “Slow-down interval” to 3,500.', set: { segment: 3500 } },
    ],
  };
}

/** A tune with a whole sound for each note. */
export function explainMedley(parts: Record<string, Pick<Part, 'engine' | 'params'>>, tune: [string, number][], whole: Step['render'], clock: number): Explanation {
  const names = Object.keys(parts);
  return {
    gist: `a tune of ${count(tune.length)} notes`,
    steps: [
      ...names.map((name, i): Step => {
        const { engine, params } = parts[name] as { engine: Engine<never>; params: never };
        const about = engine.explain(params, clock);
        const uses = tune.filter(([x]) => x === name).length;
        return { title: `Sound ${i + 1}: ${name.toLowerCase()}`, text: `Listen for ${about.gist}. The tune uses it ${times(uses)}.`, picture: 'whole', render: play(engine.render, params, LONGEST) };
      }),
      { title: 'Play them like notes', text: `Now treat those ${count(names.length)} sounds as if they were notes on a piano. The program has a list of ${count(tune.length)} of them, with how long to wait before the next. Sometimes a sound gets to finish, and sometimes it is chopped off early. That gives the tune its rhythm.`, picture: 'whole', render: whole },
    ],
    tries: [
      { text: 'Play it double speed. Set “Speed” to 200. The notes come faster, but their pitch stays the same.', set: { speed: 200 } },
      { text: 'Take it slow. Set “Speed” to 50 and hear each sound finish.', set: { speed: 50 } },
    ],
  };
}
