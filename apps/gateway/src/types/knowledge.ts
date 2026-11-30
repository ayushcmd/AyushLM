import { z } from 'zod';

export const VisibilitySchema = z.enum(['public', 'private']);
export type Visibility = z.infer<typeof VisibilitySchema>;

export const StatusSchema = z.enum(['active', 'archived', 'draft']);
export type Status = z.infer<typeof StatusSchema>;

export const KnowledgeSourceSchema = z.object({
  id: z.string().min(1),
  file_path: z.string().min(1),
  source_type: z.string().default('markdown'),
  content_hash: z.string().length(64),
  version: z.number().int().positive().default(1),
  record_count: z.number().int().nonnegative().default(0),
  last_synced_at: z.string(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});
export type KnowledgeSource = z.infer<typeof KnowledgeSourceSchema>;

export const KnowledgeRecordSchema = z.object({
  id: z.string().min(1),
  source_id: z.string().min(1),
  heading_path: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(1),
  category: z.string().min(1),
  visibility: VisibilitySchema.default('public'),
  language: z.string().default('en'),
  content_hash: z.string().length(64),
  version: z.number().int().positive().default(1),
  status: StatusSchema.default('active'),
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
  tags: z.array(z.string()).default([]),
  aliases: z.array(z.object({
    alias: z.string(),
    language: z.string().default('en'),
  })).default([]),
});
export type KnowledgeRecord = z.infer<typeof KnowledgeRecordSchema>;

export const KnowledgeTagSchema = z.object({
  record_id: z.string().min(1),
  tag: z.string().min(1),
});
export type KnowledgeTag = z.infer<typeof KnowledgeTagSchema>;

export const KnowledgeAliasSchema = z.object({
  id: z.string().optional(),
  record_id: z.string().min(1),
  alias: z.string().min(1),
  language: z.string().default('en'),
});
export type KnowledgeAlias = z.infer<typeof KnowledgeAliasSchema>;

export const SyncConflictSchema = z.object({
  id: z.string().min(1),
  source_id: z.string().min(1),
  record_id: z.string().nullable().optional(),
  source_content_hash: z.string().nullable().optional(),
  db_content_hash: z.string().nullable().optional(),
  conflict_type: z.enum(['hash_mismatch', 'deleted_upstream', 'validation_error', 'duplicate_slug']),
  status: z.enum(['unresolved', 'resolved', 'ignored']).default('unresolved'),
  resolution: z.string().nullable().optional(),
  created_at: z.string().optional(),
});
export type SyncConflict = z.infer<typeof SyncConflictSchema>;

export interface SyncReport {
  source_id: string;
  file_path: string;
  action: 'created' | 'updated' | 'unchanged' | 'error';
  records_added: number;
  records_updated: number;
  records_archived: number;
  records_unchanged: number;
  total_records: number;
  conflicts: number;
  duration_ms: number;
  details?: string;
}

export interface RetrievalResult {
  record: KnowledgeRecord;
  score: number;
  match_reasons: string[];
}

export interface RetrievalOptions {
  query: string;
  category?: string;
  visibility?: Visibility[];
  limit?: number;
  min_score?: number;
  intent?: string;
  includeMetaRules?: boolean;
  explicitSchoolMarksRequested?: boolean;
}
