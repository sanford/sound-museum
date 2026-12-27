import { RecipeError, runRecipe } from './runtime.ts';
import type { RecipeReply, RecipeRequest } from './client.ts';

self.onmessage = ({ data }: MessageEvent<RecipeRequest>) => {
  let reply: RecipeReply;
  try {
    reply = { result: runRecipe(data.code, data.maxCycles, data.clock, data.bits, data.line) };
  } catch (error) {
    reply = { error: (error as Error).message, ...(error instanceof RecipeError && { line: error.line, unfinished: error.unfinished }) };
  }
  self.postMessage(reply);
};
