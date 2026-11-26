import { chromium } from 'playwright';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

const SCREENSHOT_DIR = path.resolve('plan-docs/screenshots');
const ARTIFACT_DIR = path.resolve('C:/Users/ASUS/.gemini/antigravity/brain/85973d1f-c7f2-42db-93d0-94da1aa17ea0');
const DIST_DIR = path.resolve('apps/web/dist');

if (!fs.existsSync(SCREENSHOT_DIR)) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

function copyToArtifact(filename) {
  const src = path.join(SCREENSHOT_DIR, filename);
  const dest = path.join(ARTIFACT_DIR, filename);
  try {
    fs.copyFileSync(src, dest);
  } catch (e) {
    console.warn(`Could not copy to artifact: ${e.message}`);
  }
}

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

function createStaticServer(port = 5179) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = req.url.split('?')[0];
      let filePath = path.join(DIST_DIR, urlPath);

      // SPA fallback
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        const indexHtml = path.join(filePath, 'index.html');
        if (fs.existsSync(indexHtml)) {
          filePath = indexHtml;
        } else {
          filePath = path.join(DIST_DIR, 'index.html');
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      try {
        const content = fs.readFileSync(filePath);
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      } catch (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
      }
    });

    server.listen(port, () => {
      console.log(`[Static Server] In-process server listening on port ${port}`);
      resolve(server);
    });
  });
}

async function run() {
  const server = await createStaticServer(5179);
  const browser = await chromium.launch({ headless: true });
  const baseUrl = 'http://localhost:5179';

  console.log('[Visual] Capturing 7 required branding review screenshots...');

  // Context for desktop browser
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  // Helper to bypass intro animation
  await page.addInitScript(() => {
    sessionStorage.setItem('ayushlm-intro-v1', '1');
  });

  // 1. Public chat welcome screen — dark theme
  console.log('1. Capturing Public chat welcome screen (dark theme)...');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('ayushlm_theme', 'dark');
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_01_welcome_dark.png') });
  copyToArtifact('v1.5_01_welcome_dark.png');

  // 2. Active conversation with the new assistant avatar
  console.log('2. Capturing Active conversation with new assistant avatar...');
  await page.evaluate(async () => {
    const convId = 'conv-branding-v15';
    const req = indexedDB.open('ayushlm_chat_v1', 1);
    req.onsuccess = (e) => {
      const db = e.target.result;
      const tx = db.transaction(['conversations', 'messages'], 'readwrite');
      tx.objectStore('conversations').put({
        id: convId,
        title: 'About Ayush Raj',
        createdAt: Date.now() - 10000,
        updatedAt: Date.now(),
        namespace: 'guest',
        isPinned: false,
        model: 'ayushlm-v1',
      });
      tx.objectStore('messages').put({
        id: 'msg-user-1',
        conversationId: convId,
        role: 'user',
        content: 'Tell me about Ayush Raj and his engineering background.',
        createdAt: Date.now() - 5000,
        sequence: 1,
        status: 'complete',
      });
      tx.objectStore('messages').put({
        id: 'msg-asst-1',
        conversationId: convId,
        role: 'assistant',
        content: 'Ayush Raj is an AI systems engineer and undergraduate researcher at IIT Patna. He designed and engineered AyushLM V1.0 from first principles as a centralized personal language intelligence platform with verified academic and project datasets, zero-leak privacy controls, and sub-second deterministic routing.',
        createdAt: Date.now() - 1000,
        sequence: 2,
        status: 'complete',
        citations: [{ id: 'edu-01', title: 'IIT Patna Computer Science' }],
      });
    };
  });
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  // Select the seeded conversation from sidebar if needed
  const convBtn = page.locator('text=About Ayush Raj');
  if (await convBtn.isVisible()) {
    await convBtn.click();
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_02_active_conversation.png') });
  copyToArtifact('v1.5_02_active_conversation.png');

  // 3. Public chat — light theme
  console.log('3. Capturing Public chat (light theme)...');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('ayushlm_theme', 'light');
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_03_welcome_light.png') });
  copyToArtifact('v1.5_03_welcome_light.png');

  // Restore dark theme
  await page.evaluate(() => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('ayushlm_theme', 'dark');
  });

  // 4. Mobile interface (viewport: 390x844)
  console.log('4. Capturing Mobile interface (390x844)...');
  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  await mobilePage.addInitScript(() => sessionStorage.setItem('ayushlm-intro-v1', '1'));
  await mobilePage.goto(baseUrl, { waitUntil: 'networkidle' });
  await mobilePage.waitForTimeout(600);
  await mobilePage.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_04_mobile_view.png') });
  copyToArtifact('v1.5_04_mobile_view.png');
  await mobilePage.close();

  // 5. Owner login screen (/login)
  console.log('5. Capturing Owner login screen (/login)...');
  await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_05_owner_login.png') });
  copyToArtifact('v1.5_05_owner_login.png');

  // 6. Studio overview (/studio)
  console.log('6. Capturing Studio overview (/studio)...');
  await page.route('**/auth/session', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        authenticated: true,
        user: { username: 'ayushcmd', name: 'Ayush Raj' },
        callerType: 'owner',
        scopes: ['admin:write', 'private:read', 'public:read'],
      }),
    });
  });
  await page.route('**/v1/admin/**', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        total: 99,
        public_total: 99,
        private_total: 0,
        items: [],
      }),
    });
  });
  await page.route('**/health', (route) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'Active (Edge Cloudflare)', timestamp: Date.now() }),
    });
  });

  await page.goto(`${baseUrl}/studio`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_06_studio_overview.png') });
  copyToArtifact('v1.5_06_studio_overview.png');

  // 7. Browser favicon verification view
  console.log('7. Capturing Browser favicon verification view...');
  await page.setContent(`
    <!DOCTYPE html>
    <html class="dark">
      <head>
        <title>Favicon Verification — AyushLM V1.5</title>
        <link rel="icon" type="image/x-icon" href="${baseUrl}/favicon.ico" />
        <link rel="icon" type="image/png" sizes="32x32" href="${baseUrl}/branding/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="${baseUrl}/branding/favicon-16x16.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="${baseUrl}/branding/apple-touch-icon.png" />
        <link rel="icon" type="image/webp" href="${baseUrl}/branding/logo.webp" />
        <style>
          body {
            background-color: #101010;
            color: #f5f5f5;
            font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            padding: 40px;
            margin: 0;
          }
          h1 { font-size: 24px; font-weight: 700; margin-bottom: 8px; }
          p { color: #a3a3a3; font-size: 14px; margin-bottom: 32px; }
          .grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 24px;
            max-width: 900px;
          }
          .card {
            background: #1a1a1a;
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 12px;
            padding: 24px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
          }
          .card.light {
            background: #ffffff;
            color: #101010;
            border: 1px solid #e5e5e5;
          }
          .card.light .label { color: #525252; }
          .icon-box {
            display: flex;
            align-items: center;
            justify-content: center;
            margin-bottom: 16px;
            height: 96px;
          }
          .label {
            font-size: 13px;
            font-weight: 600;
            margin-bottom: 4px;
          }
          .meta {
            font-size: 11px;
            color: #737373;
          }
          .tags {
            margin-top: 32px;
            padding: 16px;
            background: #141414;
            border-radius: 8px;
            border: 1px solid #262626;
            font-family: monospace;
            font-size: 12px;
            color: #38bdf8;
            max-width: 900px;
            line-height: 1.6;
          }
        </style>
      </head>
      <body>
        <h1>AyushLM V1.5 Official Favicon & Branding Verification</h1>
        <p>Canonical blue glass A artwork downscaled with LANCZOS resampling and verified across dark & light backdrops.</p>
        <div class="grid">
          <div class="card">
            <div class="icon-box">
              <img src="${baseUrl}/branding/favicon-16x16.png" width="16" height="16" alt="16x16" />
            </div>
            <div class="label">16 × 16 Favicon</div>
            <div class="meta">PNG &bull; 818 B &bull; Tab Icon</div>
          </div>
          <div class="card">
            <div class="icon-box">
              <img src="${baseUrl}/branding/favicon-32x32.png" width="32" height="32" alt="32x32" />
            </div>
            <div class="label">32 × 32 Favicon</div>
            <div class="meta">PNG &bull; 2.25 KB &bull; Standard HiDPI</div>
          </div>
          <div class="card">
            <div class="icon-box">
              <img src="${baseUrl}/branding/favicon-48x48.png" width="48" height="48" alt="48x48" />
            </div>
            <div class="label">48 × 48 Icon</div>
            <div class="meta">PNG &bull; 4.15 KB &bull; Desktop Shortcut</div>
          </div>
          <div class="card">
            <div class="icon-box">
              <img src="${baseUrl}/branding/apple-touch-icon.png" width="80" height="80" alt="180x180" />
            </div>
            <div class="label">180 × 180 Touch</div>
            <div class="meta">PNG &bull; 36.8 KB &bull; Apple Touch</div>
          </div>
          <div class="card light">
            <div class="icon-box">
              <img src="${baseUrl}/branding/favicon-32x32.png" width="32" height="32" alt="Light 32" />
            </div>
            <div class="label">Light Backdrop (32px)</div>
            <div class="meta">High Contrast &bull; Clear Margins</div>
          </div>
          <div class="card light">
            <div class="icon-box">
              <img src="${baseUrl}/branding/apple-touch-icon.png" width="80" height="80" alt="Light 180" />
            </div>
            <div class="label">Light Backdrop (180px)</div>
            <div class="meta">Glass Texture &bull; Dark Structure</div>
          </div>
          <div class="card" style="grid-column: span 2;">
            <div class="icon-box">
              <img src="${baseUrl}/branding/logo.webp" width="88" height="92" alt="WebP Canonical" />
            </div>
            <div class="label">Canonical WebP Logo</div>
            <div class="meta">Lossless &bull; 132.39 KB &bull; 753 × 784</div>
          </div>
        </div>
        <div class="tags">
          &lt;link rel="icon" type="image/x-icon" href="/favicon.ico" /&gt;<br />
          &lt;link rel="icon" type="image/png" sizes="32x32" href="/branding/favicon-32x32.png" /&gt;<br />
          &lt;link rel="icon" type="image/png" sizes="16x16" href="/branding/favicon-16x16.png" /&gt;<br />
          &lt;link rel="apple-touch-icon" sizes="180x180" href="/branding/apple-touch-icon.png" /&gt;<br />
          &lt;link rel="icon" type="image/webp" href="/branding/logo.webp" /&gt;
        </div>
      </body>
    </html>
  `);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v1.5_07_favicon_verification.png') });
  copyToArtifact('v1.5_07_favicon_verification.png');

  await browser.close();
  server.close();
  console.log('[Visual] All 7 V1.5 screenshots captured successfully!');
  process.exit(0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
