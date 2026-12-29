import { runDailyCron, runWeeklyArticleCron } from '../../../src/lib/server/cron.ts';
import { runRadarCron } from '../../../src/lib/server/radar/pipeline.ts';
import { createCronWorker } from './router.ts';
import type { CronHandlers, CronWorkerEnv } from './types.ts';

function toAppEnv(env: CronWorkerEnv): App.Platform['env'] {
  return env as App.Platform['env'];
}

// Pass `env` directly to all three handlers (note: legacy scripts/write-worker-entry.mjs
// mistakenly wraps daily/weekly in `{ env }`, which skips them when deployed from root).
const handlers: CronHandlers = {
  daily: (env) => runDailyCron(toAppEnv(env)),
  radar: (env) => runRadarCron(toAppEnv(env)),
  weekly: (env) => runWeeklyArticleCron(toAppEnv(env))
};

export default createCronWorker(handlers);
