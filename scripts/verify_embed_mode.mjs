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

async function run() {
  await mkdir('plan-docs/screenshots/embed', { recursive: true });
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
    postMessageSync: false,
    sseStreamingVerified: false,
    liveVoiceVerified: false,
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

        await page.route('**/api/v1/public/voice/status', (route) =>
          route.fulfill({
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
          })
        );

        await page.goto(`${PARENT_ORIGIN}/?theme=${theme}&w=${width}&h=${height}`, {
          waitUntil: 'networkidle',
        });

        const frame = page.frameLocator('#ayushlm-frame');
        await frame.getByRole('heading', { name: 'Ask AyushLM Anything' }).waitFor();

        // Check layout inside the iframe document
        const iframeElement = await page.locator('#ayushlm-frame').elementHandle();
        const childFrame = await iframeElement.contentFrame();

        const metrics = await childFrame.evaluate(() => {
          const docEl = document.documentElement;
          const header = document.querySelector('header');
          const composer = document.querySelector('textarea[aria-label="Message"]');
          const sidebar = document.querySelector('aside');
          const headerBox = header?.getBoundingClientRect();
          const composerBox = composer?.getBoundingClientRect();
          return {
            isDark: docEl.classList.contains('dark'),
            horizontalOverflow: docEl.scrollWidth > window.innerWidth,
            scrollWidth: docEl.scrollWidth,
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            hasSidebar: Boolean(sidebar),
            headerVisible: Boolean(headerBox && headerBox.height > 0 && headerBox.bottom <= window.innerHeight),
            composerVisible: Boolean(composerBox && composerBox.height > 0 && composerBox.bottom <= window.innerHeight + 2),
          };
        });

        // Open Live Voice and verify orb & controls reachability on this iframe size
        await frame.getByRole('button', { name: 'Open AyushLM Live voice' }).click();
        await frame.getByRole('heading', { name: 'AyushLM Live' }).waitFor();
        const startVoiceBtn = frame.getByRole('button', { name: 'Start Voice Session' });
        await startVoiceBtn.scrollIntoViewIfNeeded();
        const voiceMetrics = await childFrame.evaluate(() => {
          const orb = document.querySelector('[data-voice-orb-state] canvas');
          const orbBox = orb?.getBoundingClientRect();
          return {
            voiceHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
            orbWidth: orbBox?.width || 0,
            orbHeight: orbBox?.height || 0,
          };
        });

        await frame.getByRole('button', { name: 'Back to Chat' }).click();
        await frame.getByRole('heading', { name: 'Ask AyushLM Anything' }).waitFor();

        // Capture required dark/light/mobile screenshots
        if (width === 1200 && height === 800 && theme === 'dark') {
          const shot = 'plan-docs/screenshots/embed/embed-dark.png';
          await page.screenshot({ path: shot });
          summary.screenshots.push(shot);
        }
        if (width === 1200 && height === 800 && theme === 'light') {
          const shot = 'plan-docs/screenshots/embed/embed-light.png';
          await page.screenshot({ path: shot });
          summary.screenshots.push(shot);
        }
        if (width === 390 && height === 760 && theme === 'dark') {
          const shot = 'plan-docs/screenshots/embed/embed-mobile.png';
          await page.screenshot({ path: shot });
          summary.screenshots.push(shot);
        }

        const row = {
          theme,
          width,
          height,
          ...metrics,
          ...voiceMetrics,
          pageErrors,
        };
        responsiveResults.push(row);

        if (
          metrics.horizontalOverflow ||
          voiceMetrics.voiceHorizontalOverflow ||
          metrics.hasSidebar ||
          !metrics.headerVisible ||
          !metrics.composerVisible ||
          pageErrors.length > 0
        ) {
          throw new Error(`Iframe responsive failure at ${theme} ${width}x${height}: ${JSON.stringify(row)}`);
        }

        await page.close();
      }
    }

    // 2. Cross-origin postMessage theme sync + SSE streaming + Live Voice capture (1200x800)
    const page = await context.newPage();
    await page.setViewportSize({ width: 1200, height: 800 });
    const errors = [];
    const requestedUrls = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.addInitScript(() => {
      // Stub WebSocket inside iframe so we can verify real audio capture + session ready + captions in headless Chromium
      const OrigWS = window.WebSocket;
      window.WebSocket = class MockLiveWebSocket {
        constructor(url) {
          this.url = url;
          this.readyState = 1;
          setTimeout(() => {
            this.onopen?.({});
            setTimeout(() => {
              this.onmessage?.({
                data: JSON.stringify({ type: 'session_ready', model: 'gemini-3.8-live' }),
              });
              setTimeout(() => {
                this.onmessage?.({
                  data: JSON.stringify({
                    type: 'transcript',
                    role: 'assistant',
                    text: 'Ayush Raj is pursuing a B.S. in Computer Science and Data Analytics at IIT Patna.',
                  }),
                });
              }, 80);
            }, 40);
          }, 20);
        }
        send() {}
        close() {
          this.readyState = 3;
        }
      };
      void OrigWS;
    });

    await page.route('**/api/**', async (route) => {
      const url = route.request().url();
      requestedUrls.push(url);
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

    await page.goto(`${PARENT_ORIGIN}/?theme=dark&w=1200&h=800`, { waitUntil: 'networkidle' });
    const frame = page.frameLocator('#ayushlm-frame');
    const iframeEl = await page.locator('#ayushlm-frame').elementHandle();
    const childFrame = await iframeEl.contentFrame();

    // Test cross-origin postMessage theme synchronization (dark -> light -> dark)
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

    // Test SSE text conversation inside iframe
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

    // Test Embedded Live Voice + Captions inside iframe
    await frame.getByRole('button', { name: 'Open AyushLM Live voice' }).click();
    await frame.getByRole('button', { name: 'Toggle live captions' }).click();
    await frame.getByRole('button', { name: 'Start Voice Session' }).click();
    await frame.getByText('Listening...').waitFor();
    await frame.getByText('Ayush Raj is pursuing a B.S.').waitFor();
    summary.liveVoiceVerified = true;

    const voiceShot = 'plan-docs/screenshots/embed/embed-live-voice.png';
    await page.screenshot({ path: voiceShot });
    summary.screenshots.push(voiceShot);

    await frame.getByRole('button', { name: 'End voice session' }).click();
    await page.close();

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
