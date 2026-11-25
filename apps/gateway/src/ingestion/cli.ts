import { readFileSync, writeFileSync, unlinkSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execSync } from 'node:child_process';
import { parseMarkdownDocument } from './parser.js';
import { planDocumentSync, type DatabaseSnapshot } from './sync.js';
import type { KnowledgeSource, SyncReport } from '../types/knowledge.js';

interface CliArgs {
  dir: string;
  dryRun: boolean;
  verbose: boolean;
  remote: boolean;
  dbName: string;
  envName: string;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  let dir = '';
  let dryRun = false;
  let verbose = false;
  let remote = false;
  let dbName = '';
  let envName = '';

  for (const arg of args) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--verbose' || arg === '-v') {
      verbose = true;
    } else if (arg === '--remote') {
      remote = true;
    } else if (arg.startsWith('--db=')) {
      dbName = arg.split('=')[1];
    } else if (arg.startsWith('--env=')) {
      envName = arg.split('=')[1];
    } else if (arg.startsWith('--dir=')) {
      dir = arg.split('=')[1];
    }
  }

  if (!dbName) {
    dbName = remote ? 'ayushlm-production' : 'ayushlm-db';
  }
  if (!envName && remote) {
    envName = 'production';
  }

  // Detect default directory relative to gateway or root
  if (!dir) {
    if (existsSync(resolve(process.cwd(), 'ayush_datasets'))) {
      dir = resolve(process.cwd(), 'ayush_datasets');
    } else if (existsSync(resolve(process.cwd(), '../../ayush_datasets'))) {
      dir = resolve(process.cwd(), '../../ayush_datasets');
    } else {
      dir = resolve(process.cwd(), 'ayush_datasets');
    }
  } else {
    dir = resolve(process.cwd(), dir);
  }

  return { dir, dryRun, verbose, remote, dbName, envName };
}

function buildD1Flags(args: CliArgs): string {
  const scopeFlag = args.remote ? '--remote' : '--local';
  const envFlag = args.envName ? ` --env ${args.envName}` : '';
  return `${args.dbName} ${scopeFlag}${envFlag}`;
}

function queryD1(sql: string, args: CliArgs): any[] {
  try {
    const cwd = existsSync(resolve(process.cwd(), 'wrangler.toml'))
      ? process.cwd()
      : resolve(process.cwd(), 'apps/gateway');

    const cmd = `npx wrangler d1 execute ${buildD1Flags(args)} --json --command="${sql.replace(/"/g, '\\"')}"`;
    const stdout = execSync(cmd, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    const parsed = JSON.parse(stdout);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].results) {
      return parsed[0].results;
    }
    return [];
  } catch {
    return [];
  }
}

function executeSqlFile(filePath: string, args: CliArgs): boolean {
  try {
    const cwd = existsSync(resolve(process.cwd(), 'wrangler.toml'))
      ? process.cwd()
      : resolve(process.cwd(), 'apps/gateway');

    const yesFlag = args.remote ? ' --yes' : '';
    const cmd = `npx wrangler d1 execute ${buildD1Flags(args)}${yesFlag} --file="${filePath}"`;
    execSync(cmd, { cwd, encoding: 'utf8', stdio: ['pipe', 'inherit', 'inherit'] });
    return true;
  } catch (err: any) {
    console.error(`Failed to execute SQL batch on ${args.remote ? 'remote' : 'local'} D1:`, err.message);
    return false;
  }
}

async function main() {
  const args = parseArgs();
  console.log('='.repeat(70));
  console.log('AyushLM V1.0 — Personal Knowledge Hybrid Synchronization Engine');
  console.log('='.repeat(70));
  console.log(`Datasets Directory: ${args.dir}`);
  console.log(`Target Database:    ${args.dbName} (${args.remote ? 'REMOTE CLOUDFLARE D1' : 'Local D1'})`);
  console.log(`Execution Mode:     ${args.dryRun ? 'DRY-RUN (Preview Only)' : 'LIVE SYNC'}`);
  console.log('-'.repeat(70));

  if (!existsSync(args.dir)) {
    console.error(`Error: Datasets directory not found at: ${args.dir}`);
    process.exit(1);
  }

  const files = readdirSync(args.dir)
    .filter(f => f.endsWith('.md'))
    .map(f => join(args.dir, f));

  if (files.length === 0) {
    console.warn(`No .md files found in ${args.dir}`);
    process.exit(0);
  }

  // Load existing DB state
  console.log(`Querying current ${args.remote ? 'remote' : 'local'} D1 database state (${args.dbName})...`);
  const existingSourcesRaw = queryD1('SELECT id, file_path, content_hash, version, record_count FROM knowledge_sources;', args);
  const existingRecordsRaw = queryD1('SELECT id, source_id, content_hash, version, status FROM knowledge_records;', args);

  const sourcesMap = new Map<string, KnowledgeSource>();
  for (const s of existingSourcesRaw) {
    sourcesMap.set(s.id, s);
  }

  const recordsBySource = new Map<string, Map<string, { id: string; content_hash: string; version: number; status: string }>>();
  for (const r of existingRecordsRaw) {
    if (!recordsBySource.has(r.source_id)) {
      recordsBySource.set(r.source_id, new Map());
    }
    recordsBySource.get(r.source_id)!.set(r.id, r);
  }

  console.log(`Found ${sourcesMap.size} existing sources and ${existingRecordsRaw.length} existing records in D1.\n`);

  const reports: SyncReport[] = [];
  const allSqlStatements: string[] = [];

  for (const filePath of files) {
    const rawContent = readFileSync(filePath, 'utf8');
    const relPath = filePath.replace(/\\/g, '/');
    const fileName = filePath.split(/[\\/]/).pop() || '';

    // Infer category from file name
    let defaultCat = 'general';
    if (fileName.includes('identity')) defaultCat = 'identity';
    else if (fileName.includes('education')) defaultCat = 'education';
    else if (fileName.includes('technical')) defaultCat = 'technical';
    else if (fileName.includes('lifestyle')) defaultCat = 'lifestyle';

    const parsedDoc = parseMarkdownDocument(rawContent, {
      filePath: relPath,
      defaultCategory: defaultCat,
      defaultVisibility: 'public',
    });

    const snapshot: DatabaseSnapshot = {
      source: sourcesMap.get(parsedDoc.source_id),
      records: recordsBySource.get(parsedDoc.source_id) || new Map(),
    };

    const plan = planDocumentSync(parsedDoc, snapshot);
    reports.push(plan.report);
    allSqlStatements.push(...plan.sqlStatements);

    console.log(`[Source] ${parsedDoc.source_id} (${fileName})`);
    console.log(`  Records parsed:  ${parsedDoc.records.length}`);
    console.log(`  Sync Action:     ${plan.report.action.toUpperCase()}`);
    console.log(`  Added: ${plan.report.records_added} | Updated: ${plan.report.records_updated} | Unchanged: ${plan.report.records_unchanged} | Archived: ${plan.report.records_archived}`);

    if (args.verbose) {
      for (const rec of parsedDoc.records) {
        console.log(`    - [${rec.id}] ${rec.heading_path} (${rec.metadata.word_count} words, ${rec.tags.length} tags)`);
      }
    }
    console.log();
  }

  // Summary
  const totalAdded = reports.reduce((acc, r) => acc + r.records_added, 0);
  const totalUpdated = reports.reduce((acc, r) => acc + r.records_updated, 0);
  const totalUnchanged = reports.reduce((acc, r) => acc + r.records_unchanged, 0);
  const totalArchived = reports.reduce((acc, r) => acc + r.records_archived, 0);
  const totalParsed = reports.reduce((acc, r) => acc + r.total_records, 0);

  console.log('='.repeat(70));
  console.log('Ingestion & Synchronization Summary:');
  console.log(`  Total documents processed:  ${reports.length}`);
  console.log(`  Total records parsed:       ${totalParsed}`);
  console.log(`  Records to add:             ${totalAdded}`);
  console.log(`  Records to update:          ${totalUpdated}`);
  console.log(`  Records unchanged:          ${totalUnchanged}`);
  console.log(`  Records to archive:         ${totalArchived}`);
  console.log(`  SQL statements generated:   ${allSqlStatements.length}`);
  console.log('='.repeat(70));

  if (args.dryRun) {
    console.log('\nDRY-RUN complete. No database changes were applied.');
    return;
  }

  if (allSqlStatements.length === 0) {
    console.log('\nAll knowledge sources and records are completely up to date. Nothing to apply.');
    return;
  }

  console.log(`\nApplying SQL statements to ${args.remote ? 'remote' : 'local'} Cloudflare D1 database (${args.dbName})...`);
  const tempDir = existsSync(resolve(process.cwd(), 'apps/gateway'))
    ? resolve(process.cwd(), 'apps/gateway/.wrangler')
    : resolve(process.cwd(), '.wrangler');
  mkdirSync(tempDir, { recursive: true });

  const tempSqlFile = join(tempDir, 'sync_batch.sql');
  const fullSqlScript = args.remote
    ? allSqlStatements.join('\n')
    : `
    PRAGMA foreign_keys = ON;
    BEGIN TRANSACTION;
    ${allSqlStatements.join('\n')}
    COMMIT;
  `;

  writeFileSync(tempSqlFile, fullSqlScript, 'utf8');

  try {
    const success = executeSqlFile(tempSqlFile, args);
    if (success) {
      console.log('\nDatabase synchronization successfully completed!');

      // Post-sync metrics check
      const postCounts = queryD1(`
        SELECT
          (SELECT count(*) FROM knowledge_sources) as sources,
          (SELECT count(*) FROM knowledge_records WHERE status = 'active') as active_records,
          (SELECT count(*) FROM knowledge_records WHERE visibility = 'public') as public_records,
          (SELECT count(*) FROM knowledge_tags) as tags,
          (SELECT count(*) FROM knowledge_aliases) as aliases;
      `, args);

      if (postCounts.length > 0) {
        const stats = postCounts[0];
        console.log(`\nVerified ${args.remote ? 'Remote' : 'Local'} D1 Database State:`);
        console.log(`  Active Sources:        ${stats.sources}`);
        console.log(`  Active Records:        ${stats.active_records}`);
        console.log(`  Public Records:        ${stats.public_records}`);
        console.log(`  Indexed Tags:          ${stats.tags}`);
        console.log(`  Multilingual Aliases:  ${stats.aliases}`);
      }
    } else {
      console.error('\nDatabase synchronization encountered an error.');
      process.exit(1);
    }
  } finally {
    if (existsSync(tempSqlFile)) {
      unlinkSync(tempSqlFile);
    }
  }
}

main().catch(err => {
  console.error('Fatal synchronization error:', err);
  process.exit(1);
});
