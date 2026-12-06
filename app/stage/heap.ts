import type { Fixture } from '#app/traces/fixture.ts';
import type { Vector } from './math.ts';

/**
 * The heap is one Int32Array of 0x100000 words (`PAGE_SIZE` in
 * packages/@glimmer/program/lib/program.ts). The stage draws it as a wall of
 * 1024 by 1024 cells, with address 0 at the bottom left and addresses running
 * left to right, then up.
 */
export const HEAP_COLUMNS = 1024;
export const HEAP_ROWS = 1024;
export const HEAP_SIZE = HEAP_COLUMNS * HEAP_ROWS;

/** The size of one cell in world units. A cell holds eight hexadecimal digits. */
export const CELL_WIDTH = 1;
export const CELL_HEIGHT = 0.42;

export interface HeapRegion {
  start: number;
  /** One past the last address. */
  end: number;
  /** Shared routines are compiled when the renderer starts. Templates are compiled on first use. */
  kind: 'shared' | 'template';
  label: string;
}

export interface Heap {
  /** The value of every used cell, as unsigned 32-bit numbers. */
  words: number[];
  regions: HeapRegion[];
  /** The address after the last shared routine, which is where the first template is written. */
  sharedEnd: number;
  /** The component that was rendered. */
  template: HeapRegion;
}

/** Reads the contents of the heap out of a recorded trace. */
export function getHeap(fixture: Fixture): Heap {
  const words: number[] = [];

  for (const instruction of fixture.instructions) {
    instruction.raw.forEach((word, offset) => {
      // Operands can be negative. `>>> 0` gives the same 32 bits as an unsigned number.
      words[instruction.address + offset] = word >>> 0;
    });
  }

  const regions = fixture.regions.map((region): HeapRegion => ({
    start: region.start,
    end: region.end,
    kind: region.shared ? 'shared' : 'template',
    label: formatRegionLabel(region.label, fixture),
  }));

  const template = regions.find((region) => region.kind === 'template');
  if (!template)
    throw new Error(`The fixture "${fixture.id}" has no compiled template.`);

  return {
    words: Array.from(words, (word) => word ?? 0),
    regions,
    sharedEnd: Math.max(
      ...regions
        .filter((region) => region.kind === 'shared')
        .map((region) => region.end),
    ),
    template,
  };
}

function formatRegionLabel(label: string, fixture: Fixture): string {
  if (label === 'root template') return fixture.sources[0]?.name ?? 'template';

  return label.replace(/^stdlib: /, '').replaceAll('-', ' ');
}

/** The world position of the centre of a cell. */
export function getCellCentre(address: number): Vector {
  const column = address % HEAP_COLUMNS;
  const row = Math.floor(address / HEAP_COLUMNS);

  return [(column + 0.5) * CELL_WIDTH, (row + 0.5) * CELL_HEIGHT, 0];
}

/** The row of cells at a height in world units. */
export function getRowAtHeight(height: number): number {
  return Math.max(0, Math.min(HEAP_ROWS - 1, Math.floor(height / CELL_HEIGHT)));
}

/**
 * Packs words into the bytes of an RGBA texture, one cell per pixel, with the
 * most significant byte in the red channel. The shader reads the eight
 * hexadecimal digits of a cell from the two halves of each byte.
 */
export function packWords(
  words: number[],
  rows: number,
): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEAP_COLUMNS * rows * 4);

  words.forEach((word, address) => {
    bytes[address * 4] = (word >>> 24) & 0xff;
    bytes[address * 4 + 1] = (word >>> 16) & 0xff;
    bytes[address * 4 + 2] = (word >>> 8) & 0xff;
    bytes[address * 4 + 3] = word & 0xff;
  });

  return bytes;
}

/** Writes an address the way the site shows addresses everywhere, for example `0x0015A`. */
export function formatAddress(address: number): string {
  return `0x${address.toString(16).toUpperCase().padStart(5, '0')}`;
}

/**
 * The number of cells an instruction fills. Bits 8 and 9 of its first word hold
 * the number of operands, and each operand is one more cell.
 */
export function getInstructionSize(header: number): number {
  return ((header >> 8) & 0b11) + 1;
}
