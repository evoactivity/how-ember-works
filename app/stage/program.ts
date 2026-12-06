import hello from '#app/traces/hello.json';

import { getHeap } from './heap.ts';

import type { Fixture } from '#app/traces/fixture.ts';

// The JSON import widens string unions such as `kind` to `string`.
export const fixture = hello as unknown as Fixture;

/** The heap the stage shows, read from the recorded render of one heading. */
export const heap = getHeap(fixture);
