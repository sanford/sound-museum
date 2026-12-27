import { RecipeError, runRecipe } from './runtime.ts';
import type { RecipeReply, RecipeRequest } from './client.ts';

/** Answers go back the way the request came, or along a line of their own if it brought one. */
self.onmessage = ({ data, ports }: MessageEvent<RecipeRequest>) => {
  let reply: RecipeReply;
  try {
    reply = { result: runRecipe(data.code, data.maxCycles, data.clock, data.bits, data.line) };
  } catch (error) {
    reply = { error: (error as Error).message, ...(error instanceof RecipeError && { line: error.line, unfinished: error.unfinished }) };
  }
  (ports[0] ?? self).postMessage(reply);
};
