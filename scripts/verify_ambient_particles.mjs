import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const dir = 'plan-docs/screenshots/ambient-particles';
await mkdir(dir, { recursive: true });
const server = await preview({ root: 'apps/web', preview: { host: '127.0.0.1', port: 5189, strictPort: true } });
const browser = await chromium.launch();
try {
 const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, recordVideo: { dir, size: { width: 1440, height: 900 } } });
 await page.addInitScript(() => {
   sessionStorage.setItem('ayushlm-intro-v1', '1');
   window.draws = [];
   window.frames = 0;
   const arc = CanvasRenderingContext2D.prototype.arc;
   const clear = CanvasRenderingContext2D.prototype.clearRect;
   CanvasRenderingContext2D.prototype.clearRect = function(...args) {
     if (this.canvas.hasAttribute('data-ambient-particles')) { window.draws = []; }
     return clear.apply(this, args);
   };
   CanvasRenderingContext2D.prototype.arc = function(...args) {
     if (this.canvas.hasAttribute('data-ambient-particles')) { window.draws.push(args.slice(0,2)); window.frames += 1/200; }
     return arc.apply(this, args);
   };
 });
 await page.route('**/api/**', route => route.fulfill({ json: route.request().url().includes('completions')
   ? { choices: [{ message: { content: 'This is a local visual verification response.' } }] }
   : { authenticated: false, scopes: [] } }));
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 await page.goto('http://127.0.0.1:5189');
 const shot = name => page.screenshot({ path: dir + '/' + name + '.png' });
 if (process.argv.includes('--baseline')) {
   await shot('baseline');
 } else {
   const canvas = page.locator('[data-ambient-particles]');
   await canvas.waitFor();
   await page.waitForTimeout(800);
   await shot('desktop-dark');
   const checkInteraction = async touch => {
     await page.mouse.move(0,0);
     await page.waitForTimeout(2000);
     const initial = await page.evaluate(() => window.draws);
     const bounds = await page.locator('.welcome-scroll').boundingBox();
     const logo = await page.locator('.welcome-logo').boundingBox();
     const x = logo.x + logo.width / 2 + 60;
     const y = logo.y + logo.height / 2;
     if (touch) {
       await page.locator('.welcome-scroll').dispatchEvent('pointerdown', { pointerType: 'touch', clientX:x,clientY:y,buttons:1 });
       await page.locator('.welcome-scroll').dispatchEvent('pointermove', { pointerType: 'touch', clientX:x+5,clientY:y,buttons:1 });
     } else await page.mouse.move(x,y);
     await page.waitForTimeout(1200);
     const displaced = await page.evaluate(() => window.draws);
     if(touch) await page.locator('.welcome-scroll').dispatchEvent('pointerup', { pointerType:'touch' });
     else await page.mouse.move(0,0);
     await page.waitForTimeout(3000);
     const returned = await page.evaluate(() => window.draws);
     const indices = initial.map((p,i) => Math.hypot(p[0]-(x-bounds.x),p[1]-(y-bounds.y)) < 65 ? i : -1).filter(i=>i>=0);
     const distance = samples => indices.reduce((sum,i) => sum+Math.hypot(samples[i][0]-initial[i][0],samples[i][1]-initial[i][1]),0)/indices.length;
     const pushed = distance(displaced), settled = distance(returned);
     assert(pushed > 5 && settled < pushed, JSON.stringify({pushed,settled}));
     return { particles:initial.length, nearby:indices.length, meanDisplacement:pushed, meanAfterReturn:settled };
   };
   const startFrames = await page.evaluate(()=>window.frames);
   const started = Date.now();
   await page.waitForTimeout(2000);
   const observedFps = ((await page.evaluate(()=>window.frames))-startFrames)*1000/(Date.now()-started);
   const mouse = await checkInteraction(false);
   const touch = await checkInteraction(true);
   await page.getByTitle('Settings',{exact:true}).click();
   await shot('settings');
   await page.getByRole('switch',{name:'Animated Background'}).uncheck();
   assert.equal(await canvas.count(),0);
   await page.keyboard.press('Escape');
   await shot('disabled');
   await page.reload();
   assert.equal(await canvas.count(),0);
   await page.getByTitle('Settings',{exact:true}).click();
   await page.getByRole('switch',{name:'Animated Background'}).check();
   await page.keyboard.press('Escape');
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForTimeout(100);
   const stopped = await page.evaluate(()=>window.frames);
   await page.waitForTimeout(200);
   assert.equal(await page.evaluate(()=>window.frames),stopped);
   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.evaluate(() => {
     Object.defineProperty(document, 'hidden', { configurable:true, get:()=>true });
     document.dispatchEvent(new Event('visibilitychange'));
   });
   await page.waitForTimeout(100);
   const hiddenFrames = await page.evaluate(()=>window.frames);
   await page.waitForTimeout(200);
   assert.equal(await page.evaluate(()=>window.frames),hiddenFrames);
   await page.evaluate(() => {
     delete document.hidden;
     document.dispatchEvent(new Event('visibilitychange'));
   });
   await page.getByTitle('Current theme: dark (Click to toggle)').click();
   await page.waitForTimeout(400);
   await shot('desktop-light');
   await page.locator('button[title^="Current theme"]').click();
   await page.locator('button[title^="Current theme"]').click();
   await page.setViewportSize({width:390,height:844});
   await page.waitForTimeout(500);
   assert.equal(await page.evaluate(()=>window.draws.length),60);
   await shot('mobile');
   const mobileTouch = await checkInteraction(true);
   await page.locator('textarea').fill('Hello');
   await page.locator('textarea').press('Enter');
   await page.getByText('This is a local visual verification response.').waitFor();
   assert.equal(await canvas.count(),0);
   await shot('conversation');
   await page.goto('http://127.0.0.1:5189/login');
   assert.equal(await canvas.count(),0);
   await page.goto('http://127.0.0.1:5189/studio');
   assert.equal(await canvas.count(),0);
   assert.deepEqual(errors,[]);
   await writeFile(dir+'/verification.json',JSON.stringify({mouse,touch,mobileTouch,observedFps,errors},null,2));
   console.log(JSON.stringify({mouse,touch,mobileTouch,observedFps,errors}));
 }
 const video = page.video();
 await page.close();
 await video.saveAs(dir + (process.argv.includes('--baseline') ? '/baseline.webm' : '/interaction.webm'));
 await video.delete();
} finally {
 await browser.close();
 server.httpServer.close();
}
