/**
 * Generates the VM trace fixtures in app/traces from the scenarios in tools/trace/scenarios.
 *
 * A scenario is two files. `<id>.gts` is the component, and is the code the site shows.
 * `<id>.scenario.ts` gives the arguments to render it with and the changes to make afterwards.
 *
 * The scenarios run against an Ember source checkout, not the installed ember-source,
 * because published builds remove the opcode metadata and per-opcode debug hooks that
 * the trace needs. The Ember repo's own Vite config is used so that
 * `@glimmer/local-debug-flags` resolves to the enabled version.
 *
 * Usage: node tools/trace/run.mjs [scenario-id ...]
 * The checkout is read from EMBER_SRC, which defaults to ../ember.js.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(here, '../..');
const emberRoot = resolve(siteRoot, process.env.EMBER_SRC ?? '../ember.js');
const scenarioFolder = resolve(here, 'scenarios');
const outputFolder = resolve(siteRoot, 'app/traces');
const wanted = process.argv.slice(2);

const git = (...args) =>
  execFileSync('git', args, { cwd: emberRoot, encoding: 'utf8' }).trim();
const ember = {
  version: JSON.parse(readFileSync(resolve(emberRoot, 'package.json'), 'utf8'))
    .version,
  commit: git('rev-parse', '--short=10', 'HEAD'),
  date: git('log', '-1', '--format=%cs'),
};

// Ember's build config reads files relative to the working directory.
process.chdir(emberRoot);

const emberRequire = createRequire(resolve(emberRoot, 'package.json'));
const { createServer } = await import(
  pathToFileURL(emberRequire.resolve('vite')).href
);

const server = await createServer({
  root: emberRoot,
  configFile: resolve(emberRoot, 'vite.config.mjs'),
  mode: 'development',
  logLevel: 'warn',
  server: {
    middlewareMode: true,
    hmr: false,
    watch: null,
    fs: { strict: false },
  },
  ssr: { noExternal: true },
  appType: 'custom',
});

/** Reads a component file and, after it, every component file it imports by relative path. */
function readSources(path, seen = new Set()) {
  if (seen.has(path)) return [];
  seen.add(path);

  const code = readFileSync(path, 'utf8');
  const imported = [...code.matchAll(/from '(\.[^']+\.gts)'/g)].flatMap(
    ([, specifier]) => readSources(resolve(dirname(path), specifier), seen),
  );

  return [{ name: basename(path), code }, ...imported];
}

try {
  const { recordScenario } = await server.ssrLoadModule(
    resolve(here, 'recorder.ts'),
  );
  const files = readdirSync(scenarioFolder)
    .filter((file) => file.endsWith('.gts'))
    .sort();

  mkdirSync(outputFolder, { recursive: true });

  for (const file of files) {
    const id = basename(file, '.gts');
    if (wanted.length > 0 && !wanted.includes(id)) continue;

    const path = resolve(scenarioFolder, file);
    const component = await server.ssrLoadModule(path);
    const description = await server.ssrLoadModule(
      resolve(scenarioFolder, `${id}.scenario.ts`),
    );
    const fixture = recordScenario(component.default, description.default, {
      id,
      sources: readSources(path),
      ember,
    });

    writeFileSync(
      resolve(outputFolder, `${id}.json`),
      `${JSON.stringify(fixture)}\n`,
    );

    const events = fixture.phases.reduce(
      (total, phase) => total + phase.events.length,
      0,
    );
    console.log(
      `${id}: ${fixture.phases.length} phases, ${events} events, ${fixture.instructions.length} instructions`,
    );
  }
} finally {
  await server.close();
}
