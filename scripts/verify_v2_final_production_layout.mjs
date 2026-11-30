import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const base = 'https://ayushlm.pages.dev';
const inference = JSON.parse(await readFile('plan-docs/evaluation/v2-acceptance-monitor.json', 'utf8')).dashboard;
const paths = ['/studio', '/studio/knowledge', '/studio/datasets', '/studio/api-keys', '/studio/playground', '/studio/analytics', '/studio/evaluations', '/studio/system', '/studio/settings'];
const browser = await chromium.launch();
const result = { timestamp: new Date().toISOString(), base, ownerAuth: 'preview fixture; not a real owner session', publicUi: [], studio: [] };
try {
  for (const [width, height, zoom] of [[1440, 900, 1], [390, 844, 1], [390, 480, 1], [1280, 720, 1.25], [1280, 720, 1.5], [1280, 720, 2]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.evaluate(value => document.body.style.zoom = String(value), zoom);
    const composer = page.getByRole('textbox', { name: 'Message' });
    await composer.focus();
    const focus = await composer.evaluate(element => ({ ring: getComputedStyle(element.parentElement).boxShadow, textareaOutline: getComputedStyle(element).outlineStyle }));
    const box = await composer.boundingBox();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const row = { width, height, zoom, composerReachable: !!box && box.y >= 0 && box.y < height, focusContainer: focus.ring.includes('rgb'), textareaOutline: focus.textareaOutline, overflow, errors };
    result.publicUi.push(row);
    if (!row.composerReachable || !row.focusContainer || row.overflow || errors.length) throw new Error(`Production composer layout failed ${width}x${height} @${zoom}`);
    await page.close();
  }
  for (const [width, height] of [[1440, 900], [390, 480]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', route => route.fulfill({ json: route.request().url().endsWith('/auth/session') ? { authenticated: true, user: { name: 'Preview Owner' }, scopes: ['admin:write'] } : route.request().url().endsWith('/admin/inference') ? inference : {} }));
    for (const path of paths) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(150);
      const dimensions = await page.evaluate(() => ({ mainHeight: document.querySelector('main')?.clientHeight, mainScrollHeight: document.querySelector('main')?.scrollHeight, navHeight: document.querySelector('nav')?.clientHeight, overflow: document.documentElement.scrollWidth > innerWidth }));
      const row = { path, width, height, ...dimensions, errors: [...errors] };
      result.studio.push(row);
      if (row.overflow || row.errors.length || !row.mainHeight) throw new Error(`Production Studio frontend layout failed ${path} ${width}x${height}`);
    }
    await page.close();
  }
  const publicPage = await browser.newPage({ viewport: { width: 1440, height: 480 } });
  await publicPage.goto(base, { waitUntil: 'networkidle' });
  await publicPage.getByTitle('Settings', { exact: true }).click();
  await publicPage.getByRole('heading', { name: 'Settings' }).waitFor();
  const settings = await publicPage.evaluate(() => ({ horizontalOverflow: document.documentElement.scrollWidth > innerWidth, scrollableDialog: [...document.querySelectorAll('[role="dialog"] *')].some(element => element.scrollHeight > element.clientHeight + 2 && ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)) }));
  result.settings = settings;
  if (settings.horizontalOverflow || !settings.scrollableDialog) throw new Error('Production short-screen settings modal failed');
  await publicPage.close();
} finally { await browser.close(); }
await writeFile('plan-docs/evaluation/v2-final-production-layout.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ publicUi: result.publicUi.length, studio: result.studio.length, settings: result.settings, errors: result.publicUi.reduce((n, row) => n + row.errors.length, 0) + result.studio.reduce((n, row) => n + row.errors.length, 0) }, null, 2));
