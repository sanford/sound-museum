import workerText from 'virtual:worker-text';
import type { RecipeReply, RecipeRequest } from './client.ts';

/**
 * Run a program that may be a stranger’s. It runs in a worker, inside a frame that the browser treats as another site
 * with no address of its own: it can’t see this page or anything saved here, and its rules allow no network at all.
 * Every run gets a new worker, so nothing is left behind for the next.
 */
const TIMEOUT_MS = 5000;
const RULES = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:";
/** The frame’s whole program: start a worker when asked, and hand it the line back to this page. */
const KEEPER = `
  let worker, address;
  onmessage = ({ data, ports }) => {
    if (data.code) { address = URL.createObjectURL(new Blob([data.code], { type: 'text/javascript' })); parent.postMessage('ready', '*'); return; }
    if (worker) worker.terminate();
    worker = undefined;
    if (!data.request) return;
    worker = new Worker(address);
    worker.onerror = () => ports[0].postMessage({ error: 'This browser could not start the program.' });
    worker.postMessage(data.request, [ports[0]]);
  };`;

let frame: Promise<Window> | undefined;
function wall(): Promise<Window> {
  frame ??= new Promise((resolve) => {
    const made = document.createElement('iframe');
    made.setAttribute('sandbox', 'allow-scripts');
    made.hidden = true;
    made.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}"><script>${KEEPER}</script>`;
    window.addEventListener('message', function ready(e) {
      if (e.source !== made.contentWindow || e.data !== 'ready') return;
      window.removeEventListener('message', ready);
      resolve(made.contentWindow!);
    });
    made.onload = () => made.contentWindow!.postMessage({ code: workerText }, '*');
    document.body.append(made);
  });
  return frame;
}

const whole = (list: unknown): list is number[] => Array.isArray(list);
/** A stranger’s program could answer in the worker’s place, so take nothing on trust. */
function check(reply: RecipeReply, longest: number): RecipeReply {
  try {
    if (reply.error !== undefined) return { error: String(reply.error).slice(0, 300), line: Number(reply.line) || undefined, unfinished: reply.unfinished === true };
    const { stream, sliders } = reply.result;
    const good = whole(stream.times) && whole(stream.values) && stream.times.length === stream.values.length && stream.length >= 0 && stream.length <= longest * 1.1 && !(stream.times[0] < 0)
      && sliders.length <= 100 && sliders.every((s) => typeof s.label === 'string' && [s.min, s.max, s.step, s.value].every(Number.isFinite));
    if (good) return reply;
  } catch { /* not a reply at all */ }
  return { error: 'This program made something that is not a sound.' };
}

let cancel: (() => void) | undefined;
/** Run a program. Starting a new one abandons the last, which then resolves to undefined. */
export async function run(request: RecipeRequest): Promise<RecipeReply | undefined> {
  cancel?.();
  let given = false;
  cancel = () => { given = true; };
  const keeper = await wall();
  if (given) return undefined;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = (reply?: RecipeReply) => {
      clearTimeout(timer);
      cancel = undefined;
      port1.close();
      keeper.postMessage({}, '*'); // stop the worker, whatever it is doing
      resolve(reply);
    };
    const timer = setTimeout(() => finish({ error: 'This program never finishes. Check its loops.' }), TIMEOUT_MS);
    cancel = () => finish();
    port1.onmessage = ({ data }: MessageEvent<RecipeReply>) => finish(check(data, request.maxCycles));
    keeper.postMessage({ request }, '*', [port2]);
  });
}
