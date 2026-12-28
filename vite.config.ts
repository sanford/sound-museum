import { build, defineConfig, type Plugin } from 'vite';

/** The worker that runs recipes, as one piece of text, for `src/recipes/walled.ts` to put behind its wall. */
const workerText = (): Plugin => ({
  name: 'worker-text',
  resolveId: (id) => (id === 'virtual:worker-text' ? `\0${id}` : undefined),
  async load(id) {
    if (id !== '\0virtual:worker-text') return undefined;
    const made = await build({ configFile: false, logLevel: 'silent', build: { write: false, lib: { entry: 'src/recipes/worker.ts', formats: ['iife'], name: 'recipes' } } });
    const { output } = [made].flat()[0] as { output: { code: string; moduleIds?: string[] }[] };
    for (const file of output[0].moduleIds ?? []) this.addWatchFile(file);
    return `export default ${JSON.stringify(output[0].code)}`;
  },
});

/** Every page of the museum: the home page and a folder for each of the others. */
export default defineConfig({
  appType: 'mpa',
  plugins: [workerText()],
  build: { rollupOptions: { input: ['index.html', 'blip/index.html', 'blip-64/index.html', 'board/index.html', 'defender/index.html', 'joust/index.html', 'pacman/index.html', 'primer/index.html', 'qbert/index.html', 'robotron/index.html', 'sandbox/index.html', 'sinistar/index.html', 'speech/index.html', 'stargate/index.html', 'synth/index.html'] } },
});
