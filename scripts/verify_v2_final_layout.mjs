import { chromium } from 'playwright';
import { preview } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
const server=await preview({root:'apps/web',preview:{host:'127.0.0.1',port:5191}});
const browser=await chromium.launch();const rows=[];await mkdir('plan-docs/screenshots/v2-final', {recursive:true});
try{for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[1280,720],[768,1024],[1024,768],[390,844],[360,760],[320,568],[390,480],[844,390]]){
 const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',route=>route.fulfill({json:{enabled:true,disclosure:'Voice conversations use public knowledge only. Audio is processed during the session and is not stored.'}}));
 await page.goto('http://127.0.0.1:5191/');await page.getByRole('button',{name:'Open AyushLM Live voice'}).click();
 const heading=page.getByRole('heading',{name:'AyushLM Live'});const start=page.getByRole('button',{name:'Start Voice Session'});await heading.waitFor();
 const metrics=await page.evaluate(()=>({horizontal:document.documentElement.scrollWidth>innerWidth,scrolls:[...document.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+2&&getComputedStyle(e).overflowY==='auto').length}));
 const initialHeading=await heading.boundingBox();await start.scrollIntoViewIfNeeded();const back=await page.getByRole('button',{name:'Back to Chat'}).boundingBox();const b=await start.boundingBox();const h=await heading.boundingBox();rows.push({width,height,...metrics,initialHeadingVisible:!!initialHeading&&initialHeading.y>=0&&initialHeading.y<height,headingTopAfterScroll:h?.y,startReachable:!!b&&b.y>=0&&b.y<height,backReachable:!!back&&back.y>=0&&back.y<height,errors});
 if(width===390&&height===480)await page.screenshot({path:'plan-docs/screenshots/v2-final/voice-short-mobile.png'});
 await page.close();}
 if(rows.some(r=>r.horizontal||!r.initialHeadingVisible||!r.startReachable||!r.backReachable||r.errors.length))throw new Error('Responsive layout regression');
 await writeFile('plan-docs/evaluation/v2-final-browser-layout.json',JSON.stringify(rows,null,2));console.log(JSON.stringify(rows));
}finally{await browser.close();server.httpServer.close()}
