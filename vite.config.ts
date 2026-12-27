import { defineConfig } from 'vite';

/** Every page of the museum: the home page and a folder for each of the others. */
export default defineConfig({
  appType: 'mpa',
  build: { rollupOptions: { input: ['index.html', 'defender/index.html', 'joust/index.html', 'robotron/index.html', 'sandbox/index.html', 'sinistar/index.html', 'speech/index.html', 'stargate/index.html'] } },
});
