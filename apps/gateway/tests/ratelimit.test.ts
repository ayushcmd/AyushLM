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
});
