/**
 * Lightweight sliding-window rate limiter keyed by IP or socket/participant id.
 */
export class RateLimiter {
  private buckets = new Map<string, number[]>();

  allow(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const cutoff = now - windowMs;
    const list = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length >= maxRequests) {
      this.buckets.set(key, list);
      return false;
    }
    list.push(now);
    this.buckets.set(key, list);
    return true;
  }

  prune(olderThanMs = 5 * 60 * 1000): void {
    const cutoff = Date.now() - olderThanMs;
    for (const [key, list] of this.buckets.entries()) {
      const kept = list.filter((t) => t > cutoff);
      if (kept.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, kept);
      }
    }
  }
}
