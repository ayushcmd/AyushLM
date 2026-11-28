import {chromium} from 'playwright';
import {preview} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const before=process.argv.includes('--before');
const dir='plan-docs/screenshots/instant-startup';
await mkdir(dir,{recursive:true});
const server=await preview({root:'apps/web',preview:{host:'127.0.0.1',port:5189}});
const browser=await chromium.launch();
try {
 const page=await browser.newPage({viewport:{width:1440,height:900},recordVideo:{dir}});
 const requests=[];
 const errors=[];
 page.on('request',r=>requests.push(r.url()));
 page.on('pageerror',e=>errors.push(e.message));
 let owner=false;
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  return route.fulfill({json:path.endsWith('/session')?{authenticated:owner,user:owner?{name:'Preview Owner'}:null,scopes:[]}:
    path.endsWith('/completions')?{choices:[{message:{content:'Local startup verification response.'}}]}:
    {total:12,public_total:12,private_total:0,items:[],api_keys:[],status:'Healthy'}});
 });
 const start=Date.now();
 await page.goto('http://127.0.0.1:5189');
 await page.locator('textarea').click();
 const usableMs=Date.now()-start;
 await page.screenshot({path:dir+(before?'/before.png':'/desktop.png')});
 if(!before){
  assert.equal(await page.locator('video,.ayush-splash').count(),0);
  await page.locator('textarea').fill('Hello');
  await page.locator('textarea').press('Enter');
  await page.getByText('Local startup verification response.').waitFor();
  await page.locator('aside .truncate').first().click();
  await page.reload();
  await page.getByText('Local startup verification response.').waitFor();
  await page.screenshot({path:dir+'/conversation-refresh.png'});
  await page.getByTitle('New Chat').click();
  await page.getByTitle('Settings',{exact:true}).click();
  await page.getByRole('switch',{name:'Animated Background'}).uncheck();
  await page.keyboard.press('Escape');
  await page.locator('button[title^="Current theme"]').click();
  await page.reload();
  assert.equal(await page.locator('[data-ambient-particles]').count(),0);
  assert.equal(await page.locator('html').evaluate(e=>e.classList.contains('dark')),false);
  await page.goto('http://127.0.0.1:5189/login');
  await page.getByPlaceholder('Enter master password...').waitFor();
  await page.screenshot({path:dir+'/login.png'});
  await page.goto('http://127.0.0.1:5189/studio');
  await page.getByText('Protected Studio Access').waitFor();
  owner=true;
  await page.reload();
  await page.getByRole('heading',{name:'AyushLM Studio Overview'}).waitFor();
  const mobile=await browser.newPage({viewport:{width:390,height:844}});
  await mobile.route('**/api/**',route=>route.fulfill({json:{authenticated:false}}));
  await mobile.goto('http://127.0.0.1:5189');
  await mobile.locator('textarea').click();
  assert.equal(await mobile.locator('video,.ayush-splash').count(),0);
  await mobile.screenshot({path:dir+'/mobile.png'});
  await mobile.close();
  assert.equal(requests.filter(x=>/intro\.(mp4|webm)/.test(x)).length,0);
  assert.deepEqual(errors,[]);
 }
 const report={usableMs,introRequests:requests.filter(x=>/intro\.(mp4|webm)/.test(x)),errors};
 console.log(JSON.stringify(report));
 await writeFile(dir+(before?'/before.json':'/after.json'),JSON.stringify(report,null,2));
 const video=page.video();await page.close();await video.saveAs(dir+(before?'/before.webm':'/startup.webm'));await video.delete();
}finally{await browser.close();server.httpServer.close();}
