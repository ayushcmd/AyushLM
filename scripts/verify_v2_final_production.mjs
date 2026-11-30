import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'https://ayushlm.pages.dev';
const evidence = { timestamp: new Date().toISOString(), base, api: [], browser: [] };
const assert = (condition, message) => { if (!condition) throw new Error(message); };

async function chat(question, stream = false) {
  const response = await fetch(`${base}/api/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'ayushlm-v1', messages: [{ role: 'user', content: question }], stream }),
  });
  assert(response.status === 200, `${question}: HTTP ${response.status}`);
  if (stream) {
    const raw = await response.text();
    const chunks = raw.split('\n').filter(line => line.startsWith('data: ')).map(line => line.slice(6));
    const parsed = chunks.filter(line => line !== '[DONE]').map(line => JSON.parse(line));
    assert(chunks.includes('[DONE]'), 'SSE stream did not terminate');
    const content = parsed.map(chunk => chunk.choices?.[0]?.delta?.content || '').join('');
    assert(content.includes('AyushLM'), 'SSE identity missing');
    evidence.api.push({ question, stream, status: response.status, model: parsed[0]?.model, done: true, answer: content });
    return content;
  }
  const json = await response.json();
  assert(json.model === 'ayushlm-v1', 'Developer API identifier changed');
  const content = json.choices?.[0]?.message?.content || '';
  evidence.api.push({ question, stream, status: response.status, model: json.model, route: json.ayushlm_metadata?.route, answer: content });
  return content;
}

for (const [question, required] of [
  ['Who are you?', /AyushLM.*Ayush Raj/s],
  ['आप कौन हैं?', /AyushLM.*आयुष राज/s],
  ['Tum kaun ho?', /AyushLM.*Ayush Raj/s],
  ['What version are you?', /V2\.0\.0/],
  ['Which AI models power you?', /Groq GPT-OSS 20B.*Gemini 3\.1 Flash-Lite.*OpenRouter/s],
]) {
  const answer = await chat(question);
  assert(required.test(answer), `Incorrect identity response: ${question}`);
  if (question !== 'Which AI models power you?') assert(!/V1\.0|foundation model/i.test(answer), `Obsolete persona: ${question}`);
}
await chat('Who are you?', true);

const browser = await chromium.launch();
try {
  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [360, 760], [320, 568], [390, 480], [844, 390]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /open ayushlm live voice/i }).waitFor();
    const header = await page.locator('header').first().innerText();
    assert(header.includes('AyushLM') && !header.includes('v1.0 (ayushlm-v1)'), `Header badge regression ${width}x${height}`);
    await page.getByRole('button', { name: /open ayushlm live voice/i }).click();
    const heading = page.getByRole('heading', { name: 'AyushLM Live' });
    const start = page.getByRole('button', { name: 'Start Voice Session' });
    await heading.waitFor();
    await start.waitFor({ state: 'visible' });
    const initialHeading = await heading.boundingBox();
    const enabled = await start.isEnabled();
    await start.scrollIntoViewIfNeeded();
    const startBox = await start.boundingBox();
    const backBox = await page.getByRole('button', { name: 'Back to Chat' }).boundingBox();
    const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const row = { width, height, headerBadgeAbsent: true, initialHeadingVisible: !!initialHeading && initialHeading.y >= 0 && initialHeading.y < height, startEnabled: enabled, startReachable: !!startBox && startBox.y >= 0 && startBox.y < height, backReachable: !!backBox && backBox.y >= 0 && backBox.y < height, horizontalOverflow, errors };
    evidence.browser.push(row);
    assert(row.initialHeadingVisible && row.startEnabled && row.startReachable && row.backReachable && !row.horizontalOverflow && !errors.length, `Voice layout failed ${width}x${height}`);
    if (width === 390 && height === 480) await page.screenshot({ path: 'plan-docs/screenshots/v2-production/08_prod_short_mobile_voice.png' });
    await context.close();
  }
} finally { await browser.close(); }
await mkdir('plan-docs/evaluation', { recursive: true });
await writeFile('plan-docs/evaluation/v2-final-production.json', JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ api: evidence.api.map(row => ({ question: row.question, stream: row.stream, status: row.status, model: row.model, route: row.route, done: row.done })), browser: evidence.browser }, null, 2));
