/**
 * Takes screenshots of a page at chosen scroll positions, in headless Chrome.
 *
 * The site's scenes are driven by scroll position, so a single screenshot of the
 * top of a page says little. This tool scrolls to each position, waits for the
 * motion to settle, and saves a PNG. It also prints console errors, which is how
 * shader compile errors show up.
 *
 * It talks to Chrome over the DevTools protocol with Node's built-in WebSocket,
 * so it needs no packages.
 *
 * Usage:
 *   node tools/shots/capture.mjs --url http://localhost:4173/ --scroll 0,0.25,0.5,1
 *
 * Options:
 *   --url     The page to open. Required.
 *   --out     Folder for the PNG files. Defaults to tmp/shots.
 *   --name    File name prefix. Defaults to "shot".
 *   --scroll  Comma-separated positions from 0 (top) to 1 (bottom). Defaults to 0.
 *   --track   A CSS selector. Positions are then measured through that element,
 *             which is how a scene measures its own progress.
 *   --width   Viewport width in CSS pixels. Defaults to 1440.
 *   --height  Viewport height in CSS pixels. Defaults to 900.
 *   --scale   Device pixel ratio. Defaults to 1.
 *   --settle  Milliseconds to wait after each scroll. Defaults to 1400.
 *   --load    Milliseconds to wait after the page loads. Defaults to 2500.
 *   --eval    JavaScript to run in the page after it loads.
 *   --freeze  Stops every CSS animation at this many milliseconds after it was
 *             created, to photograph one moment of an animation that plays on load.
 *   --reduced-motion  Make the page believe the visitor asked for reduced motion.
 *   --no-js   Turn JavaScript off, to see what the prerendered page shows on its own.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const CHROME =
  process.env.CHROME_PATH ??
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const { values } = parseArgs({
  options: {
    url: { type: 'string' },
    out: { type: 'string', default: 'tmp/shots' },
    name: { type: 'string', default: 'shot' },
    scroll: { type: 'string', default: '0' },
    track: { type: 'string' },
    width: { type: 'string', default: '1440' },
    height: { type: 'string', default: '900' },
    scale: { type: 'string', default: '1' },
    settle: { type: 'string', default: '1400' },
    load: { type: 'string', default: '2500' },
    eval: { type: 'string' },
    freeze: { type: 'string' },
    'reduced-motion': { type: 'boolean', default: false },
    'no-js': { type: 'boolean', default: false },
  },
});

if (!values.url) throw new Error('Give the page to open with --url.');

const width = Number(values.width);
const height = Number(values.height);
const positions = values.scroll.split(',').map(Number);
const outputFolder = resolve(values.out);
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'shots-'));

const sleep = (milliseconds) =>
  new Promise((done) => setTimeout(done, milliseconds));

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    `--window-size=${width},${height}`,
    // A real GPU backend, so that WebGL renders as it does for a visitor.
    '--use-angle=metal',
    '--enable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function findPage() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const targets = await (
        await fetch(`http://127.0.0.1:${port}/json/list`)
      ).json();
      const page = targets.find((target) => target.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error('Chrome did not start.');
}

function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const listeners = new Map();
  let nextId = 1;

  socket.addEventListener('message', (message) => {
    const data = JSON.parse(message.data);

    if (data.id) {
      const { done, fail } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) fail(new Error(data.error.message));
      else done(data.result);
    } else {
      for (const listener of listeners.get(data.method) ?? [])
        listener(data.params);
    }
  });

  return new Promise((ready) => {
    socket.addEventListener('open', () =>
      ready({
        send(method, params = {}) {
          const id = nextId++;
          socket.send(JSON.stringify({ id, method, params }));
          return new Promise((done, fail) => pending.set(id, { done, fail }));
        },
        on(method, listener) {
          listeners.set(method, [...(listeners.get(method) ?? []), listener]);
        },
        close: () => socket.close(),
      }),
    );
  });
}

try {
  const client = await connect(await findPage());
  const problems = [];

  client.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
    problems.push(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    );
  });
  client.on('Runtime.consoleAPICalled', ({ type, args }) => {
    if (type !== 'error' && type !== 'warning') return;
    problems.push(
      `[${type}] ${args.map((arg) => arg.value ?? arg.description ?? '').join(' ')}`,
    );
  });

  await client.send('Runtime.enable');
  await client.send('Page.enable');
  await client.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: Number(values.scale),
    mobile: false,
  });

  // A headless page is not focused, and a page that is not focused gets no focus events.
  await client.send('Emulation.setFocusEmulationEnabled', { enabled: true });

  if (values['reduced-motion']) {
    await client.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
    });
  }

  if (values['no-js']) {
    await client.send('Emulation.setScriptExecutionDisabled', { value: true });
  }

  const loaded = new Promise((done) => client.on('Page.loadEventFired', done));
  await client.send('Page.navigate', { url: values.url });
  await loaded;
  await sleep(Number(values.load));

  if (values.eval) {
    await client.send('Runtime.evaluate', {
      expression: values.eval,
      awaitPromise: true,
    });
  }

  if (values.freeze) {
    await client.send('Runtime.evaluate', {
      expression: `document.getAnimations().forEach((animation) => {
        animation.pause();
        animation.currentTime = ${Number(values.freeze)};
      })`,
    });
  }

  mkdirSync(outputFolder, { recursive: true });

  for (const position of positions) {
    let screenshot = { format: 'png' };

    if (values['no-js']) {
      // Without JavaScript the page cannot be told to scroll, so a part of the
      // whole page is photographed instead.
      const { cssContentSize } = await client.send('Page.getLayoutMetrics');

      screenshot = {
        format: 'png',
        captureBeyondViewport: true,
        clip: {
          x: 0,
          y: position * Math.max(cssContentSize.height - height, 0),
          width,
          height,
          scale: 1,
        },
      };
    } else {
      const top = values.track
        ? `(() => {
            const track = document.querySelector(${JSON.stringify(values.track)});
            const bounds = track.getBoundingClientRect();
            return bounds.top + window.scrollY + ${position} * (bounds.height - window.innerHeight);
          })()`
        : `${position} * (document.documentElement.scrollHeight - window.innerHeight)`;

      await client.send('Runtime.evaluate', {
        expression: `window.scrollTo({ top: ${top}, behavior: 'instant' })`,
      });
      await sleep(Number(values.settle));
    }

    const { data } = await client.send('Page.captureScreenshot', screenshot);
    const file = join(
      outputFolder,
      `${values.name}-${position.toFixed(3).replace('.', '_')}.png`,
    );

    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(file);
  }

  if (problems.length > 0) {
    console.log('\nConsole problems:');
    for (const problem of [...new Set(problems)])
      console.log(`  ${problem.slice(0, 600)}`);
    process.exitCode = 2;
  }

  client.close();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  chrome.kill();
  await sleep(200);
  rmSync(profile, { recursive: true, force: true });
}
