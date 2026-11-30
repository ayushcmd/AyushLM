import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const PROD_URL = 'https://ayushlm.pages.dev';
const OUT_DIR = path.resolve('plan-docs/screenshots/v2-production');
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});

const errors = [];
const timings = {};

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. Cold startup & Blue Glass welcome
  const tCold = Date.now();
  await page.goto(PROD_URL, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /open ayushlm live voice/i }).waitFor();
  timings.coldLoadMs = Date.now() - tCold;
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '01_prod_chat_dark.png') });

  // 2. Warm startup
  const tWarm = Date.now();
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /open ayushlm live voice/i }).waitFor();
  timings.warmLoadMs = Date.now() - tWarm;

  // 3. Pearl Glass light theme welcome
  await page.evaluate(() => {
    localStorage.setItem('ayushlm_theme', 'light');
    document.documentElement.classList.remove('dark');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '02_prod_chat_light.png') });

  // Switch back to Dark for conversation & voice
  await page.evaluate(() => {
    localStorage.setItem('ayushlm_theme', 'dark');
    document.documentElement.classList.add('dark');
  });
  await page.reload({ waitUntil: 'networkidle' });

  // 4. Active text conversation
  const textarea = page.getByPlaceholder(/ask ayushlm anything/i);
  await textarea.fill('Where does Ayush Raj study and what is his degree?');
  await textarea.press('Enter');
  await page.getByText(/IIT Patna/i).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(OUT_DIR, '03_prod_conversation.png') });

  // 5. Live Voice consent screen
  await page.getByRole('button', { name: /open ayushlm live voice/i }).click();
  await page.getByRole('button', { name: /start voice session/i }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '04_prod_live_voice_consent.png') });

  // 6. Live Voice real production WebSocket connection -> Listening state
  await page.getByRole('button', { name: /start voice session/i }).click();
  await page.getByText('Listening...').waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '05_prod_live_voice_listening.png') });

  // End session cleanly
  await page.getByRole('button', { name: /end voice session/i }).click();
  await page.getByText('Idle...').waitFor();

  // 7. Mobile chat & Mobile voice (390x844 emulated)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PROD_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '06_prod_mobile_chat.png') });

  await page.getByRole('button', { name: /open ayushlm live voice/i }).click();
  await page.getByRole('button', { name: /start voice session/i }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT_DIR, '07_prod_mobile_voice.png') });

  console.log(JSON.stringify({ timings, errors, screenshotsDir: OUT_DIR }, null, 2));
} finally {
  await browser.close();
}
