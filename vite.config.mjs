import { defineConfig } from 'vite';
import { ember } from '@nullvoxpopuli/ember-vite';
import { emberSsg } from 'vite-ember-ssr/vite-plugin';
import svgJar from '@svg-jar/plugin/vite';

import { CHAPTERS } from './app/chapters.ts';

// Every route is prerendered to its own HTML file.
const routes = ['index', ...CHAPTERS.map((chapter) => chapter.slug)];

export default defineConfig({
  // The path the site is served from. GitHub Pages serves a project site from /<repository>/.
  base: process.env.SITE_BASE ?? '/',
  plugins: [
    ember(),
    emberSsg({ routes, ssrEntry: 'app/app-ssr' }),
    svgJar({ target: 'ember' }),
  ],
});
