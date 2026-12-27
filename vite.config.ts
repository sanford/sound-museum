import { defineConfig } from 'vite';

/** Every page of the museum: the home page and one folder per game. */
export default defineConfig({
  appType: 'mpa',
  build: { rollupOptions: { input: ['index.html', 'defender/index.html', 'joust/index.html', 'robotron/index.html', 'sinistar/index.html', 'speech/index.html', 'stargate/index.html'] } },
});
