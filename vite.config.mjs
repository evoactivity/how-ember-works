import { defineConfig } from 'vite';
import { ember } from '@nullvoxpopuli/ember-vite';
import { emberSsg } from 'vite-ember-ssr/vite-plugin';
import svgJar from '@svg-jar/plugin/vite';

export default defineConfig({
  plugins: [
    ember(),
    emberSsg({ routes: ['index'], ssrEntry: 'app/app-ssr' }),
    svgJar({ target: 'ember' }),
  ],
});
