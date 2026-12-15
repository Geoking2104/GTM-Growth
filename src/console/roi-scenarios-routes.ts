/** ROI scenario console routes (G07.01, G07.03): the public calculator
 * accepts only assumed inputs — no tenancy, no identity, nothing
 * stored — and the data-backed mode is an authenticated workspace
 * member's calculation where observed inputs refer to the tenant's
 * own recorded data. The mode is fixed by the route, never by the
 * client, and every response carries the versioned schema note.
 * Every calculation also answers with its display (G07.03): the
 * labeled monthly and annual tables sharing the same computation
 * contract, never a second calculation. Saving versioned scenarios
 * is G07.04: these routes compute, validate and display, they never
 * store anything. */
import type { ConsoleRoute } from './util.js';
import { decisionPrincipal } from './decision-context.js';
import { ROI_SCENARIO_NOTE, computeRoi, computeRoiSet, validateRoiScenario, validateRoiScenarioSet } from './roi-scenarios.js';
import { buildRoiDisplay, buildRoiSetDisplay } from './roi-display.js';

export function roiScenariosRoutes(): ConsoleRoute[] {
  const at = () => new Date().toISOString();
  return [
    /** The public calculator: any caller, assumed inputs only — an
     * observed value is refused here because a public visitor speaks
     * for no tenant's recorded data. */
    { path: '/roi-scenarios/calculate-public', needsUrl: false, handler: async (ctx) => {
      const scenario = validateRoiScenario(ctx.body, 'public', null, at());
      const computed = computeRoi(scenario);
      return { scenario, computed, display: buildRoiDisplay(scenario, computed), note: ROI_SCENARIO_NOTE };
    } },

    /** The data-backed mode: a current human workspace membership is
     * required, and the declared scenario is signed by the member —
     * observed inputs refer to the tenant's own recorded data. */
    { path: '/roi-scenarios/calculate-backed', needsUrl: false, handler: async (ctx) => {
      const { actor } = decisionPrincipal(ctx);
      const scenario = validateRoiScenario(ctx.body, 'data-backed', actor, at());
      const computed = computeRoi(scenario);
      return { scenario, computed, display: buildRoiDisplay(scenario, computed), note: ROI_SCENARIO_NOTE };
    } },

    /** The declared conservative/base/optimistic set: the public set
     * route accepts only assumed inputs, exactly like the single
     * public scenario. */
    { path: '/roi-scenarios/set-calculate-public', needsUrl: false, handler: async (ctx) => {
      const set = validateRoiScenarioSet(ctx.body, 'public', null, at());
      const computed = computeRoiSet(set);
      return { set, computed, display: buildRoiSetDisplay(set, computed), note: ROI_SCENARIO_NOTE };
    } },

    /** The data-backed set: a current human workspace membership is
     * required and the whole set is signed by the member. */
    { path: '/roi-scenarios/set-calculate-backed', needsUrl: false, handler: async (ctx) => {
      const { actor } = decisionPrincipal(ctx);
      const set = validateRoiScenarioSet(ctx.body, 'data-backed', actor, at());
      const computed = computeRoiSet(set);
      return { set, computed, display: buildRoiSetDisplay(set, computed), note: ROI_SCENARIO_NOTE };
    } },
  ];
}
