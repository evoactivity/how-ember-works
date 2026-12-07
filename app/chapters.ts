export interface Part {
  title: string;
  /** One sentence shown above the part's chapters in the index. */
  summary: string;
  /**
   * False for the closing part, which stands apart from the sectors and has no
   * letter. Every other part is a sector, lettered from A in reading order.
   */
  isSector: boolean;
}

export interface Chapter {
  /** The route name and the URL path. */
  slug: string;
  title: string;
  /** One or two sentences that say what the reader will understand afterwards. */
  summary: string;
  /** The interactive piece the chapter is built around. */
  interactive: string;
  part: Part;
  /** True once the chapter's scene exists. Until then its page says it is not built. */
  isBuilt?: boolean;
}

const COMPILE: Part = {
  title: 'From template to program',
  summary:
    'What your build produces, what the browser receives, and what it turns that into.',
  isSector: true,
};

const RENDER: Part = {
  title: 'The first render',
  summary:
    'A small machine executes the program and builds real DOM, one instruction at a time.',
  isSector: true,
};

const UPDATE: Part = {
  title: 'When state changes',
  summary:
    'How Ember knows what changed, and why it can leave almost everything alone.',
  isSector: true,
};

const BEYOND: Part = {
  title: 'Beyond the first page',
  summary:
    'How routes reach the renderer, and how the same program runs on a server and in the browser.',
  isSector: true,
};

const CLOSING: Part = {
  title: 'Closing',
  summary: 'What this design is good at, and what it costs.',
  isSector: false,
};

export const PARTS: Part[] = [COMPILE, RENDER, UPDATE, BEYOND, CLOSING];

/** The parts that are sectors. The closing part is not one. */
export const SECTORS: Part[] = PARTS.filter((part) => part.isSector);

export const CHAPTERS: Chapter[] = [
  {
    slug: 'why-a-virtual-machine',
    title: 'Why a virtual machine?',
    summary:
      'Most frameworks compile a template into JavaScript. Ember compiles it into data and runs that data on a small interpreter. This chapter explains the difference and what it buys.',
    interactive: 'The same template compiled three ways, side by side.',
    part: COMPILE,
  },
  {
    slug: 'wire-format',
    title: 'From template to wire format',
    summary:
      'What the build does with a template, and the compact JSON that is sent to the browser in place of code.',
    interactive: 'Edit a template and watch its wire format change.',
    part: COMPILE,
  },
  {
    slug: 'bytecode',
    title: 'From wire format to bytecode',
    summary:
      'The browser compiles each template the first time it is used, into 32-bit numbers in one shared array.',
    interactive: 'Take an instruction apart, bit by bit.',
    part: COMPILE,
  },
  {
    slug: 'the-machine',
    title: 'The machine',
    summary:
      'Registers, a stack and a loop. Step through a real render of one heading and watch every instruction run.',
    interactive:
      'A stepper over a recorded render, showing the stack and the page as they change.',
    part: RENDER,
  },
  {
    slug: 'building-dom',
    title: 'Building real DOM',
    summary:
      'There is no virtual DOM. Instructions create real nodes and insert them at a cursor, and blocks remember where they start and end.',
    interactive: 'Watch the cursor move as elements open, fill and close.',
    part: RENDER,
  },
  {
    slug: 'components',
    title: 'Components',
    summary:
      'What a component is to the machine, why its constructor runs once, and how arguments stay live without being copied.',
    interactive: 'One component invocation, instruction by instruction.',
    part: RENDER,
  },
  {
    slug: 'one-render-writes-the-next',
    title: 'One render writes the next',
    summary:
      'While the first render runs, it records a second, much smaller program that knows how to update only the parts that can change.',
    interactive:
      'The stepper again, with the update program growing beside it.',
    part: UPDATE,
  },
  {
    slug: 'tags-and-revisions',
    title: 'Tags and revisions',
    summary:
      'Autotracking is one global counter and a rule for comparing numbers. Nothing subscribes to anything.',
    interactive: 'Change a value and see which cached results go stale.',
    part: UPDATE,
  },
  {
    slug: 'anatomy-of-an-update',
    title: 'Anatomy of an update',
    summary:
      'Follow one change from the line of JavaScript that makes it to the text node that shows it, and see what never runs.',
    interactive: 'A component tree where an update skips everything it can.',
    part: UPDATE,
  },
  {
    slug: 'conditionals-and-lists',
    title: 'Conditionals and lists',
    summary:
      'When the shape of the page changes, Ember re-runs one block of the original program and leaves the rest in place.',
    interactive:
      'Flip a condition and shuffle a list, and watch what is kept, moved and rebuilt.',
    part: UPDATE,
  },
  {
    slug: 'routes-are-components',
    title: 'Routes are components',
    summary:
      'How the application starts, how a URL becomes a chain of route components, and why changing route is an ordinary update.',
    interactive:
      'A small app with nested routes. Change the URL and watch which route components are kept and which are replaced.',
    part: BEYOND,
  },
  {
    slug: 'server-rendering',
    title: 'Server rendering and rehydration',
    summary:
      'The same program runs on a server and in the browser. In the browser it adopts the HTML that is already there.',
    interactive:
      'This page, with the markers the server left behind made visible.',
    part: BEYOND,
  },
  {
    slug: 'was-it-worth-it',
    title: 'Was it worth it?',
    summary:
      'What this design is good at, what it costs, and how it compares with a virtual DOM and with signals.',
    interactive: 'A comparison you can sort by what matters to you.',
    part: CLOSING,
  },
];

export function findChapter(slug: string): Chapter {
  const chapter = CHAPTERS.find((candidate) => candidate.slug === slug);
  if (!chapter) throw new Error(`There is no chapter with the slug "${slug}".`);
  return chapter;
}

/** The chapter's position in the reading order, starting at 1. */
export function getChapterNumber(chapter: Chapter): number {
  return CHAPTERS.indexOf(chapter) + 1;
}

/**
 * The chapter's number as the site shows it, in hexadecimal like an address
 * in the heap: `0x01` to `0x0D`.
 */
export function formatChapterNumber(chapter: Chapter): string {
  return `0x${getChapterNumber(chapter).toString(16).toUpperCase().padStart(2, '0')}`;
}

/** The part's letter, from A, or null for the closing part, which is not a sector. */
export function getSectorLetter(part: Part): string | null {
  const index = SECTORS.indexOf(part);

  return index < 0 ? null : String.fromCharCode(65 + index);
}

/** What a part is called above its title: Sector A to D, or Closing. */
export function getPartLabel(part: Part): string {
  const letter = getSectorLetter(part);

  return letter ? `Sector ${letter}` : 'Closing';
}

export function getPreviousChapter(chapter: Chapter): Chapter | undefined {
  return CHAPTERS[CHAPTERS.indexOf(chapter) - 1];
}

export function getNextChapter(chapter: Chapter): Chapter | undefined {
  return CHAPTERS[CHAPTERS.indexOf(chapter) + 1];
}

export function getChaptersInPart(part: Part): Chapter[] {
  return CHAPTERS.filter((chapter) => chapter.part === part);
}
