import type { DatabaseQuerier } from '../retrieval/engine.js';

export const GLOBAL_VOICE_LOCK_ID = 'gemini_live_lock:global';
export const DEFAULT_VOICE_LEASE_MS = 90_000;

export function getVisitorVoiceLockId(visitorKey: string): string {
  return `gemini_live_lock:visitor:${visitorKey}`;
}

export interface SharedLeaseResult {
  acquired: boolean;
  reason?: 'shared_concurrency_store_unavailable' | 'global_session_limit' | 'visitor_session_limit';
  expiresAtMs?: number;
}

/**
 * Atomically acquires both the global (1 active) and per-visitor (1 active)
 * shared D1 voice session leases. Fails closed if D1 is unavailable.
 */
export async function acquireSharedVoiceLease(
  db: DatabaseQuerier | undefined | null,
  params: {
    visitorKey: string;
    sessionId: string;
    leaseDurationMs?: number;
    nowMs?: number;
  }
): Promise<SharedLeaseResult> {
  if (!db) {
    return { acquired: false, reason: 'shared_concurrency_store_unavailable' };
  }

  const nowMs = params.nowMs ?? Date.now();
  const leaseMs = params.leaseDurationMs ?? DEFAULT_VOICE_LEASE_MS;
  const expiresAtMs = nowMs + leaseMs;
  const visitorLockId = getVisitorVoiceLockId(params.visitorKey);

  try {
    // Ensure both lease rows exist (window_type = 'minute' satisfies migration 0003 CHECK constraint)
    await db.query(
      `INSERT OR IGNORE INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens) VALUES (?, 'gemini_live_lock', '', 'minute', '0', 0, 0, 0, 0);`,
      [GLOBAL_VOICE_LOCK_ID]
    );
    await db.query(
      `INSERT OR IGNORE INTO provider_usage_counters (id, provider_id, model_id, window_type, window_key, request_count, input_tokens, output_tokens, total_tokens) VALUES (?, 'gemini_live_lock', '', 'minute', '0', 0, 0, 0, 0);`,
      [visitorLockId]
    );

    // 1. Acquire global lock atomically (or reclaim an expired lease)
    const globalRes = await db.query<{ id: string }>(
      `UPDATE provider_usage_counters SET request_count = 1, model_id = ?, window_key = ?, updated_at = datetime('now') WHERE id = ? AND (request_count = 0 OR CAST(window_key AS INTEGER) <= ?) RETURNING id;`,
      [params.sessionId, String(expiresAtMs), GLOBAL_VOICE_LOCK_ID, nowMs]
    );
    if (globalRes.length === 0) {
      return { acquired: false, reason: 'global_session_limit' };
    }

    // 2. Acquire per-visitor lock atomically (or reclaim an expired lease)
    const visitorRes = await db.query<{ id: string }>(
      `UPDATE provider_usage_counters SET request_count = 1, model_id = ?, window_key = ?, updated_at = datetime('now') WHERE id = ? AND (request_count = 0 OR CAST(window_key AS INTEGER) <= ?) RETURNING id;`,
      [params.sessionId, String(expiresAtMs), visitorLockId, nowMs]
    );
    if (visitorRes.length === 0) {
      // Compensate global lock if visitor lock failed
      await db
        .query(
          `UPDATE provider_usage_counters SET request_count = 0, model_id = '', window_key = '0', updated_at = datetime('now') WHERE id = ? AND model_id = ?;`,
          [GLOBAL_VOICE_LOCK_ID, params.sessionId]
        )
        .catch(() => {});
      return { acquired: false, reason: 'visitor_session_limit' };
    }

    return { acquired: true, expiresAtMs };
  } catch {
    return { acquired: false, reason: 'shared_concurrency_store_unavailable' };
  }
}

/**
 * Renews active shared leases only if BOTH global and visitor leases are still
 * owned by `sessionId` and have not expired. Expired leases cannot be silently reclaimed.
 */
export async function renewSharedVoiceLease(
  db: DatabaseQuerier | undefined | null,
  params: {
    visitorKey: string;
    sessionId: string;
    leaseDurationMs?: number;
    nowMs?: number;
  }
): Promise<boolean> {
  if (!db) return false;
  const nowMs = params.nowMs ?? Date.now();
  const expiresAtMs = nowMs + (params.leaseDurationMs ?? DEFAULT_VOICE_LEASE_MS);
  const visitorLockId = getVisitorVoiceLockId(params.visitorKey);

  try {
    const res = await db.query<{ id: string }>(
      `UPDATE provider_usage_counters SET window_key = ?, updated_at = datetime('now') WHERE id IN (?, ?) AND model_id = ? AND request_count = 1 AND CAST(window_key AS INTEGER) > ? RETURNING id;`,
      [String(expiresAtMs), GLOBAL_VOICE_LOCK_ID, visitorLockId, params.sessionId, nowMs]
    );
    return res.length === 2;
  } catch {
    return false;
  }
}

/**
 * Releases shared leases only if owned by `sessionId` (prevents stale sessions from releasing newer reservations).
 */
export async function releaseSharedVoiceLease(
  db: DatabaseQuerier | undefined | null,
  params: { visitorKey: string; sessionId: string }
): Promise<void> {
  if (!db) return;
  const visitorLockId = getVisitorVoiceLockId(params.visitorKey);
  try {
    await db.query(
      `UPDATE provider_usage_counters SET request_count = 0, model_id = '', window_key = '0', updated_at = datetime('now') WHERE id IN (?, ?) AND model_id = ?;`,
      [GLOBAL_VOICE_LOCK_ID, visitorLockId, params.sessionId]
    );
  } catch {
    // Best-effort release; bounded lease expiry recovers if DB is transiently unreachable
  }
}

/**
 * Queries current active shared global voice session count (non-expired leases).
 */
export async function getSharedActiveVoiceSessionCount(
  db: DatabaseQuerier | undefined | null,
  nowMs = Date.now()
): Promise<number | null> {
  if (!db) return null;
  try {
    const rows = await db.query<{ count: number }>(
      `SELECT COUNT(*) as count FROM provider_usage_counters WHERE id = ? AND request_count = 1 AND CAST(window_key AS INTEGER) > ?;`,
      [GLOBAL_VOICE_LOCK_ID, nowMs]
    );
    return Number(rows[0]?.count ?? 0);
  } catch {
    return null;
  }
}
