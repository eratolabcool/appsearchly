import {
  CRON_SCHEDULES,
  SCHEDULE_TO_JOB,
  type CronExecutionContext,
  type CronHandlers,
  type CronJobName,
  type CronLogger,
  type CronScheduledController,
  type CronWorkerEnv,
  type ScheduledJobOutcome
} from './types.ts';

const SERVICE_NAME = 'appsearchly-cron';
const MIN_ADMIN_TOKEN_LENGTH = 32;
const VALID_JOBS = new Set<CronJobName>(['daily', 'radar', 'weekly']);

export const defaultLogger: CronLogger = {
  info(entry) {
    console.log(JSON.stringify({ level: 'info', service: SERVICE_NAME, ...entry }));
  },
  error(entry) {
    console.error(JSON.stringify({ level: 'error', service: SERVICE_NAME, ...entry }));
  }
};

export function constantTimeEqual(left: string, right: string): boolean {
  const maxLength = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;

  for (let index = 0; index < maxLength; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }

  return difference === 0;
}

export type AuthCheckResult =
  | { ok: true }
  | { ok: false; status: 503; error: 'manual_trigger_disabled' }
  | { ok: false; status: 401; error: 'unauthorized' };

export function checkManualTriggerAuth(request: Request, env: CronWorkerEnv): AuthCheckResult {
  const expectedToken = env.ADMIN_API_TOKEN;
  // Fail closed when token is unset or too short.
  if (!expectedToken || expectedToken.length < MIN_ADMIN_TOKEN_LENGTH) {
    return { ok: false, status: 503, error: 'manual_trigger_disabled' };
  }

  const authorization = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  const suppliedToken = match?.[1];

  if (!suppliedToken || !constantTimeEqual(suppliedToken, expectedToken)) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }

  return { ok: true };
}

export function resolveCronJob(cron: string): CronJobName | null {
  return SCHEDULE_TO_JOB[cron] ?? null;
}

function summarizeResult(result: unknown): Record<string, unknown> | undefined {
  if (typeof result !== 'object' || result === null) return undefined;
  const record = result as Record<string, unknown>;
  const summary: Record<string, unknown> = {};

  for (const key of ['status', 'created', 'reason', 'slug', 'discovered', 'pendingCount', 'failedJobs']) {
    if (key in record && record[key] !== undefined) summary[key] = record[key];
  }
  if (Array.isArray(record.opportunities)) summary.opportunities = record.opportunities.length;
  if (Array.isArray(record.autoApproved)) summary.autoApproved = record.autoApproved.length;
  if (Array.isArray(record.errors)) summary.errorCount = record.errors.length;

  return Object.keys(summary).length > 0 ? summary : undefined;
}

export async function runScheduledJob(
  controller: CronScheduledController,
  env: CronWorkerEnv,
  handlers: CronHandlers,
  logger: CronLogger = defaultLogger
): Promise<ScheduledJobOutcome> {
  const startedAt = Date.now();
  const job = resolveCronJob(controller.cron);

  if (!job) {
    const durationMs = Date.now() - startedAt;
    const error = `Unknown cron expression: ${controller.cron}`;
    logger.error({ event: 'cron.unknown_schedule', cron: controller.cron, error, durationMs });
    return { ok: false, cron: controller.cron, job: null, durationMs, error };
  }

  logger.info({
    event: 'cron.started',
    cron: controller.cron,
    job,
    scheduledTime: controller.scheduledTime ?? null
  });

  try {
    const result = await handlers[job](env);
    const durationMs = Date.now() - startedAt;
    logger.info({
      event: 'cron.completed',
      cron: controller.cron,
      job,
      durationMs,
      summary: summarizeResult(result)
    });
    return { ok: true, cron: controller.cron, job, durationMs, result };
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const message = error instanceof Error ? error.message : String(error);
    logger.error({
      event: 'cron.failed',
      cron: controller.cron,
      job,
      durationMs,
      error: message
    });
    return { ok: false, cron: controller.cron, job, durationMs, error: message };
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

async function parseRequestedJob(request: Request, url: URL): Promise<CronJobName | null> {
  const queryJob = url.searchParams.get('job');
  let rawJob: unknown = queryJob;

  if (!rawJob) {
    const contentType = request.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const body = await request.json().catch(() => null);
      if (typeof body === 'object' && body !== null && 'job' in body) {
        rawJob = (body as { job: unknown }).job;
      }
    }
  }

  if (typeof rawJob !== 'string') return null;
  const normalized = rawJob.trim().toLowerCase() as CronJobName;
  return VALID_JOBS.has(normalized) ? normalized : null;
}

export function createCronWorker(
  handlers: CronHandlers,
  logger: CronLogger = defaultLogger
) {
  return {
    async fetch(request: Request, env: CronWorkerEnv): Promise<Response> {
      const url = new URL(request.url);

      if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
        return jsonResponse({
          ok: true,
          service: SERVICE_NAME,
          schedules: [CRON_SCHEDULES.daily, CRON_SCHEDULES.radar, CRON_SCHEDULES.weekly]
        });
      }

      if (request.method === 'POST' && (url.pathname === '/trigger' || url.pathname === '/admin/cron')) {
        const auth = checkManualTriggerAuth(request, env);
        if (!auth.ok) {
          logger.error({
            event: 'manual_trigger.rejected',
            path: url.pathname,
            status: auth.status,
            error: auth.error
          });
          return jsonResponse({ ok: false, error: auth.error }, auth.status);
        }

        const job = await parseRequestedJob(request, url);
        if (!job) {
          return jsonResponse(
            { ok: false, error: 'invalid_job', allowed: [...VALID_JOBS] },
            400
          );
        }

        const outcome = await runScheduledJob({ cron: CRON_SCHEDULES[job] }, env, handlers, logger);
        if (!outcome.ok) {
          return jsonResponse(
            { ok: false, job, durationMs: outcome.durationMs, error: outcome.error },
            500
          );
        }

        return jsonResponse({
          ok: true,
          job,
          durationMs: outcome.durationMs,
          result: outcome.result
        });
      }

      return jsonResponse({ ok: false, error: 'not_found' }, 404);
    },

    scheduled(
      controller: CronScheduledController,
      env: CronWorkerEnv,
      context: CronExecutionContext
    ): void {
      context.waitUntil(runScheduledJob(controller, env, handlers, logger));
    }
  };
}
