import { Hono } from 'hono';
import { createHash, randomUUID } from 'node:crypto';
import { requireOwner } from '../middleware/scopes.js';
import { slugify } from '../ingestion/parser.js';
import type { Env } from '../index.js';
import type { KnowledgeRecord, KnowledgeSource, SyncConflict } from '../types/knowledge.js';

export const adminKnowledgeRouter = new Hono<{ Bindings: Env }>();

// All routes require Authenticated Owner Session
adminKnowledgeRouter.use('*', requireOwner());

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

// 1. GET /v1/admin/knowledge (List and filter knowledge records)
adminKnowledgeRouter.get('/', async (c) => {
  const category = c.req.query('category');
  const visibility = c.req.query('visibility');
  const status = c.req.query('status') || 'active';
  const limit = parseInt(c.req.query('limit') || '25', 10);
  const offset = parseInt(c.req.query('offset') || '0', 10);

  const search = c.req.query('search')?.trim();
  let sql = 'SELECT * FROM knowledge_records WHERE status = ?';
  const params: any[] = [status];

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (visibility) {
    sql += ' AND visibility = ?';
    params.push(visibility);
  }
  if (search) {
    sql += ' AND (title LIKE ? OR content LIKE ? OR heading_path LIKE ?)';
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern);
  }

  sql += ' ORDER BY category, heading_path LIMIT ? OFFSET ?;';
  params.push(limit, offset);

  const stmt = c.env.DB.prepare(sql);
  const res = await stmt.bind(...params).all<KnowledgeRecord>();

  const countStmt = c.env.DB.prepare(`
    SELECT 
      count(*) as total,
      sum(case when visibility = 'public' then 1 else 0 end) as public_total,
      sum(case when visibility = 'private' then 1 else 0 end) as private_total
    FROM knowledge_records 
    WHERE status = ?;
  `);
  const counts = await countStmt.bind(status).first<{ total: number; public_total: number; private_total: number }>();

  const records = (res.results || []).map(r => ({
    ...r,
    access_level: r.visibility,
  }));

  return c.json({
    total: counts?.total ?? 0,
    public_total: counts?.public_total ?? 0,
    private_total: counts?.private_total ?? 0,
    limit,
    offset,
    records,
  });
});

// 2. GET /v1/admin/knowledge/sources (List ingested sources and conflicts)
adminKnowledgeRouter.get('/sources', async (c) => {
  const sources = await c.env.DB.prepare(`
    SELECT * FROM knowledge_sources ORDER BY last_synced_at DESC;
  `).all<KnowledgeSource>();

  const conflicts = await c.env.DB.prepare(`
    SELECT * FROM sync_conflicts ORDER BY created_at DESC;
  `).all<SyncConflict>();

  return c.json({
    sources: sources.results || [],
    conflicts: conflicts.results || [],
  });
});

// 3. GET /v1/admin/knowledge/:id (View single record with tags and aliases)
adminKnowledgeRouter.get('/:id', async (c) => {
  const id = c.req.param('id');
  const record = await c.env.DB.prepare(`
    SELECT * FROM knowledge_records WHERE id = ?;
  `).bind(id).first<KnowledgeRecord>();

  if (!record) {
    return c.json({ error: 'Not Found', message: `Knowledge record '${id}' not found.` }, 404);
  }

  const tags = await c.env.DB.prepare(`
    SELECT tag FROM knowledge_tags WHERE record_id = ?;
  `).bind(id).all<{ tag: string }>();

  const aliases = await c.env.DB.prepare(`
    SELECT id, alias, language FROM knowledge_aliases WHERE record_id = ?;
  `).bind(id).all<{ id: string; alias: string; language: string }>();

  return c.json({
    ...record,
    tags: (tags.results || []).map(t => t.tag),
    aliases: aliases.results || [],
  });
});

// 4. POST /v1/admin/knowledge (Create new record; defaults to private)
adminKnowledgeRouter.post('/', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const title = body.title?.trim();
  const content = body.content?.trim();
  const category = body.category?.trim() || 'custom';
  const rawVis = body.visibility ?? body.access_level;
  // Security Invariant: New content defaults to 'private'
  const visibility = rawVis === 'public' ? 'public' : 'private';
  const headingPath = body.heading_path?.trim() || `Custom > ${title}`;

  if (!title || !content) {
    return c.json({ error: 'Missing required fields: "title" and "content"' }, 400);
  }

  const id = body.id?.trim() || `${category}-${slugify(title)}-${randomUUID().slice(0, 6)}`;
  const contentHash = sha256(content);

  // Ensure parent manual knowledge_source exists for FK integrity on clean D1 databases
  await c.env.DB.prepare(`
    INSERT OR IGNORE INTO knowledge_sources (
      id, file_path, source_type, content_hash, version, record_count, last_synced_at, created_at, updated_at
    ) VALUES ('admin-manual', 'manual://studio', 'manual', 'manual', 1, 0, datetime('now'), datetime('now'), datetime('now'));
  `).run();

  // Insert record
  await c.env.DB.prepare(`
    INSERT INTO knowledge_records (
      id, source_id, heading_path, title, content, category, visibility, language, content_hash, version, status, metadata, created_at, updated_at
    ) VALUES (?, 'admin-manual', ?, ?, ?, ?, ?, 'en', ?, 1, 'active', '{}', datetime('now'), datetime('now'));
  `).bind(id, headingPath, title, content, category, visibility, contentHash).run();

  // Insert tags
  const tags: string[] = Array.isArray(body.tags) ? body.tags : [category];
  for (const tag of tags) {
    await c.env.DB.prepare(`
      INSERT OR IGNORE INTO knowledge_tags (record_id, tag) VALUES (?, ?);
    `).bind(id, tag.toLowerCase()).run();
  }

  // Insert aliases
  const aliases: Array<{ alias: string; language?: string }> = Array.isArray(body.aliases) ? body.aliases : [];
  for (const aliasObj of aliases) {
    await c.env.DB.prepare(`
      INSERT INTO knowledge_aliases (id, record_id, alias, language) VALUES (?, ?, ?, ?);
    `).bind(randomUUID(), id, aliasObj.alias, aliasObj.language || 'en').run();
  }

  return c.json({
    id,
    title,
    heading_path: headingPath,
    category,
    visibility,
    content_hash: contentHash,
    version: 1,
    status: 'active',
    message: 'Knowledge record created successfully.',
  }, 201);
});

// 5. PUT /v1/admin/knowledge/:id (Update existing record with optimistic versioning)
adminKnowledgeRouter.put('/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare(`SELECT * FROM knowledge_records WHERE id = ?;`).bind(id).first<KnowledgeRecord>();

  if (!existing) {
    return c.json({ error: 'Not Found', message: `Knowledge record '${id}' not found.` }, 404);
  }

  const body = await c.req.json().catch(() => ({}));
  const title = body.title?.trim() || existing.title;
  const content = body.content?.trim() || existing.content;
  const category = body.category?.trim() || existing.category;
  const visibility = body.visibility ?? body.access_level ?? existing.visibility;
  const headingPath = body.heading_path?.trim() || existing.heading_path;

  const contentHash = sha256(content);
  const nextVersion = existing.version + 1;

  await c.env.DB.prepare(`
    UPDATE knowledge_records
    SET title = ?, content = ?, category = ?, visibility = ?, heading_path = ?, content_hash = ?, version = ?, updated_at = datetime('now')
    WHERE id = ?;
  `).bind(title, content, category, visibility, headingPath, contentHash, nextVersion, id).run();

  // If tags supplied, refresh them
  if (Array.isArray(body.tags)) {
    await c.env.DB.prepare(`DELETE FROM knowledge_tags WHERE record_id = ?;`).bind(id).run();
    for (const tag of body.tags) {
      await c.env.DB.prepare(`INSERT OR IGNORE INTO knowledge_tags (record_id, tag) VALUES (?, ?);`).bind(id, String(tag).toLowerCase()).run();
    }
  }

  return c.json({
    id,
    title,
    category,
    visibility,
    version: nextVersion,
    content_hash: contentHash,
    message: 'Knowledge record updated successfully.',
  });
});

// 6. DELETE /v1/admin/knowledge/:id (Soft-delete / archive record)
adminKnowledgeRouter.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(`
    UPDATE knowledge_records SET status = 'archived', updated_at = datetime('now') WHERE id = ?;
  `).bind(id).run();

  if (res.meta?.changes === 0) {
    return c.json({ error: 'Not Found', message: `Knowledge record '${id}' not found.` }, 404);
  }

  return c.json({
    id,
    status: 'archived',
    message: `Knowledge record '${id}' has been archived.`,
  });
});
