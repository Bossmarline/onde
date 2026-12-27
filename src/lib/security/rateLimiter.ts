/**
 * Client-side sliding-window rate limiter to protect bursty UI actions and complement
 * server-side PostgreSQL rate limiting (`public.check_rate_limit`) and Vercel WAF rules.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = Math.max(1, Math.floor(maxRequests));
    this.windowMs = Math.max(1, Math.floor(windowMs));
  }

  private prune(key: string, now: number): number[] {
    const cutoff = now - this.windowMs;
    const existing = this.buckets.get(key);
    if (!existing) return [];
    const active = existing.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      this.buckets.delete(key);
    } else if (active.length !== existing.length) {
      this.buckets.set(key, active);
    }
    return active;
  }

  allow(key = 'default'): boolean {
    const now = Date.now();
    const active = this.prune(key, now);
    if (active.length >= this.maxRequests) {
      return false;
    }
    active.push(now);
    this.buckets.set(key, active);
    return true;
  }

  remaining(key = 'default'): number {
    const active = this.prune(key, Date.now());
    return Math.max(0, this.maxRequests - active.length);
  }

  reset(key?: string): void {
    if (key === undefined) {
      this.buckets.clear();
      return;
    }
    this.buckets.delete(key);
  }
}
