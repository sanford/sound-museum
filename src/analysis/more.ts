/** Where a step raises a question that the primer answers. The first line that fits a step is its link. */
const STOPS: [says: RegExp, stop: string, question: string][] = [
  [/microphone turns it into numbers/, 'mic', 'How does a microphone do that?'],
  [/only has the numbers 0 to 255|goes past 255/, 'bits', 'Why only 0 to 255?'],
  [/is a single bit/, 'bits', 'What’s a bit?'],
  [/a coin|coin flips|random (noise|clicks|spot|time)|random number after/, 'noise', 'What is noise?'],
  [/square wave/, 'shape', 'Why does a square wave buzz?'],
  [/build a wave of any shape|up-and-down patterns/, 'shape', 'What happens when you stack waves?'],
  [/cone in a speaker|high number, then a low one/, 'speaker', 'How does a speaker work?'],
  [/list of [\w,]+ numbers/, 'measure', 'How can numbers be a sound?'],
  [/(longer|shorter) wait makes/, 'air', 'What makes a note high or low?'],
];

export interface More { stop: string; question: string }
/** The link for each step, if it has one. A sound never links to the same stop twice. */
export function more(steps: { text: string }[]): (More | undefined)[] {
  const used = new Set<string>();
  return steps.map(({ text }) => {
    const found = STOPS.find(([says, stop]) => !used.has(stop) && says.test(text));
    if (!found) return undefined;
    used.add(found[1]);
    return { stop: found[1], question: found[2] };
  });
}
