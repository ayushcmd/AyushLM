import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir, readFile } from 'node:fs/promises';
// Replay the recorded local gateway response, never synthetic health claims.
const { dashboard: snapshot } = JSON.parse(await readFile('plan-docs/evaluation/v2-acceptance-monitor.json', 'utf8'));
const dir = 'plan-docs/screenshots/v2-phase1';
await mkdir(dir, { recursive: true });
const server = await preview({ root: 'apps/web', preview: { host: '127.0.0.1', port: 5189 } });
const browser = await chromium.launch();
try {
 const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
 await page.route('**/api/**', route => {
  const path = new URL(route.request().url()).pathname;
  return route.fulfill({json:path.endsWith('/session')?{authenticated:true,user:{name:'Preview Owner'},scopes:['admin:write']}:
   path.endsWith('/inference')?snapshot:{status:'healthy'}});
 });
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5189/studio/system');
 await page.getByRole('heading',{name:'Google Gemini'}).waitFor();
 await page.screenshot({path:dir+'/studio-providers.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:dir+'/studio-providers-mobile.png',fullPage:true});
 console.log(JSON.stringify({errors,source:'recorded local live gateway response, synthetic prompts'}));
} finally { await browser.close();server.httpServer.close(); }
