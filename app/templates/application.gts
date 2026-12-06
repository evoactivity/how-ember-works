import DebugMenu from '#components/debug-menu.gts';
import SiteHud from '#components/site-hud.gts';
import StageCanvas from '#components/stage-canvas.gts';

import styles from './application.module.css';

<template>
  <a class="hud {{styles.skip}}" href="#content">Skip to content</a>

  <StageCanvas />
  <SiteHud />

  <main id="content" class={{styles.content}}>
    {{outlet}}
  </main>

  <DebugMenu />
</template>
