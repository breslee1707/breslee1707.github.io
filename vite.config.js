import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// index.html is the only template. / is filled from content.json's "en" half and /vi/ from its "vi" half;
// a missing string stops the build.
const fill = {
  name: 'fill-content',
  transformIndexHtml: {
    order: 'pre',
    handler(_, { filename }) {
      const lang = /[\\/]vi[\\/]index\.html$/.test(filename) ? 'vi' : 'en';
      const copy = JSON.parse(readFileSync('content.json', 'utf8'))[lang];
      return readFileSync('index.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => {
        if (!copy[key]) throw new Error(`content.json: "${lang}" has no "${key}"`);
        return copy[key];
      });
    },
  },
  handleHotUpdate({ file, server }) {
    if (file.endsWith('content.json')) server.ws.send({ type: 'full-reload' });
  },
};

export default defineConfig({
  plugins: [fill],
  build: {
    chunkSizeWarningLimit: 800, // three.js, loaded after the page is up
    rollupOptions: { input: { en: 'index.html', vi: 'vi/index.html' } },
  },
});
