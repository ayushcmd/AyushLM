import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir, readFile } from 'node:fs/promises';

const dir = 'plan-docs/screenshots/v2-phase2';
await mkdir(dir, { recursive: true });

// Generate 0.6s of gentle 24kHz PCM16 base64 for realistic speaking state
const pcmBytes = new Uint8Array(24000 * 2 * 0.6);
for (let i = 0; i < pcmBytes.length; i += 2) {
  const sample = Math.round(Math.sin(i * 0.05) * 4000);
  pcmBytes[i] = sample & 0xff;
  pcmBytes[i + 1] = (sample >> 8) & 0xff;
}
const sampleAudioBase64 = Buffer.from(pcmBytes).toString('base64');

const { dashboard: baseDashboard } = JSON.parse(
  await readFile('plan-docs/evaluation/v2-acceptance-monitor.json', 'utf8')
);

const voiceDiagnostics = {
  enabled: true,
  configured: true,
  provider: 'gemini',
  model: 'gemini-3.8-live',
  eligible: true,
  eligibility_reason: 'validated_configuration',
  public_knowledge_allowed: true,
  private_data_allowed: false,
  knowledge_only: true,
  max_session_seconds: 300,
  idle_timeout_seconds: 30,
  max_concurrent_per_visitor: 1,
  active_sessions: 0,
  day_usage: { dayKey: '2026-11-30', requests: 4, totalTokens: 2480 },
  last_error_category: null,
};

const server = await preview({ root: 'apps/web', preview: { host: '127.0.0.1', port: 5191 } });
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});

const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));

  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/voice/status')) {
      return route.fulfill({
        json: {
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
            'AyushLM Live uses Google Gemini to process your voice and relevant public knowledge. Please avoid sharing sensitive information.',
        },
      });
    }
    if (path.endsWith('/session')) {
      return route.fulfill({
        json: { authenticated: true, user: { name: 'Preview Owner', role: 'owner' }, scopes: ['admin:write'] },
      });
    }
    if (path.endsWith('/inference')) {
      return route.fulfill({ json: { ...baseDashboard, voice: voiceDiagnostics } });
    }
    return route.fulfill({ json: { status: 'healthy' } });
  });

  let wsHandle = null;
  await page.routeWebSocket('**/api/v1/voice/ws*', (ws) => {
    wsHandle = ws;
    setTimeout(() => {
      ws.send(
        JSON.stringify({
          type: 'session_ready',
          sessionId: 'preview-session',
          model: 'gemini-3.8-live',
          maxDurationSeconds: 300,
          idleTimeoutSeconds: 30,
        })
      );
    }, 150);
  });

  // 1. Existing chat with voice entry button
  await page.goto('http://127.0.0.1:5191/');
  await page.getByRole('button', { name: /open ayushlm live voice/i }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/01_chat_with_voice_button.png` });

  // 2. Voice consent / disclosure & idle state
  await page.getByRole('button', { name: /open ayushlm live voice/i }).click();
  await page.getByRole('button', { name: /start voice session/i }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/02_voice_consent_idle.png` });

  // 3. Connected / Listening state
  await page.getByRole('button', { name: /start voice session/i }).click();
  await page.getByText('Listening...').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/03_voice_connected_idle.png` });
  await page.screenshot({ path: `${dir}/04_voice_listening.png` });

  // 4. Speaking state (simulated incoming 24kHz PCM + caption)
  if (wsHandle) {
    wsHandle.send(
      JSON.stringify({
        type: 'transcript',
        role: 'assistant',
        text: 'Ayush Raj is pursuing a B.S. in Computer Science and Data Analytics at IIT Patna.',
      })
    );
    wsHandle.send(JSON.stringify({ type: 'audio', data: sampleAudioBase64 }));
  }
  await page.getByRole('button', { name: /toggle live captions/i }).click();
  await page.getByText('Speaking...').waitFor();
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${dir}/05_voice_speaking.png` });

  // Wait for speaking to finish -> Listening, then Mute -> 6. Muted state
  await page.getByText('Listening...').waitFor();
  await page.getByRole('button', { name: /mute microphone/i }).click();
  await page.getByText('Muted', { exact: true }).waitFor();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${dir}/06_voice_muted.png` });

  // End session cleanly
  await page.getByRole('button', { name: /end voice session/i }).click();
  await page.getByText('Idle...').waitFor();

  // 7. Pearl Glass light theme
  await page.evaluate(() => {
    localStorage.setItem('ayushlm_theme', 'light');
    document.documentElement.classList.remove('dark');
  });
  await page.reload();
  await page.getByRole('button', { name: /open ayushlm live voice/i }).click();
  await page.getByRole('button', { name: /start voice session/i }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/07_voice_pearl_glass_light.png` });

  // 8. Mobile voice interface (Dark Blue Glass)
  await page.evaluate(() => {
    localStorage.setItem('ayushlm_theme', 'dark');
    document.documentElement.classList.add('dark');
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole('button', { name: /open ayushlm live voice/i }).click();
  await page.getByRole('button', { name: /start voice session/i }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/08_voice_mobile.png` });

  // 9. Studio voice diagnostics
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('http://127.0.0.1:5191/studio/system');
  await page.getByText('AyushLM Live Voice').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/09_studio_voice_diagnostics.png`, fullPage: true });

  console.log(JSON.stringify({ captured: 9, errors }));
} finally {
  await browser.close();
  server.httpServer.close();
}
