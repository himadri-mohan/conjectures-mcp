export interface RateLimiterOptions {
  minIntervalMs: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class RateLimiter {
  private readonly minIntervalMs: number;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private chain: Promise<void> = Promise.resolve();
  private lastStartedAt = 0;

  constructor(options: RateLimiterOptions) {
    this.minIntervalMs = Math.max(0, options.minIntervalMs);
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? defaultSleep;
  }

  schedule<T>(task: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const waitMs = this.lastStartedAt === 0 ? 0 : this.minIntervalMs - (this.now() - this.lastStartedAt);
      if (waitMs > 0) {
        await this.sleep(waitMs);
      }
      this.lastStartedAt = this.now();
      return task();
    });

    this.chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
