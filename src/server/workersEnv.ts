export interface EverydaypaneWorkerEnv {
  DB?: D1Database;
  PHOTOS?: R2Bucket;
  CRON_SECRET?: string;
  [key: string]: unknown;
}

const KEY = "__EVERYDAYPANE_CF__";

/** Called from the Worker entry so request handlers can reach D1, R2 and secrets. */
export function bindWorkerEnv(env: EverydaypaneWorkerEnv): void {
  (globalThis as { [KEY]?: EverydaypaneWorkerEnv })[KEY] = env;
  for (const [name, value] of Object.entries(env)) {
    if (typeof value === "string") process.env[name] = value;
  }
}

function workerEnv(): EverydaypaneWorkerEnv | undefined {
  return (globalThis as { [KEY]?: EverydaypaneWorkerEnv })[KEY];
}

/** D1 binding on the Cloudflare Worker, or undefined locally and in tests. */
export function d1(): D1Database | undefined {
  return workerEnv()?.DB;
}

/** Private photo bucket on the Cloudflare Worker, or undefined locally and in tests. */
export function photosBucket(): R2Bucket | undefined {
  return workerEnv()?.PHOTOS;
}
