import { RecipeError, runRecipe } from './runtime.ts';
import type { RecipeReply, RecipeRequest } from './client.ts';

self.onmessage = ({ data }: MessageEvent<RecipeRequest>) => {
  let reply: RecipeReply;
  try {
    reply = { result: runRecipe(data.code, data.settings, data.maxCycles, data.clock) };
  } catch (error) {
    reply = { error: (error as Error).message, line: error instanceof RecipeError ? error.line : undefined };
  }
  self.postMessage(reply);
};
