import { parseConjecture, parseConjectureList } from "./parse.js";
import { RateLimiter } from "./rate-limit.js";
import { ConjectureApiError, ConjectureNotFoundError, type Conjecture, type ParsedConjectureList } from "./types.js";

export interface ConjecturesApiOptions {
  apiBase: string;
  userAgent: string;
  rateLimiter: RateLimiter;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function retryAfterMs(response: Response, attempt: number): number {
  const header = response.headers.get("retry-after");
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return seconds * 1000;
    }
    const dateMs = Date.parse(header);
    if (Number.isFinite(dateMs)) {
      return Math.max(0, dateMs - Date.now());
    }
  }
  return Math.min(8000, 500 * 2 ** attempt);
}

export class ConjecturesApi {
  private readonly apiBase: string;
  private readonly userAgent: string;
  private readonly rateLimiter: RateLimiter;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: ConjecturesApiOptions) {
    this.apiBase = options.apiBase.replace(/\/$/, "");
    this.userAgent = options.userAgent;
    this.rateLimiter = options.rateLimiter;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.maxRetries = options.maxRetries ?? 3;
    this.sleep = options.sleep ?? defaultSleep;
  }

  async fetchList(): Promise<ParsedConjectureList> {
    const url = this.apiBase;
    const response = await this.request(url, "text/plain");
    const text = await response.text();
    return parseConjectureList(text);
  }

  async fetchEntry(number: string): Promise<Conjecture> {
    const url = `${this.apiBase}/${encodeURIComponent(number)}`;
    const response = await this.request(url, "application/json", number);
    const json: unknown = await response.json();
    return parseConjecture(json);
  }

  private async request(url: string, accept: string, number?: string): Promise<Response> {
    return this.rateLimiter.schedule(async () => {
      let lastError: unknown;
      for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
        try {
          const response = await this.fetchImpl(url, {
            headers: {
              Accept: accept,
              "User-Agent": this.userAgent,
            },
          });

          if (response.status === 404) {
            throw new ConjectureNotFoundError(number ?? url);
          }

          if (response.status === 429 || response.status >= 500) {
            if (attempt < this.maxRetries) {
              await this.sleep(retryAfterMs(response, attempt));
              continue;
            }
          }

          if (!response.ok) {
            throw new ConjectureApiError(
              `Conjectures API request failed with HTTP ${response.status}`,
              response.status,
              url,
            );
          }

          return response;
        } catch (error) {
          if (error instanceof ConjectureNotFoundError || error instanceof ConjectureApiError) {
            throw error;
          }
          lastError = error;
          if (attempt < this.maxRetries) {
            await this.sleep(Math.min(8000, 500 * 2 ** attempt));
            continue;
          }
        }
      }

      throw lastError instanceof Error
        ? lastError
        : new ConjectureApiError("Conjectures API request failed", 0, url);
    });
  }
}
