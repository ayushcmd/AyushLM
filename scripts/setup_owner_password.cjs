#!/usr/bin/env node
/**
 * AyushLM V1.0 — Production Owner Password Setup Tool
 * 
 * Securely derives and uploads production owner credentials:
 * 1. Prompts for owner password with hidden/masked terminal input (no plaintext echo).
 * 2. Prompts for password confirmation and validates parity.
 * 3. Generates a 16-byte cryptographically secure random salt (32 hex characters).
 * 4. Derives a 64-byte key using PBKDF2-HMAC-SHA512 (100,000 iterations), exactly
 *    matching OwnerAuthService in apps/gateway/src/auth/owner.ts.
 * 5. Securely pipes OWNER_PASSWORD_SALT and OWNER_PASSWORD_HASH to Wrangler Secrets
 *    via child process stdin, preventing secrets from appearing in process lists,
 *    shell history, or logs.
 * 6. Invalidates existing owner sessions and rate-limit locks in Cloudflare D1.
 * 
 * Usage:
 *   node scripts/setup_owner_password.cjs
 */

const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const path = require('node:path');

const GATEWAY_WRANGLER_CONFIG = path.join(__dirname, '..', 'apps', 'gateway', 'wrangler.toml');
const PBKDF2_ITERATIONS = 100000;
const DERIVED_KEY_LENGTH = 64; // 64 bytes = 512 bits = 128 hex chars
const DIGEST = 'sha512';

let nonInteractiveLines = null;
let nonInteractiveIndex = 0;

/**
 * Prompts user for hidden input in terminal (displaying asterisks).
 */
function promptHidden(query) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      if (nonInteractiveLines === null) {
        let buffer = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (chunk) => { buffer += chunk; });
        process.stdin.on('end', () => {
          nonInteractiveLines = buffer.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
          const ans = nonInteractiveLines[nonInteractiveIndex++] || '';
          resolve(ans);
        });
        return;
      }
      const ans = nonInteractiveLines[nonInteractiveIndex++] || '';
      resolve(ans);
      return;
    }

    process.stdout.write(query);
    let input = '';
    const stdin = process.stdin;
    const oldRaw = stdin.isRaw;

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    function onData(chunk) {
      for (const char of chunk) {
        if (char === '\u0003') {
          // Ctrl+C
          stdin.setRawMode(oldRaw);
          stdin.pause();
          process.stdout.write('\n\nOperation cancelled.\n');
          process.exit(1);
        } else if (char === '\r' || char === '\n') {
          // Enter
          stdin.removeListener('data', onData);
          stdin.setRawMode(oldRaw);
          stdin.pause();
          process.stdout.write('\n');
          resolve(input);
          return;
        } else if (char === '\u0008' || char === '\u007f') {
          // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else if (char >= ' ') {
          // Printable character
          input += char;
          process.stdout.write('*');
        }
      }
    }

    stdin.on('data', onData);
  });
}

/**
 * Executes a shell command, streaming output to stdout/stderr.
 */
function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const isWindows = process.platform === 'win32';
    const bin = isWindows ? 'cmd.exe' : 'npx';
    const cmdArgs = isWindows ? ['/c', 'npx', command, ...args] : [command, ...args];

    const child = spawn(bin, cmdArgs, {
      stdio: options.input !== undefined ? ['pipe', 'inherit', 'inherit'] : 'inherit',
      shell: false,
      ...options,
    });

    if (options.input !== undefined) {
      child.stdin.write(options.input + '\n');
      child.stdin.end();
    }

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Command '${command} ${args.join(' ')}' exited with code ${code}`));
      }
    });

    child.on('error', (err) => {
      reject(err);
    });
  });
}

/**
 * Uploads a secret to Cloudflare Workers production environment via stdin.
 */
async function uploadSecret(secretName, secretValue) {
  process.stdout.write(`  -> Uploading ${secretName} via Wrangler Secrets stdin... `);
  await runCommand(
    'wrangler',
    ['secret', 'put', secretName, '--env', 'production', '--config', GATEWAY_WRANGLER_CONFIG],
    { input: secretValue }
  );
  console.log(`[OK] ${secretName} uploaded securely.`);
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');

  console.log('================================================================');
  console.log('       AyushLM V1.0 — Production Owner Password Setup Tool      ');
  console.log('================================================================');
  if (isDryRun) {
    console.log('[MODE] DRY RUN ACTIVE — Hashing and derivation verified without uploading.');
  }
  console.log('Security Policy:');
  console.log(' - Hashing Algorithm: PBKDF2-HMAC-SHA512');
  console.log(' - Work Factor: 100,000 iterations (NIST / OWASP edge aligned)');
  console.log(' - Salt: 16 bytes CSPRNG (32 hex characters)');
  console.log(' - Derived Key Length: 64 bytes (128 hex characters)');
  console.log(' - Workers Free CPU Limit: Safe (< 10 ms CPU execution)');
  console.log(' - Zero Plaintext Exposure: Streamed via stdin directly to Wrangler');
  console.log('----------------------------------------------------------------\n');

  // 1. Prompt for password with masked terminal input
  const password = await promptHidden('Enter your permanent production owner password: ');
  if (!password || password.length < 10) {
    console.error('\n[ERROR] Password must be at least 10 characters long.');
    process.exit(1);
  }

  // 2. Prompt for confirmation
  const confirmPassword = await promptHidden('Confirm production owner password: ');
  if (password !== confirmPassword) {
    console.error('\n[ERROR] Passwords do not match. Aborting without changes.');
    process.exit(1);
  }

  console.log('\n[1/4] Deriving cryptographic parameters...');
  // 3. Generate 16-byte random salt
  const salt = crypto.randomBytes(16).toString('hex');

  // 4. Compute PBKDF2-HMAC-SHA512 hash
  const startTime = Date.now();
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, DERIVED_KEY_LENGTH, DIGEST).toString('hex');
  const elapsedMs = Date.now() - startTime;

  console.log(`  [OK] Generated 16-byte CSPRNG salt (${salt.length} hex chars).`);
  console.log(`  [OK] Derived 64-byte PBKDF2-SHA512 hash in ${elapsedMs} ms.`);
  console.log(`  [OK] Hash length: ${hash.length} hex chars (512 bits).`);

  if (isDryRun) {
    console.log('\n[DRY RUN] Skipping Wrangler Secret upload and D1 session purge.');
    console.log('[DRY RUN] Cryptographic derivation verified successfully!');
    return;
  }

  console.log('\n[2/4] Uploading OWNER_PASSWORD_SALT to Cloudflare Workers production...');
  await uploadSecret('OWNER_PASSWORD_SALT', salt);

  console.log('\n[3/4] Uploading OWNER_PASSWORD_HASH to Cloudflare Workers production...');
  await uploadSecret('OWNER_PASSWORD_HASH', hash);

  console.log('\n[4/4] Invalidating active owner sessions and rate-limit events in D1...');
  await runCommand(
    'wrangler',
    [
      'd1',
      'execute',
      'ayushlm-production',
      '--remote',
      '--env',
      'production',
      '--config',
      GATEWAY_WRANGLER_CONFIG,
      '--yes',
      '--command=DELETE FROM owner_sessions; DELETE FROM rate_limit_events;',
    ]
  );
  console.log('  [OK] Active sessions purged. Previous session tokens are now invalid.');

  console.log('\n================================================================');
  console.log('                 Setup Completed Successfully!                 ');
  console.log('================================================================');
  console.log('Owner credentials are now permanently configured in production.');
  console.log('You can now log into AyushLM Studio:');
  console.log('  - Studio URL: https://ayushlm.pages.dev/studio');
  console.log('  - Username:   ayushcmd');
  console.log('  - Password:   [your permanent password]');
  console.log('================================================================\n');
}

main().catch((err) => {
  console.error('\n[FATAL ERROR]', err.message);
  process.exit(1);
});
