/**
 * Looking for services that come from addons?
 *
 * App-tree merging from libraries is not supported.
 * See: https://github.com/embroider-build/embroider/issues/2659
 *
 * For services, look in to either of:
 * - https://github.com/chancancode/ember-polaris-service-
 * - https://ember-primitives.pages.dev/6-utils/createService.md
 *   - https://ember-primitives.pages.dev/6-utils/createAsyncService.md
 */
import Application from '@ember/application';

import './styles/app.css';

export default class App extends Application {
  modules = {
    ...import.meta.glob('./router.*', { eager: true }),
    ...import.meta.glob('./routes/**/*.ts', { eager: true }),
    ...import.meta.glob('./controllers/**/*.ts', { eager: true }),
    // Each template has a CSS module beside it, which must not be registered as a template.
    ...import.meta.glob('./templates/**/*.gts', { eager: true }),
    ...import.meta.glob('./services/**/*.ts', { eager: true }),
  };
}
