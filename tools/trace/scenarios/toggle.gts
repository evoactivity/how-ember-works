import Hello from './hello.gts';

<template>
  <Hello @name={{@name}} />
  {{#if @show}}
    <em>visible</em>
  {{/if}}
</template>
