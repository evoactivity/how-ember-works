import Controller from '@ember/controller';
import { tracked } from '@glimmer/tracking';

/**
 * The landing page's scene has steps, and `step` in the address says which one
 * is wanted. Ember needs a query parameter to be declared on a controller.
 */
export default class IndexController extends Controller {
  queryParams = ['step'];

  @tracked step: string | null = null;
}
