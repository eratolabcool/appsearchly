import assert from 'node:assert/strict';
import {
  checkManualTriggerAuth,
  constantTimeEqual,
  createCronWorker,
  resolveCronJob,
  runScheduledJob
} from '../src/router.ts';
import { CRON_SCHEDULES, type CronHandlers, type CronLogger, type CronWorkerEnv } from '../src/types.ts';

const VALID_TOKEN = 'test-admin-token-0123456789abcdef-minimum-32';

function createRecorder() {
  const calls: Array<{ job: string; env: CronWorkerEnv }> = [];
  const logs: Array<{ level: 'info' | 'error'; entry: Record<string, unknown> }> = [];

  const handlers: CronHandlers = {
    daily: async (env) => {
      calls.push({ job: 'daily', env });
      return { discovered: 5, autoApproved: [], errors: [] };
    },
    radar: async (env) => {
      calls.push({ job: 'radar', env });
      return { status: 'success', opportunities: [{ slug: 'demo' }] };
    },
    weekly: async (env) => {
      calls.push({ job: 'weekly', env });
      return { created: true, slug: 'weekly-ai-tools' };
    }
  };

  const logger: CronLogger = {
    info: (entry) => logs.push({ level: 'info', entry }),
    error: (entry) => logs.push({ level: 'error', entry })
  };

  return { calls, logs, handlers, logger };
}

async function testScheduleRouting() {
  assert.equal(resolveCronJob('0 0 * * *'), 'daily');
  assert.equal(resolveCronJob('0 2 * * *'), 'radar');
  assert.equal(resolveCronJob('30 0 * * 1'), 'weekly');
  assert.equal(resolveCronJob('*/5 * * * *'), null);

  for (const [job, cron] of Object.entries(CRON_SCHEDULES)) {
    const { calls, logs, handlers, logger } = createRecorder();
    const env: CronWorkerEnv = { APP_ENV: 'production' };
    const worker = createCronWorker(handlers, logger);
    const pending: Array<Promise<unknown>> = [];

    worker.scheduled(
      { cron, scheduledTime: 1735430400000 },
      env,
      { waitUntil: (promise) => pending.push(promise) }
    );

    assert.equal(pending.length, 1);
    await Promise.all(pending);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].job, job);
    // Handler must receive raw env directly, never wrapped as { env }.
    assert.equal(calls[0].env, env);
    assert.ok(logs.some((l) => l.level === 'info' && l.entry.event === 'cron.completed' && l.entry.job === job));
  }
  console.log('1. schedule routing (daily / radar / weekly) passed');
}

async function testUnknownCronLogsWithoutThrowing() {
  const { calls, logs, handlers, logger } = createRecorder();
  const outcome = await runScheduledJob({ cron: '15 4 * * *' }, {}, handlers, logger);

  assert.equal(outcome.ok, false);
  assert.equal(outcome.job, null);
  assert.equal(calls.length, 0);
  assert.ok(logs.some((l) => l.level === 'error' && l.entry.event === 'cron.unknown_schedule'));
  console.log('2. unknown cron logs cleanly without crashing passed');
}

async function testHandlerFailureCaughtAndLogged() {
  const { logs, logger } = createRecorder();
  const failingHandlers: CronHandlers = {
    daily: async () => {
      throw new Error('db timeout');
    },
    radar: async () => ({ status: 'success' }),
    weekly: async () => ({ created: false })
  };

  const outcome = await runScheduledJob({ cron: '0 0 * * *' }, {}, failingHandlers, logger);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.job, 'daily');
  assert.equal(outcome.error, 'db timeout');
  assert.ok(logs.some((l) => l.level === 'error' && l.entry.event === 'cron.failed' && l.entry.error === 'db timeout'));
  console.log('3. handler error isolation and logging passed');
}

async function testHealthAndNotFound() {
  const { handlers, logger } = createRecorder();
  const worker = createCronWorker(handlers, logger);

  for (const path of ['/', '/health']) {
    const res = await worker.fetch(new Request(`https://cron.example.com${path}`), {});
    assert.equal(res.status, 200);
    const body = (await res.json()) as { ok: boolean; service: string; schedules: string[] };
    assert.equal(body.ok, true);
    assert.equal(body.service, 'appsearchly-cron');
    assert.deepEqual(body.schedules, ['0 0 * * *', '0 2 * * *', '30 0 * * 1']);
  }

  const missing = await worker.fetch(new Request('https://cron.example.com/nope'), {});
  assert.equal(missing.status, 404);
  console.log('4. health endpoint and 404 passed');
}

async function testManualTriggerFailClosed() {
  assert.equal(constantTimeEqual('abc', 'abc'), true);
  assert.equal(constantTimeEqual('abc', 'abd'), false);
  assert.equal(constantTimeEqual('abc', 'abcd'), false);

  const { calls, handlers, logger } = createRecorder();
  const worker = createCronWorker(handlers, logger);

  // Unset token -> 503 fail closed
  const unsetRes = await worker.fetch(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${VALID_TOKEN}` },
      body: JSON.stringify({ job: 'radar' })
    }),
    {}
  );
  assert.equal(unsetRes.status, 503);

  // Short token (< 32 chars) -> 503 fail closed
  const shortRes = await worker.fetch(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer too-short' },
      body: JSON.stringify({ job: 'radar' })
    }),
    { ADMIN_API_TOKEN: 'too-short' }
  );
  assert.equal(shortRes.status, 503);

  // Missing Authorization header -> 401
  const missingHeaderRes = await worker.fetch(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ job: 'radar' })
    }),
    { ADMIN_API_TOKEN: VALID_TOKEN }
  );
  assert.equal(missingHeaderRes.status, 401);

  // Wrong token -> 401
  const wrongTokenRes = await worker.fetch(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wrong-token-value' },
      body: JSON.stringify({ job: 'radar' })
    }),
    { ADMIN_API_TOKEN: VALID_TOKEN }
  );
  assert.equal(wrongTokenRes.status, 401);

  // Non-Bearer scheme -> 401
  const basicAuth = checkManualTriggerAuth(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { Authorization: `Basic ${VALID_TOKEN}` }
    }),
    { ADMIN_API_TOKEN: VALID_TOKEN }
  );
  assert.equal(basicAuth.ok, false);
  assert.equal(basicAuth.status, 401);

  // Invalid job with valid token -> 400
  const badJobRes = await worker.fetch(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${VALID_TOKEN}` },
      body: JSON.stringify({ job: 'drop-tables' })
    }),
    { ADMIN_API_TOKEN: VALID_TOKEN }
  );
  assert.equal(badJobRes.status, 400);

  // Valid token + valid job -> 200 and dispatches once
  const okRes = await worker.fetch(
    new Request('https://cron.example.com/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${VALID_TOKEN}` },
      body: JSON.stringify({ job: 'radar' })
    }),
    { ADMIN_API_TOKEN: VALID_TOKEN }
  );
  assert.equal(okRes.status, 200);
  const okBody = (await okRes.json()) as { ok: boolean; job: string };
  assert.equal(okBody.ok, true);
  assert.equal(okBody.job, 'radar');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].job, 'radar');

  console.log('5. manual trigger auth fail-closed (503 / 401 / 400 / 200) passed');
}

async function main() {
  await testScheduleRouting();
  await testUnknownCronLogsWithoutThrowing();
  await testHandlerFailureCaughtAndLogged();
  await testHealthAndNotFound();
  await testManualTriggerFailClosed();
  console.log('All appsearchly-cron worker tests passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
