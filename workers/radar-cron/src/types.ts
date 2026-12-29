export type CronJobName = 'daily' | 'radar' | 'weekly';

export const CRON_SCHEDULES = {
  daily: '0 0 * * *',
  radar: '0 2 * * *',
  weekly: '30 0 * * 1'
} as const satisfies Record<CronJobName, string>;

export const SCHEDULE_TO_JOB: Readonly<Record<string, CronJobName>> = {
  [CRON_SCHEDULES.daily]: 'daily',
  [CRON_SCHEDULES.radar]: 'radar',
  [CRON_SCHEDULES.weekly]: 'weekly'
};

export interface HyperdriveBinding {
  connectionString: string;
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export interface WorkersAIBinding {
  run(model: string, input: unknown): Promise<unknown>;
}

export interface CronWorkerEnv {
  APP_ENV?: 'development' | 'preview' | 'production';
  DATA_SOURCE_MODE?: 'legacy' | 'dual' | 'postgres';
  ADMIN_API_TOKEN?: string;
  AI_EXTRACTOR_ENDPOINT?: string;
  AI_EXTRACTOR_API_KEY?: string;
  LARK_WEBHOOK_URL?: string;
  AUTO_APPROVE_MIN_SCORE?: string;
  PENDING_ALERT_THRESHOLD?: string;
  AUTO_APPROVE_MAX_PER_DAY?: string;
  ARTICLE_MODEL?: string;
  ARTICLE_TOP_N?: string;
  AI?: WorkersAIBinding;
  HYPERDRIVE?: HyperdriveBinding;
}

export interface CronScheduledController {
  cron: string;
  scheduledTime?: number;
}

export interface CronExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface CronHandlers {
  daily(env: CronWorkerEnv): Promise<unknown>;
  radar(env: CronWorkerEnv): Promise<unknown>;
  weekly(env: CronWorkerEnv): Promise<unknown>;
}

export interface CronLogger {
  info(entry: Record<string, unknown>): void;
  error(entry: Record<string, unknown>): void;
}

export interface ScheduledJobOutcome {
  ok: boolean;
  cron: string;
  job: CronJobName | null;
  durationMs: number;
  result?: unknown;
  error?: string;
}
