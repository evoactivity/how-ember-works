# how-ember-works

An Ember application created with `ember.nvp`.

## Getting Started

### Prerequisites

- Node.js >= 24
- pnpm

### Installation

```sh
pnpm install
```

### Development

To start the local development server:

```sh
pnpm dev
```

### Production build

To build the app, then serve the build on `$PORT` (default 4200):

```sh
pnpm build
pnpm preview
```

## Features & Tooling

### GitHub Actions

Continuous Integration (CI) is configured under `.github/workflows/ci.yml` for automated testing and linting.

### Icons

[@svg-jar/plugin](https://github.com/svg-jar/plugin) turns each imported `.svg` file into a component.
The build puts the icons into a sprite sheet.

```gjs
import Arrow from "#app/icons/arrow.svg";

<template>
  <Arrow class="icon" aria-hidden="true" />
</template>
```

### Prettier

Code formatting is managed with [Prettier](https://prettier.io/).

- `pnpm format` - Format code
- `pnpm lint:prettier` - Check code formatting

### Rendering to HTML

Pages render to HTML files at build time, with [vite-ember-ssr](https://github.com/evoactivity/vite-ember-ssr), and the browser rehydrates them.
The routes to render are in `vite.config.mjs`.

- `pnpm build` - Build the app, and render the routes to `dist`
- `pnpm start` - Serve `dist`

### TypeScript

This project uses TypeScript 7 and [ember-content-mapper](https://github.com/NullVoxPopuli/ember-content-mapper) for static type checking.

- `pnpm lint:types` - Typecheck code with TypeScript
- Imports of `.gts` and `.gjs` modules must include the extension
- Editor setup: see [ember-content-mapper's editors section](https://github.com/NullVoxPopuli/ember-content-mapper#editors)
