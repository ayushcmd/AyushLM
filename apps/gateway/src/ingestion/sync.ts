import { randomUUID } from 'node:crypto';
import type { KnowledgeRecord, KnowledgeSource, SyncReport, SyncConflict } from '../types/knowledge.js';
import type { ParsedDocument } from './parser.js';

export interface DatabaseSnapshot {
  source?: KnowledgeSource;
  records: Map<string, { id: string; content_hash: string; version: number; status: string }>;
}

export interface SyncPlan {
  report: SyncReport;
  sqlStatements: string[];
  conflicts: SyncConflict[];
}

/**
 * Escapes single quotes for standard SQL string literals.
 */
export function escapeSql(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return val.toString();
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
  return `'${String(val).replace(/'/g, "''")}'`;
}

/**
 * Builds a deterministic synchronization plan comparing parsed Markdown with current DB state.
 */
export function planDocumentSync(
  doc: ParsedDocument,
  snapshot?: DatabaseSnapshot
): SyncPlan {
  const startTime = Date.now();
  const sqlStatements: string[] = [];
  const conflicts: SyncConflict[] = [];

  const existingSource = snapshot?.source;
  const existingRecords = snapshot?.records || new Map();

  // If source hash matches exactly, no updates needed
  if (existingSource && existingSource.content_hash === doc.whole_content_hash) {
    return {
      report: {
        source_id: doc.source_id,
        file_path: doc.file_path,
        action: 'unchanged',
        records_added: 0,
        records_updated: 0,
        records_archived: 0,
        records_unchanged: doc.records.length,
        total_records: doc.records.length,
        conflicts: 0,
        duration_ms: Date.now() - startTime,
        details: 'Source hash identical; no synchronization changes required.',
      },
      sqlStatements: [],
      conflicts: [],
    };
  }

  let recordsAdded = 0;
  let recordsUpdated = 0;
  let recordsUnchanged = 0;
  let recordsArchived = 0;

  const currentIncomingIds = new Set<string>();

  // 1. Upsert knowledge_sources record FIRST to satisfy foreign key constraints
  const nextSourceVersion = existingSource ? existingSource.version + 1 : 1;
  sqlStatements.push(`
    INSERT INTO knowledge_sources (
      id, file_path, source_type, content_hash, version, record_count, last_synced_at, created_at, updated_at
    ) VALUES (
      ${escapeSql(doc.source_id)},
      ${escapeSql(doc.file_path)},
      'markdown',
      ${escapeSql(doc.whole_content_hash)},
      ${nextSourceVersion},
      ${doc.records.length},
      datetime('now'),
      datetime('now'),
      datetime('now')
    )
    ON CONFLICT(id) DO UPDATE SET
      file_path = ${escapeSql(doc.file_path)},
      content_hash = ${escapeSql(doc.whole_content_hash)},
      version = ${nextSourceVersion},
      record_count = ${doc.records.length},
      last_synced_at = datetime('now'),
      updated_at = datetime('now');
  `.trim());

  // 2. Process incoming parsed records
  for (const record of doc.records) {
    currentIncomingIds.add(record.id);
    const existing = existingRecords.get(record.id);

    if (!existing) {
      // INSERT new record
      recordsAdded++;
      sqlStatements.push(`
        INSERT INTO knowledge_records (
          id, source_id, heading_path, title, content, category, visibility, language, content_hash, version, status, metadata, created_at, updated_at
        ) VALUES (
          ${escapeSql(record.id)},
          ${escapeSql(record.source_id)},
          ${escapeSql(record.heading_path)},
          ${escapeSql(record.title)},
          ${escapeSql(record.content)},
          ${escapeSql(record.category)},
          ${escapeSql(record.visibility)},
          ${escapeSql(record.language)},
          ${escapeSql(record.content_hash)},
          1,
          ${escapeSql(record.status)},
          ${escapeSql(record.metadata)},
          datetime('now'),
          datetime('now')
        );
      `.trim());

      // Insert tags
      for (const tag of record.tags) {
        sqlStatements.push(`
          INSERT OR IGNORE INTO knowledge_tags (record_id, tag)
          VALUES (${escapeSql(record.id)}, ${escapeSql(tag)});
        `.trim());
      }

      // Insert aliases
      for (const aliasObj of record.aliases) {
        const aliasId = randomUUID();
        sqlStatements.push(`
          INSERT INTO knowledge_aliases (id, record_id, alias, language)
          VALUES (${escapeSql(aliasId)}, ${escapeSql(record.id)}, ${escapeSql(aliasObj.alias)}, ${escapeSql(aliasObj.language)});
        `.trim());
      }
    } else {
      // Existing record in DB
      if (existing.content_hash === record.content_hash) {
        recordsUnchanged++;
        // If it was previously archived, re-activate it
        if (existing.status !== 'active') {
          sqlStatements.push(`
            UPDATE knowledge_records
            SET status = 'active', updated_at = datetime('now')
            WHERE id = ${escapeSql(record.id)};
          `.trim());
        }
      } else {
        // Content hash mismatch: UPDATE record with incremented version
        recordsUpdated++;
        const newVersion = existing.version + 1;
        sqlStatements.push(`
          UPDATE knowledge_records
          SET
            heading_path = ${escapeSql(record.heading_path)},
            title = ${escapeSql(record.title)},
            content = ${escapeSql(record.content)},
            category = ${escapeSql(record.category)},
            visibility = ${escapeSql(record.visibility)},
            content_hash = ${escapeSql(record.content_hash)},
            version = ${newVersion},
            status = 'active',
            metadata = ${escapeSql(record.metadata)},
            updated_at = datetime('now')
          WHERE id = ${escapeSql(record.id)};
        `.trim());

        // Refresh tags
        sqlStatements.push(`DELETE FROM knowledge_tags WHERE record_id = ${escapeSql(record.id)};`);
        for (const tag of record.tags) {
          sqlStatements.push(`
            INSERT OR IGNORE INTO knowledge_tags (record_id, tag)
            VALUES (${escapeSql(record.id)}, ${escapeSql(tag)});
          `.trim());
        }

        // Refresh aliases
        sqlStatements.push(`DELETE FROM knowledge_aliases WHERE record_id = ${escapeSql(record.id)};`);
        for (const aliasObj of record.aliases) {
          const aliasId = randomUUID();
          sqlStatements.push(`
            INSERT INTO knowledge_aliases (id, record_id, alias, language)
            VALUES (${escapeSql(aliasId)}, ${escapeSql(record.id)}, ${escapeSql(aliasObj.alias)}, ${escapeSql(aliasObj.language)});
          `.trim());
        }
      }
    }
  }

  // 2. Identify records present in DB but missing from incoming document (archive them)
  for (const [existingId, existingRec] of existingRecords.entries()) {
    if (!currentIncomingIds.has(existingId) && existingRec.status === 'active') {
      recordsArchived++;
      sqlStatements.push(`
        UPDATE knowledge_records
        SET status = 'archived', updated_at = datetime('now')
        WHERE id = ${escapeSql(existingId)};
      `.trim());
    }
  }

  const action = !existingSource ? 'created' : 'updated';

  return {
    report: {
      source_id: doc.source_id,
      file_path: doc.file_path,
      action,
      records_added: recordsAdded,
      records_updated: recordsUpdated,
      records_archived: recordsArchived,
      records_unchanged: recordsUnchanged,
      total_records: doc.records.length,
      conflicts: conflicts.length,
      duration_ms: Date.now() - startTime,
    },
    sqlStatements,
    conflicts,
  };
}
