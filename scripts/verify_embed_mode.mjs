import http from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PARENT_PORT = 4190;
const EMBED_PORT = 4191;
const PARENT_ORIGIN = `http://127.0.0.1:${PARENT_PORT}`;
const EMBED_ORIGIN = `http://127.0.0.1:${EMBED_PORT}`;

const VIEWPORTS = [
  [1200, 800],
  [1024, 600],
  [768, 700],
  [390, 760],
  [360, 640],
  [320, 480],
  [844, 390],
];

function startParentHostServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', PARENT_ORIGIN);
    const theme = reqUrl.searchParams.get('theme') || 'dark';
    const w = reqUrl.searchParams.get('w') || '1200';
    const h = reqUrl.searchParams.get('h') || '800';
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Portfolio AI Host Harness</title>
    <style>
      html, body { margin: 0; padding: 0; background: #05080b; width: 100%; height: 100%; overflow: hidden; }
      iframe { display: block; border: 0; width: ${Number(w)}px; height: ${Number(h)}px; max-width: 100vw; max-height: 100vh; }
    </style>
  </head>
  <body>
    <iframe
      id="ayushlm-frame"
      src="${EMBED_ORIGIN}/embed?theme=${encodeURIComponent(theme)}"
      title="AyushLM AI"
      allow="microphone"
    ></iframe>
  </body>
</html>`);
  });

  return new Promise((resolve) => {
    server.listen(PARENT_PORT, '127.0.0.1', () => resolve(server));
  });
}

async function setupVoiceWsMock(page) {
  await page.addInitScript(() => {
    window.__embedWsLog = [];
    window.WebSocket = class MockLiveWebSocket {
      constructor(url) {
        this.url = url;
        this.readyState = 1;
        this.sent = [];
        window.__embedWsLog.push(this);
        setTimeout(() => {
          this.onopen?.({});
          setTimeout(() => {
            this.onmessage?.({
              data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }),
            });
          }, 30);
        }, 20);
      }
      send(raw) {
        this.sent.push(raw);
        try {
          const parsed = JSON.parse(raw);
          if (parsed.type === 'intro') {
            setTimeout(() => {
              this.onmessage?.({
                data: JSON.stringify({
                  type: 'transcript',
                  role: 'assistant',
                  text: "Hello, and welcome! I'm AyushLM, a personal AI assistant developed by Ayush Raj. I'm here to help you explore his projects, technical expertise, academic journey, and much more. You can talk to me naturally or simply type your questions. So, what would you like to explore today?",
                }),
              });
            }, 40);
          }
        } catch {}
      }
      close() {
        this.readyState = 3;
      }
    };
  });
}

async function setupApiRoutes(page, requestedUrls) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (requestedUrls) requestedUrls.push(url);
    if (url.includes('/v1/public/chat/completions')) {
      const sse =
        'data: {"id":"chatcmpl-embed-1","object":"chat.completion.chunk","model":"ayushlm-v1","choices":[{"index":0,"delta":{"role":"assistant","content":"Ayush Raj is pursuing the **B.S. in Computer Science and Data Analytics (CSDA)** at **IIT Patna** (2024–2028)."},"finish_reason":null}],"citations":[{"id":"edu-1","title":"IIT Patna CSDA","category":"education"}]}\n\n' +
        'data: {"id":"chatcmpl-embed-1","object":"chat.completion.chunk","model":"ayushlm-v1","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n' +
        'data: [DONE]\n\n';
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sse,
      });
    }
    if (url.includes('/v1/public/voice/status')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          enabled: true,
          provider: 'gemini',
          model: 'gemini-3.8-live',
          eligible: true,
          eligibility_reason: 'validated_configuration',
          public_knowledge_allowed: true,
          knowledge_only: true,
          max_session_seconds: 300,
          idle_timeout_seconds: 30,
          max_concurrent_per_visitor: 1,
          disclosure:
            'AyushLM Live uses Google Gemini Free Tier to process your voice and relevant public knowledge.',
        }),
      });
    }
    return route.fulfill({ status: 403, body: JSON.stringify({ error: 'Forbidden in embed' }) });
  });
}

const ALL_PORTFOLIO_THEMES = [
  ['dark', 'dark'],
  ['light', 'light'],
  ['neural', 'green'],
  ['matrix', 'red'],
  ['times', 'times'],
  ['doom', 'green'],
  ['batman', 'red'],
];

async function run() {
  await mkdir('plan-docs/screenshots/embed', { recursive: true });
  await mkdir('plan-docs/screenshots/embed/themes', { recursive: true });
  await mkdir('plan-docs/evaluation', { recursive: true });

  const viteServer = await preview({
    root: 'apps/web',
    preview: { host: '127.0.0.1', port: EMBED_PORT, strictPort: true },
  });
  const parentServer = await startParentHostServer();

  const browser = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
    ],
  });

  const responsiveResults = [];
  const summary = {
    parentOrigin: PARENT_ORIGIN,
    embedOrigin: EMBED_ORIGIN,
    responsiveMatrix: responsiveResults,
    arrivalPermissionDialogVerified: false,
    spokenIntroVerified: false,
    postMessageSync: false,
    sseStreamingVerified: false,
    inlineVoiceVerified: false,
    publicOnlyEndpointVerified: false,
    screenshots: [],
  };

  try {
    const context = await browser.newContext({
      permissions: ['microphone'],
    });

    // 1. Responsive Matrix across all 7 iframe sizes x 2 themes (14 checks)
    for (const theme of ['dark', 'light']) {
      for (const [width, height] of VIEWPORTS) {
        const page = await context.newPage();
        await page.setViewportSize({ width, height });
        const pageErrors = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await setupVoiceWsMock(page);
        await setupApiRoutes(page);

        await page.goto(`${PARENT_ORIGIN}/?theme=${theme}&w=${width}&h=${height}`, {
          waitUntil: 'networkidle',
        });

        const frame = page.frameLocator('#ayushlm-frame');
        await frame.getByRole('heading', { name: 'Talk Naturally with AyushLM' }).waitFor();

        // Capture arrival consent dialog on 1200x800 dark
        if (width === 1200 && height === 800 && theme === 'dark') {
          const shot = 'plan-docs/screenshots/embed/embed-permission-dialog.png';
          await page.screenshot({ path: shot });
          summary.screenshots.push(shot);
          summary.arrivalPermissionDialogVerified = true;
        }

        // Capture calm Cyan Glass welcome state on dark/light 1200x800 and mobile 390x760 (after Continue with Text)
        if ((width === 1200 && height === 800) || (width === 390 && height === 760 && theme === 'dark')) {
          await frame.getByRole('button', { name: 'Continue with Text' }).click();
          await frame.getByText('Tap to start voice').waitFor();
          if (width === 1200 && height === 800 && theme === 'dark') {
            const shot = 'plan-docs/screenshots/embed/embed-dark.png';
            await page.screenshot({ path: shot });
            summary.screenshots.push(shot);
          } else if (width === 1200 && height === 800 && theme === 'light') {
            const shot = 'plan-docs/screenshots/embed/embed-light.png';
            await page.screenshot({ path: shot });
            summary.screenshots.push(shot);
          } else if (width === 390 && height === 760 && theme === 'dark') {
            const shot = 'plan-docs/screenshots/embed/embed-mobile.png';
            await page.screenshot({ path: shot });
            summary.screenshots.push(shot);
          }
          await frame.getByRole('button', { name: 'Tap to start voice' }).click();
          await frame.getByRole('heading', { name: 'Talk Naturally with AyushLM' }).waitFor();
        }

        // Enable Voice inline and verify VoiceOrb + accessible Composer across all viewports
        await frame.getByRole('button', { name: 'Enable Voice' }).click();
        await frame.getByText('Listening...').waitFor();

        const iframeElement = await page.locator('#ayushlm-frame').elementHandle();
        const childFrame = await iframeElement.contentFrame();

        const metrics = await childFrame.evaluate(() => {
          const docEl = document.documentElement;
          const header = document.querySelector('header');
          const glassFrame = document.querySelector('.embed-glass-frame');
          const composer = document.querySelector('textarea[aria-label="Message"]');
          const sidebar = document.querySelector('aside');
          const orb = document.querySelector('[data-voice-orb-variant="cyan-glass"] canvas');
          const frameBox = glassFrame?.getBoundingClientRect();
          const composerBox = composer?.getBoundingClientRect();
          const orbBox = orb?.getBoundingClientRect();
          return {
            isDark: docEl.classList.contains('dark'),
            horizontalOverflow: docEl.scrollWidth > window.innerWidth,
            scrollWidth: docEl.scrollWidth,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            hasSidebar: Boolean(sidebar),
            hasNavbarHeader: Boolean(header),
            frameVisible: Boolean(frameBox && frameBox.width > 0 && frameBox.height > 0),
            composerVisible: Boolean(composerBox && composerBox.height > 0 && composerBox.bottom <= window.innerHeight + 2),
            orbWidth: orbBox?.width || 0,
            orbHeight: orbBox?.height || 0,
          };
        });

        const row = {
          theme,
          width,
          height,
          ...metrics,
          pageErrors,
        };
        responsiveResults.push(row);

        if (
          metrics.horizontalOverflow ||
          metrics.hasSidebar ||
          metrics.hasNavbarHeader ||
          !metrics.frameVisible ||
          !metrics.composerVisible ||
          metrics.orbWidth === 0 ||
          pageErrors.length > 0
        ) {
          throw new Error(`Iframe responsive failure at ${theme} ${width}x${height}: ${JSON.stringify(row)}`);
        }

        await page.close();
      }
    }

    // 2. Full integrated flow: Consent -> Intro -> postMessage Theme Sync -> Active Conversation + Compact VoiceOrb Dock
    const page = await context.newPage();
    await page.setViewportSize({ width: 1200, height: 800 });
    const errors = [];
    const requestedUrls = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await setupVoiceWsMock(page);
    await setupApiRoutes(page, requestedUrls);

    await page.goto(`${PARENT_ORIGIN}/?theme=dark&w=1200&h=800`, { waitUntil: 'networkidle' });
    const frame = page.frameLocator('#ayushlm-frame');
    const iframeEl = await page.locator('#ayushlm-frame').elementHandle();
    const childFrame = await iframeEl.contentFrame();

    // Consent to voice
    await frame.getByRole('button', { name: 'Enable Voice' }).click();
    await frame.getByText('Listening...').waitFor();
    await frame.getByRole('button', { name: 'Toggle live captions' }).click();
    await frame.getByText("Hello, and welcome! I'm AyushLM").waitFor();

    const introCount = await childFrame.evaluate(() =>
      window.__embedWsLog?.[0]?.sent?.filter((s) => s.includes('"intro"')).length || 0
    );
    if (introCount !== 1) {
      throw new Error(`Expected exactly 1 intro trigger, got ${introCount}`);
    }
    summary.spokenIntroVerified = true;
    summary.inlineVoiceVerified = true;

    const voiceShot = 'plan-docs/screenshots/embed/embed-live-voice.png';
    await page.screenshot({ path: voiceShot });
    summary.screenshots.push(voiceShot);

    // Cross-origin postMessage theme sync (dark -> light -> dark)
    await page.evaluate((targetOrigin) => {
      const iframe = document.getElementById('ayushlm-frame');
      iframe.contentWindow.postMessage({ type: 'ayushlm:theme', theme: 'light' }, targetOrigin);
    }, EMBED_ORIGIN);
    await page.waitForTimeout(80);
    const afterLight = await childFrame.evaluate(() => document.documentElement.classList.contains('dark'));
    if (afterLight) throw new Error('postMessage light theme sync failed');

    await page.evaluate((targetOrigin) => {
      const iframe = document.getElementById('ayushlm-frame');
      iframe.contentWindow.postMessage({ type: 'ayushlm:theme', theme: 'dark' }, targetOrigin);
    }, EMBED_ORIGIN);
    await page.waitForTimeout(80);
    const afterDark = await childFrame.evaluate(() => document.documentElement.classList.contains('dark'));
    if (!afterDark) throw new Error('postMessage dark theme sync failed');
    summary.postMessageSync = true;

    // Send typed message while voice is active -> transitions to MessageList + compact VoiceOrb dock above Composer
    const textarea = frame.getByRole('textbox', { name: 'Message' });
    await textarea.fill('Who is Ayush Raj and what is he studying at IIT Patna?');
    await frame.getByRole('button', { name: 'Send message' }).click();
    await frame.getByText('Computer Science and Data Analytics (CSDA)').waitFor();
    summary.sseStreamingVerified = true;
    summary.publicOnlyEndpointVerified =
      requestedUrls.some((u) => u.includes('/api/v1/public/chat/completions')) &&
      !requestedUrls.some((u) => u.endsWith('/api/v1/chat/completions')) &&
      !requestedUrls.some((u) => u.includes('/api/auth/session'));

    if (!summary.publicOnlyEndpointVerified) {
      throw new Error(`Unexpected API URLs called in embed: ${JSON.stringify(requestedUrls)}`);
    }

    const activeShot = 'plan-docs/screenshots/embed/embed-active-conversation.png';
    await page.screenshot({ path: activeShot });
    summary.screenshots.push(activeShot);

    await frame.getByRole('button', { name: 'End voice session' }).click();
    await page.close();

    // 3. Verify all 7 portfolio themes across desktop (1200x800) & mobile (390x760) + live postMessage switching
    const themeResults = [];
    for (const [themeId, expectedPalette] of ALL_PORTFOLIO_THEMES) {
      for (const [vpLabel, width, height] of [
        ['desktop', 1200, 800],
        ['mobile', 390, 760],
      ]) {
        const themePage = await context.newPage();
        await themePage.setViewportSize({ width, height });
        const themeErrors = [];
        themePage.on('pageerror', (err) => themeErrors.push(err.message));

        await setupVoiceWsMock(themePage);
        await setupApiRoutes(themePage);
        await themePage.goto(`${PARENT_ORIGIN}/?theme=${themeId}&w=${width}&h=${height}`, {
          waitUntil: 'networkidle',
        });

        const tFrame = themePage.frameLocator('#ayushlm-frame');
        await tFrame.getByRole('button', { name: 'Continue with Text' }).click();
        await tFrame.getByText('Tap to start voice').waitFor();

        const iframeHandle = await themePage.locator('#ayushlm-frame').elementHandle();
        const childDoc = await iframeHandle.contentFrame();
        const themeMetrics = await childDoc.evaluate(() => {
          const shell = document.querySelector('.chat-shell-embed');
          const style = shell ? getComputedStyle(shell) : null;
          return {
            palette: document.documentElement.getAttribute('data-embed-palette'),
            bgPrimary: style?.getPropertyValue('--bg-primary').trim(),
            accent: style?.getPropertyValue('--accent').trim(),
            computedBg: shell ? getComputedStyle(shell).backgroundColor : '',
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            hasNavbar: Boolean(document.querySelector('header')),
          };
        });

        if (
          themeMetrics.palette !== expectedPalette ||
          themeMetrics.overflow ||
          themeMetrics.hasNavbar ||
          themeErrors.length > 0
        ) {
          throw new Error(
            `Theme check failed for ${themeId} (${vpLabel}): ${JSON.stringify({ themeMetrics, themeErrors })}`
          );
        }

        // Explicitly ensure Times is cream newspaper (not plain white)
        if (themeId === 'times' && themeMetrics.computedBg === 'rgb(255, 255, 255)') {
          throw new Error(`Times theme rendered plain white instead of cream newspaper`);
        }

        const shotPath = `plan-docs/screenshots/embed/themes/${themeId}-${vpLabel}.png`;
        await themePage.screenshot({ path: shotPath });
        summary.screenshots.push(shotPath);
        themeResults.push({ themeId, vpLabel, ...themeMetrics });
        await themePage.close();
      }
    }
    summary.portfolioThemesVerified = themeResults;

    if (errors.length > 0) {
      throw new Error(`Page errors during embed harness: ${errors.join('; ')}`);
    }

    await writeFile('plan-docs/evaluation/embed-browser-harness.json', JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({ ok: true, viewportsTested: responsiveResults.length, screenshots: summary.screenshots }));
  } finally {
    await browser.close();
    parentServer.close();
    viteServer.httpServer.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
