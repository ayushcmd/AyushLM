import { readFile, readdir, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { chatRouter } from '../apps/gateway/src/routes/chat.js';

// Only synthetic prompts and an ephemeral local database are used.
const vars = Object.fromEntries((await readFile('apps/gateway/.dev.vars', 'utf8')).split(/\r?\n/)
  .map(line => line.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean)
  .map(match => [match![1], match![2].trim().replace(/^["']|["']$/g, '')]));
const sqlite = new DatabaseSync(':memory:');
for (const file of (await readdir('apps/gateway/migrations')).filter(f => f.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile('apps/gateway/migrations/' + file, 'utf8'));
}
const DB = {
  prepare(sql: string) {
    let values: any[] = [];
    const statement = {
      bind(...params: any[]) { values = params; return statement; },
      async all() { return { results: sqlite.prepare(sql).all(...values) }; },
    };
    return statement;
  },
};
const app = new Hono<{ Bindings: any }>();
app.use('*', async (c, next) => {
  c.set('authContext', { type: 'public', scopes: ['public:read'], callerName: 'public' } as any);
  await next();
});
app.route('/v1', chatRouter);
const evidence = [];
try {
  for (const stream of [false, true]) {
    const start = Date.now();
    const response = await app.request('/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'ayushlm-v1', stream, max_tokens: 160,
        messages: [{ role: 'user', content: 'Explain why binary search requires sorted input in one sentence.' }] }),
    }, { DB, ENVIRONMENT: 'development', GROQ_API_KEY: vars.GROQ_API_KEY,
      GROQ_ENABLED: 'true', OLLAMA_ENABLED: 'false', GROQ_ALLOW_PUBLIC_KNOWLEDGE: 'true' });
    const body = await response.text();
    evidence.push({ stream, status: response.status, latencyMs: Date.now() - start, body });
  }
  await writeFile('plan-docs/evaluation/v2-local-integration.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence.map(({body,...result})=>({...result,bytes:body.length,completed:body.includes('[DONE]')||body.includes('chat.completion')}))));
} finally { sqlite.close(); }
