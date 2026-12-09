import type { FreeReport360, ReportAction } from "../../src/freeread/report360.js";
import type { PublicV2Control } from "../../src/geo/score/v2/public.js";
type Lang = "fr"|"en";
export function controlStats(controls?: readonly Pick<PublicV2Control,"status"|"outcome">[]): {total:number;proved:number;passed:number;review:number;pending:number;na:number;coverage:number|null;compliance:number|null};
export function decisionBrief(report: FreeReport360, lang: Lang): {
  stats: ReturnType<typeof controlStats>; top:ReportAction[];
  workstreams:{id:string;title:string;actions:ReportAction[]}[]; conditional:ReportAction[];
  access:{id:string;title:string;unlock:string;owner:string}[]; supplemental:{id:string;title:string;description:string}[];
  schedule:{phase:string;from:string;to:string;owner:string;access:string;task:string}[];
};
export function actionDates(report:FreeReport360,action:ReportAction,lang:Lang):string;
export function impactLabel(report:FreeReport360,action:ReportAction,lang:Lang):string;
export function controlExplanation(control:PublicV2Control,lang:Lang):string;
