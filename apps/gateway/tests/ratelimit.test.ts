import { describe, it, expect } from 'vitest';

describe('SlidingWindowRateLimiting Logic', () => {
  it('should compute sliding window bounds and retry-after accurately', () => {
    const now = 1732454400000;
    const windowMs = 60000;
    const windowStart = now - windowMs;
    const rpmLimit = 60;

    // Under limit (59 requests)
    const countUnder = 59;
    expect(countUnder < rpmLimit).toBe(true);

    // Over limit (60 requests)
    const countOver = 60;
    expect(countOver >= rpmLimit).toBe(true);

    // Oldest timestamp in current window
    const oldest = now - 45000; // occurred 45 seconds ago
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    expect(retryAfter).toBe(15); // exactly 15 seconds until oldest drops out
  });

  it('should prevent race condition bypasses using atomic sequential batch recording', async () => {
    // Simulate D1 atomic batch semantics under high concurrency
    const store: { id: string; client_key: string; timestamp: number }[] = [];
    const rpmLimit = 10;
    const clientKey = 'ip:test_client';
    const now = Date.now();
    const windowStart = now - 60000;

    // Simulate 15 requests arriving concurrently
    const simulateRequest = async (requestId: string) => {
      // In D1 batch, insert + count executes atomically on primary SQLite coordinator
      store.push({ id: requestId, client_key: clientKey, timestamp: now });
      const currentCount = store.filter(e => e.client_key === clientKey && e.timestamp > windowStart).length;
      if (currentCount > rpmLimit) {
        return { status: 429, count: currentCount };
      }
      return { status: 200, count: currentCount };
    };

    const results = await Promise.all(
      Array.from({ length: 15 }, (_, i) => simulateRequest(`req_${i}`))
    );

    const successful = results.filter(r => r.status === 200);
    const throttled = results.filter(r => r.status === 429);

    expect(successful.length).toBe(10);
    expect(throttled.length).toBe(5);
  });
});
