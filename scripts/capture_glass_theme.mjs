import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const stage = process.argv[2] || 'after';
assert(['before', 'after'].includes(stage));
const dir = 'plan-docs/screenshots/glass-theme/' + stage;
await mkdir(dir, { recursive: true });
const server = await preview({ root: 'apps/web', preview: { host: '127.0.0.1', port: 5189, strictPort: true } });
const url = 'http://127.0.0.1:5189';
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let owner = false;
  await page.route('**/*', async route => {
    const target = new URL(route.request().url());
    if (target.origin !== url) return route.abort();
    if (!target.pathname.startsWith('/api/')) return route.continue();
    if (target.pathname.endsWith('/completions')) {
      const delta = { choices: [{ delta: { content: 'A glass panel lets the background show through. A fine border keeps its edge visible, and a darker surface behind text keeps it readable.' } }] };
      return route.fulfill({ contentType: 'text/event-stream', body: 'data: ' + JSON.stringify(delta) + '\n\ndata: [DONE]\n\n' });
    }
    const json = target.pathname.endsWith('/session') ? { authenticated: owner, user: owner ? { name: 'Preview Owner' } : null, scopes: [] } :
      { total: 12, public_total: 12, private_total: 0, items: [], api_keys: [], status: 'Healthy' };
    return route.fulfill({ json });
  });
  await page.addInitScript(() => sessionStorage.setItem('ayushlm-intro-v1', '1'));
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' });
  };
  const toggle = page.locator('button[title^="Current theme"]');
  const ask = async () => {
    await page.locator('textarea').fill('How does a glass interface stay readable?');
    await page.locator('textarea').press('Enter');
    await page.getByText('A glass panel lets', { exact: false }).first().waitFor();
  };
  await page.goto(url);
  await ask();
  await shot('conversation-dark');
  await toggle.click();
  await shot('conversation-light');
  await page.reload();
  assert.equal(await page.locator('html').evaluate(el => el.classList.contains('dark')), false);
  await page.getByTitle('New Chat').click();
  await shot('welcome-light');
  await toggle.click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await toggle.click();
  await shot('welcome-dark');
  await page.getByTitle('Settings', { exact: true }).click();
  await shot('settings');
  await page.keyboard.press('Escape');
  for (const width of [1440, 1280, 1024, 768, 390, 360]) {
    await page.setViewportSize({ width, height: width < 400 ? 844 : 800 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    if (stage === 'after') {
      const rect = await page.getByTitle('Send message').boundingBox();
      assert(rect && rect.y + rect.height <= (width < 400 ? 844 : 800), 'Composer clipped at ' + width + ': ' + JSON.stringify(rect));
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('mobile-welcome');
  await page.getByLabel('Open sidebar').click();
  await page.locator('aside .truncate').first().click();
  await page.getByLabel('Close sidebar').click();
  await page.getByTitle('Copy message').first().waitFor();
  await shot('mobile-conversation');
  if (stage === 'after') {
    await page.setViewportSize({ width: 360, height: 460 });
    await page.locator('textarea').focus();
    await page.locator('textarea').fill('First line');
    await page.locator('textarea').press('Shift+Enter');
    assert((await page.locator('textarea').inputValue()).includes('\n'));
    await page.waitForFunction(() => document.querySelector('[title="Send message"]').getBoundingClientRect().bottom <= innerHeight);
    const messageList = page.locator('.overflow-y-auto.overflow-x-hidden');
    assert((await messageList.boundingBox()).height > 0);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url + '/login');
  await page.getByPlaceholder('Enter master password...').waitFor();
  await shot('login');
  owner = true;
  await page.goto(url + '/studio');
  await page.getByRole('heading', { name: 'AyushLM Studio Overview' }).waitFor();
  await page.getByText('12 Public').waitFor();
  await shot('studio');
  assert.deepEqual(errors, []);
  console.log('Captured nine local application views in ' + dir);
} finally {
  await browser?.close();
  server.httpServer.close();
}
