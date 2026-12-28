import type { RecipeResult } from './runtime.ts';

export interface RecipeRequest { code: string; maxCycles: number; clock: number; /** A recording, as single bits, for speech recipes. */ bits?: Uint8Array; /** Hear only the statement on this line, counting from 0. */ line?: number }
export type RecipeReply = { result: RecipeResult; error?: undefined } | { error: string; line?: number; unfinished?: boolean };

const TIMEOUT_MS = 5000;
let worker: Worker | undefined;
let cancel: (() => void) | undefined;

/**
 * Run a recipe in a worker, so an endless loop can't freeze the page.
 * Starting a new one abandons the last, which then resolves to undefined.
 */
export function run(request: RecipeRequest): Promise<RecipeReply | undefined> {
  cancel?.();
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const current = worker;
  return new Promise((resolve) => {
    const finish = (reply: RecipeReply | undefined, kill: boolean) => {
      clearTimeout(timer);
      cancel = undefined;
      current.onmessage = null;
      if (kill) { current.terminate(); worker = undefined; }
      resolve(reply);
    };
    const timer = setTimeout(() => finish({ error: 'This program never finishes. Check its loops.' }, true), TIMEOUT_MS);
    cancel = () => finish(undefined, true);
    current.onmessage = ({ data }: MessageEvent<RecipeReply>) => finish(data, false);
    current.postMessage(request);
  });
}
