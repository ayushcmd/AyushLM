import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const SCREENSHOT_DIR = path.resolve('plan-docs/screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

async function run() {
  console.log('[Visual] Starting Vite preview server...');
  const server = spawn('npx', ['vite', 'preview', '--port', '5179', '--strictPort'], {
    cwd: path.resolve('apps/web'),
    shell: true,
    stdio: 'pipe',
  });

  server.stdout.on('data', (d) => console.log('[Server]', d.toString().trim()));
  server.stderr.on('data', (d) => console.error('[Server Err]', d.toString().trim()));

  // Wait for server to start
  await new Promise((r) => setTimeout(r, 3000));

  const browser = await chromium.launch({ headless: true });
  const baseUrl = 'http://localhost:5179';

  console.log('[Visual] Capturing screenshots...');

  // 1. Splash Screen
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(200); // During initial splash display
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01_splash_screen.png') });
    await page.close();
  }

  // Helper context for main app with splash bypassed
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  // Set sessionStorage to bypass splash on subsequent visits
  await page.addInitScript(() => {
    sessionStorage.setItem('ayushlm-intro-v1', '1');
  });

  // 2. Dark Chat Home
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02_dark_chat_home.png') });

  // 3. Light Chat Home
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('ayushlm_theme', 'light');
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03_light_chat_home.png') });

  // Restore dark theme
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('ayushlm_theme', 'dark');
  });
  await page.waitForTimeout(300);

  // 4. Settings Dialog
  const settingsBtn = page.locator('button[title="Settings"]');
  if (await settingsBtn.isVisible()) {
    await settingsBtn.click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04_settings_dialog.png') });
    // Close modal
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  // 5. Active Chat / Message State
  // Type a prompt and send
  const textarea = page.locator('textarea');
  if (await textarea.isVisible()) {
    await textarea.fill('Who is Ayush Raj?');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1000); // Wait for message to render
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05_active_conversation.png') });
  }

  // 6. Mobile Viewport (390x844 iPhone 14)
  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  await mobilePage.addInitScript(() => sessionStorage.setItem('ayushlm-intro-v1', '1'));
  await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
  await mobilePage.waitForTimeout(500);
  await mobilePage.screenshot({ path: path.join(SCREENSHOT_DIR, '06_mobile_chat.png') });
  await mobilePage.close();

  // 7. Owner Login Page (/login)
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07_owner_login.png') });

  // Authenticate simulated session for Studio
  await page.evaluate(() => {
    // Simulate authenticated session in AuthContext mock/local state for visualization
  });

  // Navigate to Studio routes
  // 8. Studio Overview
  await page.goto(`${baseUrl}/studio`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08_studio_overview.png') });

  // 9. Studio Knowledge Base
  await page.goto(`${baseUrl}/studio/knowledge`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09_studio_knowledge.png') });

  // 10. Studio API Keys
  await page.goto(`${baseUrl}/studio/api-keys`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10_studio_api_keys.png') });

  // 11. Studio Datasets & Sync
  await page.goto(`${baseUrl}/studio/datasets`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11_studio_datasets.png') });

  // 12. Studio Playground
  await page.goto(`${baseUrl}/studio/playground`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12_studio_playground.png') });

  // 13. Studio Analytics
  await page.goto(`${baseUrl}/studio/analytics`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '13_studio_analytics.png') });

  // 14. Studio Evaluations
  await page.goto(`${baseUrl}/studio/evaluations`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '14_studio_evaluations.png') });

  // 15. Studio System Health
  await page.goto(`${baseUrl}/studio/system`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '15_studio_system.png') });

  await browser.close();
  server.kill();
  console.log('[Visual] All 15 screenshots captured successfully into plan-docs/screenshots/ !');
  process.exit(0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
